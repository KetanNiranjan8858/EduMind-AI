import assert from 'node:assert/strict';
import { test } from 'node:test';
import db from '../src/config/db.js';
import { getWorkspaces } from '../src/controllers/workspaceController.js';

test('storage errors keep private database details out of responses and logs', async t => {
  const log = t.mock.method(console, 'error', () => {});
  t.mock.method(db, 'query', async () => {
    throw Object.assign(new Error('private database details'), { code: 'ER_FIXTURE' });
  });
  const res = {
    status(status) { this.statusCode = status; return this; },
    json(body) { this.body = body; }
  };
  await getWorkspaces({ user: { id: 'student' } }, res);
  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, { success: false, message: 'Failed to fetch workspaces' });
  assert.equal(log.mock.calls[0].arguments.at(-1), 'ER_FIXTURE');
});

test('AI Studio uses stored notes, rejects incomplete quizzes and hides provider diagnostics', async t => {
  const previous = process.env.GEMINI_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previous;
  });
  process.env.GEMINI_API_KEY = 'fixture-key';
  const log = t.mock.method(console, 'error', () => {});
  const modelQuiz = {
    quizTitle: 'Fixture quiz',
    questions: [{ question: 'Choose one.', options: ['A. 1', 'B. 2', 'C. 3', 'D. 4'], correctAnswer: 'a' }]
  };
  const provider = t.mock.method(globalThis, 'fetch', async () => Response.json({
    candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(modelQuiz) }] } }]
  }));
  const { generateQuiz, chatWithDocuments } = await import('../src/services/geminiService.js');
  const sources = [{ is_note: true, original_name: 'fixture.txt', note_content: 'Stored fixture note.' }];
  assert.equal(await generateQuiz({ sources: [...sources, { is_note: true, note_content: '' }] }), null);
  assert.equal(provider.mock.callCount(), 0);
  const quiz = await generateQuiz({ sources, questionCount: 1 });
  assert.equal(quiz?.questions[0].correctAnswer, 'A');
  assert.equal(quiz.questions[0].id, 1);
  assert.equal(await generateQuiz({ sources, questionCount: 2 }), null);
  provider.mock.mockImplementation(async () => Response.json({ error: { message: 'private provider details' } }, { status: 400 }));
  const response = await chatWithDocuments({ sources, userQuery: 'Test' });
  assert.equal(response.error, true);
  assert.doesNotMatch(response.reply, /private provider details/);
  assert.ok(log.mock.calls.every(call => call.arguments.every(arg => typeof arg !== 'object')));
});
