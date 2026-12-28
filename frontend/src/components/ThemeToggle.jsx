import React, { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';

const ThemeContext = createContext(null);
const preferenceKey = 'edumind-theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

function savedTheme() {
  try {
    const value = window.localStorage.getItem(preferenceKey);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function preferredTheme() {
  return savedTheme() || (systemTheme.matches ? 'dark' : 'light');
}

document.documentElement.dataset.theme = preferredTheme();

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(preferredTheme);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    function onPreferenceChange() { setTheme(preferredTheme()); }
    systemTheme.addEventListener('change', onPreferenceChange);
    window.addEventListener('storage', onPreferenceChange);
    return () => {
      systemTheme.removeEventListener('change', onPreferenceChange);
      window.removeEventListener('storage', onPreferenceChange);
    };
  }, []);

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    try { window.localStorage.setItem(preferenceKey, next); } catch { /* session preference still applies */ }
    setTheme(next);
  }

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}

export default function ThemeToggle({ floating = false }) {
  const { theme, toggleTheme } = useTheme();
  const Icon = theme === 'dark' ? Sun : Moon;
  const label = theme === 'dark' ? 'Use light theme' : 'Use dark theme';
  return (
    <button type="button" className={'theme-toggle ' + (floating ? 'theme-toggle-floating' : 'theme-toggle-inline')}
      aria-label={label} title={floating ? label : undefined}
      data-tooltip={floating ? undefined : theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={toggleTheme}>
      <Icon size={18} aria-hidden="true" />
    </button>
  );
}
