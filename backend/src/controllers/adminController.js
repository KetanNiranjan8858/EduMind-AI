import { attemptExamId, customExam, isSscExam, supportedExam, targetExamId } from '../utils/examCatalog.js';
import { v4 as uuidv4 } from 'uuid';
import db from '../config/db.js';
import { defaultPenalty, questionMetadata } from '../utils/questionMetadata.js';
import { formatPyq, paperSlot, readPyq } from '../utils/pyq.js';
import { imageUrl, parseQuestionImage } from './examPrepMediaController.js';
import { userProfile } from '../utils/session.js';
import { resourceNotFound } from '../utils/ownership.js';
import { examSubjects } from './examPrepController.js';
import { generateQuestionExplanation } from '../services/geminiService.js';
import { questionIdentifiers, subjectCodes } from '../utils/questionIdentifiers.js';

/**
 * 1. GET /api/admin/students
 * Aggregated student roster with performance summaries
 */
export async function getAllStudents(req, res) {
  try {
    const { examId } = req.query;
    if (examId !== undefined && !supportedExam(examId)) {
      return res.status(400).json({ success: false, message: 'Choose a valid exam.' });
    }
    const users = (await db.query('SELECT * FROM users')).filter(user =>
      userProfile(user).role !== 'admin' && (!examId || targetExamId(user.target_exam) === examId));
    const studentIds = new Set(users.map(user => user.id));
    const allAttempts = await db.query('SELECT * FROM exam_attempts');
    const attempts = examId ? allAttempts.filter(attempt =>
      studentIds.has(attempt.user_id) && attemptExamId(attempt) === examId) : allAttempts;

    const attemptsByUser = new Map();
    for (const attempt of attempts) {
      if (!attempt.user_id) continue;
      const records = attemptsByUser.get(attempt.user_id) || [];
      records.push(attempt);
      attemptsByUser.set(attempt.user_id, records);
    }

    const students = users.map((u) => {
      const uniqueAttempts = attemptsByUser.get(u.id) || [];
      const totalTests = uniqueAttempts.length;
      const totalAttempted = uniqueAttempts.reduce((sum, a) => sum + (Number(a.attempted_count) || 0), 0);
      const totalCorrect = uniqueAttempts.reduce((sum, a) => sum + (Number(a.correct_count) || 0), 0);
      const totalQuestions = uniqueAttempts.reduce((sum, a) => sum + (Number(a.total_questions) || 0), 0);
      const totalTimeSeconds = uniqueAttempts.reduce((sum, a) => sum + (Number(a.time_taken_seconds) || 0), 0);

      const accuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
      const overallPercentage = totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
      const avgTimePerQuestion = totalAttempted > 0 ? Math.round(totalTimeSeconds / totalAttempted) : 0;

      // Last activity timestamp
      const sortedAttempts = [...uniqueAttempts].sort(
        (a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0)
      );
      const lastActive = sortedAttempts[0]?.submitted_at || u.created_at;

      return {
        id: u.id,
        name: u.name,
        email: u.email,
        mobileNumber: u.mobile_number || null,
        candidateId: u.candidate_id || 'N/A',
        targetExam: u.target_exam || 'GATE CS / IT',
        authProvider: u.auth_provider || 'local',
        createdAt: u.created_at,
        stats: {
          totalTests,
          totalAttempted,
          totalCorrect,
          totalQuestions,
          totalTimeSeconds,
          accuracy,
          overallPercentage,
          avgTimePerQuestion,
          lastActive
        }
      };
    });

    // Overall system metrics
    const totalStudents = students.length;
    const totalExamsConducted = attempts.length;
    const totalAttemptedAll = attempts.reduce((sum, a) => sum + (Number(a.attempted_count) || 0), 0);
    const totalCorrectAll = attempts.reduce((sum, a) => sum + (Number(a.correct_count) || 0), 0);
    const systemAvgAccuracy = totalAttemptedAll > 0 ? Math.round((totalCorrectAll / totalAttemptedAll) * 100) : 0;

    const prepQuestions = examId
      ? await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId])
      : await db.query('SELECT * FROM exam_prep_questions');

    return res.json({
      success: true,
      metrics: {
        totalStudents,
        totalExamsConducted,
        systemAvgAccuracy,
        totalQuestionsInBank: prepQuestions.length
      },
      students
    });
  } catch (err) {
    console.error('[Admin API] Error getting students:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to retrieve students' });
  }
}

