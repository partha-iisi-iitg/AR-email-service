# IITG Automation Mailer: Ph.D. Examiner Management Suite

## 🚀 Overview
The **IITG Automation Mailer** is a professional automation suite designed for university academic departments to manage the Ph.D. thesis examiner invitation lifecycle. It replaces manual email tracking with a "Set and Forget" automation system that handles invitations, multi-stage reminders, backup rotation, and real-time status auditing.

### Key Logic: "Intelligent Rotation"
The system monitors examiners in real-time. If an examiner declines or fails to respond within the configured timeframe, the system **instantly and automatically** activates the next prioritized backup examiner, ensuring the thesis evaluation remains on schedule without manual intervention.

---

## ✨ Enterprise Features

### 1. Unified Management Dashboard
- **Dynamic Tabs**: Filter your workload into `All`, `Pending`, and `Completed` views.
- **Real-time Stats**: Stat cards (Total Students, Active Pings, Confirmed) update instantly based on your active tab.
- **Serial Numbering & Sorting**: Interactive columns allow you to sort students by Name, Roll No, or Examiner status.

### 2. Secure Access Control
- **Administrative Lock**: The entire dashboard is protected by a premium login screen (`phd_thesis`).
- **Session Security**: Uses secure, HTTP-only session cookies to prevent unauthorized access.
- **Protected APIs**: All student data is shielded; only authenticated staff can view or modify records.

### 3. Activity Hub (Notification Center)
- **Real-time Alerts**: Get notified immediately when an examiner accepts, declines, or when the system moves to a backup.
- **Server-Side Pagination**: Efficiently browse through thousands of historical notifications with 20 records per page.
- **Audit Trails**: Every manual email and automated notification is logged for transparency.

### 4. Policy-as-Code Configuration
- **Dynamic Quotas**: Control how many Indian vs. Foreign examiners you need globally via `.env` variables.
- **Automated Intervals**: Set your own reminder frequency (e.g., every 7 days) without touching the code.

---

## 🛠 Tech Stack
- **Backend**: Python 3.12+ with **FastAPI** (Secure, High-performance async framework).
- **Database**: **MySQL** (Relational storage for students, accounts, and audit logs).
- **Frontend**: Modern Vanilla JS + CSS3 (Glassmorphism design, zero-dependency).
- **Security**: Cookie-based authentication and Environment-locked credentials.
- **SMTP**: Microsoft Office 365 / Outlook Integration.

---

## 📂 File Structure
```text
.
├── app/
│   ├── main.py             # Security Middleware, Auth Routes & Entrance
│   ├── routes/
│   │   ├── admin.py        # SECURED: Dashboard, Stats, Student Management
│   │   └── public.py       # OPEN: Examiner Feedback (Token-Based)
│   └── services/
│       ├── email_service.py    # Branded templates & SMTP logic
│       └── reminder_service.py # Core Rotation & Automation Logic
├── static/                 # Web UI (Automation Mailer)
│   ├── login.html          # Secure Entry Point
│   ├── app.js              # State Management, Tabs & Filtering
│   ├── index.html          # Main Dashboard
│   └── notifications.html  # Paged Activity Log
├── schema.sql              # Database structure
└── .env                    # System Config (Passwords, Quotas, SMTP)
```

---

## 🚦 Quick Start

### 1. Database
```bash
mysql -u your_user -p phd_email_supervisor < schema.sql
```

### 2. Environment
Copy `.env.example` to `.env` and fill in:
- `ADMIN_USER` & `ADMIN_PASS` (Dashboard credentials)
- `REQUIRED_INDIAN_EXAMINERS` / `REQUIRED_FOREIGN_EXAMINERS`

### 3. Execution
```bash
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

---

## 🚨 Maintenance Tips
- **Restarting**: If you change `.env` credentials, restart the `uvicorn` server to apply changes.
- **Scheduling**: Ensure `reminder_service.check_reminders()` is called by your system's Crontab daily.
- **SMTP**: O365 accounts MUST have "Authenticated SMTP" enabled in the Microsoft Admin Center.

---
**Maintained for the Indian Institute of Technology Guwahati (IITG).**
