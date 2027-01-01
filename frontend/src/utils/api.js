const API_BASE = '/api';

export async function fetchHealth() {
  try {
    const res = await fetch(`${API_BASE}/health`);
    return await res.json();
  } catch (err) {
    return { status: 'offline', error: err.message };
  }
}

// ================= WORKSPACES =================
export async function fetchWorkspaces() {
  const res = await fetch(API_BASE + '/workspaces');
  if (!res.ok) throw new Error('Failed to fetch workspaces');
  return await res.json();
}

export async function createWorkspace({ name, description, color, icon }) {
  const res = await fetch(`${API_BASE}/workspaces`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, color, icon })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to create workspace');
  }
  return await res.json();
}

export async function updateWorkspace(id, { name, description, color }) {
  const res = await fetch(`${API_BASE}/workspaces/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, color })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to update workspace');
  }
  return await res.json();
}

export async function deleteWorkspace(id) {
  const res = await fetch(`${API_BASE}/workspaces/${id}`, {
    method: 'DELETE'
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to delete workspace');
  }
  return await res.json();
}

// ================= SOURCES =================
export async function fetchSources(workspaceId) {
  const params = new URLSearchParams();
  if (workspaceId) params.append('workspaceId', workspaceId);
  const qs = params.toString();
  const url = qs ? `${API_BASE}/files?${qs}` : `${API_BASE}/files`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch sources');
  return await res.json();
}

export async function uploadFiles(fileList, workspaceId = 'ws_default') {
  const formData = new FormData();
  for (let i = 0; i < fileList.length; i++) {
    formData.append('files', fileList[i]);
  }

  const res = await fetch(`${API_BASE}/files/upload?workspaceId=${encodeURIComponent(workspaceId)}`, {
    method: 'POST',
    body: formData
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'File upload failed');
  }

  return await res.json();
}

export async function createNote({ title, content, workspaceId = 'ws_default' }) {
  const res = await fetch(`${API_BASE}/files/note`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, content, workspaceId })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to create note');
  }

  return await res.json();
}

export async function deleteSource(id) {
  const res = await fetch(`${API_BASE}/files/${id}`, {
    method: 'DELETE'
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to delete source');
  }

  return await res.json();
}

// ================= AI & CHAT =================
export async function generateQuiz({ sourceIds, difficulty, questionCount, workspaceId = 'ws_default' }) {
  const res = await fetch(`${API_BASE}/ai/generate-quiz`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sourceIds, difficulty, questionCount, workspaceId })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Quiz generation failed');
  }

  return await res.json();
}

export async function sendChatMessage({ sourceIds, messages, userQuery, workspaceId = 'ws_default', performanceContext }) {
  const res = await fetch(`${API_BASE}/ai/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sourceIds, messages, userQuery, workspaceId, performanceContext })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Chat request failed');
  }

  return await res.json();
}

export async function fetchChatHistory(workspaceId = 'ws_default') {
  let url = `${API_BASE}/ai/chat-history?workspaceId=${encodeURIComponent(workspaceId)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch chat history');
  return await res.json();
}

export async function clearChatHistory(workspaceId = 'ws_default') {
  let url = `${API_BASE}/ai/chat-history?workspaceId=${encodeURIComponent(workspaceId)}`;
  const res = await fetch(url, {
    method: 'DELETE'
  });
  if (!res.ok) throw new Error('Failed to clear chat history');
  return await res.json();
}

// ================= EXAM HISTORY =================
export async function fetchExamHistory(options = 'ws_default') {
  let url = `${API_BASE}/history`;
  if (typeof options === 'string') {
    url += `?workspaceId=${encodeURIComponent(options)}`;
  } else {
    const { workspaceId = 'ws_default', category } = options || {};
    url += `?workspaceId=${encodeURIComponent(workspaceId)}`;
    if (category) url += `&category=${encodeURIComponent(category)}`;
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch exam history');
  return await res.json();
}

export async function saveExamAttempt({
  workspaceId = 'ws_default',
  quiz,
  userAnswers,
  questionTimes,
  timeTakenSeconds,
  category = null
}) {
  const res = await fetch(`${API_BASE}/history`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      workspaceId,
      quiz,
      userAnswers,
      questionTimes,
      timeTakenSeconds,
      category
    })
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to save exam history');
  }

  return await res.json();
}

export async function deleteExamAttempt(id) {
  const res = await fetch(`${API_BASE}/history/${id}`, {
    method: 'DELETE'
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || 'Failed to delete exam history record');
  }

  return await res.json();
}

// ================= AUTHENTICATION & CANDIDATE ACCESS =================
export async function authSignup(data) {
  const res = await fetch(`${API_BASE}/auth/signup`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Signup failed');
  return json;
}

export async function authLogin(data, { admin = false } = {}) {
  const res = await fetch(`${API_BASE}/auth/${admin ? 'admin/' : ''}login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Login failed');
  return json;
}

