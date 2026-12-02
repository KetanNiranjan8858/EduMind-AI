import React, { createContext, useContext, useEffect, useRef, useState } from 'react';

const AdminPasswordContext = createContext(null);

export function useAdminPasswordConfirmation() {
  return useContext(AdminPasswordContext);
}

export function AdminPasswordConfirmation({ account, children }) {
  const dialog = useRef(null);
  const pending = useRef(null);
  const [description, setDescription] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function confirm(description, action) {
    if (account.authProvider === 'google') {
      return Promise.reject(new Error('Sign in with a password-based administrator account to make this change.'));
    }
    if (pending.current) return Promise.reject(new Error('Complete the open confirmation first.'));
    return new Promise((resolve, reject) => {
      pending.current = { action, resolve, reject };
      setDescription(description);
      setError('');
      setPassword('');
      dialog.current.showModal();
    });
  }

  function close() {
    pending.current = null;
    setPassword('');
    setBusy(false);
    dialog.current.close();
  }

  function cancel() {
    if (busy || !pending.current) return;
    pending.current.reject(new DOMException('Change cancelled.', 'AbortError'));
    close();
  }

  useEffect(() => () => {
    pending.current?.reject(new DOMException('Change cancelled.', 'AbortError'));
    pending.current = null;
  }, []);

  async function submit(event) {
    event.preventDefault();
    const request = pending.current;
    if (busy || !request) return;
    setBusy(true);
    setError('');
    setPassword('');
    try {
      const result = await request.action(password);
      if (pending.current !== request) return;
      request.resolve(result);
      close();
    } catch (err) {
      if (pending.current !== request) return;
      if (err.code === 'ADMIN_PASSWORD_REQUIRED') {
        setError(err.message);
        setBusy(false);
      } else {
        request.reject(err);
        close();
      }
    }
  }

  return (
    <AdminPasswordContext.Provider value={confirm}>
      {children}
      <dialog ref={dialog} aria-labelledby="admin-password-title" aria-describedby="admin-password-description"
        onCancel={event => { event.preventDefault(); cancel(); }}
        className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-sand-300 bg-white p-5 text-slate-100 shadow-xl backdrop:bg-black/55">
        <form onSubmit={submit} className="space-y-4">
          <div>
            <h2 id="admin-password-title" className="text-lg font-bold">Confirm with your password</h2>
            <p id="admin-password-description" className="mt-1 text-sm">{description}</p>
            <p className="mt-1 break-all text-xs text-slate-300">{account.email}</p>
          </div>
          <label className="block space-y-1 text-sm font-semibold">
            <span>Current password</span>
            <input type="password" autoComplete="current-password" value={password} required maxLength={256}
              onChange={event => setPassword(event.target.value)} readOnly={busy}
              className="block w-full rounded-lg border border-sand-300 bg-white px-3 py-2 focus-visible:outline-teal-800" />
          </label>
          {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" disabled={busy} onClick={cancel} className="rounded-lg border border-sand-300 px-3 py-2 text-sm font-semibold">Cancel</button>
            <button type="submit" disabled={busy} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? 'Confirming…' : 'Confirm change'}</button>
          </div>
        </form>
      </dialog>
    </AdminPasswordContext.Provider>
  );
}
