from fastapi import APIRouter, HTTPException, Request
from app.database import get_db_connection
from fastapi.responses import HTMLResponse, JSONResponse
from app.services.reminder_service import trigger_rotation
from app.services.email_service import send_email, generate_portal_link_email
import os
import json

router = APIRouter()

# Shared CSS for public pages
PUBLIC_STYLE = """
<style>
    :root {
        --primary: #4f46e5;
        --success: #22c55e;
        --danger: #ef4444;
        --bg: #f8fafc;
        --card-bg: #ffffff;
        --text: #1e293b;
        --text-muted: #64748b;
    }
    body { 
        font-family: 'Inter', -apple-system, sans-serif; 
        display: flex; 
        align-items: center; 
        justify-content: center; 
        min-height: 100vh; 
        margin: 0;
        background-color: var(--bg);
        color: var(--text);
    }
    .card { 
        background: var(--card-bg); 
        padding: 3rem; 
        border-radius: 1.5rem; 
        box-shadow: 0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1); 
        text-align: center; 
        max-width: 500px;
        width: 90%;
        border-top: 6px solid var(--primary);
    }
    .card.success { border-top-color: var(--success); }
    .card.danger { border-top-color: var(--danger); }
    .icon { font-size: 4rem; margin-bottom: 1.5rem; }
    h1 { margin: 0; font-size: 1.875rem; font-weight: 700; letter-spacing: -0.025em; }
    p { margin-top: 1rem; line-height: 1.6; color: var(--text-muted); }
    .divider { height: 1px; background: #e2e8f0; margin: 2rem 0; }
    .footer-text { font-size: 0.875rem; font-weight: 500; color: var(--primary); text-transform: uppercase; letter-spacing: 0.05em; }
</style>
"""

@router.get("/acknowledge/{token}", response_class=HTMLResponse)
async def acknowledge_receipt(request: Request, token: str):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT id, name, email, status FROM examiners WHERE acknowledgment_token = %s", (token,))
        examiner = cursor.fetchone()
        
        if not examiner:
            return HTMLResponse(content=f"<html>{PUBLIC_STYLE}<body><div class='card danger'><h1>Invalid Link</h1><p>The token provided is invalid or has expired.</p></div></body></html>")
            
        if examiner['status'] in ['acknowledged', 'rejected', 'skipped']:
            status_map = {'acknowledged': 'Accepted', 'rejected': 'Declined', 'skipped': 'Expired'}
            return HTMLResponse(content=f"""
            <html>{PUBLIC_STYLE}<body>
                <div class='card'>
                    <div class='icon'>🔔</div>
                    <h1>Already Processed</h1>
                    <p>This invitation has been marked as <strong>{status_map.get(examiner['status'])}</strong>.</p>
                    <div class='divider'></div>
                    <div class='footer-text'>PhD Supervisor System</div>
                </div>
            </body></html>
            """)
        
        # --- EMAIL SCANNER PROTECTION / CONFIRMATION BOX ---
        if request.query_params.get("confirm") != "true":
            return HTMLResponse(content=f"""
            <html>{PUBLIC_STYLE}<body>
                <div class='card'>
                    <div class='icon'>📝</div>
                    <h1>Confirm Acceptance</h1>
                    <p>Are you sure you want to accept the thesis evaluation invitation for this student?</p>
                    <div style="margin-top: 2rem;">
                        <form method="GET" action="">
                            <input type="hidden" name="confirm" value="true">
                            <button type="submit" style="background:var(--success); color:white; border:none; padding:12px 25px; border-radius:6px; font-weight:bold; cursor:pointer; font-size:1rem; width:100%;">
                                Yes, I confirm my Acceptance
                            </button>
                        </form>
                    </div>
                </div>
            </body></html>
            """)

        cursor.execute("UPDATE examiners SET status = 'acknowledged' WHERE id = %s", (examiner['id'],))
        cursor.execute("INSERT INTO audit_logs (examiner_id, action, details) VALUES (%s, %s, %s)", (examiner['id'], 'acknowledged', 'Examiner accepted via link'))
        
        cursor.execute("SELECT name FROM students WHERE id = (SELECT student_id FROM examiners WHERE id = %s)", (examiner['id'],))
        student = cursor.fetchone()
        s_name = student['name']
        cursor.execute("INSERT INTO notifications (type, student_name, examiner_name, message) VALUES (%s, %s, %s, %s)", 
                       ('accepted', s_name, examiner['name'], f"Prof. {examiner['name']} accepted the invitation for {s_name}."))
        
        # Trigger Follow-up Email with Portal Link
        try:
            cursor.execute("SELECT o.* FROM outlook_accounts o JOIN examiners e ON e.outlook_account_id = o.id WHERE e.id = %s", (examiner['id'],))
            acc = cursor.fetchone()
            if acc:
                app_url = os.getenv("APP_URL", "http://localhost:8000")
                portal_url = f"{app_url}/api/public/examine/{token}"
                subject, body = generate_portal_link_email(examiner['name'], s_name, portal_url)
                if send_email(examiner['email'], subject, body, acc):
                    cursor.execute("INSERT INTO notifications (type, student_name, examiner_name, message) VALUES (%s, %s, %s, %s)", 
                                   ('info', s_name, examiner['name'], f"Thesis portal link automatically sent to Prof. {examiner['name']}."))
        except Exception as email_err:
            print(f"FAILED TO SEND PORTAL LINK: {email_err}")

        conn.commit()
        return HTMLResponse(content=f"""
        <html>{PUBLIC_STYLE}<body>
            <div class='card success'>
                <div class='icon'>✅</div>
                <h1>Success!</h1>
                <p>Dear Prof. {examiner['name']}, your acceptance has been successfully recorded. We appreciate your prompt response.</p>
                <p>A second email has been sent to you with the link to download the thesis documents and submit your evaluation report.</p>
                <div class='divider'></div>
                <div class='footer-text'>Academic Research | IIT Guwahati</div>
            </div>
        </body></html>
        """)
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()

