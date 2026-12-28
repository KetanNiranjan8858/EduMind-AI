import React from 'react';
import { Filter } from 'lucide-react';

export default function ExamPrepSubjectSidebar({
  subjects = [],
  isAllSelected,
  selectedSubjectIds = [],
  onToggleSubject,
  onSelectAll,
  onClearAll,
  allSubjectIds = [],
  style,
  className = ''
}) {
  function isSubjectChecked(subjectId) {
    if (subjectId === 'all') return isAllSelected;
    if (selectedSubjectIds.includes('all')) return true;
    return selectedSubjectIds.includes(subjectId);
  }

  return (
    <aside
      style={style}
      className={`shrink-0 ui-panel flex flex-col overflow-hidden ${
        style?.width || className ? '' : 'w-72'
      } ${className}`}
    >
      {/* Sidebar Header with Selection Counter */}
      <div className="p-3.5 border-b border-line flex items-center justify-between bg-canvas">
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-brand" />
          <span className="text-xs font-bold text-ink uppercase tracking-wider">
            Select Subject
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-wash text-brand border border-line font-bold">
            {isAllSelected ? 'All' : selectedSubjectIds.length}/{allSubjectIds.length} Selected
          </span>
        </div>
      </div>

      {/* Quick Select All / Clear All Row */}
      <div className="px-3 py-2 border-b border-line bg-paper flex items-center justify-between text-[11px]">
        <button
          type="button"
          onClick={onSelectAll}
          className="text-brand hover:underline font-semibold cursor-pointer transition-colors"
        >
          Select All
        </button>
        <span className="text-muted">•</span>
        <button
          type="button"
          onClick={onClearAll}
          className="text-muted hover:text-ink font-semibold cursor-pointer transition-colors"
        >
          Clear All
        </button>
      </div>

      {/* Clean Subject Checkbox List */}
      <div className="flex-1 overflow-y-auto py-3 px-3.5 space-y-2">
        {subjects.map((subject) => {
          const isChecked = isSubjectChecked(subject.id);

          return (
            <label
              key={subject.id}
              className="flex items-center gap-3 py-1.5 px-1 cursor-pointer select-none group transition-colors"
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => onToggleSubject(subject.id)}
                className="w-4 h-4 rounded border-line text-brand focus:ring-0 focus:ring-offset-0 cursor-pointer accent-brand shrink-0"
              />
              <span
                className={`text-sm leading-snug transition-colors ${
                  isChecked
                    ? 'text-brand font-bold'
                    : 'text-ink group-hover:text-brand font-medium'
                }`}
              >
                {subject.name}
              </span>
            </label>
          );
        })}
      </div>
    </aside>
  );
}
