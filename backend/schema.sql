-- EduMind AI MySQL schema. Select the database configured by DB_NAME before running this file.

CREATE TABLE IF NOT EXISTS exam_content_imports (
  import_key VARCHAR(64) PRIMARY KEY,
  imported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_pyq_settings (
  exam_id VARCHAR(64) NOT NULL,
  paper_year INT NOT NULL,
  paper_set VARCHAR(50) COLLATE utf8mb4_bin NOT NULL,
  question_count INT NOT NULL,
  time_limit_minutes INT NOT NULL,
  published TINYINT NOT NULL,
  PRIMARY KEY (exam_id, paper_year, paper_set)
) DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS workspaces (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) DEFAULT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT,
  color VARCHAR(50) DEFAULT 'indigo',
  icon VARCHAR(50) DEFAULT 'book',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_workspace_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sources (
  id VARCHAR(64) PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) DEFAULT NULL,
  original_name VARCHAR(255) NOT NULL,
  filename VARCHAR(255) NOT NULL,
  file_path VARCHAR(500) NOT NULL,
  file_size BIGINT NOT NULL DEFAULT 0,
  mime_type VARCHAR(100) NOT NULL,
  file_type VARCHAR(50) NOT NULL,
  is_note BOOLEAN DEFAULT FALSE,
  note_content LONGTEXT,
  gemini_file_uri VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_workspace_sources (workspace_id),
  INDEX idx_user_sources (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS quizzes (
  id VARCHAR(64) PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) DEFAULT NULL,
  title VARCHAR(255) NOT NULL,
  difficulty VARCHAR(50) NOT NULL,
  total_questions INT NOT NULL DEFAULT 10,
  questions_json LONGTEXT NOT NULL,
  source_files_json TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_workspace_quizzes (workspace_id),
  INDEX idx_user_quizzes (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_attempts (
  id VARCHAR(64) PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL,
  category VARCHAR(50) DEFAULT 'studio',
  user_id VARCHAR(64) DEFAULT NULL,
  candidate_id VARCHAR(64) DEFAULT NULL,
  user_email VARCHAR(150) DEFAULT NULL,
  user_name VARCHAR(150) DEFAULT NULL,
  quiz_id VARCHAR(64),
  quiz_title VARCHAR(255) NOT NULL,
  difficulty VARCHAR(50) NOT NULL,
  total_questions INT NOT NULL,
  attempted_count INT NOT NULL,
  correct_count INT NOT NULL,
  incorrect_count INT NOT NULL,
  accuracy_percentage INT NOT NULL,
  overall_percentage INT NOT NULL,
  time_taken_seconds INT NOT NULL,
  quiz_json LONGTEXT NOT NULL,
  user_answers_json LONGTEXT NOT NULL,
  question_times_json LONGTEXT NOT NULL,
  submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_workspace_attempts (workspace_id),
  INDEX idx_attempt_category (category),
  INDEX idx_user_attempts (user_id),
  INDEX idx_candidate_attempts (candidate_id),
  INDEX idx_submitted_at (submitted_at DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chat_messages (
  id VARCHAR(64) PRIMARY KEY,
  workspace_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) DEFAULT NULL,
  sender VARCHAR(20) NOT NULL,
  message LONGTEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_workspace_chat (workspace_id),
  INDEX idx_user_chat (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash TEXT,
  candidate_id VARCHAR(50),
  mobile_number VARCHAR(16) DEFAULT NULL,
  target_exam VARCHAR(100) DEFAULT 'GATE CS / IT',
  auth_provider VARCHAR(50) DEFAULT 'local',
  role VARCHAR(50) DEFAULT 'student',
  otp_code VARCHAR(10),
  otp_expires_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_email (email),
  INDEX idx_candidate_id (candidate_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_sessions (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  expires_at BIGINT UNSIGNED NOT NULL,
  INDEX idx_session_user (user_id),
  INDEX idx_session_expiry (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_prep_questions (
  id VARCHAR(64) PRIMARY KEY,
  exam_id VARCHAR(50) DEFAULT 'gate_cs',
  subject_id VARCHAR(64) NOT NULL,
  subject_name VARCHAR(150) NOT NULL,
  topic VARCHAR(150),
  difficulty VARCHAR(50) DEFAULT 'Hard',
  question_type VARCHAR(3) DEFAULT NULL,
  image_name VARCHAR(50) DEFAULT NULL,
  marks DECIMAL(4, 2) DEFAULT NULL,
  negative_marks DECIMAL(4, 2) DEFAULT NULL,
  is_important TINYINT(1) NOT NULL DEFAULT 0,
  question_text LONGTEXT NOT NULL,
  option_a TEXT NOT NULL,
  option_b TEXT NOT NULL,
  option_c TEXT NOT NULL,
  option_d TEXT NOT NULL,
  correct_answer VARCHAR(255) NOT NULL,
  explanation LONGTEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_prep_subject (subject_id),
  INDEX idx_prep_exam (exam_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_prep_question_images (
  filename VARCHAR(41) NOT NULL PRIMARY KEY,
  image_bytes MEDIUMBLOB NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_prep_subject_codes (
  subject_id VARCHAR(64) COLLATE utf8mb4_bin PRIMARY KEY,
  code TINYINT UNSIGNED NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_prep_topics (
  exam_id VARCHAR(50) NOT NULL,
  subject_id VARCHAR(64) COLLATE utf8mb4_bin NOT NULL,
  topic_key VARCHAR(255) COLLATE utf8mb4_bin NOT NULL,
  name VARCHAR(150) NOT NULL,
  PRIMARY KEY (exam_id, subject_id, topic_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_question_progress (
  user_id VARCHAR(64) NOT NULL,
  exam_id VARCHAR(50) NOT NULL,
  question_id VARCHAR(64) NOT NULL,
  correct BOOLEAN NOT NULL,
  coins INT UNSIGNED NOT NULL,
  rewarded_on DATE NOT NULL,
  answered_at DATETIME(3) NOT NULL,
  PRIMARY KEY (user_id, exam_id, question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_question_bookmarks (
  user_id VARCHAR(64) NOT NULL,
  exam_id VARCHAR(50) NOT NULL,
  question_id VARCHAR(64) NOT NULL,
  bookmarked BOOLEAN NOT NULL,
  PRIMARY KEY (user_id, exam_id, question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS practice_activity (
  user_id VARCHAR(64) NOT NULL,
  id VARCHAR(64) NOT NULL,
  attempted INT UNSIGNED NOT NULL,
  correct INT UNSIGNED DEFAULT NULL,
  skipped INT UNSIGNED DEFAULT NULL,
  question_seconds INT UNSIGNED DEFAULT NULL,
  exam_id VARCHAR(50) DEFAULT NULL,
  question_ids_json JSON DEFAULT NULL,
  completed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, id),
  INDEX idx_practice_activity_time (user_id, completed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS question_reports (
  id VARCHAR(64) PRIMARY KEY,
  question_id VARCHAR(64) NOT NULL,
  exam_id VARCHAR(50) DEFAULT NULL,
  reason VARCHAR(24) NOT NULL,
  details VARCHAR(500) NOT NULL,
  subject_id VARCHAR(64) NOT NULL,
  subject_name VARCHAR(150) NOT NULL,
  topic VARCHAR(150) NOT NULL,
  question_text LONGTEXT NOT NULL,
  image_name VARCHAR(50) DEFAULT NULL,
  active_key CHAR(64) DEFAULT NULL UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL DEFAULT NULL,
  INDEX idx_report_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS candidate_messages (
  id VARCHAR(64) PRIMARY KEY,
  exam_id VARCHAR(50) NOT NULL,
  email VARCHAR(254) NOT NULL,
  category VARCHAR(24) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL DEFAULT NULL,
  INDEX idx_candidate_messages_exam (exam_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_prep_tests (
  id VARCHAR(64) PRIMARY KEY,
  exam_id VARCHAR(50) DEFAULT 'gate_cs',
  title VARCHAR(255) NOT NULL,
  subject_ids TEXT,
  difficulty VARCHAR(50) DEFAULT 'Hard',
  total_questions INT NOT NULL,
  time_limit_minutes INT NOT NULL,
  questions_json LONGTEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_test_exam (exam_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_prep_purchases (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  razorpay_order_id VARCHAR(64) NOT NULL UNIQUE,
  razorpay_payment_id VARCHAR(64) DEFAULT NULL UNIQUE,
  payment_mode VARCHAR(4) NOT NULL,
  amount_paise INT UNSIGNED NOT NULL,
  total_questions INT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  paid_at TIMESTAMP NULL DEFAULT NULL,
  INDEX idx_prep_purchases_user (user_id, payment_mode, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_prep_question_balances (
  user_id VARCHAR(64) PRIMARY KEY,
  remaining_questions INT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS custom_exam_dashboards (
  exam_id VARCHAR(50) PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  summary VARCHAR(600) NOT NULL,
  initial_visibility VARCHAR(16) NOT NULL DEFAULT 'visible',
  subjects_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_dashboard_visibility (
  exam_id VARCHAR(50) PRIMARY KEY,
  status VARCHAR(16) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_dashboard_content (
  exam_id VARCHAR(50) PRIMARY KEY,
  heading VARCHAR(100) NOT NULL,
  summary VARCHAR(600) NOT NULL,
  announcement VARCHAR(500) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS exam_prep_library (
  id VARCHAR(64) PRIMARY KEY,
  exam_id VARCHAR(50) NOT NULL DEFAULT 'gate_cs',
  kind VARCHAR(12) NOT NULL,
  title VARCHAR(180) NOT NULL,
  subject VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  content LONGTEXT NOT NULL,
  file_name VARCHAR(50) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
