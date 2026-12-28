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
          disabled={disabled} className="ui-field block min-h-11 w-full px-3 font-mono" />
      </label>
    );
  }

  const multiple = type === 'MSQ';
  const selected = Array.isArray(value) ? value : String(value ?? '').split(/\s*,\s*/);
  return (
    <fieldset disabled={disabled} className="answer-options">
      <legend className="mb-3 text-sm font-semibold text-body">{multiple ? 'Select all that apply' : 'Select one answer'}</legend>
      {getSafeOptions(question.options).map(option => {
        const checked = selected.includes(option.key);
        return (
          <label key={option.key} className="answer-option" data-selected={checked}>
            <input type={multiple ? 'checkbox' : 'radio'} name={name} value={option.key} checked={checked}
              onChange={() => onChange(!multiple ? option.key : checked ? selected.filter(key => key !== option.key) : [...selected.filter(Boolean), option.key])}
              className="mt-1 h-4 w-4 shrink-0 accent-button" />
            <span className="min-w-0 break-words"><strong className="mr-2 text-brand">{option.key}.</strong>{option.text}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
