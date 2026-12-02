import React, { useId } from 'react';
import { getQuestionRules, getSafeOptions } from '../utils/helpers';

export default function QuestionAnswerInput({ question, value, onChange, disabled = false }) {
  const name = useId();
  const { type } = getQuestionRules(question);
  if (type === 'NAT') {
    return (
      <label className="block max-w-xs space-y-1.5 text-sm font-semibold">
        <span>Numerical answer</span>
        <input type="text" inputMode="decimal" value={value ?? ''} onChange={event => onChange(event.target.value)}
          disabled={disabled} className="block min-h-11 w-full rounded-xl border border-sand-300 bg-white px-3 font-mono focus:ring-2 focus:ring-teal-800" />
      </label>
    );
  }

  const multiple = type === 'MSQ';
  const selected = Array.isArray(value) ? value : String(value ?? '').split(/\s*,\s*/);
  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-2">
      <legend className="mb-2 text-xs font-semibold text-slate-300">{multiple ? 'Select all that apply' : 'Select one answer'}</legend>
      {getSafeOptions(question.options).map(option => {
        const checked = selected.includes(option.key);
        return (
          <label key={option.key} className={'flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 text-sm leading-relaxed text-slate-100 focus-within:ring-2 focus-within:ring-teal-800 ' +
            (checked ? 'border-teal-800 bg-teal-100 font-semibold' : 'border-sand-300 bg-white hover:bg-cream-50')}>
            <input type={multiple ? 'checkbox' : 'radio'} name={name} value={option.key} checked={checked}
              onChange={() => onChange(!multiple ? option.key : checked ? selected.filter(key => key !== option.key) : [...selected.filter(Boolean), option.key])}
              className="mt-0.5 h-4 w-4 shrink-0 accent-teal-800" />
            <span className="min-w-0 break-words"><strong className="mr-2 font-mono text-teal-800">{option.key}.</strong>{option.text}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
