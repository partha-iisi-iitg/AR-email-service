from fastapi import APIRouter, HTTPException
from app.database import get_db_connection
from fastapi.responses import HTMLResponse
from app.services.reminder_service import trigger_rotation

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
async def acknowledge_receipt(token: str):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT id, name, status FROM examiners WHERE acknowledgment_token = %s", (token,))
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
        
        cursor.execute("UPDATE examiners SET status = 'acknowledged' WHERE id = %s", (examiner['id'],))
        cursor.execute("INSERT INTO audit_logs (examiner_id, action, details) VALUES (%s, %s, %s)", (examiner['id'], 'acknowledged', 'Examiner accepted via link'))
        
        cursor.execute("SELECT name FROM students WHERE id = (SELECT student_id FROM examiners WHERE id = %s)", (examiner['id'],))
        s_name = cursor.fetchone()['name']
        cursor.execute("INSERT INTO notifications (type, student_name, examiner_name, message) VALUES (%s, %s, %s, %s)", 
                       ('accepted', s_name, examiner['name'], f"Prof. {examiner['name']} acknowledged the invitation for {s_name}."))
        
        conn.commit()
        return HTMLResponse(content=f"""
        <html>{PUBLIC_STYLE}<body>
            <div class='card success'>
                <div class='icon'>✅</div>
                <h1>Success!</h1>
                <p>Dear Prof. {examiner['name']}, your acknowledgment has been successfully recorded. We appreciate your prompt response.</p>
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
async def reject_invitation(token: str):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    try:
        cursor.execute("SELECT id, name, student_id, is_indian, status FROM examiners WHERE acknowledgment_token = %s", (token,))
        ex = cursor.fetchone()
        if not ex: return HTMLResponse(content=f"<html>{PUBLIC_STYLE}<body><div class='card danger'><h1>Link Error</h1><p>The token was not recognized.</p></div></body></html>")
        
        if ex['status'] in ['acknowledged', 'rejected', 'skipped']:
             return HTMLResponse(content=f"<html>{PUBLIC_STYLE}<body><div class='card'><h1>Status Locked</h1><p>This link has already been used.</p></div></body></html>")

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
                <div class='footer-text'>Indian Institute of Technology Guwahati</div>
            </div>
        </body></html>
        """)
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()
