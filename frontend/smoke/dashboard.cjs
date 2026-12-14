// The browser sees the real production bundle, with isolated fixture API responses.
// No user credentials, third-party analytics or live service calls are needed.
const assert = require('node:assert/strict');
const { mkdirSync, existsSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright-core');

const dist = path.resolve(__dirname, '../dist');
const base = 'http://localhost:4173';
const shots = 'dashboard-preview';
const now = Date.now();
const question = {
  id: 'os-1', subjectId: 'os', subjectName: 'Operating Systems', topic: 'Virtual memory',
  question: 'In a 32-bit system, how many bits are in a virtual address?', important: true,
  correctAnswer: 'B', options: ['16', '32', '64', '128'], difficulty: 'Medium', explanation: 'The address width is 32 bits.'
};
const other = { ...question, id: 'db-1', subjectId: 'dbms', subjectName: 'DBMS', topic: 'Candidate keys',
  important: false, question: 'Which key uniquely identifies a row?' };
const test = { id: 'test-1', title: 'Operating Systems mock', questions: [question], subjectIds: 'os', timeLimitMinutes: 10 };
const attempt = { id: 'attempt-1', quiz_id: test.id, category: 'examprep', quiz_title: test.title,
  submitted_at: new Date(now - 86400000).toISOString(), quiz: { ...test, sessionId: 'abc', track: 'gate_cs', questions: [question, other] },
  userAnswers: { 'os-1': 'A', 'db-1': 'B' }, total_questions: 2, attempted_count: 2, correct_count: 1, accuracy_percentage: 50, time_taken_seconds: 65 };

function dataFor(url, role) {
  const user = { id: 'demo', role, name: 'Demo learner', mobileNumber: '0000000000', targetExam: 'GATE CS / IT' };
  const routes = {
    '/auth/session': { user },
    '/auth/profile': { attempts: [], practiceActivity: [], summary: { totalTests: 0, totalAttempted: 0, avgAccuracy: 0, totalTimeSpent: 0 } },
    '/workspaces': { workspaces: [{ id: 'ws_default', name: 'Study notes' }, { id: 'ws_next', name: 'Second notebook' }] },
    '/files': { sources: [] }, '/ai/chat-history': { messages: [] },
    '/history': { history: url.searchParams.get('category') === 'examprep' ? [attempt] : [] },
    '/examprep/dashboards': { exams: [], visibility: {} },
    '/examprep/subjects': { subjects: [] }, '/examprep/tests': { tests: [test] },
    '/examprep/questions': { questions: [question, other] },
    '/examprep/library': { resources: [] },
    '/examprep/leaderboard': { coins: 56, milestone: 10000, entries: [], answered: [] },
    '/examprep/practice-activity': { activity: [6, 12, 9, 3, 8, 2, 6].map((attempted, i) =>
      ({ id: 'day-' + i, attempted, correct: attempted - 1, completedAt: now - (6 - i) * 86400000, examId: 'gate_cs' })) },
    '/admin/questions': { questions: [], total: 0 }, '/admin/topics': { groups: [] },
    '/admin/candidate-messages': { openCount: 3, messages: [], totalCount: 3 }
  };
  return routes[url.pathname.slice(4)] || { dashboard: { heading: 'Exam overview', summary: 'A sample course', announcement: '' } };
}

async function exercise(browser, width, height) {
  let role = 'student';
  const page = await browser.newPage({ viewport: { width, height }, timezoneId: 'Asia/Kolkata' });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  let failBank = false;
  const submissions = [];
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    if (url.pathname.startsWith('/api/')) {
      if (url.pathname === '/api/history' && route.request().method() === 'POST') {
        submissions.push(route.request().postDataJSON());
        return route.fulfill({ status: 201, json: { success: true, attemptId: 'saved-attempt' } });
      }
      if (failBank && url.pathname === '/api/examprep/questions') return route.fulfill({ status: 503, json: {} });
      return route.fulfill({ json: { success: true, ...dataFor(url, role) } });
    }
    if (url.pathname.startsWith('/_vercel/')) return route.fulfill({ status: 204 });
    const asset = path.resolve(dist, '.' + url.pathname);
    if (!asset.startsWith(dist + path.sep) || !existsSync(asset) || !url.pathname.startsWith('/assets/')) {
      return route.fulfill({ path: path.join(dist, 'index.html'), contentType: 'text/html' });
    }
    return route.fulfill({ path: asset, contentType: asset.endsWith('.css') ? 'text/css' : 'text/javascript' });
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const nav = name => page.getByRole('navigation', { name: 'Exam Prep sections' }).getByRole('link', { name, exact: true });
  async function layout(label) {
    const overflow = await page.evaluate(() => [...document.querySelectorAll('html, .prep-main, .admin-content, .admin-toolbar, .prep-navigation, .study-overview, .prep-modes')]
      .filter(el => el.scrollWidth > el.clientWidth + 2).map(el => [el.className || el.nodeName, el.scrollWidth, el.clientWidth]));
    assert.deepEqual(overflow, [], label + ' overflow: ' + JSON.stringify(overflow));
    if ((label === 'overview' || label === 'admin') && (width === 390 || width === 1366)) {
      const preview = await page.screenshot({ type: 'jpeg', quality: 55 });
      for (const line of preview.toString('base64').match(/.{1,2000}/g)) console.log('LAYOUT ' + label + '-' + width + '.png ' + line);
    }
    if (width === 390 || width === 1366) await page.screenshot({ path: shots + '/' + label + '-' + width + '.png' });
  }
  try {
    await page.goto(base + '/examprep');
    await button('Practice Virtual memory').waitFor();
    await layout('overview');
    await button('Use dark theme').click();
    await page.waitForSelector('html[data-theme="dark"]');
    await layout('dark');
    await button('Use light theme').click();
    await nav('Practice').click();
    await button('Analytics').waitFor();
    await button('Recommended').click();
    await page.getByText('Recommended questions', { exact: true }).waitFor();
    await button('Saved questions').click();
    await page.getByText(/Use Mark as important/).waitFor();
    await layout('practice');
    await page.goBack();
    await page.getByText('Recommended questions', { exact: true }).waitFor();
    await button('Practice 1 question').click();
    await page.getByRole('paragraph').filter({ hasText: question.question }).waitFor();
    await page.getByRole('radio').nth(1).check();
    await page.getByLabel('Mark as important').check();
    await button('Check answer').click();
    await page.getByText('Correct', { exact: true }).waitFor();
    await page.reload();
    await button('View results').click();
    await page.getByText('Practice results', { exact: true }).waitFor();
    await page.goBack();
    await button('Saved questions').click();
    await button('Practice 1 question').waitFor();
    await nav('Progress').click();
    await button('Ask the AI Tutor').click();
    await page.waitForURL('**/tools?tool=tutor');
    await page.reload();
    await page.locator('button[aria-pressed=true]').filter({ hasText: 'AI Tutor' }).waitFor();
    await page.goBack();
    await button('Subject analytics').waitFor();
    await page.goForward();
    await button('Study to-do list').click();
    await button('Add task').click();
    const task = 'Revise page replacement';
    await page.getByLabel('Task name').fill(task);
    await button('Save task').click();
    const completed = page.getByRole('checkbox', { name: task });
    await completed.check();
    await page.reload();
    await completed.waitFor();
    assert.ok(await completed.isChecked());
    await button('Delete ' + task).click();
    await completed.waitFor({ state: 'detached' });
    await nav('Library').click();
    await page.getByText('No notes published yet.').waitFor();
    await button('My profile').click();
    await button('Edit profile').waitFor();
    await layout('profile');
    failBank = true;
    await page.goto(base + '/examprep');
    await button('Retry questions').waitFor();
    failBank = false;
    await button('Retry questions').click();
    await button('Start practice').waitFor();
    await page.getByText('Practice Candidate keys with 1 question.', { exact: true }).waitFor();
    assert.equal(await button('Retry questions').count(), 0);
    await nav('Practice').click();
    await button('Retake').waitFor();
    await page.getByLabel('Search practice tests').fill('no matching mock');
    await button('Clear search').click();
    await button('Retake').click();
    const correct = page.getByRole('radio').nth(1);
    await correct.check();
    await button('Leave exam').click();
    await nav('Overview').click();
    await button('Resume mock').click();
    await page.reload();
    await correct.waitFor();
    assert.ok(await correct.isChecked());
    await button('Submit exam').click();
    await button('Yes, Submit Paper').click();
    await page.getByText('Exam results', { exact: true }).waitFor();
    assert.equal(submissions.length, 1);
    assert.equal(submissions[0].userAnswers[question.id], 'B');
    assert.equal(submissions[0].category, 'examprep');
    role = 'admin';
    await page.goto(base + '/admin');
    await page.locator('#question-bank-title').waitFor();
    await layout('admin');
    const select = page.getByLabel('Admin section', { exact: true });
    if (await select.isVisible()) await select.selectOption('dashboard');
    else await button('Dashboard Settings').click();
    await page.getByLabel('Exam dashboard', { exact: true }).selectOption('ssc_chsl');
    await page.getByRole('heading', { name: 'SSC CHSL dashboard' }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'SSC CHSL dashboard' }).waitFor();
    await page.goBack();
    await page.getByRole('heading', { name: 'GATE CS / IT dashboard' }).waitFor();
    await button('Student view').click();
    await nav('Practice').waitFor();
    assert.deepEqual(errors, []);
    console.log('Dashboard checks passed at', width, 'x', height);
  } catch (err) {
    await page.screenshot({ path: shots + '/failure-' + width + '.png' });
    console.error(width, page.url(), errors, (await page.locator('body').innerText()).slice(0, 700));
    throw err;
  } finally { await page.close(); }
}

async function run() {
  mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  try {
    const results = await Promise.allSettled([[390, 844], [1366, 900], [320, 640], [768, 1024]]
      .map(([width, height]) => exercise(browser, width, height)));
    const failures = results.filter(result => result.status === 'rejected');
    if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'Dashboard checks failed');
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
