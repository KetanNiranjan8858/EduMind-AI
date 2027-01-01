import { cglAdditions, cglBankImportKey, cglImportKey, cglMockId } from '../utils/cglPractice.js';
import { cglPaperImportKey, missingCglPaperRows } from '../utils/cglPapers.js';
import { defaultCglDashboard, defaultSscDashboard, examPrepWorkspace, registerCustomExam, setDashboardVisibility, sscStarterRows, supportedExam } from '../utils/examCatalog.js';
import { subjectCodes } from '../utils/questionIdentifiers.js';
import { chslImportKey, missingChslRows } from '../utils/chslPapers.js';
import { missingChslPractice, practiceImportKey } from '../utils/chslPractice.js';
import mysql from 'mysql2/promise';
import { randomUUID } from 'node:crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Local fallback store paths (Dedicated Physical Databases)
const dataDir = process.env.EDUMIND_DATA_DIR ? path.resolve(process.env.EDUMIND_DATA_DIR) : path.resolve(__dirname, '../../data');

// 1. Landing Page & Central Studio Database File
export const landingDbFile = path.join(dataDir, 'landing_studio_db.json');

// 2. Exam Prep Dashboard Database File
export const examPrepDbFile = path.join(dataDir, 'exam_prep_db.json');

// Legacy fallback path (for automatic migration)
const legacyFile = path.join(dataDir, 'db.json');

// Default schemas for initial setup
const initialLandingStore = {
  database_name: 'LandingStudioDB',
  description: 'Dedicated database for EduMind AI Landing Page, Central Studio, and User Workspaces',
  users: [],
  workspaces: [
    {
      id: 'ws_default',
      name: 'General Study Workspace',
      description: 'Default study space for documents, notes, and assessments',
      color: 'indigo',
      icon: 'book',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }
  ],
  sources: [],
  quizzes: [],
  exam_attempts: [],
  chat_messages: []
};

const initialExamPrepStore = {
  database_name: 'ExamPrepDB',
  description: 'Dedicated database for Official Exam Prep Hub, Curated GATE Question Bank, and Mock Assessments',
  users: [],
  exam_prep_questions: [],
  exam_prep_subject_codes: [],
  exam_prep_topics: [],
  exam_prep_tests: [],
  exam_prep_library: [],
  exam_dashboard_content: [],
  custom_exam_dashboards: [],
  exam_pyq_settings: [],
  exam_content_imports: [],
  exam_dashboard_visibility: [],
  question_reports: [],
  candidate_messages: [],
  practice_activity: [],
  exam_question_bookmarks: [],
  exam_question_progress: [],
  exam_attempts: [],
  chat_messages: []
};

/**
 * Migration & Initialization: Split legacy db.json into two dedicated databases
 */
function ensureDatabasesInitialized() {
  fs.mkdirSync(dataDir, { recursive: true });
  const needsLanding = !fs.existsSync(landingDbFile);
  const needsPrep = !fs.existsSync(examPrepDbFile);
  if (!needsLanding && !needsPrep) return;

  const legacyData = fs.existsSync(legacyFile)
    ? JSON.parse(fs.readFileSync(legacyFile, 'utf8'))
    : null;

  // Initialize Landing Page Database
  if (needsLanding) {
    if (legacyData) {
      const landingData = {
        database_name: 'LandingStudioDB',
        description: 'Dedicated database for EduMind AI Landing Page, Central Studio, and User Workspaces',
        users: legacyData.users || [],
        workspaces: legacyData.workspaces && legacyData.workspaces.length > 0 ? legacyData.workspaces : initialLandingStore.workspaces,
        sources: legacyData.sources || [],
        quizzes: legacyData.quizzes || [],
        exam_attempts: (legacyData.exam_attempts || []).filter(
          a => a.category !== 'examprep' && a.workspace_id !== 'ws_gate_prep'
        ),
        chat_messages: (legacyData.chat_messages || []).filter(
          c => !supportedExam(examPrepWorkspace(c.workspace_id))
        )
      };
      writeLandingStore(landingData);
      console.log('[EduMind DB] Migrated landing page data to landing_studio_db.json');
    } else {
      writeLandingStore(initialLandingStore);
    }
  }

  // Initialize Exam Prep Dashboard Database
  if (needsPrep) {
    if (legacyData) {
      const examPrepData = {
        database_name: 'ExamPrepDB',
        description: 'Dedicated database for Official Exam Prep Hub, Curated GATE Question Bank, and Mock Assessments',
        users: legacyData.users || [],
        exam_prep_questions: legacyData.exam_prep_questions || [],
        exam_prep_tests: legacyData.exam_prep_tests || [],
        exam_prep_library: legacyData.exam_prep_library || [],
        exam_attempts: (legacyData.exam_attempts || []).filter(
          a => a.category === 'examprep' || a.workspace_id === 'ws_gate_prep'
        ),
        chat_messages: (legacyData.chat_messages || []).filter(
          c => supportedExam(examPrepWorkspace(c.workspace_id))
        )
      };
      writeExamPrepStore(examPrepData);
      console.log('[EduMind DB] Migrated exam prep data to exam_prep_db.json');
    } else {
      writeExamPrepStore(initialExamPrepStore);
    }
  }
}

function readStore(file, defaults) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid JSON database: ' + file);
  }
  for (const [key, value] of Object.entries(defaults)) {
    if (!Array.isArray(value)) continue;
    data[key] ??= structuredClone(value);
    if (!Array.isArray(data[key])) throw new Error('Invalid JSON database collection: ' + key);
  }
  return data;
}

function writeStore(file, data) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    fs.writeFileSync(temporary, JSON.stringify(data, null, 2), { encoding: 'utf8', flag: 'wx' });
    fs.renameSync(temporary, file);
  } catch (err) {
    try {
      fs.unlinkSync(temporary);
    } catch (cleanupErr) {
      if (cleanupErr.code !== 'ENOENT') console.warn('[EduMind DB] Could not remove temporary JSON file:', cleanupErr.message);
    }
    throw err;
  }
}

export function readLandingStore() {
  return readStore(landingDbFile, initialLandingStore);
}

export function writeLandingStore(data) {
  writeStore(landingDbFile, data);
}

export function readExamPrepStore() {
  return readStore(examPrepDbFile, initialExamPrepStore);
}

export function writeExamPrepStore(data) {
  writeStore(examPrepDbFile, data);
}

export const readFallback = readLandingStore;
export const writeFallback = writeLandingStore;

let pool;
let storageMode;
let initialization;

const unavailableCodes = new Set([
  'ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH',
  'ER_ACCESS_DENIED_ERROR', 'ER_CON_COUNT_ERROR', 'PROTOCOL_CONNECTION_LOST'
]);

const seedColumns = ['id', 'exam_id', 'subject_id', 'subject_name', 'topic', 'difficulty', 'question_type',
  'marks', 'negative_marks', 'question_text', 'option_a', 'option_b', 'option_c', 'option_d', 'correct_answer', 'explanation'];
const cglColumns = [...seedColumns, 'image_name'];
const insertSeed = 'INSERT INTO exam_prep_questions (' + seedColumns.join(', ') + ') VALUES ?';

