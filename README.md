# Ph.D. Examiner Reminder & Management System (PERMS)

## 🚀 Overview
PERMS is a robust automation suite designed for university academic offices to manage the Ph.D. thesis examiner invitation lifecycle. It handles everything from initial invitations and automated multi-stage reminders to backup examiner rotation and real-time status tracking.

### Key Logic: "Set and Forget"
The system is built on a **chain-of-command** rotation. You upload a list of examiners for a student (prioritized by your preference). Once you start the chain with Examiner #1, the system monitors them. If they reject or don't respond within X days, it **automatically** skips them and invites the next backup on the list.

---

## 🛠 Tech Stack
- **Backend**: Python 3.x with **FastAPI** (High-performance async framework).
- **Database**: **MySQL** (Relational storage for students, examiners, and audit logs).
- **Frontend**: Modern Vanilla JS + CSS3 (Zero-dependency, high-speed UI).
- **Communication**: SMTP (Integrated with Microsoft Office 365 / Outlook).
- **Automation**: CRON-ready background service for time-based reminders.

---

## 📂 File Structure
```text
.
├── app/
│   ├── main.py             # Entry point & Router configuration
│   ├── database.py         # MySQL connection pooling
│   ├── routes/
│   │   ├── admin.py        # Dashboard API (Stats, Students, Accounts)
│   │   └── public.py       # Public feedback endpoints (Acknowledge/Reject)
│   └── services/
│       ├── email_service.py    # SMTP logic & Email templates
│       └── reminder_service.py # CORE LOGIC: Rotation, Timeouts & Reminders
├── static/                 # Web Dashboard
│   ├── app.js              # State management & dynamic UI rendering
│   ├── index.html          # Main Dashboard (Real-time tracking)
│   ├── notifications.html  # Activity Hub (Accepted/Rejected/Skipped logs)
│   └── styles.css          # Premium Dark-Mode Design System
├── schema.sql              # Database initialization
└── .env                    # System configuration (Sensitive credentials)
```

---

## ⚙️ Core Components

### 1. The Rotation Engine (`reminder_service.py`)
This is the "Brain" of the system. It runs every few hours (or manually) and checks:
- **Reminders**: If an examiner is status `active` and hasn't responded, it sends up to 3 reminders (intervals set in `.env`).
- **Timeouts (Skipping)**: If 3 reminders pass without response, it marks them as `skipped` and triggers the next examiner in the list.
- **Rejection Handling**: If an examiner clicks the "Decline" button, the system instantly triggers the next backup.

### 2. Notification Hub
Every system event (Acceptance, Rejection, Backup Activation) creates a notification.
- **Active Tab**: Shows new events you haven't seen.
- **Archive Tab**: Keeps a historical record of all movements.
- **Badge System**: Real-time unread counts on the sidebar.

### 3. Public Feedback Interface
When an examiner clicks a link in their email:
- **Acknowledgment**: Marks them as `acknowledged` (Accepted) and stops all further automation for that student (Indian/Foreign).
- **Rejection**: Immediately retires the examiner and fires the next backup.
- **Security**: Links are single-use. If a link has been skipped or rejected, it becomes "Invalid" to prevent late acceptance.

---

## 🚦 Setup & Installation

### 1. Database Initialization
```bash
mysql -u your_user -p phd_email_supervisor < schema.sql
```

### 2. Environment Configuration
Create a `.env` file from `.env.example`:
```env
# Email Settings (Outlook/O365)
SMTP_SERVER=smtp.office365.com
SMTP_PORT=587

# Automation Rules
REMINDER_INTERVAL_DAYS=7
MAX_REMINDERS=3
```

### 3. Running the Server
```bash
source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

---

## 💡 Developer Guidelines (For Maintenance)
1. **Adding Statuses**: If you add a new examiner status, update the `examiner_status` ENUM in `schema.sql` and the badge colors in `styles.css`.
2. **Email Templates**: Wording is handled in `app/services/email_service.py`. It uses 3 different templates based on whether it's the 1st, 2nd, or 3rd email.
3. **Sidebar**: The navigation sidebar is dynamically rendered via `renderSidebar()` in `app.js` to ensure consistency across all pages.

---

## 🚨 Troubleshooting
- **Emails not sending**: Ensure "Authenticated SMTP" is enabled in the O365 Admin Center for each sender account.
- **Manage Modal not showing**: Check browser console (F12). Usually caused by a typo in the `student` object properties passed to `viewDetails`.
- **Rotation not firing**: Ensure the background script `python3 -c "from app.services.reminder_service import check_reminders; check_reminders()"` is scheduled in your system's Crontab.

---
**Created for IIT Guwahati Ph.D. Academic Research.**
