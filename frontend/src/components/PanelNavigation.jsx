import React from 'react';

export default function PanelNavigation({ label, prefix, panels, activePanel, onChange, className = "" }) {
  return (
    <nav aria-label={label} className={'flex shrink-0 gap-1 px-3 pb-2 min-[1100px]:hidden ' + className}>
      {panels.map(({ id, label: name }) => (
        <button
          key={id}
          type="button"
          aria-pressed={activePanel === id}
          aria-controls={prefix + '-' + id}
          onClick={() => onChange(id)}
          className={'min-h-10 flex-1 rounded-lg px-1 text-xs sm:px-2 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 ' +
            (activePanel === id ? 'bg-teal-800 text-white' : 'border border-sand-300 bg-white text-slate-200 hover:bg-cream-50')}
        >
          {name}
        </button>
      ))}
    </nav>
  );
}