@router.get("/reject/{token}", response_class=HTMLResponse)
async def reject_invitation(request: Request, token: str):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT id, name, student_id, is_indian, status FROM examiners WHERE acknowledgment_token = %s", (token,))
        ex = cursor.fetchone()
        if not ex: return HTMLResponse(content=f"<html>{PUBLIC_STYLE}<body><div class='card danger'><h1>Link Error</h1><p>The token was not recognized.</p></div></body></html>")
        
        if ex['status'] in ['acknowledged', 'rejected', 'skipped']:
             return HTMLResponse(content=f"<html>{PUBLIC_STYLE}<body><div class='card'><h1>Status Locked</h1><p>This link has already been used.</p></div></body></html>")

        # --- EMAIL SCANNER PROTECTION / CONFIRMATION BOX ---
        if request.query_params.get("confirm") != "true":
            return HTMLResponse(content=f"""
            <html>{PUBLIC_STYLE}<body>
                <div class='card danger'>
                    <div class='icon'>⚠️</div>
                    <h1>Confirm Rejection</h1>
                    <p>Are you sure you want to decline this thesis evaluation invitation?</p>
                    <div style="margin-top: 2rem;">
                        <form method="GET" action="">
                            <input type="hidden" name="confirm" value="true">
                            <button type="submit" style="background:var(--danger); color:white; border:none; padding:12px 25px; border-radius:6px; font-weight:bold; cursor:pointer; font-size:1rem; width:100%;">
                                Yes, I Decline
                            </button>
                        </form>
                    </div>
                </div>
            </body></html>
            """)

        cursor.execute("UPDATE examiners SET status = 'rejected' WHERE id = %s", (ex['id'],))
        cursor.execute("SELECT name FROM students WHERE id = %s", (ex['student_id'],))
        s_name = cursor.fetchone()['name']
        cursor.execute("INSERT INTO notifications (type, student_name, examiner_name, message) VALUES (%s, %s, %s, %s)", 
                       ('rejected', s_name, ex['name'], f"Prof. {ex['name']} declined the invitation for {s_name}."))

        trigger_rotation(ex['student_id'], ex['is_indian'], cursor)
        conn.commit()
        
        return HTMLResponse(content=f"""
        <html>{PUBLIC_STYLE}<body>
            <div class='card'>
                <div class='icon'>🤝</div>
                <h1>Response Noted</h1>
                <p>Dear Prof. {ex['name']}, thank you for letting us know. Your decision to decline waitlisting has been recorded.</p>
                <div class='divider'></div>
                <div class='footer-text'>Academic Research | IIT Guwahati</div>
            </div>
        </body></html>
        """)
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()

