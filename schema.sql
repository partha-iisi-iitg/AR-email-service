CREATE DATABASE IF NOT EXISTS phd_email_supervisor;
USE phd_email_supervisor;

CREATE TABLE IF NOT EXISTS outlook_accounts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(255) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    smtp_host VARCHAR(255) DEFAULT 'smtp.office365.com',
    smtp_port INT DEFAULT 587,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS students (
    id INT AUTO_INCREMENT PRIMARY KEY,
    roll_no VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(255) NOT NULL,
    thesis_title TEXT,
    department VARCHAR(255),
    thesis_submission_date DATE,
    synopsis_seminar_date DATE,
    conf_refereed_published INT DEFAULT 0,
    journal_refereed_published INT DEFAULT 0,
    conf_submitted INT DEFAULT 0,
    journal_submitted INT DEFAULT 0,
    patents_filed INT DEFAULT 0,
    patents_granted INT DEFAULT 0,
    thesis_file VARCHAR(255),
    synopsis_file VARCHAR(255),
    plagiarism_file VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS examiner_submissions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    examiner_id INT NOT NULL,
    recommendation INT NOT NULL,
    is_best_thesis_nominated BOOLEAN DEFAULT FALSE,
    best_thesis_justification TEXT,
    detailed_report TEXT NOT NULL,
    account_holder_name VARCHAR(255),
    bank_name VARCHAR(255),
    account_no VARCHAR(100),
    ifsc_code VARCHAR(50),
    pan_no VARCHAR(50),
    bank_address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (examiner_id) REFERENCES examiners(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS examiners (
    id INT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    country VARCHAR(100) NOT NULL,
    is_indian BOOLEAN DEFAULT FALSE,
    priority INT NOT NULL,
    status ENUM('pending', 'active', 'acknowledged', 'skipped', 'rejected', 'submitted') DEFAULT 'pending',
    sent_count INT DEFAULT 0,
    last_sent_at DATETIME DEFAULT NULL,
    outlook_account_id INT DEFAULT NULL,
    acknowledgment_token VARCHAR(64) UNIQUE,
    FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    FOREIGN KEY (outlook_account_id) REFERENCES outlook_accounts(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    examiner_id INT NOT NULL,
    action VARCHAR(50) NOT NULL,
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (examiner_id) REFERENCES examiners(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    type VARCHAR(50), -- 'accepted', 'rejected', 'skipped'
    student_name VARCHAR(255),
    examiner_name VARCHAR(255),
    message TEXT,
    is_read BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
