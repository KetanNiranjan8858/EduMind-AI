import { dashboardAvailable, supportedExam } from '../utils/examCatalog.js';
import { cglDiagrams } from '../utils/cglPractice.js';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs/promises';
import multer from 'multer';
import db from '../config/db.js';
import { extractQuestionFromImage } from '../services/geminiService.js';
import { resourceNotFound } from '../utils/ownership.js';
import { renderLibraryPage } from '../services/libraryReader.js';

const imageNamePattern = /^[0-9a-f-]{36}\.(png|jpg|webp)$/;
const mediaRoot = () => path.resolve(process.env.UPLOAD_DIR || 'uploads', 'exam-prep');
const libraryKinds = ['notes', 'pyq'];
let activePreviews = 0;

export const imageUrl = name => imageNamePattern.test(name || '') ? '/api/examprep/images/' + name : null;
export function parseQuestionImage(value) {
  if (value === null || value === '' || value === undefined) return null;
  if (typeof value !== 'string' || !value.startsWith('/api/examprep/images/')) return undefined;
  const name = value.slice('/api/examprep/images/'.length);
  return imageNamePattern.test(name) ? name : undefined;
}

function fileUpload(size) {
  const single = multer({ storage: multer.memoryStorage(), limits: { fileSize: size, files: 1 } }).single('file');
  return (req, res, next) => single(req, res, err => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      return res.status(400).json({ success: false, message: err.code === 'LIMIT_FILE_SIZE' ? 'The file exceeds the upload limit.' : 'Choose one file to upload.' });
    }
    next(err);
  });
}

export const uploadQuestionFile = fileUpload(8 * 1024 * 1024);
export const uploadLibraryFile = fileUpload(20 * 1024 * 1024);

