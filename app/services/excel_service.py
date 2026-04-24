import pandas as pd
import io
import uuid

def process_examiner_excel(file_content, filename="file.xlsx"):
    # Detect if CSV or Excel
    if filename.lower().endswith('.csv'):
        df = pd.read_csv(io.BytesIO(file_content))
    else:
        df = pd.read_excel(io.BytesIO(file_content))
    
    data = []
    # Strip whitespace from column names
    df.columns = [c.strip() for c in df.columns]
    
    for _, row in df.iterrows():
        # Ensure student_id exists
        sid = row.get('student_id')
        if not sid or pd.isna(sid):
            continue

        student = {
            "name": row.get('student_name', 'Unknown'),
            "roll_no": str(sid),
            "department": row.get('department', 'N/A'),
            "supervisor_name": row.get('supervisor_name', ''),
            "thesis_title": row.get('thesis_title', ''),
            "thesis_submission_date": row.get('thesis_submission_date'),
            "synopsis_seminar_date": row.get('synopsis_seminar_date'),
            "conf_refereed_published": row.get('conf_refereed_published', 0),
            "journal_refereed_published": row.get('journal_refereed_published', 0),
            "conf_submitted": row.get('conf_submitted', 0),
            "journal_submitted": row.get('journal_submitted', 0),
            "patents_filed": row.get('patents_filed', 0),
            "patents_granted": row.get('patents_granted', 0),
            "examiners": []
        }
        
        # Indian Examiners
        for i in range(1, 5):
            email_col = f'indian_{i}_email'
            name_col = f'indian_{i}_name'
            if email_col in df.columns:
                email = row.get(email_col)
                if email and pd.notna(email):
                    name_val = row.get(name_col) if name_col in df.columns and pd.notna(row.get(name_col)) else f"Indian Examiner {i}"
                    student["examiners"].append({
                        "name": str(name_val).strip(),
                        "email": str(email).strip(),
                        "country": "India",
                        "is_indian": True,
                        "priority": i
                    })
                
        # Foreign Examiners
        for i in range(1, 5):
            email_col = f'foreign_{i}_email'
            name_col = f'foreign_{i}_name'
            if email_col in df.columns:
                email = row.get(email_col)
                if email and pd.notna(email):
                    name_val = row.get(name_col) if name_col in df.columns and pd.notna(row.get(name_col)) else f"Foreign Examiner {i}"
                    student["examiners"].append({
                        "name": str(name_val).strip(),
                        "email": str(email).strip(),
                        "country": "Other",
                        "is_indian": False,
                        "priority": i
                    })
        
        data.append(student)
    return data