@router.get("/examine/{token}", response_class=HTMLResponse)
async def examiner_portal(request: Request, token: str):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("""
            SELECT e.id as examiner_id, e.name as examiner_name, e.email as examiner_email, 
                   s.name as student_name, s.roll_no, s.department, s.thesis_title,
                   s.thesis_file, s.synopsis_file, s.plagiarism_file
            FROM examiners e 
            JOIN students s ON e.student_id = s.id 
            WHERE e.acknowledgment_token = %s AND e.status = 'acknowledged'
        """, (token,))
        data = cursor.fetchone()
        
        if not data:
            return HTMLResponse(content=f"<html>{PUBLIC_STYLE}<body><div class='card danger'><h1>Link Invalid or Access Denied</h1></div></body></html>")

        # --- CONSISTENT CONFIRMATION BOX FOR ALL EMAIL LINKS ---
        if request.query_params.get("confirm") != "true":
            return HTMLResponse(content=f"""
            <html>{PUBLIC_STYLE}<body>
                <div class='card'>
                    <div class='icon'>🔐</div>
                    <h1>Access Portal securely</h1>
                    <p>You are about to access the secure thesis document portal and evaluation form for <strong>{data['student_name']}</strong>.</p>
                    <div style="margin-top: 2rem;">
                        <form method="GET" action="">
                            <input type="hidden" name="confirm" value="true">
                            <button type="submit" style="background:var(--primary); color:white; border:none; padding:12px 25px; border-radius:6px; font-weight:bold; cursor:pointer; font-size:1rem; width:100%;">
                                Enter Secure Portal
                            </button>
                        </form>
                    </div>
                </div>
            </body></html>
            """)

        # Create download links
        # Files are stored as 'uploads/roll_no/filename'
        thesis_url = f"/{data['thesis_file']}" if data['thesis_file'] else "#"
        synopsis_url = f"/{data['synopsis_file']}" if data['synopsis_file'] else "#"
        plagiarism_url = f"/{data['plagiarism_file']}" if data['plagiarism_file'] else "#"

        with open("static/examine.html", "r") as f:
            html_content = f.read()
            html_content = html_content.replace("{{EXAMINER_TOKEN}}", token)
            html_content = html_content.replace("{{STUDENT_NAME}}", data['student_name'])
            html_content = html_content.replace("{{ROLL_NO}}", data['roll_no'])
            html_content = html_content.replace("{{DEPT}}", data['department'])
            html_content = html_content.replace("{{THESIS_TITLE}}", data['thesis_title'] or "N/A")
            html_content = html_content.replace("{{THESIS_URL}}", thesis_url)
            html_content = html_content.replace("{{SYNOPSIS_URL}}", synopsis_url)
            html_content = html_content.replace("{{PLAGIARISM_URL}}", plagiarism_url)
            
        return HTMLResponse(content=html_content)
    finally:
        cursor.close()
        conn.close()

@router.post("/submit-evaluation")
async def submit_evaluation(data: dict):
    token = data.get('token')
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT id, student_id FROM examiners WHERE acknowledgment_token = %s", (token,))
        ex = cursor.fetchone()
        if not ex: raise HTTPException(status_code=400, detail="Invalid token")

        cursor.execute("""
            INSERT INTO examiner_submissions (
                examiner_id, recommendation, is_best_thesis_nominated, 
                best_thesis_justification, detailed_report, account_holder_name,
                bank_name, account_no, ifsc_code, pan_no, bank_address
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        """, (
            ex['id'], data['recommendation'], data['is_best_thesis_nominated'],
            data.get('best_thesis_justification'), data['detailed_report'],
            data['account_holder_name'], data['bank_name'], data['account_no'],
            data['ifsc_code'], data['pan_no'], data['bank_address']
        ))
        
        # Mark examiner as 'submitted'
        cursor.execute("UPDATE examiners SET status = 'submitted' WHERE id = %s", (ex['id'],))
        
        # Add Notification for Report Submission
        cursor.execute("SELECT name FROM students WHERE id = %s", (ex['student_id'],))
        s_name = cursor.fetchone()['name']
        cursor.execute("INSERT INTO notifications (type, student_name, examiner_name, message) VALUES (%s, %s, %s, %s)", 
                       ('success', s_name, 'Thesis Portal', f"FINAL REPORT SUBMITTED by Prof. {data.get('account_holder_name', 'Examiner')} for {s_name}."))
        
        conn.commit()
        return {"status": "success"}
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()