/**
 * 5. GET /api/admin/questions
 * Comprehensive query of exam prep questions with subject/topic/difficulty filtering and pagination
 */
export async function getAdminQuestions(req, res) {
  try {
    const {
      examId = 'gate_cs',
      questionId,
      subjectId,
      topic,
      difficulty,
      questionType,
      negativeMarking,
      source, pyqYear, pyqSet,
      search,
      page = 1,
      limit = 50
    } = req.query;

    if (!supportedExam(examId) || [questionId, subjectId, topic, difficulty, questionType, negativeMarking, source, pyqYear, pyqSet, search, page, limit]
      .some(value => value !== undefined && typeof value !== 'string' && typeof value !== 'number')) {
      return res.status(400).json({ success: false, message: 'Invalid question filters.' });
    }
    let rows = typeof questionId === 'string'
      ? await db.query('SELECT * FROM exam_prep_questions WHERE id = ?', [questionId])
      : await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId]);
    if (questionId && req.query.examId !== undefined) {
      rows = rows.filter(question => (question.exam_id || 'gate_cs') === examId);
    }
    const codes = await db.getQuestionSubjectCodes(rows.map(question => question.subject_id));

    if (source === 'pyq' || pyqYear || pyqSet) {
      rows = rows.filter(row => {
        const paper = readPyq(row.question_text, row.topic);
        return paper && (!pyqYear || String(paper.year) === pyqYear) && (!pyqSet || paper.set.toLowerCase() === pyqSet.toLowerCase());
      });
    }

    if (subjectId && subjectId !== 'all') {
      rows = rows.filter((q) => q.subject_id === subjectId);
    }

    if (typeof topic === 'string' && topic.trim()) {
      const topicKey = topic.trim().toLowerCase();
      rows = rows.filter(q => q.topic?.trim().toLowerCase() === topicKey);
    }

    if (difficulty && difficulty !== 'all') {
      rows = rows.filter((q) => q.difficulty?.toLowerCase() === difficulty.toLowerCase());
    }

    // Filter by Question Type (MCQ, MSQ, NAT)
    if (questionType && questionType !== 'all') {
      const targetType = questionType.toUpperCase();
      rows = rows.filter((q) => {
        const { questionType: type } = questionMetadata(q);
        return type === targetType;
      });
    }

    // Filter by Negative Marking
    if (negativeMarking && negativeMarking !== 'all') {
      if (negativeMarking === 'has_penalty') {
        rows = rows.filter((q) => questionMetadata(q).negativeMarks > 0);
      } else if (negativeMarking === 'zero' || negativeMarking === 'none') {
        rows = rows.filter((q) => questionMetadata(q).negativeMarks === 0);
      } else {
        const targetVal = parseFloat(negativeMarking);
        if (!isNaN(targetVal)) {
          rows = rows.filter((q) => {
            const val = questionMetadata(q).negativeMarks;
            return Math.abs(val - targetVal) < 0.05;
          });
        }
      }
    }

    if (search && search.trim()) {
      const qLower = search.trim().toLowerCase();
      const referencedId = /^\d{2}-(.+)$/.exec(qLower)?.[1];
      rows = rows.filter(
        (q) =>
          q.id.toLowerCase() === referencedId || questionIdentifiers(q, codes).questionCode.toLowerCase().includes(qLower) ||
          q.question_text?.toLowerCase().includes(qLower) ||
          q.option_a?.toLowerCase().includes(qLower) ||
          q.option_b?.toLowerCase().includes(qLower) ||
          q.option_c?.toLowerCase().includes(qLower) ||
          q.option_d?.toLowerCase().includes(qLower) ||
          q.explanation?.toLowerCase().includes(qLower) ||
          q.topic?.toLowerCase().includes(qLower) ||
        q.correct_answer?.toLowerCase().includes(qLower)
      );
    }

    if (pyqYear && pyqSet) {
      const number = row => readPyq(row.question_text, row.topic)?.number ?? Infinity;
      rows.sort((a, b) => number(a) - number(b));
    } else {
      rows.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    }
    const total = rows.length;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, parseInt(limit, 10) || 50);
    const startIndex = (pageNum - 1) * limitNum;
    const paginated = rows.slice(startIndex, startIndex + limitNum);

    const questions = paginated.map((q) => {
      const pyq = readPyq(q.question_text, q.topic);
      return {
        id: q.id,
        examId: q.exam_id,
        subjectId: q.subject_id,
        subjectName: q.subject_name,
        ...questionIdentifiers(q, codes),
        topic: q.topic,
        difficulty: q.difficulty,
        ...questionMetadata(q),
        pyq,
        imageUrl: imageUrl(q.image_name),
        question: q.question_text,
        options: {
          A: q.option_a,
          B: q.option_b,
          C: q.option_c,
          D: q.option_d
        },
        correctAnswer: q.correct_answer,
        explanation: q.explanation,
        createdAt: q.created_at
      };
    });

    return res.json({
      success: true,
      total,
      page: pageNum,
      totalPages: Math.ceil(total / limitNum),
      questions
    });
  } catch (err) {
    console.error('[Admin API] Error getting questions:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to retrieve questions' });
  }
}

