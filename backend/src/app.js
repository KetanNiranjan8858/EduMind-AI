import express from 'express';
import 'dotenv/config';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import db from './config/db.js';
import fileRoutes from './routes/fileRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import workspaceRoutes from './routes/workspaceRoutes.js';
import historyRoutes from './routes/historyRoutes.js';
import authRoutes from './routes/authRoutes.js';
import examPrepRoutes from './routes/examPrepRoutes.js';
import examPrepPaymentRoutes, { razorpayWebhook } from './routes/examPrepPaymentRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import supportRoutes from './routes/supportRoutes.js';
import { readSession, requireAdmin, requireUser, sameOriginWrites } from './utils/session.js';


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Ensure upload directory exists
const uploadDir = path.resolve(process.env.UPLOAD_DIR || 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Middleware
app.post('/api/examprep/payments/webhook', express.raw({ type: 'application/json', limit: '256kb' }), razorpayWebhook);
app.use(sameOriginWrites);
app.use(readSession);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api/support', supportRoutes);
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/workspaces', requireUser, workspaceRoutes);
app.use('/api/files', requireUser, fileRoutes);
app.use('/api/ai', requireUser, aiRoutes);
app.use('/api/history', requireUser, historyRoutes);
app.use('/api/examprep/payments', examPrepPaymentRoutes);
app.use('/api/examprep', examPrepRoutes);
app.use('/api/admin', requireUser, requireAdmin, adminRoutes);

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  const storage = db.getStorageMode();
  if (storage === 'mysql') {
    try {
      await db.query('SELECT 1');
    } catch {
      return res.status(503).json({ status: 'unhealthy', service: 'EduMind AI API', storage });
    }
  }
  res.json({
    status: 'healthy',
    service: 'EduMind AI API',
    storage,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'your_gemini_api_key_here'),
    timestamp: new Date().toISOString()
  });
});

app.use('/api', (_req, res) => res.status(404).json({ success: false, message: 'API route not found.' }));

// Global error handler
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed' || err instanceof URIError) {
    return res.status(400).json({ success: false, message: 'Invalid request format.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request exceeds the size limit.' });
  }
  console.error('[EduMind Express Error]', err.code || err.name);
  res.status(500).json({
    success: false,
    message: 'Internal Server Error'
  });
});

// Start Server
async function startServer() {
  await db.initDB();

  app.listen(PORT, () => {
    console.log(`====================================================`);
    console.log(`🚀 EduMind AI Server listening on http://localhost:${PORT}`);
    console.log(`📂 Upload directory: ${uploadDir}`);
    console.log(`🤖 Gemini Status: ${process.env.GEMINI_API_KEY ? 'Configured ✅' : 'Missing API Key (Demo/Fallback Mode Active) ⚠️'}`);
    console.log(`====================================================`);
  });
}

startServer().catch(err => {
  console.error('[EduMind Startup] Could not initialize the database:', err.message);
  process.exitCode = 1;
});
