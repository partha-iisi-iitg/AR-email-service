import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import os

def send_email(to_email, subject, body, account):
    """
    Sends an email using the specified outlook account.
    'account' should be a dictionary with email, password, smtp_host, smtp_port.
    """
    msg = MIMEMultipart()
    msg['From'] = account['email']
    msg['To'] = to_email
    msg['Subject'] = subject

    msg.attach(MIMEText(body, 'html'))

    try:
        print(f"DEBUG: Attempting to send email from {account['email']} to {to_email} via {account['smtp_host']}:{account['smtp_port']}...")
        server = smtplib.SMTP(account['smtp_host'], account['smtp_port'], timeout=15)
        server.starttls()
        server.login(account['email'], account['password'])
        server.send_message(msg)
        server.quit()
        print(f"DEBUG: Email sent successfully!")
        return True
    except Exception as e:
        print(f"DEBUG EMAIL ERROR: {str(e)}")
        return False

def generate_reminder_email(examiner_name, student_name, acknowledgment_url):
    subject = f"Reminder: PhD Thesis Evaluation - {student_name}"
    body = f"""
    <html>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
        <h2 style="color: #2c3e50;">PhD Thesis Evaluation Reminder</h2>
        <p>Dear Prof. {examiner_name},</p>
        <p>This is a polite reminder regarding the evaluation of the PhD thesis of <b>{student_name}</b>.</p>
        <p>We would appreciate it if you could acknowledge the receipt of the thesis by clicking the link below:</p>
        <p style="margin: 30px 0;">
            <a href="{acknowledgment_url}" 
               style="background-color: #3498db; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">
               Acknowledge Receipt
            </a>
        </p>
        <p>If you have already acknowledged or submitted your report, please ignore this email.</p>
        <br>
        <p>Regards,<br>Office of Academic Affairs</p>
    </body>
    </html>
    """
    return subject, body