export function questionFields(input, bulk = false, examId = 'gate_cs') {
  if (!input || typeof input !== 'object') return { error: 'Expected a question object.' };

  const rawText = String(input.questionText ?? input.question ?? '').trim();
  if (input.examId && input.examId !== examId) return { error: 'Choose the matching exam dashboard.' };
  const subjectId = String(input.subjectId ?? input.subject_id ?? (bulk && examId === 'gate_cs' ? 'math' : '')).trim();
  if (!rawText || !subjectId || subjectId === 'all' || subjectId.length > 64) return { error: 'Enter question text and choose an individual subject.' };
  if (examId === 'gate_cs' && /^(?:ssc|cgl)_/.test(subjectId)) return { error: 'Choose a GATE subject.' };
  const subjectCatalog = examSubjects(examId);
  if ((isSscExam(examId) || customExam(examId)) && !subjectCatalog.some(subject => subject.id !== 'all' && subject.id === subjectId)) {
    return { error: 'Choose a subject for this exam.' };
  }
  const catalogName = subjectCatalog.find(subject => subject.id === subjectId)?.name;
  const subjectName = String((customExam(examId) && catalogName) || input.subjectName || input.subject_name || catalogName || subjectId);
  const source = formatPyq({ text: rawText, topic: String(input.topic ?? (bulk ? subjectName : '')).trim(),
    pyq: input.pyq, examId, subjectName });
  if (source.error) return source;
  const { text, topic } = source;
  const difficulty = String(input.difficulty || 'Hard');

  let options = ['A', 'B', 'C', 'D'].map(letter => String(
    input['option' + letter] ?? input['option_' + letter.toLowerCase()] ?? input.options?.[letter] ?? ''
  ).trim());
  let answer = String(input.correctAnswer ?? input.correct_answer ?? (bulk ? 'A' : '')).trim();
  const inferredType = questionMetadata({
    correct_answer: answer, option_a: options[0], option_b: options[1]
  }).questionType;
  const questionType = String(input.questionType ?? input.question_type ?? inferredType).toUpperCase();
  if (!['MCQ', 'MSQ', 'NAT'].includes(questionType)) return { error: 'Unknown question type.' };

  if (questionType === 'NAT') {
    options = ['', '', '', ''];
  } else {
    if (bulk) options = options.map((option, index) => option || 'Option ' + 'ABCD'[index]);
    if (options.some(option => !option)) return { error: 'All four choices are required for MCQ and MSQ questions.' };
    answer = answer.toUpperCase().replace(/\s*,\s*/g, ',');
  }
  const validAnswer = answer.length > 0 && answer.length <= 255 && (
    questionType === 'NAT' || answer === 'MTA' || answer.split(/\s+OR\s+/).every(key => questionType === 'MCQ'
      ? /^[A-D]$/.test(key)
      : /^[A-D](?:,[A-D]){0,3}$/.test(key) && new Set(key.split(',')).size === key.split(',').length));
  if (!validAnswer) return { error: 'Provide a valid correct answer for the selected question type.' };

  const marks = Math.round(Number(input.marks ?? (isSscExam(examId) ? 2 : difficulty === 'Hard' ? 2 : 1)) * 100) / 100;
  const penalty = Math.round(Number(input.negativeMarks ?? input.negative_marks ?? (isSscExam(examId) ? 0.5 : defaultPenalty(questionType, marks))) * 100) / 100;
  if (!(marks > 0 && marks <= 99.99 && penalty >= 0 && penalty <= 99.99)) {
    return { error: 'Marks must be positive and negative marking must be zero or greater. Both must be below 100.' };
  }
  const explanation = String(input.explanation ?? '').trim();

  const imageName = parseQuestionImage(input.imageUrl);
  if (imageName === undefined) return { error: 'Upload the question image before saving it.' };
  return { slot: paperSlot(text), values: [subjectId, subjectName, topic, difficulty, questionType, marks, penalty, text, ...options, answer, explanation, imageName] };
}