export async function authGoogleLogin(data) {
  const res = await fetch(`${API_BASE}/auth/google`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Google sign-in failed');
  return json;
}

export async function authForgotPassword({ email }) {
  const res = await fetch(`${API_BASE}/auth/forgot-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Failed to send OTP');
  return json;
}

export async function authVerifyOtp({ email, otp }) {
  const res = await fetch(`${API_BASE}/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, otp })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Invalid or expired OTP');
  return json;
}

export async function authResetPassword({ email, otp, newPassword }) {
  const res = await fetch(`${API_BASE}/auth/reset-password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, otp, newPassword })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Password reset failed');
  return json;
}

// ================= EXAM PREP DATABASE =================
export async function fetchExamPrepQuestions(params = {}) {
  const qs = new URLSearchParams();
  if (params.subjectId) qs.append('subjectId', params.subjectId);
  if (params.examId) qs.append('examId', params.examId);
  if (params.difficulty) qs.append('difficulty', params.difficulty);
  if (params.limit) qs.append('limit', params.limit);
  const qStr = qs.toString();
  const url = qStr ? `${API_BASE}/examprep/questions?${qStr}` : `${API_BASE}/examprep/questions`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch exam prep questions');
  return await res.json();
}

export async function fetchExamPrepSubjects(examId = 'gate_cs') {
  const res = await fetch(`${API_BASE}/examprep/subjects?examId=${encodeURIComponent(examId)}`);
  if (!res.ok) throw new Error('Failed to fetch exam prep subjects');
  return await res.json();
}

export function generateExamPrepTest(data, password) {
  return examPrepRequest('/examprep/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }, password);
}

export function fetchExamPrepPayments(signal) {
  return examPrepRequest('/examprep/payments', { signal });
}

export function createExamPrepOrder(questionCount) {
  return examPrepRequest('/examprep/payments/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questionCount })
  });
}

export function confirmExamPrepPayment(id, payment = {}) {
  return examPrepRequest('/examprep/payments/' + encodeURIComponent(id) + '/confirm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payment)
  });
}

export const fetchPyqPapers = (examId, manage, signal) => examPrepRequest(
  (manage ? '/admin' : '/examprep') + '/pyq-papers?examId=' + encodeURIComponent(examId), { signal, cache: 'no-store' });

export const startPyqPaper = (data, signal) => examPrepRequest('/examprep/pyq-papers/start', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal
});

export const savePyqPaper = (data, password) => examPrepRequest('/admin/pyq-papers', {
  method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
}, password);

export const importGatePaper = (paper, password) => examPrepRequest('/admin/pyq-papers/import', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...paper, examId: 'gate_cs' })
}, password);

export async function fetchExamPrepTests(examId = 'gate_cs') {
  const res = await fetch(`${API_BASE}/examprep/tests?examId=${encodeURIComponent(examId)}`);
  if (!res.ok) throw new Error('Failed to fetch exam prep tests');
  return await res.json();
}

export function deleteExamPrepTest(id, password) {
  return examPrepRequest(`/examprep/tests/${encodeURIComponent(id)}`, { method: 'DELETE' }, password);
}

export const editPublishedTest = (id, data, password) => examPrepRequest('/admin/tests/' + encodeURIComponent(id), {
  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
}, password);

// ================= ADMIN COMMAND CENTER =================
export async function fetchAdminStudents(examId) {
  const query = examId ? '?examId=' + encodeURIComponent(examId) : '';
  const res = await fetch(`${API_BASE}/admin/students${query}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch students data');
  return await res.json();
}

export async function fetchStudentPerformance(userId, examId) {
  const query = examId ? '?examId=' + encodeURIComponent(examId) : '';
  const res = await fetch(`${API_BASE}/admin/students/${encodeURIComponent(userId)}/performance${query}`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch student performance');
  return await res.json();
}

export const reportExamPrepQuestion = (questionId, payload) => examPrepRequest('/examprep/questions/' + encodeURIComponent(questionId) + '/reports', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload)
});
export const fetchQuestionReports = filters => examPrepRequest('/admin/question-reports?' + new URLSearchParams(filters), { cache: 'no-store' });
export const resolveQuestionReport = (id, password) => examPrepRequest('/admin/question-reports/' + encodeURIComponent(id) + '/resolve', { method: 'PATCH' }, password);
export const fetchCandidateMessages = filters => examPrepRequest('/admin/candidate-messages?' + new URLSearchParams(filters), { cache: 'no-store' });
export const resolveCandidateMessage = (examId, id, password, resolved = true) => examPrepRequest(
  '/admin/candidate-messages/' + encodeURIComponent(examId) + '/' + encodeURIComponent(id) + '/resolve',
  { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resolved }) }, password
);

