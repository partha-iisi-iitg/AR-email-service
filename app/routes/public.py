from fastapi import APIRouter, HTTPException
from app.database import get_db_connection
from fastapi.responses import HTMLResponse

router = APIRouter()

@router.get("/acknowledge/{token}", response_class=HTMLResponse)
async def acknowledge_receipt(token: str):
    conn = get_db_connection()
    cursor = conn.cursor(dictionary=True)
    
    try:
        # Find examiner by token
        cursor.execute("SELECT id, name FROM examiners WHERE acknowledgment_token = %s", (token,))
        examiner = cursor.fetchone()
        
        if not examiner:
            return "<html><body><h1>Invalid or expired token.</h1></body></html>"
        
        # Update status
        cursor.execute(
            "UPDATE examiners SET status = 'acknowledged' WHERE id = %s",
            (examiner['id'],)
        )
        
        # Log action
        cursor.execute(
            "INSERT INTO audit_logs (examiner_id, action, details) VALUES (%s, %s, %s)",
            (examiner['id'], 'acknowledged', 'Examiner clicked acknowledgment link')
        )
        
        conn.commit()
        
        return f"""
        <html>
        <head>
            <style>
                body {{ font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; background-color: #f4f7f6; }}
                .card {{ background: white; padding: 2rem; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); text-align: center; }}
                h1 {{ color: #2ecc71; }}
            </style>
        </head>
        <body>
            <div class="card">
                <h1>Success!</h1>
                <p>Dear Prof. {examiner['name']}, your acknowledgment has been recorded.</p>
                <p>Thank you for your time.</p>
            </div>
        </body>
        </html>
        """
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()
