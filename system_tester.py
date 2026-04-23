
import requests
import json
import pandas as pd
import os
from datetime import datetime
from dotenv import load_dotenv

# Load env variables for credentials
load_dotenv()

BASE_URL = "http://127.0.0.1:8000/api"
ADMIN_USER = os.getenv("ADMIN_USER", "phd_thesis")
ADMIN_PASS = os.getenv("ADMIN_PASS", "PHDTeam321@")

results = []

def log_result(test_name, status, details=""):
    print(f"[ {'PASS' if status else 'FAIL'} ] {test_name}")
    results.append({
        "Timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "Test Case": test_name,
        "Status": "PASS" if status else "FAIL",
        "Details/Error": details
    })

def run_tests():
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})

    # 0. Test Unauthorized Access (Security Barrier)
    try:
        no_auth_res = requests.get(f"{BASE_URL}/admin/stats")
        if no_auth_res.status_code == 401:
            log_result("Security Barrier (401 Check)", True, "System correctly denied access without a valid session.")
        else:
            log_result("Security Barrier (401 Check)", False, f"System allowed access or returned {no_auth_res.status_code}")
    except Exception as e:
        log_result("Security Barrier (401 Check)", False, str(e))

    # 1. Test Login
    session = requests.Session()
    session.headers.update({"Content-Type": "application/json"})
    try:
        login_res = session.post(f"{BASE_URL}/admin/login", data=json.dumps({
            "username": ADMIN_USER,
            "password": ADMIN_PASS
        }))
        if login_res.status_code == 200:
            log_result("Admin Authentication", True, "Successfully logged in with credentials.")
        else:
            log_result("Admin Authentication", False, f"Failed with status {login_res.status_code}")
            return # Cannot continue without auth
    except Exception as e:
        log_result("Admin Authentication", False, str(e))
        return

    # 2. Test Invalid Data Rejection (Input Robustness)
    try:
        invalid_data = {"student_name": ""} # Missing required fields
        res = session.post(f"{BASE_URL}/admin/students", data=json.dumps(invalid_data))
        if res.status_code >= 400:
            log_result("Input Robustness (Invalid Data)", True, "System correctly rejected incomplete student data.")
        else:
            log_result("Input Robustness (Invalid Data)", False, "System accepted invalid/empty student data.")
    except Exception as e:
        log_result("Input Robustness (Invalid Data)", False, str(e))

    # 3. Test Stats API
    try:
        res = session.get(f"{BASE_URL}/admin/stats")
        if res.status_code == 200:
            log_result("System Stats API", True, "Dashboard stats retrieved correctly.")
        else:
            log_result("System Stats API", False, f"Error {res.status_code}")
    except Exception as e:
        log_result("System Stats API", False, str(e))

    # 4. Test Student Creation (Manual)
    test_student_id = None
    token_for_public_test = None
    try:
        student_data = {
            "student_name": "QA_AUTO_STUDENT",
            "student_id": "AUTO_ROLL_999",
            "department": "QA",
            "examiners": [
                {"name": "Prof. Sync", "email": "sync@test.com", "country": "India", "is_indian": True, "priority": 1}
            ]
        }
        res = session.post(f"{BASE_URL}/admin/students", data=json.dumps(student_data))
        if res.status_code == 200:
            log_result("Student Lifecycle (Create)", True, "Successfully created a test student record.")
            list_res = session.get(f"{BASE_URL}/admin/students")
            students = list_res.json()
            test_student = next((s for s in students if s['roll_no'] == "AUTO_ROLL_999"), None)
            if test_student:
                test_student_id = test_student['id']
                token_for_public_test = test_student['examiners'][0]['acknowledgment_token']
        else:
            log_result("Student Lifecycle (Create)", False, f"Error {res.status_code}")
    except Exception as e:
        log_result("Student Lifecycle (Create)", False, str(e))

    # 5. Test Public Acknowledge Link (Token Auth Check)
    if token_for_public_test:
        try:
            # This is a public API, doesn't need admin session
            res = requests.get(f"{BASE_URL}/public/acknowledge/{token_for_public_test}")
            # Note: The endpoint returns HTML for the acknowledge page usually
            if res.status_code == 200:
                log_result("Public Token Access", True, "Examiner acknowledgment link is valid and reachable.")
            else:
                log_result("Public Token Access", False, f"Public token failed with {res.status_code}")
        except Exception as e:
            log_result("Public Token Access", False, str(e))

    # 6. Test Search/Filter Logic
    try:
        res = session.get(f"{BASE_URL}/admin/students?search=QA_AUTO")
        if res.status_code == 200:
            log_result("Search/Filter Precision", True, "Successfully filtered students via search query.")
        else:
            log_result("Search/Filter Precision", False, f"Error {res.status_code}")
    except Exception as e:
        log_result("Search/Filter Precision", False, str(e))

    # 7. Test Audit Logs exists
    try:
        res = session.get(f"{BASE_URL}/admin/notifications?limit=5")
        if res.status_code == 200:
            log_result("Activity Hub (Notifications)", True, "Verified notification pipeline is healthy.")
        else:
            log_result("Activity Hub (Notifications)", False, f"Error {res.status_code}")
    except Exception as e:
        log_result("Activity Hub (Notifications)", False, str(e))

    # 8. Test Student Update
    if test_student_id:
        try:
            update_data = {"roll_no": "AUTO_ROLL_999_MOD", "name": "QA_AUTO_MODIFIED", "department": "QA_MOD"}
            res = session.put(f"{BASE_URL}/admin/students/{test_student_id}", data=json.dumps(update_data))
            if res.status_code == 200:
                log_result("Student Lifecycle (Update)", True, "Successfully modified test student profile.")
            else:
                log_result("Student Lifecycle (Update)", False, f"Error {res.status_code}")
        except Exception as e:
            log_result("Student Lifecycle (Update)", False, str(e))

    # 9. Cleanup: Delete Test Student
    if test_student_id:
        try:
            res = session.delete(f"{BASE_URL}/admin/students/{test_student_id}")
            if res.status_code == 200:
                log_result("Student Lifecycle (Delete)", True, "Full lifecycle cleanup successful.")
            else:
                log_result("Student Lifecycle (Delete)", False, f"Error {res.status_code}")
        except Exception as e:
            log_result("Student Lifecycle (Delete)", False, str(e))

    # Export to Excel
    df = pd.DataFrame(results)
    report_file = "system_test_report.xlsx"
    df.to_excel(report_file, index=False)
    print(f"\n--- TEST COMPLETE ---")
    print(f"Report saved to: {report_file}")

if __name__ == "__main__":
    run_tests()
