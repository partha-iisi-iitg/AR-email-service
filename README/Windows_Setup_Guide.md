# Windows Deployment Guide: PhD Examiner Management System

This guide provides step-by-step instructions to deploy this application on a Windows Server or PC.

## 1. Prerequisites

Before starting, ensure you have the following installed:
*   **Python 3.12+**: [Download here](https://www.python.org/downloads/windows/). *Make sure to check "Add Python to PATH" during installation.*
*   **MariaDB or MySQL**: [MariaDB Download](https://mariadb.org/download/).
*   **Git for Windows**: [Download here](https://git-scm.com/download/win).

---

## 2. Database Configuration

1.  **Open MariaDB/MySQL Command Line Client**.
2.  **Create the Database**:
    ```sql
    CREATE DATABASE phd_email_supervisor;
    ```
3.  **Import the Schema**:
    Navigate to the project directory in a Command Prompt/PowerShell and run:
    ```bash
    mysql -u root -p phd_email_supervisor < schema.sql
    ```
    *(Replace `root` with your DB username).*

---

## 3. Application Setup

1.  **Clone the Repository** (if not already done):
    ```bash
    git clone <your-repo-url>
    cd email-supervisor
    ```
2.  **Create a Virtual Environment**:
    ```bash
    python -m venv venv
    ```
3.  **Activate the Environment**:
    ```bash
    .\venv\Scripts\activate
    ```
4.  **Install Dependencies**:
    ```bash
    pip install -r requirements.txt
    ```

---

## 4. Environment Variables

Create a file named `.env` in the root directory and fill in your details:

```env
# Database Configuration
DB_HOST=localhost
DB_PORT=3306
DB_USER=your_db_username
DB_PASSWORD=your_db_password
DB_NAME=phd_email_supervisor

# App Settings
APP_URL=http://localhost:8000

# Email Sending Limits
REQUIRED_INDIAN_EXAMINERS=1
REQUIRED_FOREIGN_EXAMINERS=1
```

---

## 5. Running the Application

### Option A: Development/Manual Run
Run this command from your activated terminal:
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000
```
The app will be available at `http://localhost:8000`.

### Option B: Automatic Startup (Batch Script)
Create a file named `start_app.bat` in the root:
```batch
@echo off
cd /d %~dp0
call venv\Scripts\activate
uvicorn app.main:app --host 0.0.0.0 --port 8000
pause
```
You can create a shortcut to this file on your Desktop or place it in the Windows **Startup** folder (`shell:startup`) to run it automatically on login.

---

## 6. Common Troubleshooting

*   **Port 8000 already in use**: Change the port in the command to `--port 8080`.
*   **Database connection fails**: Ensure the MariaDB service is running in Windows Services (`services.msc`).
*   **ModuleNotFoundError**: Ensure you are running commands inside the `(venv)` environment.

---
© 2026 PhD Examiner Management System - Production Ready.
