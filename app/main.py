from fastapi import FastAPI, Request
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
import os
from app.routes import admin, public
from apscheduler.schedulers.background import BackgroundScheduler
from app.services.reminder_service import check_reminders

app = FastAPI(title="PhD Email Supervisor API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routes
app.include_router(admin.router, prefix="/api/admin", tags=["admin"])
app.include_router(public.router, prefix="/api/public", tags=["public"])

# Mount static files
app.mount("/", StaticFiles(directory="static", html=True), name="static")

# Scheduler
scheduler = BackgroundScheduler()
scheduler.add_job(check_reminders, 'interval', hours=1) # Check every hour

@app.on_event("startup")
def startup_event():
    scheduler.start()

@app.on_event("shutdown")
def shutdown_event():
    scheduler.shutdown()
