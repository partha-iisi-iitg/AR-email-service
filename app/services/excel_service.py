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
            "examiners": []
        }
        
        # Indian Examiners
        for i in range(1, 5):
            col = f'indian_{i}_email'
            if col in df.columns:
                email = row.get(col)
                if email and pd.notna(email):
                    student["examiners"].append({
                        "name": f"Indian Examiner {i}",
                        "email": str(email).strip(),
                        "country": "India",
                        "is_indian": True,
                        "priority": i
                    })
                
        # Foreign Examiners
        for i in range(1, 5):
            col = f'foreign_{i}_email'
            if col in df.columns:
                email = row.get(col)
                if email and pd.notna(email):
                    student["examiners"].append({
                        "name": f"Foreign Examiner {i}",
                        "email": str(email).strip(),
                        "country": "Other",
                        "is_indian": False,
                        "priority": i
                    })
        
        data.append(student)
    return data
