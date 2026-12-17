import fs from 'node:fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import db from '../config/db.js';
import { canAccessWorkspace, resourceNotFound } from '../utils/ownership.js';
import { sourceFilePath } from '../utils/sourceFiles.js';

function determineFileType(mimeType, originalName) {
  const ext = path.extname(originalName).toLowerCase();
  if (mimeType.includes('pdf') || ext === '.pdf') return 'pdf';
  if (mimeType.includes('image') || ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(ext)) return 'image';
  if (mimeType.includes('video') || ['.mp4', '.mov', '.avi', '.mkv'].includes(ext)) return 'video';
  if (mimeType.includes('text') || ['.txt', '.md'].includes(ext)) return 'text';
  return 'file';
}

async function removeFile(fullPath) {
  if (!fullPath) return;
  try {
    await fs.unlink(fullPath);
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn('[EduMind API] File cleanup failed:', err.code || err.name);
  }
}

async function saveSources(records) {
  const rows = records.map(file => [
    file.id, file.workspace_id, file.user_id, file.original_name, file.filename, file.file_path,
    file.file_size, file.mime_type, file.file_type, file.is_note, file.note_content ?? null
  ]);
  try {
    // A single insert keeps a failed upload from saving only part of the selection.
    await db.query(
      'INSERT INTO sources (id, workspace_id, user_id, original_name, filename, file_path, file_size, mime_type, file_type, is_note, note_content) VALUES ?',
      [rows]
    );
  } catch (err) {
    // A dropped MySQL connection can leave the commit outcome unknown. Keep those files.
    if (db.getStorageMode() === 'json' || err.sqlState) {
      await Promise.all(records.map(file => removeFile(sourceFilePath(file))));
    }
    throw err;
  }
}

export async function uploadFiles(req, res) {
  try {
    if (!req.files?.length) {
      return res.status(400).json({ success: false, message: 'No files were uploaded.' });
    }

    const savedRecords = req.files.map(file => ({
      id: uuidv4(),
      workspace_id: req.uploadWorkspaceId,
      user_id: req.user.id,
      original_name: file.originalname,
      filename: file.filename,
      file_path: path.relative(process.cwd(), file.path).replace(/\\/g, '/'),
      file_size: file.size,
      mime_type: file.mimetype,
      file_type: determineFileType(file.mimetype, file.originalname),
      is_note: false,
      created_at: new Date().toISOString()
    }));
    await saveSources(savedRecords);

    return res.status(201).json({
      success: true,
      message: `Successfully uploaded ${savedRecords.length} file(s).`,
      files: savedRecords
    });
  } catch (err) {
    console.error('[EduMind API] Upload error:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to upload files' });
  }
}

/**
 * Create a custom text note per workspace
 */
export async function createNote(req, res) {
  try {
    const { title, content, workspaceId = 'ws_default' } = req.body;
    const userId = req.user.id;
    if (!await canAccessWorkspace(workspaceId, userId)) return resourceNotFound(res);

    if (typeof title !== 'string' || !title.trim() || title.trim().length > 251) {
      return res.status(400).json({ success: false, message: 'Enter a note title of 1–251 characters.' });
    }
    const noteContent = content ?? '';
    if (typeof noteContent !== 'string') {
      return res.status(400).json({ success: false, message: 'Note content must be text.' });
    }

    const id = uuidv4();
    const filename = `note_${id}.txt`;
    const uploadDir = process.env.UPLOAD_DIR || 'uploads';
    const filePath = path.join(uploadDir, filename);
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(filePath, noteContent, { encoding: 'utf8', flag: 'wx' });
    const relativePath = path.relative(process.cwd(), filePath).replace(/\\/g, '/');

    const record = {
      id,
      workspace_id: workspaceId,
      user_id: userId,
      original_name: `${title.trim()}.txt`,
      filename,
      file_path: relativePath,
      file_size: Buffer.byteLength(noteContent),
      mime_type: 'text/plain',
      file_type: 'note',
      is_note: true,
      note_content: noteContent,
      created_at: new Date().toISOString()
    };
    await saveSources([record]);

    return res.status(201).json({
      success: true,
      message: 'Note created successfully.',
      note: record
    });
  } catch (err) {
    console.error('[EduMind API] Create note error:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to create note' });
  }
}

/**
 * Get the signed-in user's sources in this workspace.
 */
export async function getAllSources(req, res) {
  try {
    const { workspaceId = 'ws_default' } = req.query;
    const userId = req.user.id;
    if (!await canAccessWorkspace(workspaceId, userId)) return resourceNotFound(res);
    const results = await db.query(
      'SELECT * FROM sources WHERE workspace_id = ? AND user_id = ? ORDER BY created_at DESC',
      [workspaceId, userId]
    );

    return res.json({
      success: true,
      sources: results
    });
  } catch (err) {
    console.error('[EduMind API] Get sources error:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to retrieve sources' });
  }
}

/**
 * Delete a file or note from DB and disk
 */
export async function deleteSource(req, res) {
  try {
    const { id } = req.params;
    const records = await db.query('SELECT * FROM sources WHERE id = ?', [id]);

    if (!records?.length || records[0].user_id !== req.user.id || !await canAccessWorkspace(records[0].workspace_id, req.user.id)) {
      return res.status(404).json({ success: false, message: 'Source not found.' });
    }

    const record = records[0];

    const result = await db.query('DELETE FROM sources WHERE id = ?', [id]);
    if (!result.affectedRows) return resourceNotFound(res);
    await removeFile(sourceFilePath(record));

    return res.json({
      success: true,
      message: `Deleted "${record.original_name}" successfully.`,
      id
    });
  } catch (err) {
    console.error('[EduMind API] Delete source error:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to delete source' });
  }
}

export async function downloadSource(req, res, next) {
  try {
    const [source] = await db.query('SELECT * FROM sources WHERE id = ?', [req.params.id]);
    if (source?.user_id !== req.user.id || !await canAccessWorkspace(source.workspace_id, req.user.id)) {
      return resourceNotFound(res);
    }
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "sandbox; default-src 'none'",
      'Cache-Control': 'private, no-store'
    });
    // Notes live in the database even when the upload disk has been replaced.
    if (source.is_note && typeof source.note_content === 'string') {
      return res.type('text/plain').send(source.note_content);
    }
    const fullPath = sourceFilePath(source);
    if (!fullPath) return resourceNotFound(res);
    const filename = path.basename(fullPath);
    const preview = /\.(pdf|png|jpe?g|gif|webp|mp4|mov|avi|mkv|txt|md)$/i.test(filename);
    if (!preview) res.attachment(filename);
    res.sendFile(fullPath, err => {
      if (!err) return;
      if (err.status === 404 && !res.headersSent) return resourceNotFound(res);
      next(err);
    });
  } catch (err) {
    next(err);
  }
}
