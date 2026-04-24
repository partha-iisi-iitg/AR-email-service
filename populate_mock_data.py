import sys
import uuid
from datetime import datetime

sys.path.append('.')
from app.database import get_db_connection

def populate_data():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    try:
        print("Inserting 30 mock students, examiners, and submissions...")
        for i in range(1, 31):
            # Insert Student
            student_name = f"Pagination Student {i}"
            roll_no = f"MOCK285{i:03d}"
            
            cursor.execute("""
                INSERT INTO students (name, roll_no, department, thesis_title)
                VALUES (%s, %s, %s, %s)
            """, (student_name, roll_no, 'Computer Science', f"Analysis of Paginating Large Datasets V{i}"))
            student_id = cursor.lastrowid
            
            # Insert Examiner (let's make them uniquely emailed to ensure 30 distinct rows)
            ex_name = f"Dr. Ext Paginated {i}"
            ex_email = f"paginated_ext_{i}@university.edu"
            token = str(uuid.uuid4())
            
            cursor.execute("""
                INSERT INTO examiners (student_id, name, email, country, is_indian, priority, status, acknowledgment_token)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s)
            """, (student_id, ex_name, ex_email, 'India', 1, 1, 'acknowledged', token))
            examiner_id = cursor.lastrowid
            
            # Insert Submission to ensure they pass the bank_name filter!
            cursor.execute("""
                INSERT INTO examiner_submissions (examiner_id, recommendation, is_best_thesis_nominated, best_thesis_justification,
                                                detailed_report, 
                                                account_holder_name, bank_name, account_no, ifsc_code, pan_no, bank_address)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                examiner_id, 1, False, None, 
                "This is a detailed mock report proving that this thesis passes.", 
                ex_name, f"Mock Federal Bank {i}", f"100029302{i:03d}", f"MOCK000{i:03d}", f"PAN{i:03d}MK", "Mock Street Address"
            ))
            
        conn.commit()
        print("Successfully inserted 30 perfect, paginated records into the database.")
        
    except Exception as e:
        conn.rollback()
        print(f"FAILED: {e}")
    finally:
        cursor.close()
        conn.close()

if __name__ == '__main__':
    populate_data()
