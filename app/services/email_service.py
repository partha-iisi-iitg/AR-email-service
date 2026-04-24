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

def generate_reminder_email(examiner_name, student_name, roll_no, acknowledgment_url, attempt_number=1):
    reject_url = acknowledgment_url.replace("/acknowledge/", "/reject/")
    
    # Custom labels based on attempt (Invitation -> Reminder -> Warning)
    invitation_label = "Invitation" if attempt_number == 1 else ("Reminder" if attempt_number == 2 else "Warning")
    highlight_color = "#4f46e5" if attempt_number < 3 else "#ef4444"
    action_text = "Accept Invitation"

    subject = f"{invitation_label}: PhD Thesis Evaluation - {student_name} (Roll No: {roll_no})"
    
    body = f"""
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px;">
        <p>Dear Dr. {examiner_name},</p>
        
        <p>{"We are pleased to invite you" if attempt_number == 1 else "This is a follow-up regarding our invitation"} 
        to serve as an external examiner for the PhD thesis of <b>{student_name}</b> (Roll No: {roll_no}), 
        a candidate in Indian Institute of Technology, Guwahati.</p>

        <p>We would be grateful if you could kindly confirm your availability to review the thesis and provide your evaluation within the stipulated timeframe.</p>

        {f'<p style="color:#ef4444; font-weight:bold;">Warning: This is the final notice before this evaluation link expires.</p>' if attempt_number == 3 else ''}

        <p>Please indicate your response by selecting one of the options below:</p>

        <div style="margin: 25px 0;">
            <a href="{acknowledgment_url}" style="background: {highlight_color}; color: white; padding: 12px 25px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold; margin-right: 15px;">
                {action_text}
            </a>
            <a href="{reject_url}" style="background: #e2e8f0; color: #475569; padding: 12px 25px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold;">
                Decline Invitation
            </a>
        </div>

        <p>Upon your acceptance, we will share the thesis document and further guidelines for evaluation.</p>

        <p>We sincerely hope you will be able to support us in this academic process.</p>

        <p>Thank you for your consideration.</p>

        <div style="margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px; font-size: 0.9em; color: #666;">
            <b>Academic Research</b><br>
            Indian Institute of Technology Guwahati<br>
            <a href="mailto:phd_thesis@iitg.ac.in">phd_thesis@iitg.ac.in</a>
        </div>
    </div>
    """
    
    return subject, body.strip()

def generate_portal_link_email(examiner_name, student_name, portal_url):
    subject = f"Thesis Documents & Evaluation Link - {student_name}"
    
    body = f"""
    <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px;">
        <p>Dear Prof. {examiner_name},</p>
        
        <p>Thank you for accepting the invitation to evaluate the PhD thesis of <b>{student_name}</b>.</p>

        <p>You can now access the thesis, synopsis, and plagiarism report, and submit your evaluation report through the secure link below:</p>

        <div style="margin: 25px 0;">
            <a href="{portal_url}" style="background: #4f46e5; color: white; padding: 12px 25px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold;">
                Access Evaluation Portal
            </a>
        </div>

        <p>This portal will allow you to:</p>
        <ul>
            <li>Download the Thesis, Synopsis, and Plagiarism report.</li>
            <li>Submit your detailed evaluation and recommendation.</li>
            <li>Provide your bank details for honorarium processing.</li>
        </ul>

        <p>We appreciate your valuable contribution to the research standards at IIT Guwahati.</p>

        <div style="margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px; font-size: 0.9em; color: #666;">
            <b>Academic Research</b><br>
            Indian Institute of Technology Guwahati<br>
            <a href="mailto:phd_thesis@iitg.ac.in">phd_thesis@iitg.ac.in</a>
        </div>
    </div>
    """
    return subject, body.strip()