function startJson() {
  ensureDatabasesInitialized();
  readLandingStore();
  const prep = readExamPrepStore();
  const newCglBank = !prep.exam_content_imports.some(row => row.import_key === cglBankImportKey);
  if (newCglBank) {
    const created_at = new Date().toISOString();
    const firstImport = !prep.exam_content_imports.some(row => row.import_key === cglImportKey);
    const { bank, mock } = cglAdditions(prep.exam_prep_questions,
      prep.exam_prep_tests.find(item => item.id === cglMockId), firstImport);
    if (!prep.exam_dashboard_content.some(row => row.exam_id === 'ssc_cgl')) {
      prep.exam_dashboard_content.push({ exam_id: 'ssc_cgl', ...defaultCglDashboard });
    }
    for (const values of bank) {
      const row = Object.fromEntries(cglColumns.map((column, i) => [column, values[i]]));
      prep.exam_prep_questions.push({ ...row, created_at });
    }
    if (mock) prep.exam_prep_tests.push({ ...mock, created_at });
    if (firstImport) prep.exam_content_imports.push({ import_key: cglImportKey, imported_at: created_at });
    prep.exam_content_imports.push({ import_key: cglBankImportKey, imported_at: created_at });
  }
  const additions = [];
  const newCglPaper = !prep.exam_content_imports.some(row => row.import_key === cglPaperImportKey);
  if (newCglPaper) {
    additions.push(...missingCglPaperRows(prep.exam_prep_questions, prep.exam_pyq_settings));
    prep.exam_content_imports.push({ import_key: cglPaperImportKey, imported_at: new Date().toISOString() });
  }
  const newDashboard = !prep.exam_dashboard_content.some(item => item.exam_id === 'ssc_chsl');
  const newImport = !prep.exam_content_imports.some(row => row.import_key === chslImportKey);
  const newPractice = !prep.exam_content_imports.some(row => row.import_key === practiceImportKey);
  if (newDashboard) {
    prep.exam_dashboard_content.push({ exam_id: 'ssc_chsl', ...defaultSscDashboard });
    if (!prep.exam_prep_questions.some(question => question.exam_id === 'ssc_chsl')) {
      additions.push(...sscStarterRows);
    }
  }
  if (newImport) {
    additions.push(...missingChslRows(prep.exam_prep_questions, prep.exam_pyq_settings));
    prep.exam_content_imports.push({ import_key: chslImportKey, imported_at: new Date().toISOString() });
  }
  function appendQuestions(rows) {
    const created_at = new Date().toISOString();
    for (const row of rows) {
      const question = Object.fromEntries(seedColumns.map((name, i) => [name, row[i]]));
      prep.exam_prep_questions.push({ ...question, created_at });
    }
  }
  appendQuestions(additions);
  if (newPractice) {
    appendQuestions(missingChslPractice(prep.exam_prep_questions));
    prep.exam_content_imports.push({ import_key: practiceImportKey, imported_at: new Date().toISOString() });
  }
  if (newCglBank || newCglPaper || newDashboard || newImport || newPractice) writeExamPrepStore(prep);
  storageMode = 'json';
  console.log('[EduMind DB] Using local JSON storage.');
}

