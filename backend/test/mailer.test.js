import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emailConfigured, sendOtpEmail } from '../src/utils/mailer.js';

test('password reset codes can be sent through Brevo over HTTPS', async t => {
  const vars = { BREVO_API_KEY: 'fixture-key', RESET_EMAIL_FROM: 'sender@example.test', EMAIL_USER: '', EMAIL_PASS: '' };
  const previous = new Map(Object.keys(vars).map(key => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  Object.assign(process.env, vars, { RESET_EMAIL_FROM: '' });
  assert.equal(emailConfigured(), false);
  process.env.RESET_EMAIL_FROM = vars.RESET_EMAIL_FROM;
  assert.equal(emailConfigured(), true);

  const toEmail = 'candidate@example.test';
  const otp = '123456';
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('{}', { status: 201 }));
  await sendOtpEmail({ toEmail, otp });
  assert.equal(request.mock.callCount(), 1);
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(options.headers['api-key'], vars.BREVO_API_KEY);
  const body = JSON.parse(options.body);
  assert.equal(body.sender.email, vars.RESET_EMAIL_FROM);
  assert.deepEqual(body.to, [{ email: toEmail }]);
  assert.match(body.textContent, /123456/);

  request.mock.mockImplementation(async () => new Response('{}', { status: 401 }));
  await assert.rejects(sendOtpEmail({ toEmail, otp }), /HTTP 401/);
});
