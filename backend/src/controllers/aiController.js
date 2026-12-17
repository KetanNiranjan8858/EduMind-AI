import { examPrepWorkspace } from '../utils/examCatalog.js';
import { isPrepCoachingContext } from '../utils/prepCoaching.js';
import { v4 as uuidv4 } from 'uuid';
import db from '../config/db.js';
import { canAccessWorkspace, resourceNotFound } from '../utils/ownership.js';
import * as geminiService from '../services/geminiService.js';

/**
 * Controller to generate structured MCQs strictly from selected sources
 */
export async function generateQuizHandler(req, res) {
  try {
    const { sourceIds, difficulty = 'Medium', questionCount = 5, workspaceId = 'ws_default' } = req.body;
    const userId = req.user.id;
    if (!await canAccessWorkspace(workspaceId, userId)) return resourceNotFound(res);

    if (!Array.isArray(sourceIds) || sourceIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please select at least one source document or note to generate a quiz.'
      });
    }

    const count = Number(questionCount);
    if (!['Easy', 'Medium', 'Hard'].includes(difficulty)
      || !['string', 'number'].includes(typeof questionCount) || !Number.isInteger(count) || count < 1 || count > 30) {
      return res.status(400).json({ success: false, message: 'Choose Easy, Medium or Hard and a question count from 1 to 30.' });
    }

    // Fetch source records
    const allSources = await db.query('SELECT * FROM sources WHERE workspace_id = ? AND user_id = ? ORDER BY created_at DESC', [workspaceId, userId]);
    const selectedSources = allSources.filter(s => sourceIds.includes(s.id));

    if (selectedSources.length !== new Set(sourceIds).size) {
      return res.status(404).json({
        success: false,
        message: 'One or more selected sources were not found.'
      });
    }

    console.log(`[EduMind AI Controller] Generating ${count} question(s) at difficulty "${difficulty}" from ${selectedSources.length} source(s)...`);

    const quiz = await geminiService.generateQuiz({
      sources: selectedSources,
      difficulty,
      questionCount: count
    });

    if (!quiz) {
      return res.status(503).json({
        success: false,
        message: 'AI Studio could not generate a quiz from these sources. Check that the sources are readable and Gemini is available.'
      });
    }

    // Save generated quiz to quizzes table
    const quizId = `quiz_${Date.now()}_${uuidv4().slice(0, 8)}`;
    quiz.id = quizId;
    quiz.workspaceId = workspaceId;
    quiz.userId = userId;

    try {
      await db.query(
        'INSERT INTO quizzes (id, workspace_id, user_id, title, difficulty, total_questions, questions_json, source_files_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        [
          quizId,
          workspaceId,
          userId,
          quiz.quizTitle || 'Assessment Paper',
          difficulty,
          quiz.questions.length,
          JSON.stringify(quiz.questions),
          JSON.stringify(selectedSources.map(s => s.original_name))
        ]
      );
    } catch (saveErr) {
      console.warn('[EduMind AI] Could not persist quiz record to DB:', saveErr.code || saveErr.name);
    }

    return res.json({
      success: true,
      quiz
    });
  } catch (err) {
    console.error('[EduMind AI Controller] Quiz generation error:', err.code || err.name);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate quiz with AI'
    });
  }
}

/**
 * Controller for Central Chat Hub with persistence
 */
