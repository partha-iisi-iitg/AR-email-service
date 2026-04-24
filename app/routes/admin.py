"""
Automation Mailer: Admin Routes & Logic
Developed by: Partha Choudhury (contact [at] partha51613.com)
(c) 2026 Academic Research | IITG
"""

from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Body
from app.database import get_db_connection
from app.services.excel_service import process_examiner_excel
from app.services.email_service import send_email, generate_reminder_email
import uuid
import os
import shutil
from datetime import datetime
import json

router = APIRouter()

@router.get("/heartbeat")
async def heartbeat():
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("SELECT 1")
        cursor.fetchone()
        conn.close()
        return {"status": "healthy", "timestamp": datetime.now().isoformat()}
    except Exception as e:
        print(f"Heartbeat DB Error: {e}")
        raise HTTPException(status_code=503, detail="Database service is unreachable")

@router.post("/trigger-reminders")
async def trigger_reminders():
    from app.services.reminder_service import check_reminders
    try:
        check_reminders()
        return {"status": "success", "message": "Manual reminder engine completed successfully."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/env-config")
async def get_env_config():
    config = {}
    if os.path.exists(".env"):
        with open(".env", "r") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    key, val = line.split("=", 1)
                    config[key.strip()] = val.strip()
    return config

@router.post("/update-env")
async def update_env(updates: dict):
    lines = []
    if os.path.exists(".env"):
        with open(".env", "r") as f:
            lines = f.readlines()
    
    new_lines = []
    processed_keys = set()
    
    for line in lines:
        stripped = line.strip()
        if stripped and not stripped.startswith("#") and "=" in stripped:
            key = stripped.split("=", 1)[0].strip()
            if key in updates:
                new_lines.append(f"{key}={updates[key]}\n")
                processed_keys.add(key)
                continue
        new_lines.append(line)
        
    for key, val in updates.items():
        if key not in processed_keys:
            new_lines.append(f"{key}={val}\n")
            
    with open(".env", "w") as f:
        f.writelines(new_lines)
        
    return {"status": "success"}


@router.post("/upload-excel")
async def upload_excel(file: UploadFile = File(...)):
    content = await file.read()
    try:
        data = process_examiner_excel(content, file.filename)
        conn = get_db_connection()
        cursor = conn.cursor()
        
        for student in data:
            # Insert or Update student
            cursor.execute(
                """INSERT INTO students (roll_no, name, supervisor_name, thesis_title, department, thesis_submission_date, synopsis_seminar_date, 
                                       conf_refereed_published, journal_refereed_published, conf_submitted, 
                                       journal_submitted, patents_filed, patents_granted) 
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) 
                   ON DUPLICATE KEY UPDATE 
                   name=%s, supervisor_name=%s, thesis_title=%s, department=%s, thesis_submission_date=%s, synopsis_seminar_date=%s, 
                   conf_refereed_published=%s, journal_refereed_published=%s, conf_submitted=%s, 
                   journal_submitted=%s, patents_filed=%s, patents_granted=%s""",
                (student['roll_no'], student['name'], student.get('supervisor_name', ''), student.get('thesis_title', ''), student['department'], 
                 student['thesis_submission_date'], student['synopsis_seminar_date'],
                 student['conf_refereed_published'], student['journal_refereed_published'],
                 student['conf_submitted'], student['journal_submitted'],
                 student['patents_filed'], student['patents_granted'],
                 student['name'], student.get('supervisor_name', ''), student.get('thesis_title', ''), student['department'], 
                 student['thesis_submission_date'], student['synopsis_seminar_date'],
                 student['conf_refereed_published'], student['journal_refereed_published'],
                 student['conf_submitted'], student['journal_submitted'],
                 student['patents_filed'], student['patents_granted'])
            )
            cursor.execute("SELECT id FROM students WHERE roll_no = %s", (student['roll_no'],))
            student_id = cursor.fetchone()[0]
            
            # Clear existing pending examiners to avoid duplicates upon re-upload
            cursor.execute("DELETE FROM examiners WHERE student_id = %s AND status = 'pending'", (student_id,))
            
            # Insert examiners
            for ex in student['examiners']:
                token = str(uuid.uuid4())
                cursor.execute(
                    """INSERT INTO examiners (student_id, name, email, country, is_indian, priority, acknowledgment_token) 
                       VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                    (student_id, ex['name'], ex['email'], ex['country'], ex['is_indian'], ex['priority'], token)
                )
        
        conn.commit()
        cursor.close()
        conn.close()
        return {"status": "success", "message": f"Processed {len(data)} students"}
    except Exception as e:
        if 'conn' in locals(): conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))

@router.get("/students")
async def get_students():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    cursor.execute("SELECT * FROM students ORDER BY created_at DESC")
    students = cursor.fetchall()
    
    for student in students:
        cursor.execute("""
            SELECT e.*, o.email as account_email 
            FROM examiners e 
            LEFT JOIN outlook_accounts o ON e.outlook_account_id = o.id 
            WHERE e.student_id = %s
        """, (student['id'],))
        student['examiners'] = cursor.fetchall()
        
    cursor.close()
    conn.close()
    return students

@router.delete("/students/{student_id}")
async def delete_student(student_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # First delete examiners (if no ON DELETE CASCADE in schema)
        cursor.execute("DELETE FROM examiners WHERE student_id = %s", (student_id,))
        # Delete student
        cursor.execute("DELETE FROM students WHERE id = %s", (student_id,))
        conn.commit()
        return {"status": "success"}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()

@router.put("/students/{student_id}")
async def update_student(student_id: int, data: dict):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("""
            UPDATE students 
            SET roll_no = %s, name = %s, supervisor_name = %s, thesis_title = %s, department = %s, thesis_submission_date = %s, synopsis_seminar_date = %s,
                conf_refereed_published = %s, journal_refereed_published = %s, conf_submitted = %s,
                journal_submitted = %s, patents_filed = %s, patents_granted = %s
            WHERE id = %s
        """, (data['roll_no'], data['name'], data.get('supervisor_name', ''), data.get('thesis_title', ''), data['department'], 
              data.get('thesis_submission_date'), data.get('synopsis_seminar_date'),
              data.get('conf_refereed_published', 0), data.get('journal_refereed_published', 0),
              data.get('conf_submitted', 0), data.get('journal_submitted', 0),
              data.get('patents_filed', 0), data.get('patents_granted', 0),
              student_id))
        conn.commit()

        # Add new examiners if provided
        if 'new_examiners' in data:
            for ex in data['new_examiners']:
                token = str(uuid.uuid4())
                cursor.execute(
                    """INSERT INTO examiners (student_id, name, email, country, is_indian, priority, acknowledgment_token) 
                       VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                    (student_id, ex['name'], ex['email'], ex['country'], ex['is_indian'], ex['priority'], token)
                )
            conn.commit()

        return {"status": "success"}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()

@router.post("/trigger-first-email")
async def trigger_first_email(examiner_id: int, account_id: int):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    
    try:
        # Get examiner details
        cursor.execute("""
            SELECT e.*, s.name as student_name, s.roll_no 
            FROM examiners e 
            JOIN students s ON e.student_id = s.id 
            WHERE e.id = %s
        """, (examiner_id,))
        ex = cursor.fetchone()
        
        # Get account details
        cursor.execute("SELECT * FROM outlook_accounts WHERE id = %s", (account_id,))
        acc = cursor.fetchone()
        
        if not ex or not acc:
            raise HTTPException(status_code=404, detail="Examiner or Account not found")
        
        ack_url = f"{os.getenv('APP_URL')}/api/public/acknowledge/{ex['acknowledgment_token']}"
        attempt = ex['sent_count'] + 1
        subject, body = generate_reminder_email(ex['name'], ex['student_name'], ex['roll_no'], ack_url, attempt)
        
        success = send_email(ex['email'], subject, body, acc)
        
        if success:
            cursor.execute("""
                UPDATE examiners 
                SET status = 'active', sent_count = sent_count + 1, last_sent_at = %s, outlook_account_id = %s 
                WHERE id = %s
            """, (datetime.now(), account_id, examiner_id))
            
            # Add Notification
            cursor.execute("SELECT name FROM students WHERE id = %s", (ex['student_id'],))
            s_name = cursor.fetchone()['name']
            cursor.execute(
                "INSERT INTO notifications (type, student_name, examiner_name, message) VALUES (%s, %s, %s, %s)",
                ('info', s_name, ex['name'], f"Manual email sent to Prof. {ex['name']} for {s_name} (Attempt #{attempt})")
            )

            cursor.execute(
                "INSERT INTO audit_logs (examiner_id, action, details) VALUES (%s, %s, %s)",
                (examiner_id, 'initial_email_sent', f"Sent using account {acc['email']}")
            )
            conn.commit()
            return {"status": "success"}
        else:
            raise HTTPException(status_code=500, detail="Failed to send email")
            
    finally:
        cursor.close()
        conn.close()

@router.get("/accounts")
async def get_accounts():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    cursor.execute("SELECT id, email, smtp_host, smtp_port FROM outlook_accounts WHERE is_active = TRUE")
    accounts = cursor.fetchall()
    cursor.close()
    conn.close()
    return accounts

@router.post("/accounts")
async def add_account(email: str = Form(...), password: str = Form(...)):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO outlook_accounts (email, password) VALUES (%s, %s) ON DUPLICATE KEY UPDATE password = %s",
        (email, password, password)
    )
    conn.commit()
    cursor.close()
    conn.close()
    return {"status": "success"}

