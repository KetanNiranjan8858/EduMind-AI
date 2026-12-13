import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import express from 'express';
import supportRoutes from '../src/routes/supportRoutes.js';
import db from '../src/config/db.js';

test('candidate messages go to the support inbox with the candidate as Reply-To', async t => {
  const saved = new Map(['BREVO_API_KEY', 'RESET_EMAIL_FROM', 'SUPPORT_EMAIL'].map(key => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.BREVO_API_KEY = 'fixture-key';
  process.env.RESET_EMAIL_FROM = 'sender@example.test';
  process.env.SUPPORT_EMAIL = 'support@example.test';

  const app = express();
  app.use((req, _res, next) => {
    req.userId = 'support-fixture-user';
    next();
  });
  app.use('/support', supportRoutes);
  const listener = app.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  t.after(() => new Promise(resolve => listener.close(resolve)));

  const nativeFetch = globalThis.fetch;
  const savedMessage = t.mock.method(db, 'query', async sql => sql.startsWith('SELECT')
    ? [{ id: 'support-fixture-user', email: 'candidate@example.test' }]
    : { affectedRows: 1 });
  const providerRequests = [];
  t.mock.method(globalThis, 'fetch', (url, options) => {
    assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
    providerRequests.push(JSON.parse(options.body));
    return Promise.resolve(new Response('{}', { status: 201 }));
  });
  const url = 'http://127.0.0.1:' + listener.address().port + '/support';
  const post = body => nativeFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  assert.equal((await post({ email: 'invalid', message: 'This cannot be sent.' })).status, 400);
  assert.equal(providerRequests.length, 0);
  const response = await post({
    email: 'candidate@example.test', category: 'Problem', message: 'I cannot resume my mock test.', examId: 'ssc_chsl'
  });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { success: true });
  const inserts = savedMessage.mock.calls.filter(call => call.arguments[0].startsWith('INSERT'));
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0].arguments[1][1], 'ssc_chsl');
  assert.deepEqual(providerRequests[0].to, [{ email: 'support@example.test' }]);
  assert.deepEqual(providerRequests[0].replyTo, { email: 'candidate@example.test' });
  assert.match(providerRequests[0].textContent, /I cannot resume my mock test/);
  assert.match(providerRequests[0].subject, /SSC CHSL/);
});
