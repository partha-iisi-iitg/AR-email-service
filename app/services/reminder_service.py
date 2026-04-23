from app.database import get_db_connection
from app.services.email_service import send_email, generate_reminder_email
from datetime import datetime, timedelta
import os

def check_reminders():
    print(f"[{datetime.now()}] running reminder check...")
    conn = get_db_connection()
    if not conn:
        return
    
    cursor = conn.cursor(dictionary=True)
    
    try:
        # 1. Find active examiners who haven't acknowledged and need a reminder
        # Conditions: status='active', sent_count < max_reminders, last_sent_at <= (now - interval_days)
        interval_days = int(os.getenv('REMINDER_INTERVAL_DAYS', 7))
        max_reminders = int(os.getenv('MAX_REMINDERS', 3))
        interval_ago = datetime.now() - timedelta(days=interval_days)
        
        query = """
            SELECT e.*, s.name as student_name, a.email as acc_email, a.password as acc_pass, a.smtp_host, a.smtp_port
            FROM examiners e
            JOIN students s ON e.student_id = s.id
            JOIN outlook_accounts a ON e.outlook_account_id = a.id
            WHERE e.status = 'active' 
            AND e.sent_count < %s
            AND e.last_sent_at <= %s
        """
        cursor.execute(query, (max_reminders, interval_ago))
        pending_reminders = cursor.fetchall()
        
        for rem in pending_reminders:
            new_attempt = rem['sent_count'] + 1
            ack_url = f"{os.getenv('APP_URL')}/api/public/acknowledge/{rem['acknowledgment_token']}"
            subject, body = generate_reminder_email(rem['name'], rem['student_name'], ack_url, new_attempt)
            
            account = {
                'email': rem['acc_email'],
                'password': rem['acc_pass'],
                'smtp_host': rem['smtp_host'],
                'smtp_port': rem['smtp_port']
            }
            
            success = send_email(rem['email'], subject, body, account)
            if success:
                # Update sent count and last_sent_at
                new_sent_count = rem['sent_count'] + 1
                cursor.execute(
                    "UPDATE examiners SET sent_count = %s, last_sent_at = %s WHERE id = %s",
                    (new_sent_count, datetime.now(), rem['id'])
                )
                
                # Log the action
                cursor.execute(
                    "INSERT INTO audit_logs (examiner_id, action, details) VALUES (%s, %s, %s)",
                    (rem['id'], 'reminder_sent', f"Sent reminder #{new_sent_count}")
                )
                
                # If this was the final email and they still haven't responded, mark as skipped and trig rotation
                if new_sent_count >= max_reminders:
                     pass
        
        # 2. Handle 'Skipped' logic: If sent_count == max_reminders AND it's been interval_days since last sent AND status is still active
        cursor.execute("""
            UPDATE examiners e
            SET status = 'skipped'
            WHERE status = 'active' AND sent_count >= %s AND last_sent_at <= %s
        """, (max_reminders, interval_ago))
        
        # 3. Handle rotation: If an examiner is 'skipped', find the next one in priority for that category
        # This requires finding students who need more 'active' examiners.
        # Logic: count active/acknowledged for each category. If < 2, pick next pending.
        
        cursor.execute("SELECT id FROM students")
        student_ids = [row['id'] for row in cursor.fetchall()]
        
        for sid in student_ids:
            for is_indian in [True, False]:
                # How many are currently active or acknowledged?
                cursor.execute("""
                    SELECT COUNT(*) as count FROM examiners 
                    WHERE student_id = %s AND is_indian = %s 
                    AND (status = 'active' OR status = 'acknowledged')
                """, (sid, is_indian))
                active_count = cursor.fetchone()['count']
                
                if active_count < 2:
                    # Activate the next pending examiner
                    cursor.execute("""
                        SELECT id, name, email, acknowledgment_token FROM examiners
                        WHERE student_id = %s AND is_indian = %s AND status = 'pending'
                        ORDER BY priority ASC LIMIT 1
                    """, (sid, is_indian))
                    next_ex = cursor.fetchone()
                    
                    if next_ex:
                        # Find a valid outlook account to send from (e.g., the first one)
                        cursor.execute("SELECT * FROM outlook_accounts WHERE is_active = TRUE LIMIT 1")
                        acc = cursor.fetchone()
                        
                        if acc:
                            ack_url = f"{os.getenv('APP_URL')}/api/public/acknowledge/{next_ex['acknowledgment_token']}"
                            # Get student name for the email
                            cursor.execute("SELECT name FROM students WHERE id = %s", (sid,))
                            s_name = cursor.fetchone()['name']
                            
                            # Backup activation is always the 'first' email (attempt 1)
                            subject, body = generate_reminder_email(next_ex['name'], s_name, ack_url, 1)
                            
                            if send_email(next_ex['email'], subject, body, acc):
                                cursor.execute("""
                                    UPDATE examiners 
                                    SET status = 'active', sent_count = 1, last_sent_at = %s, outlook_account_id = %s 
                                    WHERE id = %s
                                """, (datetime.now(), acc['id'], next_ex['id']))
                                
                                cursor.execute(
                                    "INSERT INTO audit_logs (examiner_id, action, details) VALUES (%s, %s, %s)",
                                    (next_ex['id'], 'backup_activated', f"Automatically activated and sent first email using {acc['email']}")
                                )
                                print(f"DEBUG: Automated rotation: Activated backup {next_ex['email']} for student {s_name}")

        conn.commit()
    except Exception as e:
        print(f"Error in reminder cycle: {e}")
        conn.rollback()
    finally:
        cursor.close()
        conn.close()