async function hasDuplicateSlot(examId, slots) {
  const numbered = slots.filter(Boolean);
  if (!numbered.length) return false;
  const incoming = new Set(numbered);
  if (incoming.size !== numbered.length) return true;
  const bank = await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId]);
  return bank.some(row => incoming.has(paperSlot(row.question_text)));
}

const duplicateSlot = res => res.status(409).json({ message: 'That paper already has this question number. Edit the existing PYQ or choose another number.' });

const insertQuestions = rows => db.query(`
  INSERT INTO exam_prep_questions (
    id, exam_id, subject_id, subject_name, topic, difficulty,
    question_type, marks, negative_marks, question_text,
    option_a, option_b, option_c, option_d, correct_answer, explanation, image_name
  ) VALUES ?
`, [rows]);

export async function setQuestionImportance(req, res, next) {
  const { important, examId } = req.body || {};
  if (typeof important !== 'boolean' || !supportedExam(examId)) {
    return res.status(400).json({ message: 'Choose an exam and an importance setting.' });
  }
  try {
    const result = await db.query('UPDATE exam_prep_questions SET is_important = ? WHERE exam_id = ? AND id = ?',
      [Number(important), examId, req.params.id]);
    if (!result.affectedRows) return resourceNotFound(res);
    return res.json({ important });
  } catch (error) { next(error); }
}

export async function createAdminQuestion(req, res) {
  try {
    const examId = req.body.examId || 'gate_cs';
    if (!supportedExam(examId)) return res.status(400).json({ success: false, message: 'Choose an exam.' });
    const fields = questionFields(req.body, false, examId);
    if (fields.error) return res.status(400).json({ success: false, message: fields.error });
    if (await hasDuplicateSlot(examId, [fields.slot])) return duplicateSlot(res);

    const id = 'gate_' + uuidv4();
    const subject_id = fields.values[0];
    const codes = await db.getQuestionSubjectCodes([subject_id]);
    await insertQuestions([[id, examId, ...fields.values]]);
    return res.status(201).json({ success: true, message: 'Question added.', questionId: id, ...questionIdentifiers({ id, subject_id }, codes) });
  } catch (err) {
    console.error('[Admin API] Error creating question:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to create question' });
  }
}

export async function bulkCreateAdminQuestions(req, res) {
  try {
    const { questions, examId = 'gate_cs' } = req.body;
    if (!supportedExam(examId) || !Array.isArray(questions) || !questions.length) {
      return res.status(400).json({ success: false, message: 'Questions must be a non-empty array.' });
    }
    const rows = [];
    const slots = [];
    for (const [index, question] of questions.entries()) {
      const fields = questionFields(question, true, examId);
      if (fields.error) {
        return res.status(400).json({ success: false, message: 'Question ' + (index + 1) + '. ' + fields.error });
      }
      slots.push(fields.slot);
      rows.push(['gate_' + uuidv4(), String(examId), ...fields.values]);
    }
    if (await hasDuplicateSlot(examId, slots)) return duplicateSlot(res);
    await db.getQuestionSubjectCodes(rows.map(row => row[2]));
    await insertQuestions(rows);
    return res.status(201).json({ success: true, addedCount: rows.length, message: 'Questions imported.' });
  } catch (err) {
    console.error('[Admin API] Error bulk creating questions:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to bulk upload questions' });
  }
}

