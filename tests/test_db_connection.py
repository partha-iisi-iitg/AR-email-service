
import sys
import os

# Ensure the app is in the path
sys.path.append(os.getcwd())

from app.database import get_db_connection

def test_db_ping():
    print("Testing database connection...")
    try:
        conn = get_db_connection()
        if conn:
            cursor = conn.cursor()
            cursor.execute("SELECT 1")
            res = cursor.fetchone()
            if res[0] == 1:
                print("Database ping successful!")
                conn.close()
                return True
        print("Database connection failed.")
        return False
    except Exception as e:
        print(f"Database error: {e}")
        return False

if __name__ == "__main__":
    if test_db_ping():
        sys.exit(0)
    else:
        sys.exit(1)