export async function chatHandler(req, res) {
  try {
    const { sourceIds = [], messages = [], userQuery, workspaceId = 'ws_default', performanceContext } = req.body;
    const userId = req.user.id;
    if (!await canAccessWorkspace(workspaceId, userId, { examPrep: true })) return resourceNotFound(res);

    if (typeof userQuery !== 'string' || !userQuery.trim()) {
      return res.status(400).json({ success: false, message: 'Message query cannot be empty.' });
    }
    if (!Array.isArray(sourceIds) || sourceIds.some(id => typeof id !== 'string')
        || !Array.isArray(messages) || messages.slice(-6).some(m => !['user', 'ai'].includes(m?.sender) || typeof m.text !== 'string')) {
      return res.status(400).json({ success: false, message: 'Check your selected sources and chat history.' });
    }

    const examId = examPrepWorkspace(workspaceId);
    const coaching = examId ? performanceContext : undefined;
    if (coaching !== undefined && !isPrepCoachingContext(coaching)) {
      return res.status(400).json({ success: false, message: 'Invalid exam performance details.' });
    }
    let selectedSources = [];
    if (sourceIds.length > 0) {
      const allSources = await db.query('SELECT * FROM sources WHERE workspace_id = ? AND user_id = ? ORDER BY created_at DESC', [workspaceId, userId]);
      selectedSources = allSources.filter(s => sourceIds.includes(s.id));
      if (selectedSources.length !== new Set(sourceIds).size) return resourceNotFound(res);
    }

    const result = await geminiService.chatWithDocuments({
      sources: selectedSources,
      messages,
      userQuery: userQuery.trim(),
      examId,
      performanceContext: coaching
    });

    // Persist messages in DB with user_id
    try {
      const turnId = uuidv4();
      const userMsgId = `msg_${turnId}_u`;
      const aiMsgId = `msg_${turnId}_a`;

      await db.query(
        'INSERT INTO chat_messages (id, workspace_id, user_id, sender, message) VALUES (?, ?, ?, ?, ?)',
        [userMsgId, workspaceId, userId, 'user', userQuery.trim()]
      );

      if (result.reply) {
        await db.query(
          'INSERT INTO chat_messages (id, workspace_id, user_id, sender, message) VALUES (?, ?, ?, ?, ?)',
          [aiMsgId, workspaceId, userId, 'ai', result.reply]
        );
      }
    } catch (dbErr) {
      console.warn('[EduMind Chat] Message persistence warning:', dbErr.code || dbErr.name);
    }

    return res.json({
      success: true,
      ...result
    });
  } catch (err) {
    console.error('[EduMind AI Controller] Chat error:', err.code || err.name);
    return res.status(500).json({
      success: false,
      message: 'Chat processing failed'
    });
  }
}

function cleanAiHeadings(text) {
  if (!text || typeof text !== 'string') return text;
  return text
    .replace(/^(#{1,6}\s*)\*\*(.+?)\*\*/gm, '$1$2')
    .replace(/^(\s*)\*\*(.+?)\*\*(\s*:?)\s*$/gm, '$1$2$3')
    .replace(/^(\s*[-*•]\s*)\*\*(.+?)\*\*(\s*:?)/gm, '$1$2$3')
    .replace(/^(\s*\d+[\.\)]\s*)\*\*(.+?)\*\*(\s*:?)/gm, '$1$2$3')
    .replace(/^(\s*)\*\*(.+?):?\*\*:\s*/gm, '$1$2: ')
    .replace(/^(\s*)\*\*(.+?):\*\*\s*/gm, '$1$2: ');
}

/**
 * Get chat history for workspace
 */
export async function getChatHistoryHandler(req, res) {
  try {
    const { workspaceId = 'ws_default' } = req.query;
    const userId = req.user.id;
    if (!await canAccessWorkspace(workspaceId, userId, { examPrep: true })) return resourceNotFound(res);
    const history = await db.query(
      'SELECT * FROM chat_messages WHERE workspace_id = ? AND user_id = ? ORDER BY created_at ASC',
      [workspaceId, userId]
    );

    return res.json({
      success: true,
      messages: history.map(h => ({
        id: h.id,
        sender: h.sender,
        text: h.sender === 'user' ? h.message : cleanAiHeadings(h.message),
        created_at: h.created_at
      }))
    });
  } catch (err) {
    console.error('[EduMind Chat History] Error:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to retrieve chat history' });
  }
}

/**
 * Clear chat history for workspace
 */
export async function clearChatHistoryHandler(req, res) {
  try {
    const { workspaceId = 'ws_default' } = req.query;
    const userId = req.user.id;
    if (!await canAccessWorkspace(workspaceId, userId, { examPrep: true })) return resourceNotFound(res);
    await db.query('DELETE FROM chat_messages WHERE workspace_id = ? AND user_id = ?', [workspaceId, userId]);
    return res.json({ success: true, message: 'Chat history cleared' });
  } catch (err) {
    console.error('[EduMind Chat Clear] Error:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to clear chat history' });
  }
}
