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
            SELECT e.*, s.name as student_name, s.roll_no, a.email as acc_email, a.password as acc_pass, a.smtp_host, a.smtp_port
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
            subject, body = generate_reminder_email(rem['name'], rem['student_name'], rem['roll_no'], ack_url, new_attempt)
            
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
        
        # 2. Handle 'Skipped' logic
        if interval_days == 0:
            # For immediate mode, we just need to hit the max reminders
            cursor.execute("SELECT id, name, student_id FROM examiners WHERE status = 'active' AND sent_count >= %s", (max_reminders,))
        else:
            cursor.execute("SELECT id, name, student_id FROM examiners WHERE status = 'active' AND sent_count >= %s AND last_sent_at <= %s", (max_reminders, interval_ago))
        
        skipping = cursor.fetchall()
        for s in skipping:
            cursor.execute("SELECT name FROM students WHERE id = %s", (s['student_id'],))
            s_res = cursor.fetchone()
            s_name = s_res['name'] if s_res else "Unknown"
            cursor.execute("""
                INSERT INTO notifications (type, student_name, examiner_name, message)
                VALUES (%s, %s, %s, %s)
            """, ('skipped', s_name, s['name'], f"Prof. {s['name']} has reached max reminders for {s_name}."))

        if interval_days == 0:
            cursor.execute("UPDATE examiners SET status = 'skipped' WHERE status = 'active' AND sent_count >= %s", (max_reminders,))
        else:
            cursor.execute("UPDATE examiners SET status = 'skipped' WHERE status = 'active' AND sent_count >= %s AND last_sent_at <= %s", (max_reminders, interval_ago))
        
        # 3. Handle rotation
        cursor.execute("SELECT id FROM students")
        student_ids = [row['id'] for row in cursor.fetchall()]
        
        for sid in student_ids:
            for is_indian in [True, False]:
                trigger_rotation(sid, is_indian, cursor)

        conn.commit()
    except Exception as e:
        print(f"Error in reminder cycle: {e}")
        conn.rollback()
    finally:
        cursor.close()
        conn.close()

def trigger_rotation(sid, is_indian, cursor):
    # Get required count for this category
    required_count = int(os.getenv("REQUIRED_INDIAN_EXAMINERS", 1)) if is_indian else int(os.getenv("REQUIRED_FOREIGN_EXAMINERS", 1))

    # Count how many are currently Acknowledged OR Submitted
    cursor.execute("""
        SELECT COUNT(*) as count FROM examiners 
        WHERE student_id = %s AND is_indian = %s 
        AND status IN ('acknowledged', 'submitted')
    """, (sid, is_indian))
    acknowledged_count = cursor.fetchone()['count']

    # Count how many are currently Active (emails sent, waiting for reply)
    cursor.execute("SELECT COUNT(*) as count FROM examiners WHERE student_id = %s AND is_indian = %s AND status = 'active'", (sid, is_indian))
    active_count = cursor.fetchone()['count']

    # Logic: If we still need more acknowledgments AND we don't have anyone currently 'active', wake up the next backup.
    if acknowledged_count < required_count and active_count == 0:
        cursor.execute("""
            SELECT id, name, email, acknowledgment_token FROM examiners
            WHERE student_id = %s AND is_indian = %s AND status = 'pending'
            ORDER BY priority ASC LIMIT 1
        """, (sid, is_indian))
        next_ex = cursor.fetchone()
        
        if next_ex:
            cursor.execute("SELECT * FROM outlook_accounts WHERE is_active = TRUE LIMIT 1")
            acc = cursor.fetchone()
            
            if acc:
                ack_url = f"{os.getenv('APP_URL')}/api/public/acknowledge/{next_ex['acknowledgment_token']}"
                cursor.execute("SELECT name, roll_no FROM students WHERE id = %s", (sid,))
                student = cursor.fetchone()
                s_name = student['name']
                s_roll = student['roll_no']
                
                subject, body = generate_reminder_email(next_ex['name'], s_name, s_roll, ack_url, 1)
                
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
                    
                    cursor.execute("""
                        INSERT INTO notifications (type, student_name, examiner_name, message)
                        VALUES (%s, %s, %s, %s)
                    """, ('backup_activated', s_name, next_ex['name'], f"New examiner {next_ex['name']} is now active for {s_name}."))
                    
                    print(f"DEBUG: Automated rotation: Activated backup {next_ex['email']} for student {s_name}")
                    return True
        else:
            # CATEGORY EXHAUSTED: No active, No backups, but still need more acknowledgments
            if acknowledged_count < required_count:
                cursor.execute("SELECT name FROM students WHERE id = %s", (sid,))
                s_name = cursor.fetchone()['name']
                region = "Indian" if is_indian else "Overseas"
                
                # Check if we already have a critical alert for this student/region combo to avoid spam
                cursor.execute("""
                    SELECT id FROM notifications 
                    WHERE type = 'critical' AND student_name = %s AND message LIKE %s
                """, (s_name, f"All {region}%"))
                
                if not cursor.fetchone():
                    cursor.execute("""
                        INSERT INTO notifications (type, student_name, examiner_name, message)
                        VALUES (%s, %s, %s, %s)
                    """, ('critical', s_name, 'SYSTEM', f"All {region} examiners exhausted for {s_name}. Manual assignment required!"))
                    print(f"CRITICAL: All {region} examiners exhausted for student {s_name}")

    return False
