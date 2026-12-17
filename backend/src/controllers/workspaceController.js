import { v4 as uuidv4 } from 'uuid';
import db from '../config/db.js';
import { canAccessWorkspace, resourceNotFound } from '../utils/ownership.js';

function validName(name) {
  return typeof name === 'string' && name.trim().length > 0 && name.trim().length <= 150;
}

export async function getWorkspaces(req, res) {
  try {
    const userId = req.user.id;
    const list = await db.query(
      'SELECT * FROM workspaces WHERE user_id = ? OR user_id IS NULL ORDER BY created_at ASC',
      [userId]
    );

    return res.json({
      success: true,
      workspaces: list.filter(workspace => workspace.user_id === userId || workspace.id === 'ws_default')
    });
  } catch (err) {
    console.error('[Workspace API] Error getting workspaces:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to fetch workspaces' });
  }
}

export async function createWorkspace(req, res) {
  try {
    const { name, description = '', color = 'indigo', icon = 'book' } = req.body;
    const userId = req.user.id;

    if (!validName(name)) {
      return res.status(400).json({ success: false, message: 'Enter a workspace name of 1–150 characters.' });
    }
    if (typeof description !== 'string' || Buffer.byteLength(description.trim()) > 65535
        || [color, icon].some(value => typeof value !== 'string' || value.length > 50)) {
      return res.status(400).json({ success: false, message: 'Check the workspace description, color and icon.' });
    }

    const id = `ws_${Date.now()}_${uuidv4().slice(0, 8)}`;
    await db.query(
      'INSERT INTO workspaces (id, name, description, color, icon, user_id) VALUES (?, ?, ?, ?, ?, ?)',
      [id, name.trim(), description.trim(), color, icon, userId]
    );

    const newWs = {
      id,
      user_id: userId,
      name: name.trim(),
      description: description.trim(),
      color,
      icon,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    return res.status(201).json({
      success: true,
      message: 'Workspace created successfully',
      workspace: newWs
    });
  } catch (err) {
    console.error('[Workspace API] Error creating workspace:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to create workspace' });
  }
}

export async function updateWorkspace(req, res) {
  try {
    const { id } = req.params;
    const { name } = req.body;

    if (!validName(name)) {
      return res.status(400).json({ success: false, message: 'Enter a workspace name of 1–150 characters.' });
    }

    if (!await canAccessWorkspace(id, req.user.id, { writeMetadata: true })) return resourceNotFound(res);

    await db.query(
      'UPDATE workspaces SET name = ? WHERE id = ?',
      [name.trim(), id]
    );

    return res.json({
      success: true,
      message: 'Workspace updated successfully',
      id,
      name: name.trim()
    });
  } catch (err) {
    console.error('[Workspace API] Error updating workspace:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to update workspace' });
  }
}

export async function deleteWorkspace(req, res) {
  try {
    const { id } = req.params;

    if (!await canAccessWorkspace(id, req.user.id, { writeMetadata: true })) return resourceNotFound(res);
    await db.query('DELETE FROM workspaces WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: 'Workspace deleted successfully',
      id
    });
  } catch (err) {
    console.error('[Workspace API] Error deleting workspace:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to delete workspace' });
  }
}
