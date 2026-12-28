import ModalDialog from './ModalDialog';
import React, { useState } from 'react';
import { X, FileText, Loader2, Sparkles } from 'lucide-react';

export default function NoteModal({ isOpen, onClose, onNoteCreated }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) {
      setError('Enter a title and some notes.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      await onNoteCreated({ title: title.trim(), content });
      setTitle('');
      setContent('');
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to save note.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ModalDialog label="Create study note" className="max-w-xl" onClose={loading ? undefined : onClose}>
      <div className="bg-paper border border-line/80 rounded-2xl w-full max-w-xl shadow-float overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-canvas">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-wash text-brand rounded-lg">
              <FileText className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h3 className="font-semibold text-ink text-base">Create Study Note</h3>
              <p className="text-xs text-body">
                Save notes as a source for your tutor and quizzes.
              </p>
            </div>
          </div>
          <button
            aria-label="Close create study note" disabled={loading}
            onClick={onClose}
            className="p-1.5 rounded-lg text-body hover:text-ink hover:bg-wash transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 flex-1 flex flex-col">
          {error && (
            <div role="alert" className="p-3 text-xs bg-error-wash border border-error-edge/30 text-error rounded-xl">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="note-title" className="block text-xs font-medium text-body mb-1.5">
              Note Title / Subject <span className="text-error">*</span>
            </label>
            <input
              id="note-title" maxLength={160} required
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Operating Systems - Memory Paging Algorithms"
              className="ui-field w-full px-3.5 py-2.5 placeholder:text-muted focus:outline-none text-sm transition-colors"
              data-initial-focus autoFocus
            />
          </div>

          <div className="flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="note-body" className="text-xs font-medium text-body">
                Study Notes / Formulae / Lecture Transcript
              </label>
              <span className="text-[11px] text-muted font-mono">
                {content.length} characters
              </span>
            </div>
            <textarea
              id="note-body" required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              rows={8}
              placeholder="Paste or write notes, equations, key definitions, or theorem proofs here. The AI will strictly generate assessment questions based on this text..."
              className="ui-field w-full flex-1 px-3.5 py-2.5 placeholder:text-muted focus:outline-none text-sm font-mono leading-relaxed transition-colors resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-medium text-body hover:text-ink hover:bg-wash rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !title.trim() || !content.trim()}
              className="px-5 py-2.5 ui-primary disabled:opacity-50 text-white text-xs font-medium rounded-xl flex items-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Note...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Save to Sources</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
