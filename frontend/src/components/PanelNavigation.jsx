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
          className={'min-h-10 flex-1 rounded-lg px-1 text-xs sm:px-2 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ' +
            (activePanel === id ? 'bg-button text-white' : 'border border-line bg-paper text-ink hover:bg-canvas')}
        >
          {name}
        </button>
      ))}
    </nav>
  );
}