export async function updateAdminQuestion(req, res) {
  try {
    const [current] = await db.query('SELECT * FROM exam_prep_questions WHERE id = ?', [req.params.id]);
    if (!current || (req.body?.examId && req.body.examId !== (current.exam_id || 'gate_cs'))) return resourceNotFound(res);
    const fields = questionFields(req.body, false, current.exam_id || 'gate_cs');
    if (fields.error) return res.status(400).json({ success: false, message: fields.error });
    if (fields.slot !== paperSlot(current.question_text) && await hasDuplicateSlot(current.exam_id || 'gate_cs', [fields.slot])) return duplicateSlot(res);
    await db.getQuestionSubjectCodes([fields.values[0]]);
    if (req.body.imageUrl === undefined) fields.values[fields.values.length - 1] = current.image_name || null;
    const result = await db.query(`UPDATE exam_prep_questions SET
      subject_id = ?, subject_name = ?, topic = ?, difficulty = ?,
      question_type = ?, marks = ?, negative_marks = ?,
      question_text = ?, option_a = ?, option_b = ?, option_c = ?, option_d = ?,
      correct_answer = ?, explanation = ?, image_name = ?
      WHERE id = ?`, [...fields.values, req.params.id]);
    if (!result.affectedRows) return resourceNotFound(res);
    return res.json({ success: true, message: 'Question updated successfully.' });
  } catch (err) {
    console.error('[Admin API] Error updating question:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to update question' });
  }
}

/**
 * 9. DELETE /api/admin/questions/:id
 * Remove question from Exam Prep question bank
 */
export async function deleteAdminQuestion(req, res) {
  try {
    const { id } = req.params;
    const result = await db.query('DELETE FROM exam_prep_questions WHERE id = ?', [id]);
    if (!result.affectedRows) return resourceNotFound(res);
    return res.json({ success: true, message: 'Question removed from Exam Prep bank.' });
  } catch (err) {
    console.error('[Admin API] Error deleting question:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to delete question' });
  }
}

export async function bulkDeleteAdminQuestions(req, res) {
  const { examId, ids } = req.body || {};
  if (!supportedExam(examId) || !Array.isArray(ids) || !ids.length || ids.length > 100 ||
      ids.some(id => typeof id !== 'string' || !id.trim() || id.length > 100)) {
    return res.status(400).json({ success: false, message: 'Select up to 100 valid questions from one exam.' });
  }

  const questionIds = [...new Set(ids.map(id => id.trim()))];
  const placeholders = questionIds.map(() => '?').join(', ');
  try {
    const result = await db.query(
      `DELETE FROM exam_prep_questions WHERE exam_id = ? AND id IN (${placeholders})`,
      [examId, ...questionIds]
    );
    return res.json({ success: true, deletedCount: result.affectedRows });
  } catch (err) {
    console.error('[Admin API] Error deleting selected questions:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to delete selected questions.' });
  }
}

/**
 * 10. GET /api/admin/topics
 * Get unique topics grouped by subject
 */
export async function getAdminTopics(req, res) {
  try {
    const { examId = 'gate_cs', subjectId, source } = req.query;
    if (!supportedExam(examId)) return res.status(400).json({ success: false, message: 'Choose an exam.' });
    const [questions, saved] = await Promise.all([
      db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId]),
      db.query('SELECT * FROM exam_prep_topics WHERE exam_id = ?', [examId])
    ]);
    const matchesSubject = id => !subjectId || subjectId === 'all' || id === subjectId;
    const catalog = examSubjects(examId);

    const subjects = new Map();
    function group(id, name) {
      if (!subjects.has(id)) {
        subjects.set(id, { id, name: catalog.find(subject => subject.id === id)?.name || name || id, count: 0, topics: new Map() });
      }
      return subjects.get(id);
    }
    const questionSubjects = new Map(questions.map(q => [q.subject_id, q.subject_name]));
    for (const topic of saved) {
      if (matchesSubject(topic.subject_id)) {
        group(topic.subject_id, questionSubjects.get(topic.subject_id)).topics.set(topic.topic_key, { name: topic.name, count: 0 });
      }
    }
    const pyqPapers = new Map();
    for (const q of questions) {
      if (!matchesSubject(q.subject_id)) continue;
      if (source === 'pyq') {
        const pyq = readPyq(q.question_text, q.topic);
        if (!pyq) continue;
        pyqPapers.set(JSON.stringify([pyq.year, pyq.set]), { year: pyq.year, set: pyq.set });
      }
      const subject = group(q.subject_id, q.subject_name);
      subject.count += 1;
      const name = q.topic?.trim();
      if (name) {
        const key = name.toLowerCase();
        const topic = subject.topics.get(key) || { name, count: 0 };
        topic.count += 1;
        subject.topics.set(key, topic);
      }
    }

    const codes = await db.getQuestionSubjectCodes(subjects.keys());
    const groups = Array.from(subjects.values(), subject => ({ ...subject, code: codes.get(subject.id), topics: Array.from(subject.topics.values()) }));

    return res.json({
      success: true,
      topics: Object.fromEntries(groups.map(subject => [subject.id, subject.topics.map(topic => topic.name)])),
      pyqPapers: [...pyqPapers.values()],
      groups,
      subjectCodes: { ...subjectCodes, ...Object.fromEntries(groups.map(subject => [subject.id, subject.code])) }
    });
  } catch (err) {
    console.error('[Admin API] Error getting topics:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to retrieve topics' });
  }
}

