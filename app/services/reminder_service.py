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
        # Conditions: status='active', sent_count < 3, last_sent_at <= (now - 7 days)
        seven_days_ago = datetime.now() - timedelta(days=7)
        
        query = """
            SELECT e.*, s.name as student_name, a.email as acc_email, a.password as acc_pass, a.smtp_host, a.smtp_port
            FROM examiners e
            JOIN students s ON e.student_id = s.id
            JOIN outlook_accounts a ON e.outlook_account_id = a.id
            WHERE e.status = 'active' 
            AND e.sent_count < 3
            AND e.last_sent_at <= %s
        """
        cursor.execute(query, (seven_days_ago,))
        pending_reminders = cursor.fetchall()
        
        for rem in pending_reminders:
            ack_url = f"{os.getenv('APP_URL')}/api/public/acknowledge/{rem['acknowledgment_token']}"
            subject, body = generate_reminder_email(rem['name'], rem['student_name'], ack_url)
            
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
                
                # If this was the 3rd email and they still haven't responded, mark as skipped and trig rotation
                if new_sent_count >= 3:
                     # Check will be done in the next block or next run? 
                     # Let's handle 'Skipped' logic in a separate pass to be clean.
                     pass
        
        # 2. Handle 'Skipped' logic: If sent_count == 3 AND it's been 7 days since last sent AND status is still active
        # Actually, let's mark them skipped immediately if sent_count reaches 3 and they haven't acknowledged after another 7 days?
        # User said: "if they don't respond after 3 emails, we skip them."
        # This means 1 initial + 2 reminders. Total 3.
        
        cursor.execute("""
            UPDATE examiners e
            SET status = 'skipped'
            WHERE status = 'active' AND sent_count >= 3 AND last_sent_at <= %s
        """, (seven_days_ago,))
        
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
                        SELECT id FROM examiners
                        WHERE student_id = %s AND is_indian = %s AND status = 'pending'
                        ORDER BY priority ASC LIMIT 1
                    """, (sid, is_indian))
                    next_ex = cursor.fetchone()
                    
                    if next_ex:
                        # Activate but needs manual first email or auto?
                        # User says: "runs 24 7 and sends the first email and the subsequent reminders"
                        # This implies the system should trigger the first email for backups too.
                        # Need to decide which account to use. For backups, maybe the first available account or same as others?
                        pass

        conn.commit()
    except Exception as e:
        print(f"Error in reminder cycle: {e}")
        conn.rollback()
    finally:
        cursor.close()
        conn.close()