export const saveQuestionImportance = (examId, id, important, password) => examPrepRequest(
  '/admin/questions/' + encodeURIComponent(id) + '/importance',
  { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ examId, important }) }, password
);

export async function fetchAdminQuestions(params = {}) {
  const qs = new URLSearchParams();
  if (params.questionId) qs.append('questionId', params.questionId);
  if (params.examId) qs.append('examId', params.examId);
  if (params.subjectId) qs.append('subjectId', params.subjectId);
  if (params.topic) qs.append('topic', params.topic);
  if (params.difficulty) qs.append('difficulty', params.difficulty);
  if (params.questionType) qs.append('questionType', params.questionType);
  if (params.negativeMarking) qs.append('negativeMarking', params.negativeMarking);
  if (params.source) qs.append('source', params.source);
  if (params.pyqYear) qs.append('pyqYear', params.pyqYear);
  if (params.pyqSet) qs.append('pyqSet', params.pyqSet);
  if (params.search) qs.append('search', params.search);
  if (params.page) qs.append('page', params.page);
  if (params.limit) qs.append('limit', params.limit);
  const qStr = qs.toString();
  const url = qStr ? `${API_BASE}/admin/questions?${qStr}` : `${API_BASE}/admin/questions`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch admin questions');
  return await res.json();
}

export function createAdminQuestion(data, password) {
  return examPrepRequest('/admin/questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }, password);
}

export function bulkCreateAdminQuestions(questions, examId = 'gate_cs', password) {
  return examPrepRequest('/admin/questions/bulk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questions, examId })
  }, password);
}

export function updateAdminQuestion(id, data, password) {
  return examPrepRequest(`/admin/questions/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  }, password);
}

export async function generateAdminExplanation(data) {
  const res = await fetch(`${API_BASE}/admin/questions/generate-explanation`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.message || 'Failed to generate explanation');
  return json;
}

export function updateAdminQuestionExplanation(id, explanation, password) {
  return examPrepRequest(`/admin/questions/${encodeURIComponent(id)}/explanation`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ explanation })
  }, password);
}

export function deleteAdminQuestion(id, password) {
  return examPrepRequest(`/admin/questions/${encodeURIComponent(id)}`, { method: 'DELETE' }, password);
}

export function bulkDeleteAdminQuestions(examId, ids, password) {
  return examPrepRequest('/admin/questions/bulk', {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ examId, ids })
  }, password);
}

export async function fetchAdminTopics(subjectId = null, examId = 'gate_cs', source = '') {
  const qs = new URLSearchParams();
  if (source) qs.append('source', source);
  if (examId) qs.append('examId', examId);
  if (subjectId) qs.append('subjectId', subjectId);
  const url = `${API_BASE}/admin/topics?${qs.toString()}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Failed to fetch topics');
  return await res.json();
}

export const addAdminTopic = (examId, subjectId, name, password) => examPrepRequest('/admin/topics', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ examId, subjectId, name })
}, password);