export async function addAdminTopic(req, res) {
  try {
    const { examId, subjectId, name } = req.body || {};
    const topic = typeof name === 'string' ? name.trim() : '';
    if (!supportedExam(examId) || typeof subjectId !== 'string' || !subjectId || subjectId === 'all' || subjectId.length > 64 || !topic || topic.length > 150) {
      return res.status(400).json({ success: false, message: 'Choose a subject and enter a topic name up to 150 characters.' });
    }
    const catalog = examSubjects(examId);
    if (!catalog.some(subject => subject.id === subjectId)) {
      const questions = await db.query('SELECT * FROM exam_prep_questions WHERE exam_id = ?', [examId]);
      if (!questions.some(question => question.subject_id === subjectId)) {
        return res.status(400).json({ success: false, message: 'Choose a subject for this exam.' });
      }
    }
    const result = await db.query('INSERT IGNORE INTO exam_prep_topics (exam_id, subject_id, topic_key, name) VALUES (?, ?, ?, ?)',
      [examId, subjectId, topic.toLowerCase(), topic]);
    return res.status(result.affectedRows ? 201 : 200).json({ success: true, created: Boolean(result.affectedRows) });
  } catch (err) {
    console.error('[Admin API] Error saving topic:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to save topic.' });
  }
}

/**
 * 12. POST /api/admin/questions/generate-explanation
 * Generate a step-by-step academic explanation for a question with Gemini AI
 */
export async function generateAdminQuestionExplanation(req, res) {
  try {
    const { questionText, options, correctAnswer, subject, topic, questionType } = req.body;
    if (!questionText || !questionText.trim()) {
      return res.status(400).json({ success: false, message: 'Question text is required to generate an explanation.' });
    }

    const result = await generateQuestionExplanation({
      questionText: questionText.trim(),
      options: options || {},
      correctAnswer: correctAnswer ? correctAnswer.toString().trim() : 'A',
      subject: subject || '',
      topic: topic || '',
      questionType: questionType || 'MCQ'
    });

    return res.json({
      success: true,
      explanation: result.explanation
    });
  } catch (err) {
    console.error('[Admin API] Error generating AI explanation:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to generate explanation' });
  }
}

/**
 * 13. PATCH /api/admin/questions/:id/explanation
 * Directly update/save an explanation for a specific question
 */
export async function updateAdminQuestionExplanation(req, res) {
  try {
    const { id } = req.params;
    const { explanation } = req.body;

    if (explanation === undefined || explanation === null) {
      return res.status(400).json({ success: false, message: 'Explanation text is required.' });
    }

    await db.query(
      `UPDATE exam_prep_questions SET explanation = ? WHERE id = ?`,
      [explanation.trim(), id]
    );

    return res.json({
      success: true,
      message: 'Explanation updated successfully.',
      explanation: explanation.trim()
    });
  } catch (err) {
    console.error('[Admin API] Error updating explanation:', err.code || err.name);
    return res.status(500).json({ success: false, message: 'Failed to update explanation' });
  }
}