@router.delete("/accounts/{account_id}")
async def delete_account(account_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM outlook_accounts WHERE id = %s", (account_id,))
    conn.commit()
    cursor.close()
    conn.close()
    return {"status": "success"}

@router.post("/students")
async def add_student_manual(data: dict):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        # Insert student
        cursor.execute(
            """INSERT INTO students (roll_no, name, supervisor_name, thesis_title, department, thesis_submission_date, synopsis_seminar_date, 
                                   conf_refereed_published, journal_refereed_published, conf_submitted, 
                                   journal_submitted, patents_filed, patents_granted) 
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
               ON DUPLICATE KEY UPDATE 
               name=%s, supervisor_name=%s, thesis_title=%s, department=%s, thesis_submission_date=%s, synopsis_seminar_date=%s, 
               conf_refereed_published=%s, journal_refereed_published=%s, conf_submitted=%s, 
               journal_submitted=%s, patents_filed=%s, patents_granted=%s""",
            (data['student_id'], data['student_name'], data.get('supervisor_name', ''), data.get('thesis_title', ''), data['department'], 
             data.get('thesis_submission_date'), data.get('synopsis_seminar_date'),
             data.get('conf_refereed_published', 0), data.get('journal_refereed_published', 0),
             data.get('conf_submitted', 0), data.get('journal_submitted', 0),
             data.get('patents_filed', 0), data.get('patents_granted', 0),
             data['student_name'], data.get('supervisor_name', ''), data.get('thesis_title', ''), data['department'], 
             data.get('thesis_submission_date'), data.get('synopsis_seminar_date'),
             data.get('conf_refereed_published', 0), data.get('journal_refereed_published', 0),
             data.get('conf_submitted', 0), data.get('journal_submitted', 0),
             data.get('patents_filed', 0), data.get('patents_granted', 0))
        )
        cursor.execute("SELECT id FROM students WHERE roll_no = %s", (data['student_id'],))
        student_id = cursor.fetchone()[0]
        
        # Insert examiners (list of dicts)
        for ex in data['examiners']:
            token = str(uuid.uuid4())
            cursor.execute(
                """INSERT INTO examiners (student_id, name, email, country, is_indian, priority, acknowledgment_token) 
                   VALUES (%s, %s, %s, %s, %s, %s, %s)""",
                (student_id, ex['name'], ex['email'], ex['country'], ex['is_indian'], ex['priority'], token)
            )
        
        conn.commit()
        return {"status": "success", "roll_no": data['student_id']}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()

@router.post("/students/{roll_no}/upload-docs")
async def upload_student_docs(
    roll_no: str,
    thesis: UploadFile = File(None),
    synopsis: UploadFile = File(None),
    plagiarism: UploadFile = File(None)
):
    upload_dir = os.path.join("uploads", roll_no)
    os.makedirs(upload_dir, exist_ok=True)
    
    conn = get_db_connection()
    cursor = conn.cursor()
    
    file_paths = {}
    
    try:
        for file_key, file_obj in [("thesis_file", thesis), ("synopsis_file", synopsis), ("plagiarism_file", plagiarism)]:
            if file_obj:
                # Sanitize filename or just use fixed names
                file_ext = os.path.splitext(file_obj.filename)[1]
                save_name = f"{file_key.replace('_file', '')}{file_ext}"
                file_path = os.path.join(upload_dir, save_name)
                
                with open(file_path, "wb") as buffer:
                    shutil.copyfileobj(file_obj.file, buffer)
                
                # Use forward slashes for URLs/database consistency if needed, but here we use OS paths
                file_paths[file_key] = file_path
                
                cursor.execute(f"UPDATE students SET {file_key} = %s WHERE roll_no = %s", (file_path, roll_no))
        
        conn.commit()
        return {"status": "success", "paths": file_paths}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()


@router.get("/stats")
async def get_stats():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    
    cursor.execute("SELECT COUNT(*) as count FROM students")
    total_students = cursor.fetchone()['count']
    
    cursor.execute("SELECT status, COUNT(*) as count FROM examiners GROUP BY status")
    examiner_stats = cursor.fetchall()
    
    cursor.close()
    conn.close()
    return {
        "total_students": total_students,
        "examiner_status": examiner_stats,
        "requirements": {
            "indian": int(os.getenv("REQUIRED_INDIAN_EXAMINERS", 1)),
            "foreign": int(os.getenv("REQUIRED_FOREIGN_EXAMINERS", 1))
        }
    }

@router.get("/notifications")
async def get_notifications(archived: str = "false", type: str = None, skip: int = 0, limit: int = 20):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    is_archived = archived.lower() == "true"
    status_filter = "is_read = TRUE" if is_archived else "is_read = FALSE"
    
    query_parts = [status_filter]
    query_params = []
    
    if type:
        query_parts.append("type = %s")
        query_params.append(type)
    
    where_clause = " AND ".join(query_parts)
    
    # Get total count for badges/pagination
    cursor.execute(f"SELECT COUNT(*) as count FROM notifications WHERE {where_clause}", tuple(query_params))
    total = cursor.fetchone()['count']
    
    # Get paginated items
    final_params = tuple(query_params + [limit, skip])
    cursor.execute(f"""
        SELECT * FROM notifications 
        WHERE {where_clause} 
        ORDER BY created_at DESC 
        LIMIT %s OFFSET %s
    """, final_params)
    notes = cursor.fetchall()
    
    cursor.close()
    conn.close()
    return {"items": notes, "total": total}

@router.post("/notifications/{id}/read")
async def mark_notification_read(id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE notifications SET is_read = TRUE WHERE id = %s", (id,))
    conn.commit()
    cursor.close()
    conn.close()
    return {"status": "success"}
@router.get("/examiner-submission/{examiner_id}")
async def get_examiner_submission(examiner_id: int):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("""
            SELECT es.*, e.name as examiner_name, s.name as student_name, s.roll_no as student_roll, 
                   s.supervisor_name, s.thesis_title, s.department
            FROM examiner_submissions es 
            JOIN examiners e ON es.examiner_id = e.id
            JOIN students s ON e.student_id = s.id
            WHERE es.examiner_id = %s
        """, (examiner_id,))
        sub = cursor.fetchone()
        return sub
    finally:
        cursor.close()
        conn.close()

@router.get("/all-examiners")
async def get_all_examiners():
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("""
            SELECT e.*, s.name as student_name, s.roll_no as student_roll,
                   es.account_holder_name, es.bank_name, es.account_no, es.ifsc_code, es.pan_no, es.bank_address,
                   es.recommendation, es.created_at as submitted_at
            FROM examiners e
            JOIN students s ON e.student_id = s.id
            LEFT JOIN examiner_submissions es ON e.id = es.examiner_id
            ORDER BY e.id DESC
        """)
        rows = cursor.fetchall()
        import datetime
        for row in rows:
            for k, v in row.items():
                if isinstance(v, (datetime.datetime, datetime.date)):
                    row[k] = v.isoformat()
        
        print(f"DEBUG: Returning {len(rows)} examiners to the UI", flush=True)
        return rows
    finally:
        cursor.close()
        conn.close()
