import nodemailer from 'nodemailer';

export function emailConfigured() {
  return Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
}

export async function sendOtpEmail({ toEmail, otp }) {
  const { EMAIL_USER: user, EMAIL_PASS: pass } = process.env;
  const transporter = nodemailer.createTransport({ service: 'gmail', auth: { user, pass } });
  await transporter.sendMail({
    from: { name: 'EduMind AI', address: user },
    to: toEmail,
    subject: 'EduMind AI password reset',
    text: 'Your EduMind AI password reset code is ' + otp + '. It expires in 10 minutes. If you did not request it, ignore this email.'
  });
}
