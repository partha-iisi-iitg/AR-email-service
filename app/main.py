"""
Automation Mailer: Ph.D. Examiner Management Suite
Developed by: Partha Choudhury (contact [at] partha51613.com)
(c) 2026 Academic Research | IITG
"""

from fastapi import FastAPI, Request, Response, Depends, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
import os
from app.routes import admin, public
from apscheduler.schedulers.background import BackgroundScheduler
from app.services.reminder_service import check_reminders
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="PhD Email Supervisor API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Authentication Dependency
async def get_admin_user(request: Request):
    user = request.cookies.get("admin_user")
    if user != os.getenv("ADMIN_USER"):
        raise HTTPException(status_code=401, detail="Unauthorized")
    return user

# Login API
@app.post("/api/admin/login")
async def login(data: dict, response: Response):
    if data.get("username") == os.getenv("ADMIN_USER") and \
       data.get("password") == os.getenv("ADMIN_PASS"):
        response.set_cookie(key="admin_user", value=os.getenv("ADMIN_USER"), httponly=True)
        return {"status": "success"}
    raise HTTPException(status_code=401, detail="Invalid credentials")

@app.post("/api/admin/logout")
async def logout(response: Response):
    response.delete_cookie("admin_user")
    return {"status": "success"}

# Include routes
app.include_router(public.router, prefix="/api/public", tags=["public"])
app.include_router(admin.router, prefix="/api/admin", tags=["admin"], dependencies=[Depends(get_admin_user)])

# Mount static files
app.mount("/uploads", StaticFiles(directory="uploads"), name="uploads")
app.mount("/", StaticFiles(directory="static", html=True), name="static")
app.mount("/tinymce", StaticFiles(directory="static/tinymce"), name="tinymce")
# Scheduler
scheduler = BackgroundScheduler()
scheduler.add_job(check_reminders, 'interval', hours=1) # Check every hour

@app.on_event("startup")
def startup_event():
    scheduler.start()

@app.on_event("shutdown")
def shutdown_event():
    scheduler.shutdown()
