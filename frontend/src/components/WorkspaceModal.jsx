import ModalDialog from './ModalDialog';
import React, { useState } from 'react';
import { X, Layers, Sparkles, Loader2, BookOpen, Code, Cpu, Database, Compass } from 'lucide-react';

const COLORS = [
  { id: 'indigo', label: 'Indigo', bg: 'bg-button', ring: 'ring-brand' },
  { id: 'emerald', label: 'Emerald', bg: 'bg-mint', ring: 'ring-mint-edge' },
  { id: 'amber', label: 'Amber', bg: 'bg-amber', ring: 'ring-amber-edge' },
  { id: 'rose', label: 'Rose', bg: 'bg-rose', ring: 'ring-error-edge' },
  { id: 'cyan', label: 'Cyan', bg: 'bg-button', ring: 'ring-brand' }
];

export default function WorkspaceModal({ isOpen, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState('indigo');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please provide a name for the workspace.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      await onCreated({
        name: name.trim(),
        description: description.trim(),
        color,
        icon: 'book'
      });
      setName('');
      setDescription('');
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create workspace.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <ModalDialog label="Create workspace" className="max-w-md" onClose={loading ? undefined : onClose}>
      <div className="bg-paper border border-line/80 rounded-2xl w-full max-w-md shadow-float overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-canvas">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-wash text-brand rounded-lg">
              <Layers className="w-5 h-5 text-brand" />
            </div>
            <div>
              <h3 className="font-semibold text-ink text-sm">Create New Workspace</h3>
              <p className="text-[11px] text-body">
                Organize your subjects, notes, and exam histories
              </p>
            </div>
          </div>
          <button
            aria-label="Close create workspace" disabled={loading}
            onClick={onClose}
            className="p-1.5 rounded-lg text-body hover:text-ink hover:bg-wash transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div role="alert" className="p-3 text-xs bg-error-wash border border-error-edge/30 text-error rounded-xl">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="workspace-name" className="block text-xs font-medium text-body mb-1.5">
              Subject / Workspace Name <span className="text-error">*</span>
            </label>
            <input
              id="workspace-name" maxLength={150} required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Operating Systems, Computer Networks"
              className="ui-field w-full px-3.5 py-2.5 placeholder:text-muted focus:outline-none text-xs transition-colors"
              data-initial-focus autoFocus
            />
          </div>

          <div>
            <label htmlFor="workspace-description" className="block text-xs font-medium text-body mb-1.5">
              Description <span className="text-muted text-[11px]">(Optional)</span>
            </label>
            <textarea
              id="workspace-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
              placeholder="e.g. Virtual memory, thread scheduling, synchronization notes"
              className="ui-field w-full px-3.5 py-2 placeholder:text-muted focus:outline-none text-xs transition-colors resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-body mb-1.5">
              Theme Accent
            </label>
            <div className="flex items-center gap-2.5">
              {COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.id)}
                  className={`w-8 h-8 rounded-full ${c.bg} transition-colors ${
                    color === c.id ? `ring-2 ${c.ring} ring-offset-2 ring-offset-dark-900 scale-110` : 'opacity-70 hover:opacity-100'
                  }`}
                  aria-label={c.label} aria-pressed={color === c.id}
                  title={c.label}
                />
              ))}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3">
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
              disabled={loading || !name.trim()}
              className="px-5 py-2.5 ui-primary disabled:opacity-50 text-white text-xs font-medium rounded-xl flex items-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Create Workspace</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
