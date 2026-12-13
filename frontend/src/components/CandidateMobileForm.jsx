import { useState } from 'react';
import { Phone } from 'lucide-react';
import { updateOwnStudentProfile } from '../utils/api';

export default function CandidateMobileForm({ onSaved, onSignOut }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save(event) {
    event.preventDefault();
    const mobileNumber = new FormData(event.currentTarget).get('mobileNumber');
    setBusy(true);
    setError('');
    try {
      const { user } = await updateOwnStudentProfile({ mobileNumber });
      onSaved(user);
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-cream-100 p-5 text-teal-900">
      <form onSubmit={save} className="w-full max-w-md space-y-4 rounded-2xl border border-sand-300 bg-white p-6">
        <h1 className="flex items-center gap-2 text-xl font-bold"><Phone size={19} aria-hidden="true" /> Add your mobile number</h1>
        <p className="text-sm">Save a contact number to continue. You can update it in My Profile.</p>
        <label className="block text-sm font-semibold">Mobile number (10 digits)
          <input type="tel" name="mobileNumber" autoComplete="tel-national" inputMode="numeric" pattern="[0-9]{10}" required
            className="mt-1 block w-full rounded-lg border border-sand-300 bg-white px-3 py-2" />
        </label>
        {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="prep-primary" disabled={busy}>{busy ? 'Saving…' : 'Save and continue'}</button>
          <button type="button" className="prep-secondary" onClick={onSignOut} disabled={busy}>Sign out</button>
        </div>
      </form>
    </main>
  );
}
