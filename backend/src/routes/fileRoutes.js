import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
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
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const ext = path.extname(file.originalname);
    const baseName = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    cb(null, `${baseName}-${uniqueSuffix}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024,
    files: 15
  }
});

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

const receiveFiles = upload.array('files', 15);
router.post('/upload', checkUploadWorkspace, (req, res, next) => {
  receiveFiles(req, res, err => {
    if (!(err instanceof multer.MulterError)) return next(err);
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    res.status(tooLarge ? 413 : 400).json({
      success: false,
      message: tooLarge ? 'Each file must be 100 MB or smaller.' : 'Choose up to 15 files using the files field.'
    });
  });
}, uploadFiles);
router.post('/note', createNote);
router.get('/', getAllSources);
router.get('/:id/content', downloadSource);
router.delete('/:id', deleteSource);

export default router;
