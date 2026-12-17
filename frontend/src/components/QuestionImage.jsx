import React from 'react';

export default function QuestionImage({ url }) {
  if (!/^\/api\/examprep\/images\/[0-9a-f-]{36}\.(png|jpg|webp)$/.test(url || '')) return null;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open question image full size" className="inline-block max-w-full rounded-lg focus-visible:outline">
      <img src={url} alt="Original question or illustration. Open at full size." loading="lazy" className="block h-auto max-w-full rounded-lg border border-sand-300 bg-white object-contain" />
    </a>
  );
}