export const fetchOwnStudentProfile = () => examPrepRequest('/auth/profile', { cache: 'no-store' });
export const updateOwnStudentProfile = values => examPrepRequest('/auth/profile', {
  method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values)
});
export const fetchPracticeActivity = () => examPrepRequest('/examprep/practice-activity', { cache: 'no-store' });
export const syncBookmarks = payload => examPrepRequest('/examprep/bookmarks/sync', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
});
export const fetchGenerationReadiness = (examId, signal) => examPrepRequest(
  '/examprep/generation-readiness?examId=' + encodeURIComponent(examId), { cache: 'no-store', signal }
);
export const fetchCoinLeaderboard = (examId, signal) => examPrepRequest(
  '/examprep/leaderboard?examId=' + encodeURIComponent(examId), { cache: 'no-store', signal }
);
export const savePracticeActivity = ({ id, attempted, correct, skipped, questionSeconds, examId, completedAt, questionIds, answers }) => examPrepRequest('/examprep/practice-activity', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, attempted, correct, skipped, questionSeconds, examId, completedAt, questionIds, answers })
});

export async function authSession() {
  const res = await fetch(API_BASE + '/auth/session');
  if (res.status === 401) return null;
  if (!res.ok) throw new Error('Could not restore your session.');
  return (await res.json()).user;
}

export async function authLogout() {
  const res = await fetch(API_BASE + '/auth/logout', { method: 'POST' });
  if (!res.ok) throw new Error('Could not sign out. Please try again.');
}

export async function authGoogleConfig() {
  const res = await fetch(API_BASE + '/auth/google/config');
  if (!res.ok) throw new Error('Could not load Google sign-in.');
  return (await res.json()).clientId;
}

async function examPrepRequest(path, init, password) {
  if (password !== undefined) {
    init = { ...init, headers: { ...init.headers, 'X-Admin-Password': encodeURIComponent(password) } };
  }
  const response = await fetch(API_BASE + path, init);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.message || 'The request could not be completed.');
    error.code = body.code;
    throw error;
  }
  return body;
}

function imageForm(file) {
  const form = new FormData();
  form.append('file', file);
  return form;
}

export const extractAdminQuestion = file => examPrepRequest('/admin/questions/extract', { method: 'POST', body: imageForm(file) });
export const uploadAdminQuestionImage = (file, password) => examPrepRequest('/admin/question-images', { method: 'POST', body: imageForm(file) }, password);
export const fetchExamDashboard = examId => examPrepRequest('/examprep/dashboards/' + encodeURIComponent(examId), { cache: 'no-store' });
export const saveExamDashboardStatus = (examId, status, password) => examPrepRequest(
  '/admin/dashboards/' + encodeURIComponent(examId) + '/visibility',
  { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) }, password
);
export const saveExamDashboard = (examId, data, password) => examPrepRequest('/admin/dashboards/' + encodeURIComponent(examId), {
  method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
}, password);
export const fetchLibraryResources = (examId = 'gate_cs') => examPrepRequest('/examprep/library?examId=' + encodeURIComponent(examId), { cache: 'no-store' });
export const saveAdminLibraryResource = (form, id, password) => examPrepRequest('/admin/library' + (id ? '/' + encodeURIComponent(id) : ''), {
  method: id ? 'PUT' : 'POST', body: form
}, password);
export const deleteAdminLibraryResource = (id, password) => examPrepRequest('/admin/library/' + encodeURIComponent(id), { method: 'DELETE' }, password);

export async function fetchLibraryPage(id, page, signal) {
  const res = await fetch(`${API_BASE}/examprep/library/${encodeURIComponent(id)}/pages/${page}`, { cache: 'no-store', signal });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.message || 'Could not load this page.');
  }
  const pageCount = Number(res.headers.get('X-Library-Page-Count'));
  if (!Number.isSafeInteger(pageCount) || pageCount < page || !res.headers.get('Content-Type')?.startsWith('image/png')) {
    throw new Error('The Library reader returned an invalid page.');
  }
  return { image: await res.blob(), pageCount };
}
