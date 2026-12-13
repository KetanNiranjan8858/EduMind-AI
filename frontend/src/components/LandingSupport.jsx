import React, { useState } from 'react';
import { ChevronDown, MessageSquare } from 'lucide-react';
import { examTracks } from '../data/examTracks';

export default function LandingSupport({ email, examId }) {
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);

  async function sendMessage(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const payload = Object.fromEntries(new FormData(form));
    setSending(true);
    setNotice(null);
    try {
      const response = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.message || 'Your message could not be sent.');
      form.reset();
      setNotice({ text: 'Message sent. We’ll reply to the email you provided.' });
    } catch (error) {
      setNotice({ error: true, text: error instanceof SyntaxError ? 'Messaging is temporarily unavailable. Please try again.' : error.message });
    } finally {
      setSending(false);
    }
  }

  return (
    <details className="landing-support">
      <summary>
        <MessageSquare size={20} aria-hidden="true" />
        <span>Suggestions &amp; enquiries</span>
        <ChevronDown size={19} aria-hidden="true" />
      </summary>
      <form onSubmit={sendMessage}>
        <div className="landing-support-fields">
          <label>Exam dashboard
            <select name="examId" defaultValue={examId} required>
              {examTracks.map(exam => <option key={exam.id} value={exam.id}>{exam.name}</option>)}
            </select>
          </label>
          <label>Message type
            <select name="category" defaultValue="Enquiry">
              <option>Enquiry</option>
              <option>Problem</option>
              <option>Suggestion</option>
            </select>
          </label>
          <label>Your email
            <input name="email" type="email" autoComplete="email" defaultValue={email || ''} maxLength={254} required />
          </label>
        </div>
        <label>Message
          <textarea name="message" rows={4} minLength={10} maxLength={2000} required />
        </label>
        <button className="landing-primary" type="submit" disabled={sending}>{sending ? 'Sending…' : 'Send message'}</button>
        {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      </form>
    </details>
  );
}
