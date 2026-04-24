# System Deployment & Production Setup Guide

This document provides the official procedure for deploying the **IITG Automation Mailer** Ph.D. Examiner Management Suite into a production environment.

---

## 1. Infrastructure Requirements
The system is designed to run on a Linux-based environment (Ubuntu 22.04 LTS or Debian 11+ recommended). Ensure the following packages are installed:

- **Runtime**: Python 3.12 or higher
- **Database**: MySQL Server 8.0+
- **Process Management**: Git, Pip, Virtualenv

```bash
sudo apt update
sudo apt install python3-pip python3-venv mysql-server git -y
```

---

## 2. Application Environment Setup
Prepare the local environment by isolating dependencies and configuring system-wide variables.

1. **Clone & Initialize**:
   ```bash
   git clone <repository-url>
   cd email-supervisor
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   ```

2. **Configuration (`.env`)**:
   Duplicate the `.env.example` file and configure the production parameters:
   - `APP_URL`: Set to the public-facing URL or IP of the server.
   - `ADMIN_USER` & `ADMIN_PASS`: Set the primary dashboard credentials.
   - `REQUIRED_INDIAN_EXAMINERS` / `REQUIRED_FOREIGN_EXAMINERS`: Define your institution's success quotas.

---

## 3. Database Migration
Initialize the relational schema within your MySQL instance.

1. **Create Database**:
   ```sql
   CREATE DATABASE phd_email_supervisor;
   ```

2. **Run Schema Import**:
   ```bash
   mysql -u [your_user] -p phd_email_supervisor < schema.sql
   ```

---

## 4. SMTP & Security Configuration (Microsoft 365)
To enable automated communication through academic accounts, you must verify the following security settings in the **Microsoft 365 Admin Center**:

1. Navigate to **Users > Active Users** and select the designated sender account.
2. Select the **Mail** tab and choose **Manage email apps**.
3. Ensure **Authenticated SMTP** is enabled. This is a mandatory requirement for third-party automation integration.
4. If using Multi-Factor Authentication (MFA), generate an **App Password** for the `.env` configuration.

---

## 5. Production Process Management
In a production environment, the application must run as a background service.

### Option A: Systemd (Recommended for Stability)
Create a service file at `/etc/systemd/system/research-hub.service`:
```ini
[Unit]
Description=IITG Automation Mailer Service
After=network.target

[Service]
User=[your_user]
WorkingDirectory=/path/to/email-supervisor
ExecStart=/path/to/email-supervisor/venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000
Restart=always

[Install]
WantedBy=multi-user.target
```
*Run `sudo systemctl start research-hub` to launch.*

### Option B: Background Execution (Nohup)
For rapid deployment without system-level modifications:
```bash
nohup venv/bin/uvicorn app.main:app --host 0.0.0.0 --port 8000 > app.log 2>&1 &
```

---

## 6. Automation & Scheduled Maintenance
Enable the "Intelligent Rotation" engine to monitor response times by configuring a system cron job.

1. Open the crontab editor: `crontab -e`
2. Append the following entry to trigger the reminder engine **every hour** (at minute 0):
   ```text
   0 * * * * cd /path/to/app && /path/to/venv/bin/python -c "from app.services.reminder_service import check_reminders; check_reminders()"
   ```

---

## 7. Post-Deployment Verification
Verify the deployment by accessing the administrative interface:
`http://[your-server-ip]:8000/login.html`

- **Authoritative Identity**: Academic Research | IITG
- **Dashboard Support**: ensure all stat cards load correctly on first login.
