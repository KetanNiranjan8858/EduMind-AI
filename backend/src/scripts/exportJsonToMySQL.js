import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [backupDirectory, sqlFile] = process.argv.slice(2);
if (!backupDirectory || !sqlFile || path.extname(sqlFile) !== '.sql') {
  console.error('Usage: node src/scripts/exportJsonToMySQL.js <JSON backup directory> <new .sql file>');
  process.exit(1);
}

const landingTables = ['users', 'workspaces', 'sources', 'quizzes'];
const prepTables = [
  'exam_prep_questions', 'exam_prep_subject_codes', 'exam_prep_topics', 'exam_prep_tests',
  'exam_content_imports', 'exam_pyq_settings',
  'exam_prep_library', 'exam_dashboard_content', 'question_reports', 'practice_activity', 'exam_question_bookmarks'
];
const sharedTables = ['exam_attempts', 'chat_messages'];

function sqlValue(column, value) {
  if (value === null) return 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (/_at$/.test(column)) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error('Invalid timestamp in ' + column);
    value = date.toISOString().slice(0, 19).replace('T', ' ');
  }
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return `CONVERT(X'${Buffer.from(text).toString('hex')}' USING utf8mb4)`;
}

function insert(table, row) {
  const fields = Object.entries(row).filter(([column]) =>
    column !== 'otp_code' && column !== 'otp_expires_at');
  if (!fields.length || fields.some(([column]) => !/^[a-z][a-z0-9_]*$/.test(column))) {
    throw new Error('Invalid columns for ' + table);
  }
  const columns = fields.map(([column]) => '`' + column + '`').join(', ');
  const values = fields.map(([column, value]) => sqlValue(column, value)).join(', ');
  return `INSERT INTO \`${table}\` (${columns}) VALUES (${values});`;
}

try {
  const [landing, prep] = await Promise.all(['landing_studio_db.json', 'exam_prep_db.json'].map(async name =>
    JSON.parse(await readFile(path.join(backupDirectory, name), 'utf8'))));
  const schema = await readFile(new URL('../../schema.sql', import.meta.url), 'utf8');
  const records = {
    ...Object.fromEntries(landingTables.map(table => [table, landing[table] ?? []])),
    ...Object.fromEntries(prepTables.map(table => [table, prep[table] ?? []])),
    ...Object.fromEntries(sharedTables.map(table => [table, [...(landing[table] ?? []), ...(prep[table] ?? [])]]))
  };
  const statements = Object.entries(records).flatMap(([table, rows]) => rows.map(row => insert(table, row)));
  const sql = [schema, "SET SESSION time_zone = '+00:00';", 'START TRANSACTION;', ...statements, 'COMMIT;', ''].join('\n');
  await writeFile(sqlFile, sql, { flag: 'wx', mode: 0o600 });
  console.log(`Exported ${statements.length} records. Keep the SQL file private and import it into a fresh database.`);
  for (const [table, rows] of Object.entries(records)) console.log(`${table}: ${rows.length}`);
} catch (error) {
  console.error('Export failed:', error.code || error.message);
  process.exitCode = 1;
}
