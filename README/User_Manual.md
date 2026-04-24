# 🎓 IITG Automation Mailer: Operations Manual

Welcome to the **IITG Automation Mailer**. This guide explains how to effectively use the PhD Examiner Management System to automate communications and track a student's thesis evaluation lifecycle.

---

## 🔐 1. Accessing the Hub
- **URL**: Navigate to your deployed server address (e.g., `http://your-server-ip:8000`).
- **Authentication**: Log in using your administrative credentials.
- **Session**: Your session will remain active as long as your browser is open. Use the **Logout** button in the sidebar to securely end your session.

---

## 📧 2. Setting Up Email Accounts
Before sending any invitations, you must link an active Outlook/Microsoft 365 account.
1. Click **Email Accounts** in the sidebar.
2. Click **Add Outlook Account**.
3. Enter your professional email and password.
4. **Important**: Ensure "Authenticated SMTP" is enabled in your Microsoft 365 Admin Center for this specific account.
5. The system will use these accounts to send invitations and reminders to examiners.

---

## 🧑‍🎓 3. Managing Students
You can onboard students in two ways:

### A. Manual Entry
- Click **Manage Students** > **Add Student**.
- Fill in the student's **Full Name**, **Roll Number**, and **Department**.
- Add up to 4 Indian and 4 Foreign examiners per student.
- **Priority**: The order you enter them determines the sequence of backup activation.

### B. Bulk Upload (Excel)
- Click **Manage Students** > **Upload Excel**.
- Download the **Sample Template** to ensure your data format matches.
- Upload your `.xlsx` or `.csv` file. The system will automatically create student records and link their examiners.

---

## 🚀 4. The Examination Workflow
Once a student is added, their examiners are in a `pending` state.

### Triggering the Process
1. Go to the **Dashboard**.
2. Click **MANAGE** next to a student.
3. Select a sender account from the dropdown next to the first examiner.
4. Click **Invite**. The system will send the first invitation email.

### Automated Reminders
- The system automatically checks for non-responsive examiners every 24 hours.
- It will send up to **3 Reminders** (Initial, 1st Reminder, Final Warning).
- If no response is received after the Final Warning, the system marks the examiner as **Skipped**.

### Intelligent Backup Rotation
- If an examiner is **Skipped** or **Rejects** the invitation, the system automatically:
  1. Identifies the next priority examiner in the same category (Indian or Foreign).
  2. Sends them an invitation automatically using an active email account.
  3. Notifies you via the **Activity Hub**.

---

## 🔔 5. Monitoring & Notifications
Stay updated on the process through two main interfaces:

### The Dashboard Tabs
- **All Process**: View every student currently in the system.
- **Pending**: Students who still need more examiners to acknowledge.
- **Completed**: Students who have secured the required number of examiners (e.g., 2 Indian, 2 Foreign).

### The Activity Hub
- Click **Notifications** in the sidebar.
- Track real-time events:
  - ✅ **Accepted**: Examiner clicked "Acknowledge Receipt".
  - ❌ **Rejected**: Examiner declined the invitation.
  - 🔄 **Backup Activated**: A new examiner was automatically invited.
  - ⏳ **Skipped**: An examiner failed to respond to reminders.

---

## 🛠️ 6. Editing Records
If you need to update information:
1. Go to **Manage Students** > **Edit/Delete**.
2. Click **Edit** next to a student to update their Roll No, Name, or Department.
3. Click **Manage** (on the dashboard) to sort examiners or manually re-send emails if needed.

---

## 💡 Best Practices
- **Quota Check**: Ensure you have enough active email accounts to handle the automated rotations.
- **Excel Formatting**: Always use the provided template for bulk uploads to prevent data errors.
- **Activity Hub**: Check your notifications daily to see which backups have been automatically activated.

---
**IITG Automation Mailer**
