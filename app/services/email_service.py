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

def generate_reminder_email(examiner_name, student_name, acknowledgment_url, attempt_number=1):
    templates = {
        1: {
            "subject": f"Invitation: PhD Thesis Examination - {student_name}",
            "body": f"""
                <p>Dear {examiner_name},</p>
                <p>We are pleased to invite you to examine the PhD thesis of <b>{student_name}</b>.</p>
                <p>Please click the button below to acknowledge receipt of this invitation:</p>
                <p><a href="{acknowledgment_url}" style="background:#4f46e5; color:white; padding:10px 20px; text-decoration:none; border-radius:5px; display:inline-block;">Acknowledge Receipt</a></p>
                <p>Best Regards,<br>Academic Office</p>
            """
        },
        2: {
            "subject": f"Reminder: PhD Thesis Examination - {student_name}",
            "body": f"""
                <p>Dear {examiner_name},</p>
                <p>This is a follow-up regarding the invitation to examine the PhD thesis of <b>{student_name}</b>.</p>
                <p>If you have not already done so, please acknowledge the receipt by clicking below:</p>
                <p><a href="{acknowledgment_url}" style="background:#4f46e5; color:white; padding:10px 20px; text-decoration:none; border-radius:5px; display:inline-block;">Acknowledge Receipt</a></p>
                <p>Thank you for your time.</p>
            """
        },
        3: {
            "subject": f"Final Reminder: PhD Thesis Examination - {student_name}",
            "body": f"""
                <p>Dear {examiner_name},</p>
                <p>This is the <b>final reminder</b> regarding the thesis examination for <b>{student_name}</b>.</p>
                <p style="color:red;"><b>Warning:</b> If you do not respond shortly, this invitation link will expire and we will proceed with an alternate examiner.</p>
                <p><a href="{acknowledgment_url}" style="background:#ef4444; color:white; padding:10px 20px; text-decoration:none; border-radius:5px; display:inline-block;">Acknowledge Now</a></p>
                <p>Best Regards,<br>Academic Office</p>
            """
        }
    }
    
    t = templates.get(attempt_number, templates[1])
    return t["subject"], t["body"]