function getImageFormat(buffer) {
  if (!buffer) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { ext: 'png', mime: 'image/png' };
  if (buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  return null;
}

async function storeFile(buffer, extension) {
  const filename = randomUUID() + '.' + extension;
  const root = mediaRoot();
  await fs.mkdir(root, { recursive: true });
  await fs.writeFile(path.join(root, filename), buffer, { flag: 'wx' });
  return filename;
}

async function removeFile(filename) {
  if (!filename) return;
  try {
    await fs.rm(path.join(mediaRoot(), path.basename(filename)), { force: true });
  } catch (err) {
    console.warn('[Exam Prep Media] Could not remove a replaced file:', err.code);
  }
}

function invalid(res, message) {
  return res.status(400).json({ success: false, message });
}

export async function createQuestionImage(req, res, next) {
  const format = getImageFormat(req.file?.buffer);
  if (!format) return invalid(res, 'Choose a PNG, JPEG, or WebP image.');
  try {
    const storage = db.getStorageMode();
    let name;
    if (storage === 'mysql') {
      name = randomUUID() + '.' + format.ext;
      await db.query('INSERT INTO exam_prep_question_images (filename, image_bytes) VALUES (?, ?)', [
        name, req.file.buffer
      ]);
    } else {
      name = await storeFile(req.file.buffer, format.ext);
    }
    return res.status(201).json({ success: true, imageUrl: imageUrl(name), storage });
  } catch (err) {
    next(err);
  }
}

export async function extractQuestion(req, res) {
  const format = getImageFormat(req.file?.buffer);
  if (!format) return invalid(res, 'Choose a PNG, JPEG, or WebP image.');
  try {
    const draft = await extractQuestionFromImage(req.file.buffer, format.mime);
    if (!draft) return res.status(503).json({ success: false, message: 'Configure the Gemini API key to extract questions from images.' });
    if (!draft.questionText) return res.status(422).json({ success: false, message: 'No question could be read. Try a clearer photo.' });
    return res.json({ success: true, draft });
  } catch (err) {
    console.warn('[Question extraction] Gemini request failed:', err.status || err.name);
    return res.status(502).json({ success: false, message: 'Gemini could not read the photo. Try again or type the question.' });
  }
}

function sendFile(res, next, filename, type) {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'" });
  res.type(type);
  res.sendFile(filename, { root: mediaRoot(), cacheControl: false }, err => {
    if (!err) return;
    if (err.status === 404 && !res.headersSent) return resourceNotFound(res);
    next(err);
  });
}

export async function getQuestionImage(req, res, next) {
  const filename = req.params.file;
  if (!imageNamePattern.test(filename)) return resourceNotFound(res);
  const diagram = Object.keys(cglDiagrams).find(key => cglDiagrams[key] === filename);
  if (diagram) {
    res.set('X-Content-Type-Options', 'nosniff');
    return res.sendFile(fileURLToPath(new URL('../../content/cgl/' + diagram + '.png', import.meta.url)));
  }
  const type = filename.endsWith('.jpg') ? 'jpeg' : path.extname(filename).slice(1);
  try {
    if (db.getStorageMode() === 'mysql') {
      const [stored] = await db.query('SELECT image_bytes FROM exam_prep_question_images WHERE filename = ?', [filename]);
      if (stored) {
        res.set('X-Content-Type-Options', 'nosniff');
        return res.type('image/' + type).send(stored.image_bytes);
      }
    }
    sendFile(res, next, filename, 'image/' + type);
  } catch (err) {
    next(err);
  }
}

function formatResource(record) {
  return {
    id: record.id, kind: record.kind, title: record.title,
    subject: record.subject, description: record.description,
    content: record.content, hasFile: Boolean(record.file_name),
    createdAt: record.created_at
  };
}

export async function getLibraryResources(req, res, next) {
  try {
    const { examId = 'gate_cs' } = req.query;
    if (!supportedExam(examId)) return invalid(res, 'Choose an exam.');
    if (!dashboardAvailable(req, res, examId)) return;
    const rows = await db.query('SELECT * FROM exam_prep_library WHERE exam_id = ? ORDER BY created_at DESC', [examId]);
    return res.json({ success: true, resources: rows.map(formatResource) });
  } catch (err) {
    next(err);
  }
}

export async function saveLibraryResource(req, res, next) {
  let storedFile;
  try {
    const { id } = req.params;
    const [existing] = id ? await db.query('SELECT * FROM exam_prep_library WHERE id = ?', [id]) : [];
    if (id && !existing) return resourceNotFound(res);

    const examId = existing?.exam_id || (existing ? 'gate_cs' : req.body.examId || 'gate_cs');
    if (!supportedExam(examId)) return invalid(res, 'Choose an exam.');
    const { kind, removeFile: clearFile } = req.body;
    const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
    const subject = String(req.body.subject || '').trim().slice(0, 150);
    const description = String(req.body.description || '').trim().slice(0, 1000);
    const content = kind === 'notes' ? String(req.body.content || '').trim().slice(0, 100000) : '';
    if (!libraryKinds.includes(kind) || !title || title.length > 180) return invalid(res, 'Choose a category and enter a title up to 180 characters.');
    if (req.file && req.file.buffer.toString('ascii', 0, 5) !== '%PDF-') return invalid(res, 'Choose a PDF file.');

    let fileName = clearFile === 'true' ? null : existing?.file_name || null;
    if (!req.file && !fileName && (kind === 'pyq' || !content)) {
      return invalid(res, kind === 'pyq' ? 'Attach a PDF for a PYQ book.' : 'Write notes or attach a PDF.');
    }
    if (req.file) fileName = storedFile = await storeFile(req.file.buffer, 'pdf');
    const resourceId = id || randomUUID();
    const fields = [kind, title, subject, description, content, fileName];
    const written = id
      ? await db.query('UPDATE exam_prep_library SET kind = ?, title = ?, subject = ?, description = ?, content = ?, file_name = ? WHERE id = ?', [...fields, id])
      : await db.query('INSERT INTO exam_prep_library (kind, title, subject, description, content, file_name, id, exam_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [...fields, resourceId, examId]);
    if (!written.affectedRows) {
      await removeFile(storedFile);
      return resourceNotFound(res);
    }
    if (existing?.file_name && existing.file_name !== fileName) await removeFile(existing.file_name);
    return res.status(id ? 200 : 201).json({ success: true, id: resourceId });
  } catch (err) {
    await removeFile(storedFile);
    next(err);
  }
}

export async function getLibraryPage(req, res, next) {
  const page = Number(req.params.page);
  if (!/^\d+$/.test(req.params.page) || !Number.isSafeInteger(page) || page < 1) {
    return invalid(res, 'Choose a valid page number.');
  }
  if (activePreviews >= 2) {
    res.set('Retry-After', '2');
    return res.status(503).json({ success: false, message: 'The Library reader is busy. Please try again.' });
  }

  activePreviews += 1;
  try {
    const [resource] = await db.query('SELECT * FROM exam_prep_library WHERE id = ?', [req.params.id]);
    if (!resource?.file_name || !/^[0-9a-f-]{36}\.pdf$/.test(resource.file_name)) return resourceNotFound(res);
    if (!dashboardAvailable(req, res, resource.exam_id || 'gate_cs')) return;
    const file = await fs.readFile(path.join(mediaRoot(), resource.file_name));
    const result = await renderLibraryPage(file, page, req.user.candidateId || req.user.id);
    if (!result) return res.status(404).json({ success: false, message: 'That page is outside this document.' });
    res.set({
      'Cache-Control': 'private, no-store',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Content-Type-Options': 'nosniff',
      'X-Library-Page-Count': String(result.pageCount)
    });
    res.type('png').send(result.image);
  } catch (err) {
    if (err.code === 'ENOENT') return resourceNotFound(res);
    if (['InvalidPDFException', 'PasswordException', 'FormatError'].includes(err.name)) {
      return res.status(422).json({ success: false, message: 'This PDF could not be opened. It may be damaged or password-protected.' });
    }
    next(err);
  } finally {
    activePreviews -= 1;
  }
}

export async function deleteLibraryResource(req, res, next) {
  try {
    const [resource] = await db.query('SELECT * FROM exam_prep_library WHERE id = ?', [req.params.id]);
    if (!resource) return resourceNotFound(res);
    await db.query('DELETE FROM exam_prep_library WHERE id = ?', [resource.id]);
    await removeFile(resource.file_name);
    return res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
