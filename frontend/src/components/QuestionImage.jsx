import React from 'react';

export default function QuestionImage({ url }) {
  if (!/^\/api\/examprep\/images\/[0-9a-f-]{36}\.(png|jpg|webp)$/.test(url || '')) return null;
  return <img src={url} alt="Question illustration" loading="lazy" className="block max-h-72 max-w-full rounded-lg border border-sand-300 bg-white object-contain" />;
}
