import { useEffect, useRef, useState } from 'react';

const errors = {
  'not-allowed': 'Allow microphone access for this site, then try again.',
  'service-not-allowed': 'Speech recognition is blocked by your browser settings.',
  'audio-capture': 'No microphone is available. Check your microphone connection.',
  'no-speech': 'No speech was detected. Try again when you are ready to speak.',
  network: 'The browser speech service couldn’t connect. Try again or type the question.',
  'language-not-supported': 'Try a different dictation language.'
};

export default function useQuestionDictation(isOpen, onTranscript) {
  const recognitionRef = useRef(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [interim, setInterim] = useState('');
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  useEffect(() => {
    if (!isOpen) {
      setStatus('idle');
      setError('');
      setInterim('');
    }
    return () => {
      const recognition = recognitionRef.current;
      recognitionRef.current = null;
      recognition?.abort();
    };
  }, [isOpen]);

  function start(language) {
    if (!Recognition || recognitionRef.current) return;
    setError('');
    setInterim('');
    let recognition;
    try {
      recognition = new Recognition();
      recognitionRef.current = recognition;
      recognition.lang = language;
      recognition.continuous = true;
      recognition.interimResults = true;

      recognition.onstart = () => {
        if (recognitionRef.current === recognition) setStatus(current => current === 'starting' ? 'listening' : current);
      };
      recognition.onresult = event => {
        if (recognitionRef.current !== recognition) return;
        const final = [];
        const partial = [];
        for (let index = event.resultIndex; index < event.results.length; index++) {
          const result = event.results[index];
          const transcript = result[0].transcript.trim();
          (result.isFinal ? final : partial).push(transcript);
        }
        const text = final.join(' ').trim();
        if (text) onTranscript(text);
        setInterim(partial.join(' ').trim());
      };
      recognition.onerror = event => {
        if (recognitionRef.current !== recognition || event.error === 'aborted') return;
        setError(errors[event.error] || 'The browser couldn’t recognize your speech. Try again or type the question.');
        setInterim('');
      };
      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        recognitionRef.current = null;
        setStatus('idle');
        setInterim('');
      };
      setStatus('starting');
      recognition.start();
    } catch (err) {
      recognitionRef.current = null;
      setStatus('idle');
      setError(err.name === 'NotAllowedError' ? errors['not-allowed'] : 'Dictation couldn’t start. Check microphone access and try again.');
    }
  }

  function stop() {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    if (status === 'starting') {
      recognitionRef.current = null;
      recognition.abort();
      setStatus('idle');
    } else {
      setStatus('stopping');
      recognition.stop();
    }
  }

  return { supported: Boolean(Recognition), status, error, interim, start, stop };
}
