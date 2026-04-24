import sys
import unittest
import asyncio
import json

sys.path.append('.')
from app.database import get_db_connection
from app.routes.admin import get_all_examiners

class TestExaminersData(unittest.TestCase):
    def setUp(self):
        self.conn = get_db_connection()

    def tearDown(self):
        self.conn.close()

    def test_database_connection(self):
        self.assertTrue(self.conn.is_connected(), "Database should be securely connected")

    def test_all_examiners_endpoint_logic(self):
        # Run the async FastAPI route handler manually
        rows = asyncio.run(get_all_examiners())
        self.assertIsInstance(rows, list, "Endpoint must return a list")
        
        # Verify JSON serializability of the exact returned dictionary structure
        try:
            json_dump = json.dumps(rows)
            self.assertIsInstance(json_dump, str)
        except TypeError as e:
            self.fail(f"API route returned non-JSON serializable data! (Likely a native DateTime object): {e}")

    def test_ui_grouping_logic_simulation(self):
        rows = asyncio.run(get_all_examiners())
        
        # Simulating the Javascript grouping logic precisely
        grouped = {}
        for ex in rows:
            key = ex.get('email', f'unknown_{ex.get("id")}')
            if key:
                key = key.lower()
                
            if key not in grouped:
                grouped[key] = { **ex, 'studentsList': [] }
            elif ex.get('bank_name') and (not grouped[key].get('bank_name') or not str(grouped[key].get('bank_name')).strip()):
                # Simulate Bank Inheritance logic for newest-first entries
                grouped[key]['account_holder_name'] = ex.get('account_holder_name')
                grouped[key]['bank_name'] = ex.get('bank_name')
                grouped[key]['account_no'] = ex.get('account_no')
                grouped[key]['ifsc_code'] = ex.get('ifsc_code')
                grouped[key]['pan_no'] = ex.get('pan_no')

            if ex.get('student_name') or ex.get('student_roll'):
                grouped[key]['studentsList'].append({
                    'name': ex.get('student_name'),
                    'roll': ex.get('student_roll')
                })

        # Apply the exact UI Filter
        final_ui_rows = [v for v in grouped.values() if v.get('bank_name') and str(v.get('bank_name')).strip()]
        
        # Tally Raw SQL rows vs Filtered UI groups
        raw_bank_rows = [r for r in rows if r.get('bank_name') and str(r.get('bank_name')).strip()]

        print(f"\n--- DATA ANALYSIS ---")
        print(f"Total raw examiner records in DB: {len(rows)}")
        print(f"Total raw examiner records with Bank Data: {len(raw_bank_rows)}")
        print(f"Total Unique Emails with Bank Data grouped into UI Rows: {len(final_ui_rows)}")
        print(f"---------------------\n")

        self.assertGreaterEqual(len(raw_bank_rows), len(final_ui_rows), "Grouped unique emails should never exceed raw bank records")


if __name__ == '__main__':
    unittest.main()
