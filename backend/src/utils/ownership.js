import db from '../config/db.js';
import { examPrepWorkspace, supportedExam } from './examCatalog.js';

export async function canAccessWorkspace(id, userId, { writeMetadata = false, examPrep = false } = {}) {
  if (typeof id !== 'string' || !id || id.length > 64) return false;
  if (supportedExam(examPrepWorkspace(id))) return examPrep;
  const [workspace] = await db.query('SELECT * FROM workspaces WHERE id = ?', [id]);
  if (!workspace) return false;
  return workspace.user_id === userId || (!writeMetadata && id === 'ws_default' && !workspace.user_id);
}

export function resourceNotFound(res) {
  return res.status(404).json({ success: false, message: 'The requested resource was not found.' });
}
