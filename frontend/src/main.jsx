import React from 'react';
import ReactDOM from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import ThemeToggle, { ThemeProvider } from './components/ThemeToggle';
import './index.css';
import './components/examprep/ExamPrepLayout.css';
import './components/Study.css';
import './components/Workspace.css';

function stripUrlDetails(event) {
  const url = new URL(event.url);
  url.search = '';
  url.hash = '';
  return { ...event, url: url.href };
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <ErrorBoundary>
        <React.Suspense fallback={<main role="status" className="grid min-h-dvh place-items-center text-sm">Opening EduMind…</main>}>
          <App />
        </React.Suspense>
      </ErrorBoundary>
      <ThemeToggle floating />
    </ThemeProvider>
    <Analytics beforeSend={stripUrlDetails} />
  </React.StrictMode>
);
