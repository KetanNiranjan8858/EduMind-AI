import nodemailer from 'nodemailer';

export function emailConfigured() {
  return Boolean(
    (process.env.BREVO_API_KEY?.trim() && process.env.RESET_EMAIL_FROM?.trim()) ||
    (process.env.EMAIL_USER && process.env.EMAIL_PASS)
  );
}

export async function sendOtpEmail({ toEmail, otp }) {
  const subject = 'EduMind AI password reset';
  const message = 'Your EduMind AI password reset code is ' + otp + '. It expires in 10 minutes. If you did not request it, ignore this email.';
  return sendEmail({ toEmail, subject, message });
}

function supportRecipient() {
  return process.env.SUPPORT_EMAIL?.trim() || process.env.RESET_EMAIL_FROM?.trim() || process.env.EMAIL_USER?.trim();
}

export function supportEmailConfigured() {
  return emailConfigured() && Boolean(supportRecipient());
}

export function sendSupportEmail({ email, category, message, examId }) {
  const examName = examId === 'ssc_chsl' ? 'SSC CHSL' : 'GATE CS / IT';
  return sendEmail({
    toEmail: supportRecipient(),
    replyTo: email,
    subject: examName + ' | EduMind AI candidate ' + category.toLowerCase(),
    message: 'Reply to: ' + email + '\n\n' + message
  });
}

async function sendEmail({ toEmail, subject, message, replyTo }) {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const from = process.env.RESET_EMAIL_FROM?.trim();
  if (apiKey && from) {
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      redirect: 'error',
      headers: { 'api-key': apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'EduMind AI', email: from },
        to: [{ email: toEmail }],
        ...(replyTo && { replyTo: { email: replyTo } }),
        subject,
        textContent: message
      }),
      signal: AbortSignal.timeout(10_000)
    });
    await response.body?.cancel();
    if (!response.ok) {
      console.error('[EduMind Mailer] Brevo rejected an email.', { status: response.status });
      throw new Error(`Brevo rejected the email (HTTP ${response.status}).`);
    }
    return;
  }

  const { EMAIL_USER: user, EMAIL_PASS: pass } = process.env;
  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  await transporter.sendMail({
    from: { name: 'EduMind AI', address: user },
    to: toEmail,
    replyTo,
    subject,
    text: message
  });
}
