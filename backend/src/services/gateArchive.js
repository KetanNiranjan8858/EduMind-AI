import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import db, { readExamPrepStore, writeExamPrepStore, withTransaction } from '../config/db.js';
import { questionFields } from '../controllers/adminController.js';
import { readPyq } from '../utils/pyq.js';

import { gateArchive } from '../utils/gateArchiveCatalog.js';
export { gateArchive };

const columns = ['id', 'exam_id', 'subject_id', 'subject_name', 'topic', 'difficulty',
  'question_type', 'marks', 'negative_marks', 'question_text', 'option_a', 'option_b',
  'option_c', 'option_d', 'correct_answer', 'explanation', 'image_name'];

export function readArchivePaper(year, set) {
  if (!gateArchive.some(entry => entry.year === year && entry.set === set)) return null;
  const slug = 'gate-' + year + '-' + set.toLowerCase();
  const root = fileURLToPath(new URL('../../content/' + slug + '/', import.meta.url));
  const { examId, questions } = JSON.parse(fs.readFileSync(path.join(root, 'questions.json'), 'utf8'));
  if (examId !== 'gate_cs' || questions.length !== 65 || questions.reduce((sum, item) => sum + item.marks, 0) !== 100) {
    throw new Error('Incomplete archive paper ' + slug);
  }
  const images = [];
  const rows = questions.map((item, i) => {
    const number = String(i + 1).padStart(2, '0');
    const source = readPyq(item.questionText);
    if (source?.year !== year || source.set !== set || source.number !== i + 1) throw new Error('Invalid numbering in ' + slug);
    const id = slug + '-q' + number;
    let imageUrl = null;
    if (item.imageFile) {
      const ext = year === 2024 ? '.png' : '.webp';
      if (item.imageFile !== 'images/' + id + ext) throw new Error('Unexpected image for ' + id);
      const bytes = fs.readFileSync(path.join(root, item.imageFile));
      if (!bytes.length || bytes.length > 8 * 1024 * 1024 ||
          (year !== 2024 && createHash('sha256').update(bytes).digest('hex') !== item.sha256)) {
        throw new Error('Invalid image for ' + id);
      }
      const name = randomUUID() + ext;
      images.push([name, bytes]);
      imageUrl = '/api/examprep/images/' + name;
    }
    const fields = questionFields({ ...item, imageUrl }, false, examId);
    if (fields.error) throw new Error(id + ' ' + fields.error);
    return [id, examId, ...fields.values];
  });
  return { rows, images };
}

// Even one matching question protects a partial or locally edited paper from an automatic import.
function alreadyPresent(bank, year, set) {
  const slug = 'gate-' + year + '-' + set.toLowerCase() + '-q';
  return bank.some(row => {
    if ((row.exam_id || 'gate_cs') !== 'gate_cs') return false;
    if (String(row.id).startsWith(slug)) return true;
    const source = readPyq(row.question_text, row.topic);
    if (source?.year !== year) return false;
    const label = source.set.toUpperCase().replace(/[\s_-]/g, '').replace(/^(?:CS)?(?:SESSION|SET|SHIFT)?0?([12])$/, 'CS$1');
    return set === 'CS' || label === set || !label || label === 'CS';
  });
}

export async function importArchivePaper(year, set) {
  if (!gateArchive.some(entry => entry.year === year && entry.set === set)) return null;
  const skipped = { year, set, added: 0 };
  const added = { year, set, added: 65 };
  const select = 'SELECT id, exam_id, question_text, topic FROM exam_prep_questions WHERE exam_id = ? FOR UPDATE';
  if (db.getStorageMode() === 'mysql') {
    return withTransaction(async query => {
      const bank = await query(select, ['gate_cs']);
      if (alreadyPresent(bank, year, set)) return skipped;
      const { rows, images } = readArchivePaper(year, set);
      for (let i = 0; i < images.length; i += 6) {
        await query('INSERT INTO exam_prep_question_images (filename, image_bytes) VALUES ?', [images.slice(i, i + 6)]);
      }
      await query('INSERT INTO exam_prep_questions (' + columns.join(', ') + ') VALUES ?', [rows]);
      return added;
    });
  }
  if (db.getStorageMode() !== 'json') throw new Error('Storage unavailable.');
  const store = readExamPrepStore();
  if (alreadyPresent(store.exam_prep_questions, year, set)) return skipped;
  const { rows, images } = readArchivePaper(year, set);
  const root = path.resolve(process.env.UPLOAD_DIR || 'uploads', 'exam-prep');
  fs.mkdirSync(root, { recursive: true });
  const written = [];
  try {
    for (const [name, bytes] of images) {
      const file = path.join(root, name);
      fs.writeFileSync(file, bytes, { flag: 'wx' });
      written.push(file);
    }
    const created_at = new Date().toISOString();
    for (const values of rows) {
      store.exam_prep_questions.push({ ...Object.fromEntries(columns.map((col, i) => [col, values[i]])), created_at });
    }
    writeExamPrepStore(store);
    return added;
  } catch (error) {
    for (const file of written) fs.rmSync(file, { force: true });
    throw error;
  }
}
