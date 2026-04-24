import mysql.connector
from mysql.connector import pooling
import os
from dotenv import load_dotenv

load_dotenv()

db_config = {
    "host": os.getenv("DB_HOST", "localhost"),
    "user": os.getenv("DB_USER"),
    "password": os.getenv("DB_PASSWORD"),
    "database": os.getenv("DB_NAME", "phd_email_supervisor"),
}

try:
    connection_pool = mysql.connector.pooling.MySQLConnectionPool(
        pool_name="mypool",
        pool_size=5,
        **db_config
    )
except mysql.connector.Error as err:
    print(f"Error creating pool: {err}")
    # If DB doesn't exist, we might need to create it manually or via a script
    connection_pool = None

def get_db_connection():
    global connection_pool
    if connection_pool is None:
        try:
            print("Attempting to re-initialize connection pool...")
            connection_pool = mysql.connector.pooling.MySQLConnectionPool(
                pool_name="mypool",
                pool_size=5,
                **db_config
            )
        except mysql.connector.Error as err:
            print(f"Failed to re-initialize pool: {err}")
            raise HTTPException(status_code=500, detail="Database connection pool not available")
            
    return connection_pool.get_connection()

def init_db():
    # Helper to run the schema.sql if needed
    conn = mysql.connector.connect(
        host=db_config["host"],
        user=db_config["user"],
        password=db_config["password"]
    )
    cursor = conn.cursor()
    
    # Read and execute schema
    with open("schema.sql", "r") as f:
        sql = f.read()
        
    commands = sql.split(';')
    for command in commands:
        if command.strip():
            cursor.execute(command)
    
    conn.commit()
    cursor.close()
    conn.close()
