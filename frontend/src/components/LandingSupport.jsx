import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { candidateExamTracks } from '../data/examTracks';

export default function LandingSupport({ currentUser, examId, onSignIn }) {
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState(null);
  const returningFromSignIn = useRef(false);
  const headingRef = useRef(null);

  useEffect(() => {
    if (!currentUser || !returningFromSignIn.current) return;
    returningFromSignIn.current = false;
    headingRef.current?.focus();
  }, [currentUser]);

  async function sendMessage(event) {
    event.preventDefault();
    if (!currentUser) return;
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
    <section className="landing-support" aria-labelledby="landing-support-title">
      <header>
        <div>
          <h2 id="landing-support-title" ref={headingRef} tabIndex={-1}>Suggestions &amp; enquiries</h2>
          <p>Ask a question, report a problem or suggest a feature.</p>
        </div>
        {!currentUser && (
          <button className="landing-primary" type="button" onClick={() => {
            returningFromSignIn.current = true;
            onSignIn();
          }}>Sign in to message <ArrowRight size={17} aria-hidden="true" /></button>
        )}
      </header>
      {currentUser && <form onSubmit={sendMessage}>
        <fieldset>
          <div className="landing-support-fields" key={currentUser?.id + ':' + examId}>
            <label>Exam dashboard
              <select name="examId" defaultValue={examId} required>
                {candidateExamTracks().map(exam => <option key={exam.id} value={exam.id}>{exam.name}</option>)}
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
              <input name="email" type="email" autoComplete="email" defaultValue={currentUser?.email || ''} maxLength={254} required />
            </label>
          </div>
          <label>Message
            <textarea name="message" rows={4} minLength={10} maxLength={2000} required />
          </label>
          <button className="landing-primary" type="submit" disabled={sending}>{sending ? 'Sending…' : 'Send message'}</button>
        </fieldset>
        {notice && <p role={notice.error ? 'alert' : 'status'}>{notice.text}</p>}
      </form>}
    </section>
  );
}
