
import os
import sys
from datetime import datetime, timedelta

# Ensure the app is in the path
sys.path.append(os.getcwd())

# Mock send_email before importing reminder_service
import app.services.reminder_service as rs
rs.send_email = lambda *args, **kwargs: True

from app.database import get_db_connection
from app.services.reminder_service import check_reminders

def test_rotation_with_submitted():
    print("Starting Test: Rotation with Submitted Examiners...")
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)

    try:
        # 1. Cleanup old test data
        cursor.execute("DELETE FROM examiners WHERE email LIKE 'test_%'")
        cursor.execute("DELETE FROM students WHERE roll_no = 'TEST-ROT-001'")
        conn.commit()

        # 2. Setup: 1 Student, 2 Indian Examiners
        cursor.execute("""
            INSERT INTO students (roll_no, name, department) 
            VALUES ('TEST-ROT-001', 'Test Student Rotation', 'TEST')
        """)
        student_id = cursor.lastrowid

        # Profile 1: Active, sent_count=2 (Waiting for 3rd reminder to skip)
        cursor.execute("""
            INSERT INTO examiners (student_id, name, email, country, is_indian, priority, status, sent_count, last_sent_at, outlook_account_id)
            VALUES (%s, 'Ex 1', 'test_ex1@example.com', 'India', 1, 1, 'active', 2, %s, 7)
        """, (student_id, datetime.now() - timedelta(minutes=10)))

        # Profile 2: Already SUBMITTED (Should satisfy the requirement of 1 Indian examiner)
        cursor.execute("""
            INSERT INTO examiners (student_id, name, email, country, is_indian, priority, status, sent_count, outlook_account_id)
            VALUES (%s, 'Ex 2', 'test_ex2@example.com', 'India', 1, 2, 'submitted', 1, 7)
        """, (student_id,))

        # Profile 3: Backup Pending
        cursor.execute("""
            INSERT INTO examiners (student_id, name, email, country, is_indian, priority, status)
            VALUES (%s, 'Ex 3', 'test_ex3@example.com', 'India', 1, 3, 'pending')
        """, (student_id,))

        conn.commit()

        print("Setup complete. Student created with 1 Active (2/3) and 1 Submitted.")
        print("Required Indian Examiners: 1")

        # 3. Environment override for testing
        os.environ['MAX_REMINDERS'] = '3'
        os.environ['REMINDER_INTERVAL_DAYS'] = '0'
        os.environ['REQUIRED_INDIAN_EXAMINERS'] = '1'

        # 4. Trigger reminders (Run 1: Sends 3rd reminder to Ex 1)
        print("\n--- Running Reminder Check (Cycle 1) ---")
        check_reminders()

        cursor.execute("SELECT status, sent_count FROM examiners WHERE email = 'test_ex1@example.com'")
        ex1 = cursor.fetchone()
        print(f"Ex 1 Status: {ex1['status']}, Sent Count: {ex1['sent_count']}")

        # Wait for the 1-second buffer used in reminder_service for interval_days=0
        import time
        time.sleep(1.2)

        # 5. Trigger reminders (Run 2: Should mark Ex 1 as skipped)
        print("\n--- Running Reminder Check (Cycle 2) ---")
        check_reminders()

        cursor.execute("SELECT status FROM examiners WHERE email = 'test_ex1@example.com'")
        ex1_after = cursor.fetchone()
        print(f"Ex 1 Final Status: {ex1_after['status']} (Expected: skipped)")

        # 6. Verify NO new rotation happened (Ex 3 should still be pending because Ex 2 already submitted)
        cursor.execute("SELECT status FROM examiners WHERE email = 'test_ex3@example.com'")
        ex3 = cursor.fetchone()
        print(f"Ex 3 Status: {ex3['status']} (Expected: pending)")

        if ex1_after['status'] == 'skipped' and ex3['status'] == 'pending':
            print("\nSUCCESS: System recognized 'submitted' examiner and did not activate redundant backups.")
        else:
            print("\nFAILURE: System logic still needs verification.")
            if ex3['status'] == 'active':
                print("BUG: Ex 3 was activated unnecessarily!")

    finally:
        # Cleanup
        cursor.execute("DELETE FROM examiners WHERE email LIKE 'test_%'")
        cursor.execute("DELETE FROM students WHERE roll_no = 'TEST-ROT-001'")
        conn.commit()
        cursor.close()
        conn.close()

if __name__ == "__main__":
    test_rotation_with_submitted()