async function connectMySQL(options, database) {
  try {
    return await mysql.createConnection({ ...options, database });
  } catch (err) {
    if (err.code !== 'ER_BAD_DB_ERROR') throw err;
    const connection = await mysql.createConnection(options);
    try {
      await connection.query('CREATE DATABASE IF NOT EXISTS ' + mysql.escapeId(database, true) + ' CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
      await connection.query('USE ' + mysql.escapeId(database, true));
      return connection;
    } catch (setupError) {
      await connection.end();
      throw setupError;
    }
  }
}

async function migrateQuestionColumns(connection) {
  const [columns] = await connection.query('SHOW COLUMNS FROM exam_prep_questions');
  const types = new Map(columns.map(column => [column.Field, column.Type]));
  const additions = {
    question_type: 'VARCHAR(3) DEFAULT NULL',
    image_name: 'VARCHAR(50) DEFAULT NULL',
    marks: 'DECIMAL(4, 2) DEFAULT NULL',
    negative_marks: 'DECIMAL(4, 2) DEFAULT NULL',
    is_important: 'TINYINT(1) NOT NULL DEFAULT 0'
  };
  for (const [column, definition] of Object.entries(additions)) {
    if (types.has(column)) continue;
    try {
      await connection.query('ALTER TABLE exam_prep_questions ADD COLUMN ' + column + ' ' + definition);
    } catch (err) {
      // Another server may have added the column during startup.
      if (err.code !== 'ER_DUP_FIELDNAME') throw err;
    }
  }
  const answerLength = /^varchar\((\d+)\)$/i.exec(types.get('correct_answer'))?.[1];
  if (answerLength && Number(answerLength) < 255) {
    await connection.query('ALTER TABLE exam_prep_questions MODIFY COLUMN correct_answer VARCHAR(255) NOT NULL');
  }
}

async function initializeSscDashboard(connection) {
  await connection.beginTransaction();
  try {
    const { heading, summary, announcement } = defaultSscDashboard;
    const [inserted] = await connection.query(
      'INSERT IGNORE INTO exam_dashboard_content (exam_id, heading, summary, announcement) VALUES (?, ?, ?, ?)',
      ['ssc_chsl', heading, summary, announcement]
    );
    if (inserted.affectedRows) {
      const [existing] = await connection.query('SELECT id FROM exam_prep_questions WHERE exam_id = ? LIMIT 1', ['ssc_chsl']);
      if (!existing.length) {
        await connection.query(insertSeed, [sscStarterRows]);
      }
    }
    // Claim the import in the same transaction as its questions. A failed insert
    // rolls back the claim, and later restarts respect admin edits and deletions.
    const [claim] = await connection.query('INSERT IGNORE INTO exam_content_imports (import_key) VALUES (?)', [chslImportKey]);
    if (claim.affectedRows) {
      const [bank] = await connection.query(
        'SELECT id, exam_id, question_text, topic FROM exam_prep_questions WHERE exam_id = ? FOR UPDATE', ['ssc_chsl']);
      const [settings] = await connection.query('SELECT * FROM exam_pyq_settings WHERE exam_id = ? FOR UPDATE', ['ssc_chsl']);
      const additions = missingChslRows(bank, settings);
      if (additions.length) await connection.query(insertSeed, [additions]);
    }
    const [practice] = await connection.query('INSERT IGNORE INTO exam_content_imports (import_key) VALUES (?)', [practiceImportKey]);
    if (practice.affectedRows) {
      const [bank] = await connection.query(
        'SELECT id, exam_id, question_text, topic FROM exam_prep_questions WHERE exam_id = ? OR id LIKE ? FOR UPDATE',
        ['ssc_chsl', 'chsl-pr-%']);
      const rows = missingChslPractice(bank);
      for (let i = 0; i < rows.length; i += 100) {
        await connection.query(insertSeed, [rows.slice(i, i + 100)]);
      }
    }
    const [cgl] = await connection.query('INSERT IGNORE INTO exam_content_imports (import_key) VALUES (?)', [cglBankImportKey]);
    if (cgl.affectedRows) {
      const [first] = await connection.query('INSERT IGNORE INTO exam_content_imports (import_key) VALUES (?)', [cglImportKey]);
      await connection.query('INSERT IGNORE INTO exam_dashboard_content SET ?', { exam_id: 'ssc_cgl', ...defaultCglDashboard });
      const [questions] = await connection.query(
        'SELECT id, exam_id, question_text FROM exam_prep_questions WHERE exam_id = ? OR id LIKE ? FOR UPDATE',
        ['ssc_cgl', 'cgl-original-v1-%']);
      const [tests] = await connection.query('SELECT exam_id FROM exam_prep_tests WHERE id = ? FOR UPDATE', [cglMockId]);
      const { bank, mock } = cglAdditions(questions, tests[0], first.affectedRows > 0);
      if (bank.length) {
        await connection.query('INSERT INTO exam_prep_questions (' + cglColumns.join(', ') + ') VALUES ?', [bank]);
      }
      if (mock) await connection.query('INSERT INTO exam_prep_tests SET ?', mock);
    }
    const [cglPaper] = await connection.query('INSERT IGNORE INTO exam_content_imports (import_key) VALUES (?)', [cglPaperImportKey]);
    if (cglPaper.affectedRows) {
      const [bank] = await connection.query(
        'SELECT id, exam_id, question_text, topic FROM exam_prep_questions WHERE exam_id = ? OR id LIKE ? FOR UPDATE',
        ['ssc_cgl', 'cgl-pyq-%']);
      const [settings] = await connection.query('SELECT * FROM exam_pyq_settings WHERE exam_id = ? FOR UPDATE', ['ssc_cgl']);
      const rows = missingCglPaperRows(bank, settings);
      if (rows.length) await connection.query(insertSeed, [rows]);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}

async function initializeStorage() {
  const mode = (process.env.DB_MODE || 'auto').trim().toLowerCase();
  if (!['auto', 'mysql', 'json'].includes(mode)) throw new Error('DB_MODE must be auto, mysql, or json.');
  if (mode === 'json') return startJson();

  const options = {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    port: Number(process.env.DB_PORT) || 3306,
    connectTimeout: 3000
  };
  const ca = process.env.DB_SSL_CA?.trim();
  if (process.env.DB_SSL === 'true' || ca) {
    options.ssl = { rejectUnauthorized: true, verifyIdentity: true };
    if (ca) options.ssl.ca = ca.replace(/\\n/g, '\n');
  }
  const database = process.env.DB_NAME || 'edumind_db';
  let connection;
  try {
    connection = await connectMySQL(options, database);
  } catch (err) {
    const unavailable = unavailableCodes.has(err.code) ||
      (err.errors?.length && err.errors.every(cause => unavailableCodes.has(cause.code)));
    if (mode !== 'auto' || !unavailable) throw err;
    console.warn('[EduMind DB] MySQL unavailable at startup:', err.code || err.message);
    return startJson();
  }

  try {
    const schema = fs.readFileSync(new URL('../../schema.sql', import.meta.url), 'utf8');
    for (const statement of schema.replace(/^--.*$/gm, '').split(';')) {
      if (statement.trim()) await connection.query(statement);
    }
    await migrateQuestionColumns(connection);
    const [mobileColumn] = await connection.query("SHOW COLUMNS FROM users LIKE 'mobile_number'");
    if (!mobileColumn.length) {
      try {
        await connection.query('ALTER TABLE users ADD COLUMN mobile_number VARCHAR(16) DEFAULT NULL');
      } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }
    const [visibilityColumn] = await connection.query("SHOW COLUMNS FROM custom_exam_dashboards LIKE 'initial_visibility'");
    if (!visibilityColumn.length) {
      try {
        await connection.query("ALTER TABLE custom_exam_dashboards ADD COLUMN initial_visibility VARCHAR(16) NOT NULL DEFAULT 'visible'");
      } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }
    const [reportExamColumn] = await connection.query("SHOW COLUMNS FROM question_reports LIKE 'exam_id'");
    if (!reportExamColumn.length) {
      try {
        await connection.query('ALTER TABLE question_reports ADD COLUMN exam_id VARCHAR(50) DEFAULT NULL');
      } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }
    const [libraryExamColumn] = await connection.query("SHOW COLUMNS FROM exam_prep_library LIKE 'exam_id'");
    if (!libraryExamColumn.length) {
      try {
        await connection.query("ALTER TABLE exam_prep_library ADD COLUMN exam_id VARCHAR(50) NOT NULL DEFAULT 'gate_cs'");
      } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }
    // NULL distinguishes older sessions without these measurements from zero.
    const [practiceColumns] = await connection.query('SHOW COLUMNS FROM practice_activity');
    for (const column of ['correct', 'skipped', 'question_seconds']) {
      if (practiceColumns.some(field => field.Field === column)) continue;
      try {
        await connection.query(`ALTER TABLE practice_activity ADD COLUMN ${column} INT UNSIGNED DEFAULT NULL`);
      } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }
    const [practiceExamColumn] = await connection.query("SHOW COLUMNS FROM practice_activity LIKE 'exam_id'");
    if (!practiceExamColumn.length) {
      try {
        await connection.query('ALTER TABLE practice_activity ADD COLUMN exam_id VARCHAR(50) DEFAULT NULL');
      } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }
    const [practiceQuestionColumn] = await connection.query("SHOW COLUMNS FROM practice_activity LIKE 'question_ids_json'");
    if (!practiceQuestionColumn.length) {
      try {
        await connection.query('ALTER TABLE practice_activity ADD COLUMN question_ids_json JSON DEFAULT NULL');
      } catch (error) {
        if (error.code !== 'ER_DUP_FIELDNAME') throw error;
      }
    }
    await initializeSscDashboard(connection);
    await connection.query(
      'INSERT INTO workspaces (id, name, description, color, icon) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id',
      ['ws_default', 'General Study Workspace', 'Default study space for documents, notes, and assessments', 'indigo', 'book']
    );
  } finally {
    await connection.end();
  }
  pool = mysql.createPool({ ...options, database, waitForConnections: true, connectionLimit: 10 });
  storageMode = 'mysql';
  console.log('[EduMind DB] Using MySQL database ' + database + '.');
}

export function initDB() {
  initialization ??= initializeStorage().then(async () => {
    const customExams = await query('SELECT * FROM custom_exam_dashboards');
    customExams.forEach(registerCustomExam);
    const visibility = await query('SELECT * FROM exam_dashboard_visibility');
    visibility.forEach(({ exam_id, status }) => setDashboardVisibility(exam_id, status));
  });
  return initialization;
}

export function getStorageMode() {
  return storageMode;
}

export async function getQuestionSubjectCodes(subjectIds) {
  const codes = new Map(Object.entries(subjectCodes));
  const customIds = [...new Set(subjectIds)].filter(id => id && !codes.has(id)).sort();
  if (!customIds.length) return codes;

  const store = storageMode === 'json' ? readExamPrepStore() : null;
  const load = () => query('SELECT subject_id, code FROM exam_prep_subject_codes');
  const addCodes = rows => rows.forEach(row => codes.set(row.subject_id, String(row.code).padStart(2, '0')));
  addCodes(store ? store.exam_prep_subject_codes : await load());
  let changed = false;
  for (const subjectId of customIds) {
    while (!codes.has(subjectId)) {
      const assigned = new Set(codes.values());
      let code = 15;
      while (code <= 99 && assigned.has(String(code))) code++;
      if (code > 99) throw new Error('All two-digit subject codes are already assigned.');
      if (store) {
        store.exam_prep_subject_codes.push({ subject_id: subjectId, code });
        codes.set(subjectId, String(code));
        changed = true;
      } else {
        const result = await query('INSERT IGNORE INTO exam_prep_subject_codes (subject_id, code) VALUES (?, ?)', [subjectId, code]);
        if (result.affectedRows) codes.set(subjectId, String(code));
        else addCodes(await load());
      }
    }
  }
  if (changed) writeExamPrepStore(store);
  return codes;
}

export async function withTransaction(work) {
  if (storageMode !== 'mysql') throw new Error('Transactions require MySQL.');
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(async (sql, params) => {
      const [rows] = await connection.query(sql, params);
      return rows;
    });
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function query(sql, params = []) {
  if (storageMode === 'mysql') {
    const [results] = await pool.query(sql, params);
    return results;
  }
  if (storageMode !== 'json') throw new Error('Database has not been initialized.');
  const lowerSql = sql.trim().toLowerCase();
  if (lowerSql === 'select * from exam_pyq_settings where exam_id = ?') {
    return (readExamPrepStore().exam_pyq_settings || []).filter(row => row.exam_id === params[0]);
  }
  if (lowerSql === 'select * from exam_prep_topics where exam_id = ?') {
    return readExamPrepStore().exam_prep_topics.filter(topic => topic.exam_id === params[0]);
  }
  if (lowerSql.startsWith('insert ignore into exam_prep_topics ')) {
    const [exam_id, subject_id, topic_key, name] = params;
    const store = readExamPrepStore();
    if (store.exam_prep_topics.some(topic => topic.exam_id === exam_id && topic.subject_id === subject_id && topic.topic_key === topic_key)) {
      return { affectedRows: 0 };
    }
    store.exam_prep_topics.push({ exam_id, subject_id, topic_key, name });
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }
  // =========================================================================
  // 1. USERS & CANDIDATE AUTHENTICATION (Shared Universal Identity)
  // =========================================================================
  if (lowerSql === 'select id, name from users') {
    return readLandingStore().users.map(({ id, name }) => ({ id, name }));
  }

  if (lowerSql.startsWith('select * from users')) {
    const landingStore = readLandingStore();
    let list = [...(landingStore.users || [])];
    if (lowerSql.includes('where email =')) {
      const email = (params[0] || '').trim().toLowerCase();
      const found = list.find(u => u.email.toLowerCase() === email);
      return found ? [found] : [];
    }
    if (lowerSql.includes('where id =')) {
      const id = params[0];
      const found = list.find(u => u.id === id);
      return found ? [found] : [];
    }
    return list;
  }
  if (lowerSql.startsWith('insert into users')) {
    const [id, name, email, password_hash, candidate_id, target_exam, auth_provider, mobile_number = null] = params;
    const userRecord = {
      id,
      name,
      email: (email || '').trim().toLowerCase(),
      password_hash: password_hash || null,
      candidate_id: candidate_id || null,
      mobile_number,
      target_exam: target_exam || 'GATE CS / IT',
      auth_provider: auth_provider || 'local',
      role: 'student',
      otp_code: null,
      otp_expires_at: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    // Save into Landing DB and sync to Exam Prep DB
    const landingStore = readLandingStore();
    if (!landingStore.users) landingStore.users = [];
    if (landingStore.users.some(user => user.email.toLowerCase() === userRecord.email)) {
      const err = new Error('An account already exists for this email.');
      err.code = 'ER_DUP_ENTRY';
      throw err;
    }
    landingStore.users.push(userRecord);
    writeLandingStore(landingStore);

    const examPrepStore = readExamPrepStore();
    if (!examPrepStore.users) examPrepStore.users = [];
    examPrepStore.users.push(userRecord);
    writeExamPrepStore(examPrepStore);

    return { affectedRows: 1, insertId: id };
  }
  if (lowerSql.startsWith('update users set name = ?, candidate_id = ?, target_exam = ?, email = ?')) {
    const [name, candidate_id, target_exam, email] = params;
    const id = params.at(-1);
    const landing = readLandingStore();
    const user = landing.users.find(row => row.id === id);
    if (!user) return { affectedRows: 0 };
    if (landing.users.some(row => row.id !== id && row.email.toLowerCase() === email)) {
      const error = new Error('Duplicate email');
      error.code = 'ER_DUP_ENTRY';
      throw error;
    }
    const fields = { name, candidate_id, target_exam, email, updated_at: new Date().toISOString() };
    if (params.length === 6) fields.mobile_number = params[4] ?? user.mobile_number;
    Object.assign(user, fields);
    writeLandingStore(landing);
    const prep = readExamPrepStore();
    const copy = prep.users.find(row => row.id === id);
    if (copy) {
      Object.assign(copy, fields);
      writeExamPrepStore(prep);
    }
    return { affectedRows: 1 };
  }
  if (lowerSql.startsWith('delete from users where id =')) {
    const id = params[0];
    const landingStore = readLandingStore();
    landingStore.users = (landingStore.users || []).filter(u => u.id !== id);
    if (landingStore.exam_attempts) {
      landingStore.exam_attempts = landingStore.exam_attempts.filter(a => a.user_id !== id);
    }
    writeLandingStore(landingStore);

    const examPrepStore = readExamPrepStore();
    examPrepStore.users = (examPrepStore.users || []).filter(u => u.id !== id);
    if (examPrepStore.exam_attempts) {
      examPrepStore.exam_attempts = examPrepStore.exam_attempts.filter(a => a.user_id !== id);
    }
    writeExamPrepStore(examPrepStore);

    return { affectedRows: 1 };
  }
  if (lowerSql.startsWith('update users set auth_provider = ?, password_hash = null where id = ? and auth_provider = ?')) {
    const [provider, id, previousProvider] = params;
    const landing = readLandingStore();
    const user = landing.users.find(row => row.id === id && row.auth_provider === previousProvider);
    if (!user) return { affectedRows: 0 };
    Object.assign(user, { auth_provider: provider, password_hash: null });
    writeLandingStore(landing);
    const prep = readExamPrepStore();
    const prepUser = prep.users.find(row => row.id === id);
    if (prepUser) {
      Object.assign(prepUser, { auth_provider: provider, password_hash: null });
      writeExamPrepStore(prep);
    }
    return { affectedRows: 1 };
  }

  if (lowerSql.includes('update users set otp_code = ?, otp_expires_at = ? where email = ?')) {
    const [otp_code, otp_expires_at, email] = params;
    const cleanEmail = (email || '').trim().toLowerCase();
    const landingStore = readLandingStore();
    const user = (landingStore.users || []).find(u => u.email.toLowerCase() === cleanEmail);
    if (user) {
      user.otp_code = otp_code;
      user.otp_expires_at = otp_expires_at;
      user.updated_at = new Date().toISOString();
      writeLandingStore(landingStore);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }
  if (lowerSql.includes('update users set password_hash = ?, otp_code = null, otp_expires_at = null where id = ?')) {
    const [password_hash, id, email] = params;
    const landingStore = readLandingStore();
    const user = landingStore.users.find(u => u.id === id);
    if (user && (!lowerSql.includes('and email = ?') || user.email.toLowerCase() === email)) {
      user.password_hash = password_hash;
      user.otp_code = null;
      user.otp_expires_at = null;
      user.updated_at = new Date().toISOString();
      writeLandingStore(landingStore);

      const examPrepStore = readExamPrepStore();
      const epUser = examPrepStore.users.find(u => u.id === id);
      if (epUser) {
        epUser.password_hash = password_hash;
        epUser.otp_code = null;
        epUser.otp_expires_at = null;
        epUser.updated_at = new Date().toISOString();
        writeExamPrepStore(examPrepStore);
      }
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }

  // =========================================================================
  // 2. LANDING PAGE & STUDIO WORKSPACES (Dedicated to landing_studio_db.json)
  // =========================================================================
  if (lowerSql.startsWith('select * from workspaces')) {
    const store = readLandingStore();
    let list = store.workspaces || [];
    if (lowerSql.includes('where id =')) return list.filter(w => w.id === params[0]);
    if (lowerSql.includes('user_id =') || lowerSql.includes('user_id is null')) {
      const p = params[0];
      if (p) {
        list = list.filter(w => !w.user_id || w.user_id === p);
      } else {
        list = list.filter(w => !w.user_id);
      }
    }
    return list;
  }
  if (lowerSql.startsWith('insert into workspaces')) {
    const store = readLandingStore();
    let ws;
    if (params.length >= 6) {
      const [id, name, description, color, icon, user_id] = params;
      ws = {
        id,
        user_id: user_id || null,
        name,
        description: description || '',
        color: color || 'indigo',
        icon: icon || 'book',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
    } else {
      const [id, name, description, color, icon] = params;
      ws = {
        id,
        user_id: null,
        name,
        description: description || '',
        color: color || 'indigo',
        icon: icon || 'book',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
    }
    if (!store.workspaces) store.workspaces = [];
    store.workspaces.push(ws);
    writeLandingStore(store);
    return { affectedRows: 1, insertId: ws.id };
  }
  if (lowerSql.startsWith('update workspaces set name = ? where id = ?')) {
    const store = readLandingStore();
    const [name, id] = params;
    const found = (store.workspaces || []).find(w => w.id === id);
    if (found) {
      found.name = name;
      found.updated_at = new Date().toISOString();
      writeLandingStore(store);
      return { affectedRows: 1 };
    }
    return { affectedRows: 0 };
  }
  if (lowerSql.startsWith('delete from workspaces where id =')) {
    const store = readLandingStore();
    const id = params[0];
    store.workspaces = (store.workspaces || []).filter(w => w.id !== id);
    store.sources = (store.sources || []).filter(s => s.workspace_id !== id);
    store.quizzes = (store.quizzes || []).filter(q => q.workspace_id !== id);
    store.exam_attempts = (store.exam_attempts || []).filter(a => a.workspace_id !== id);
    store.chat_messages = (store.chat_messages || []).filter(c => c.workspace_id !== id);
    writeLandingStore(store);
    return { affectedRows: 1 };
  }

  // =========================================================================
  // 3. LANDING PAGE & STUDIO SOURCES (Dedicated to landing_studio_db.json)
  // =========================================================================
  if (lowerSql.startsWith('select * from sources')) {
    const store = readLandingStore();
    let list = store.sources || [];
    if (lowerSql.includes('workspace_id =')) {
      const wsId = params[0];
      list = list.filter(s => s.workspace_id === wsId);
      if (lowerSql.includes('user_id =')) {
        const userId = params[1];
        if (userId) {
          list = list.filter(s => s.user_id === userId);
        } else {
          list = list.filter(s => !s.user_id);
        }
      } else if (lowerSql.includes('user_id is null')) {
        list = list.filter(s => !s.user_id);
      }
    } else if (lowerSql.includes('id =')) {
      const id = params[0];
      const found = list.find(s => s.id === id);
      return found ? [found] : [];
    }
    return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (lowerSql.startsWith('insert into sources')) {
    const store = readLandingStore();
    const rows = lowerSql.endsWith('values ?') ? params[0] : [params];
    const records = rows.map(row => {
      const [id, workspace_id, user_id, original_name, filename, file_path, file_size, mime_type, file_type, is_note, note_content] =
        row.length === 10 ? [row[0], row[1], null, ...row.slice(2)] : row;
      return {
        id,
        workspace_id: workspace_id || 'ws_default',
        user_id: user_id || null,
        original_name,
        filename,
        file_path,
        file_size: Number(file_size) || 0,
        mime_type,
        file_type,
        is_note: Boolean(is_note),
        note_content: note_content ?? null,
        gemini_file_uri: null,
        created_at: new Date().toISOString()
      };
    });
    if (!store.sources) store.sources = [];
    store.sources.unshift(...records);
    writeLandingStore(store);
    return { affectedRows: records.length, insertId: records[0].id };
  }
  if (lowerSql.startsWith('delete from sources where id =')) {
    const store = readLandingStore();
    const id = params[0];
    const prevLen = (store.sources || []).length;
    store.sources = (store.sources || []).filter(s => s.id !== id);
    writeLandingStore(store);
    return { affectedRows: prevLen - store.sources.length };
  }

  // =========================================================================
  // 4. LANDING PAGE & STUDIO QUIZZES (Dedicated to landing_studio_db.json)
  // =========================================================================
  if (lowerSql.startsWith('insert into quizzes')) {
    const store = readLandingStore();
    let qRecord;
    if (params.length >= 8) {
      const [id, workspace_id, user_id, title, difficulty, total_questions, questions_json, source_files_json] = params;
      qRecord = {
        id,
        workspace_id: workspace_id || 'ws_default',
        user_id: user_id || null,
        title,
        difficulty,
        total_questions: Number(total_questions),
        questions_json,
        source_files_json,
        created_at: new Date().toISOString()
      };
    } else {
      const [id, workspace_id, title, difficulty, total_questions, questions_json, source_files_json] = params;
      qRecord = {
        id,
        workspace_id: workspace_id || 'ws_default',
        user_id: null,
        title,
        difficulty,
        total_questions: Number(total_questions),
        questions_json,
        source_files_json,
        created_at: new Date().toISOString()
      };
    }
    if (!store.quizzes) store.quizzes = [];
    store.quizzes.unshift(qRecord);
    writeLandingStore(store);
    return { affectedRows: 1, insertId: qRecord.id };
  }

  // =========================================================================
  // 5. EXAM ATTEMPTS (Strict Separation: Studio DB vs Exam Prep DB)
  // =========================================================================
  if (lowerSql.startsWith('select * from exam_attempts where id =')) {
    const id = params[0];
    // Check Landing DB first, then Exam Prep DB
    const landingStore = readLandingStore();
    const foundLanding = (landingStore.exam_attempts || []).find(a => a.id === id);
    if (foundLanding) return [foundLanding];

    const examPrepStore = readExamPrepStore();
    const foundPrep = (examPrepStore.exam_attempts || []).find(a => a.id === id);
    return foundPrep ? [foundPrep] : [];
  }

  if (lowerSql.startsWith('select * from exam_attempts')) {
    const landing = readLandingStore();
    const prep = readExamPrepStore();
    let attempts = [...landing.exam_attempts, ...prep.exam_attempts];
    if (lowerSql.includes('where user_id = ?')) {
      attempts = attempts.filter(attempt => attempt.user_id === params[0]);
    }
    // A previous version could copy an attempt into both stores.
    const uniqueAttempts = new Map(attempts.map(attempt => [attempt.id, attempt]));
    return [...uniqueAttempts.values()].sort((a, b) => new Date(b.submitted_at) - new Date(a.submitted_at));
  }

  if (lowerSql.startsWith('insert into exam_attempts')) {
    let attempt;
    let isPrep = false;

    if (params.length >= 19) {
      const [
        id, workspace_id, user_id, candidate_id, user_email, user_name,
        quiz_id, quiz_title, difficulty,
        total_questions, attempted_count, correct_count, incorrect_count,
        accuracy_percentage, overall_percentage, time_taken_seconds,
        quiz_json, user_answers_json, question_times_json, category
      ] = params;

      isPrep = category === 'examprep' || workspace_id === 'ws_gate_prep';

      attempt = {
        id,
        workspace_id: workspace_id || (isPrep ? 'ws_gate_prep' : 'ws_default'),
        category: isPrep ? 'examprep' : 'studio',
        user_id: user_id || null,
        candidate_id: candidate_id || null,
        user_email: user_email || null,
        user_name: user_name || null,
        quiz_id,
        quiz_title,
        difficulty,
        total_questions: Number(total_questions),
        attempted_count: Number(attempted_count),
        correct_count: Number(correct_count),
        incorrect_count: Number(incorrect_count),
        accuracy_percentage: Number(accuracy_percentage),
        overall_percentage: Number(overall_percentage),
        time_taken_seconds: Number(time_taken_seconds),
        quiz_json,
        user_answers_json,
        question_times_json,
        submitted_at: new Date().toISOString()
      };
    } else {
      const [
        id, workspace_id, quiz_id, quiz_title, difficulty,
        total_questions, attempted_count, correct_count, incorrect_count,
        accuracy_percentage, overall_percentage, time_taken_seconds,
        quiz_json, user_answers_json, question_times_json
      ] = params;

      isPrep = workspace_id === 'ws_gate_prep';

      attempt = {
        id,
        workspace_id: workspace_id || 'ws_default',
        category: isPrep ? 'examprep' : 'studio',
        user_id: null,
        candidate_id: null,
        user_email: null,
        user_name: null,
        quiz_id,
        quiz_title,
        difficulty,
        total_questions: Number(total_questions),
        attempted_count: Number(attempted_count),
        correct_count: Number(correct_count),
        incorrect_count: Number(incorrect_count),
        accuracy_percentage: Number(accuracy_percentage),
        overall_percentage: Number(overall_percentage),
        time_taken_seconds: Number(time_taken_seconds),
        quiz_json,
        user_answers_json,
        question_times_json,
        submitted_at: new Date().toISOString()
      };
    }

    // Mirror the single MySQL primary key across both JSON stores. The caller
    // then uses the original answers and timestamp for an idempotent retry.
    const landing = readLandingStore();
    const prep = readExamPrepStore();
    if ([landing, prep].some(store => store.exam_attempts?.some(existing => existing.id === attempt.id))) {
      throw Object.assign(new Error('Attempt already saved.'), { code: 'ER_DUP_ENTRY' });
    }
    const store = isPrep ? prep : landing;
    (store.exam_attempts ??= []).unshift(attempt);
    if (isPrep) writeExamPrepStore(store);
    else writeLandingStore(store);

    return { affectedRows: 1, insertId: attempt.id };
  }

  if (lowerSql.startsWith('delete from exam_attempts where id =')) {
    const id = params[0];
    const landingStore = readLandingStore();
    const examPrepStore = readExamPrepStore();

    landingStore.exam_attempts = (landingStore.exam_attempts || []).filter(a => a.id !== id);
    writeLandingStore(landingStore);

    examPrepStore.exam_attempts = (examPrepStore.exam_attempts || []).filter(a => a.id !== id);
    writeExamPrepStore(examPrepStore);

    return { affectedRows: 1 };
  }

  // =========================================================================
  // 6. CHAT MESSAGES (Separated: Landing Studio vs Exam Prep AI Tutor)
  // =========================================================================
  if (lowerSql.startsWith('select * from chat_messages where workspace_id =')) {
    const wsId = params[0];
    const isPrepChat = supportedExam(examPrepWorkspace(wsId));
    const store = isPrepChat ? readExamPrepStore() : readLandingStore();

    let list = (store.chat_messages || []).filter(c => c.workspace_id === wsId);
    if (lowerSql.includes('user_id =')) {
      const userId = params[1];
      if (userId) {
        list = list.filter(c => c.user_id === userId);
      } else {
        list = list.filter(c => !c.user_id);
      }
    } else if (lowerSql.includes('user_id is null')) {
      list = list.filter(c => !c.user_id);
    }
    return list.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  }

  if (lowerSql.startsWith('insert into chat_messages')) {
    let msg;
    if (params.length >= 5) {
      const [id, workspace_id, user_id, sender, message] = params;
      msg = {
        id,
        workspace_id: workspace_id || 'ws_default',
        user_id: user_id || null,
        sender,
        message,
        created_at: new Date().toISOString()
      };
    } else {
      const [id, workspace_id, sender, message] = params;
      msg = {
        id,
        workspace_id: workspace_id || 'ws_default',
        user_id: null,
        sender,
        message,
        created_at: new Date().toISOString()
      };
    }

    const isPrepChat = supportedExam(examPrepWorkspace(msg.workspace_id));
    const store = isPrepChat ? readExamPrepStore() : readLandingStore();
    if (!store.chat_messages) store.chat_messages = [];
    store.chat_messages.push(msg);

    if (isPrepChat) {
      writeExamPrepStore(store);
    } else {
      writeLandingStore(store);
    }

    return { affectedRows: 1, insertId: msg.id };
  }

  if (lowerSql.startsWith('delete from chat_messages where workspace_id =')) {
    const wsId = params[0];
    const isPrepChat = supportedExam(examPrepWorkspace(wsId));
    const store = isPrepChat ? readExamPrepStore() : readLandingStore();

    if (lowerSql.includes('user_id =')) {
      const userId = params[1];
      store.chat_messages = (store.chat_messages || []).filter(c => !(c.workspace_id === wsId && c.user_id === userId));
    } else if (lowerSql.includes('user_id is null')) {
      store.chat_messages = (store.chat_messages || []).filter(c => !(c.workspace_id === wsId && !c.user_id));
    } else {
      store.chat_messages = (store.chat_messages || []).filter(c => c.workspace_id !== wsId);
    }

    if (isPrepChat) {
      writeExamPrepStore(store);
    } else {
      writeLandingStore(store);
    }

    return { affectedRows: 1 };
  }

  // =========================================================================
  // 7. EXAM PREP QUESTION BANK (Dedicated to exam_prep_db.json)
  // =========================================================================
  if (lowerSql === 'select id from exam_prep_questions where exam_id = ? and id in (?)') {
    const ids = new Set(params[1]);
    return readExamPrepStore().exam_prep_questions.filter(q => q.exam_id === params[0] && ids.has(q.id)).map(({ id }) => ({ id }));
  }
  if (lowerSql.startsWith('select * from exam_prep_questions')) {
    const store = readExamPrepStore();
    let list = [...(store.exam_prep_questions || [])];
    if (lowerSql.includes('where id =')) {
      const qId = params[0];
      return list.filter(q => q.id === qId);
    }
    if (lowerSql.includes('where subject_id =')) {
      const subId = params[0];
      list = list.filter(q => q.subject_id === subId);
    } else if (lowerSql.includes('where exam_id =')) {
      const examId = params[0];
      list = list.filter(q => q.exam_id === examId);
      if (lowerSql.includes('and id in (?)')) {
        const selected = new Set(params[1]);
        list = list.filter(q => selected.has(q.id));
      }
    }
    if (lowerSql.includes('and difficulty =')) {
      const diff = params[1] || params[0];
      list = list.filter(q => q.difficulty === diff);
    }
    return list;
  }

  if (lowerSql.startsWith('insert into exam_prep_questions')) {
    const store = readExamPrepStore();
    const [rows] = params;
    const created_at = new Date().toISOString();
    for (const [id, exam_id, subject_id, subject_name, topic, difficulty,
      question_type, marks, negative_marks, question_text, option_a, option_b, option_c, option_d,
      correct_answer, explanation, image_name] of rows) {
      store.exam_prep_questions.push({
        id, exam_id, subject_id, subject_name, topic, difficulty,
        question_type, marks, negative_marks, question_text, option_a, option_b, option_c, option_d,
        correct_answer, explanation, image_name, created_at
      });
    }
    writeExamPrepStore(store);
    return { affectedRows: rows.length };
  }

  const scopedQuestionDelete = lowerSql.startsWith('delete from exam_prep_questions where exam_id = ? and id in (');
  if (scopedQuestionDelete || lowerSql.startsWith('delete from exam_prep_questions where id =')) {
    const store = readExamPrepStore();
    const ids = new Set(scopedQuestionDelete ? params.slice(1) : params);
    const retained = store.exam_prep_questions.filter(question => !ids.has(question.id) ||
      (scopedQuestionDelete && question.exam_id !== params[0]));
    const affectedRows = store.exam_prep_questions.length - retained.length;
    if (affectedRows) {
      store.exam_prep_questions = retained;
      writeExamPrepStore(store);
    }
    return { affectedRows };
  }

  if (lowerSql.startsWith('update exam_prep_questions set')) {
    const store = readExamPrepStore();
    const question = store.exam_prep_questions.find(item => item.id === params.at(-1));
    if (!question) return { affectedRows: 0 };

    if (lowerSql.startsWith('update exam_prep_questions set is_important = ?')) {
      if (question.exam_id !== params[1]) return { affectedRows: 0 };
      question.is_important = params[0];
    } else if (lowerSql.startsWith('update exam_prep_questions set explanation = ?')) {
      question.explanation = params[0];
    } else {
      const [subject_id, subject_name, topic, difficulty, question_type, marks, negative_marks,
        question_text, option_a, option_b, option_c, option_d, correct_answer, explanation, image_name] = params;
      Object.assign(question, {
        subject_id, subject_name, topic, difficulty, question_type, marks, negative_marks,
        question_text, option_a, option_b, option_c, option_d, correct_answer, explanation, image_name
      });
    }
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('select * from exam_question_bookmarks where user_id =')) {
    return readExamPrepStore().exam_question_bookmarks.filter(row => row.user_id === params[0] && row.exam_id === params[1]);
  }

  if (lowerSql.startsWith('insert into exam_question_bookmarks ') || lowerSql.startsWith('insert ignore into exam_question_bookmarks ')) {
    const store = readExamPrepStore();
    const rows = store.exam_question_bookmarks;
    const [user, exam] = params[0][0];
    const existing = new Map(rows.filter(row => row.user_id === user && row.exam_id === exam).map(row => [row.question_id, row]));
    for (const [user_id, exam_id, question_id, bookmarked] of params[0]) {
      const row = existing.get(question_id);
      if (!row) rows.push({ user_id, exam_id, question_id, bookmarked });
      else if (!lowerSql.startsWith('insert ignore')) row.bookmarked = bookmarked;
    }
    writeExamPrepStore(store);
    return { affectedRows: params[0].length };
  }

  if (lowerSql.startsWith('select * from exam_question_progress where user_id =')) {
    return readExamPrepStore().exam_question_progress.filter(row => row.user_id === params[0] && row.exam_id === params[1]);
  }

  if (lowerSql.startsWith('select sum(coins) as coins from exam_question_progress where user_id =')) {
    const coins = readExamPrepStore().exam_question_progress.reduce((total, row) =>
      row.user_id === params[0] && row.exam_id === params[1] ? total + Number(row.coins) : total, 0);
    return [{ coins }];
  }

  if (lowerSql.startsWith('select user_id, sum(coins) as coins from exam_question_progress')) {
    const totals = new Map();
    for (const row of readExamPrepStore().exam_question_progress) {
      if (row.exam_id !== params[0]) continue;
      totals.set(row.user_id, (totals.get(row.user_id) || 0) + Number(row.coins));
    }
    return [...totals].map(([user_id, coins]) => ({ user_id, coins }));
  }

  if (lowerSql.startsWith('insert into exam_question_progress')) {
    const store = readExamPrepStore();
    const index = new Map(store.exam_question_progress.map(row =>
      [JSON.stringify([row.user_id, row.exam_id, row.question_id]), row]));
    for (const [user_id, exam_id, question_id, correct, coins, answeredAt, rewarded_on] of params[0]) {
      const answered_at = answeredAt.toISOString();
      const key = JSON.stringify([user_id, exam_id, question_id]);
      const existing = index.get(key);
      if (!existing) {
        const row = { user_id, exam_id, question_id, correct, coins, answered_at, rewarded_on };
        store.exam_question_progress.push(row);
        index.set(key, row);
      } else {
        if (rewarded_on > existing.rewarded_on) {
          existing.coins += coins;
          existing.rewarded_on = rewarded_on;
        }
        if (answered_at > existing.answered_at) Object.assign(existing, { correct, answered_at });
      }
    }
    writeExamPrepStore(store);
    return { affectedRows: params[0].length };
  }

  if (lowerSql.startsWith('select * from practice_activity where user_id =')) {
    return readExamPrepStore().practice_activity.filter(row => row.user_id === params[0])
      .sort((a, b) => b.completed_at.localeCompare(a.completed_at));
  }

  if (lowerSql.startsWith('insert into practice_activity')) {
    const store = readExamPrepStore();
    const [user_id, id, attempted, correct, exam_id, completed_at, question_ids_json, skipped, question_seconds] = params;
    if (store.practice_activity.some(row => row.user_id === user_id && row.id === id)) {
      throw Object.assign(new Error('Practice activity already exists.'), { code: 'ER_DUP_ENTRY' });
    }
    store.practice_activity.unshift({ user_id, id, attempted, correct, exam_id, completed_at: completed_at.toISOString(), question_ids_json, skipped, question_seconds });
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('update practice_activity set correct')) {
    const store = readExamPrepStore();
    const [correct, examId, questionIds, skipped, questionSeconds, userId, id, attempted] = params;
    const activity = store.practice_activity.find(row =>
      row.user_id === userId && row.id === id && row.attempted === attempted &&
      (row.exam_id == null || examId == null || row.exam_id === examId) &&
      (row.skipped == null || skipped == null || row.skipped === skipped));
    if (!activity) return { affectedRows: 0 };
    activity.correct ??= correct;
    activity.exam_id ??= examId;
    activity.question_ids_json ??= questionIds;
    activity.skipped ??= skipped;
    activity.question_seconds ??= questionSeconds;
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('insert into question_reports')) {
    const store = readExamPrepStore();
    const [id, question_id, reason, details, subject_id, subject_name, topic, question_text, image_name, active_key, exam_id] = params;
    if (store.question_reports.some(report => report.active_key === active_key)) {
      throw Object.assign(new Error('An open report already exists.'), { code: 'ER_DUP_ENTRY' });
    }
    store.question_reports.unshift({
      id, question_id, reason, details, subject_id, subject_name, topic, question_text, image_name, active_key, exam_id,
      created_at: new Date().toISOString(), resolved_at: null
    });
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('select * from question_reports')) {
    return readExamPrepStore().question_reports.sort((a, b) =>
      b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  }

  if (lowerSql.startsWith('update question_reports set resolved_at')) {
    const store = readExamPrepStore();
    const report = store.question_reports.find(item => item.id === params[0]);
    if (!report) return { affectedRows: 0 };
    if (report.resolved_at) return { affectedRows: 1 };
    report.resolved_at = new Date().toISOString();
    report.active_key = null;
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('insert into candidate_messages')) {
    const [id, exam_id, email, category, message] = params;
    const store = readExamPrepStore();
    store.candidate_messages.unshift({ id, exam_id, email, category, message, created_at: new Date().toISOString(), resolved_at: null });
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('select * from candidate_messages')) {
    return readExamPrepStore().candidate_messages.filter(message => message.exam_id === params[0])
      .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  }

  if (lowerSql.startsWith('update candidate_messages set resolved_at')) {
    const store = readExamPrepStore();
    const message = store.candidate_messages.find(item => item.id === params[0] && item.exam_id === params[1]);
    if (!message) return { affectedRows: 0 };
    message.resolved_at = lowerSql.includes('set resolved_at = null') ? null : message.resolved_at || new Date().toISOString();
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  // =========================================================================
  // 8. EXAM PREP TESTS (Dedicated to exam_prep_db.json)
  // =========================================================================
  if (lowerSql.startsWith('select json_extract(questions_json,')) {
    const [examId, ownerId] = params;
    return readExamPrepStore().exam_prep_tests.flatMap(test => {
      if (test.exam_id !== examId) return [];
      const payload = typeof test.questions_json === 'string' ? JSON.parse(test.questions_json) : test.questions_json;
      if (payload?.ownerId !== ownerId) return [];
      return [{ question_ids: payload.questions.map(q => q.dbQuestionId).filter(Boolean) }];
    });
  }
  if (lowerSql.startsWith('select * from exam_prep_tests')) {
    const store = readExamPrepStore();
    let list = [...(store.exam_prep_tests || [])];
    if (lowerSql.includes('where id =')) {
      const tId = params[0];
      return list.filter(t => t.id === tId);
    }
    if (lowerSql.includes('where exam_id =')) {
      const examId = params[0];
      list = list.filter(t => t.exam_id === examId);
    }
    return list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  if (lowerSql.startsWith('insert into exam_prep_tests')) {
    const store = readExamPrepStore();
    const [id, exam_id, title, subject_ids, difficulty, total_questions, time_limit_minutes, questions_json] = params;
    if (store.exam_prep_tests.some(test => test.id === id)) {
      throw Object.assign(new Error('Exam test already exists.'), { code: 'ER_DUP_ENTRY' });
    }
    const testRecord = {
      id,
      exam_id: exam_id || 'gate_cs',
      title,
      subject_ids,
      difficulty: difficulty || 'Hard',
      total_questions: Number(total_questions),
      time_limit_minutes: Number(time_limit_minutes),
      questions_json,
      created_at: new Date().toISOString()
    };
    if (!store.exam_prep_tests) store.exam_prep_tests = [];
    store.exam_prep_tests.unshift(testRecord);
    writeExamPrepStore(store);
    return { affectedRows: 1, insertId: id };
  }

  if (lowerSql.startsWith('update exam_prep_tests set title =')) {
    const [title, time_limit_minutes, questions_json, id, examId] = params;
    const store = readExamPrepStore();
    const test = store.exam_prep_tests.find(row => row.id === id && row.exam_id === examId);
    if (!test) return { affectedRows: 0 };
    Object.assign(test, { title, time_limit_minutes, questions_json });
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('delete from exam_prep_tests where id =')) {
    const store = readExamPrepStore();
    const id = params[0];
    store.exam_prep_tests = (store.exam_prep_tests || []).filter(t => t.id !== id);
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('select * from exam_dashboard_content')) {
    return readExamPrepStore().exam_dashboard_content.filter(item => item.exam_id === params[0]);
  }

  if (lowerSql.startsWith('select * from custom_exam_dashboards')) {
    return readExamPrepStore().custom_exam_dashboards;
  }

  if (lowerSql.startsWith('select * from exam_dashboard_visibility')) {
    return readExamPrepStore().exam_dashboard_visibility;
  }

  if (lowerSql.startsWith('insert into exam_dashboard_visibility')) {
    const [exam_id, status] = params;
    const store = readExamPrepStore();
    const entry = store.exam_dashboard_visibility.find(row => row.exam_id === exam_id);
    if (entry) entry.status = status;
    else store.exam_dashboard_visibility.push({ exam_id, status });
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('insert into custom_exam_dashboards')) {
    const [exam_id, name, summary, subjects_json, initial_visibility] = params;
    const store = readExamPrepStore();
    if (store.custom_exam_dashboards.some(exam => exam.exam_id === exam_id || exam.name.toLowerCase() === name.toLowerCase())) {
      throw Object.assign(new Error('Exam already exists.'), { code: 'ER_DUP_ENTRY' });
    }
    store.custom_exam_dashboards.push({ exam_id, name, summary, subjects_json, initial_visibility });
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('insert into exam_dashboard_content')) {
    const store = readExamPrepStore();
    const [exam_id, heading, summary, announcement] = params;
    store.exam_dashboard_content = [
      ...store.exam_dashboard_content.filter(item => item.exam_id !== exam_id), { exam_id, heading, summary, announcement }
    ];
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('select * from exam_prep_library')) {
    const { exam_prep_library: resources } = readExamPrepStore();
    return lowerSql.includes('where id =')
      ? resources.filter(resource => resource.id === params[0])
      : resources.filter(resource => !lowerSql.includes('where exam_id =') || (resource.exam_id || 'gate_cs') === params[0])
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }

  if (lowerSql.startsWith('insert into exam_prep_library') || lowerSql.startsWith('update exam_prep_library')) {
    const store = readExamPrepStore();
    const [kind, title, subject, description, content, file_name, id, exam_id] = params;
    const fields = { id, kind, title, subject, description, content, file_name };
    if (lowerSql.startsWith('insert')) {
      store.exam_prep_library.push({ ...fields, exam_id, created_at: new Date().toISOString() });
    } else {
      const resource = store.exam_prep_library.find(item => item.id === id);
      if (!resource) return { affectedRows: 0 };
      Object.assign(resource, fields);
    }
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  if (lowerSql.startsWith('delete from exam_prep_library where id =')) {
    const store = readExamPrepStore();
    const index = store.exam_prep_library.findIndex(resource => resource.id === params[0]);
    if (index < 0) return { affectedRows: 0 };
    store.exam_prep_library.splice(index, 1);
    writeExamPrepStore(store);
    return { affectedRows: 1 };
  }

  throw new Error('Query is not supported by JSON storage: ' + lowerSql.split(/\s+/).slice(0, 4).join(' '));
}

export default {
  initDB,
  getStorageMode,
  getQuestionSubjectCodes,
  query,
  readLandingStore,
  writeLandingStore,
  readExamPrepStore,
  writeExamPrepStore,
  readFallback,
  writeFallback
};
