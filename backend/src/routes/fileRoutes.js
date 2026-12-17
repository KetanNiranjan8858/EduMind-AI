import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { randomUUID } from 'node:crypto';
import {
  uploadFiles,
  createNote,
  getAllSources,
  downloadSource,
  deleteSource
} from '../controllers/fileController.js';

import { canAccessWorkspace, resourceNotFound } from '../utils/ownership.js';

const router = express.Router();

const uploadDir = process.env.UPLOAD_DIR || 'uploads';
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Multer disk storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, randomUUID() + (/^\.[a-z0-9]{1,12}$/i.test(ext) ? ext : ''));
  }
});

const upload = multer({
  storage,
  fileFilter(req, file, cb) {
    if (file.originalname.length > 255 || file.mimetype.length > 100) {
      return cb(new multer.MulterError('LIMIT_FIELD_VALUE'));
    }
    cb(null, true);
  },
  limits: {
    files: 15,
    fields: 0,
    fileSize: 100 * 1024 * 1024 // 100 MB max for videos/PDFs
  }
}).array('files', 15);

function receiveFiles(req, res, next) {
  upload(req, res, err => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ success: false, message: 'Each file must be 100 MB or smaller.' });
    }
    if (err.code === 'LIMIT_FIELD_VALUE') {
      return res.status(400).json({ success: false, message: 'The file name or type is too long. Rename the file and try again.' });
    }
    if (err instanceof multer.MulterError || /boundary not found|unexpected end of form|malformed part header/i.test(err.message)) {
      return res.status(400).json({ success: false, message: 'Select up to 15 files and try again.' });
    }
    next(err);
  });
}

// Routes
async function checkUploadWorkspace(req, res, next) {
  try {
    const workspaceId = req.query.workspaceId || 'ws_default';
    if (!await canAccessWorkspace(workspaceId, req.user.id)) return resourceNotFound(res);
    req.uploadWorkspaceId = workspaceId;
    next();
  } catch (err) {
    next(err);
  }
}

router.post('/upload', checkUploadWorkspace, receiveFiles, uploadFiles);
router.post('/note', createNote);
router.get('/', getAllSources);
router.get('/:id/content', downloadSource);
router.delete('/:id', deleteSource);

export default router;
