'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun, Monitor } from 'lucide-react';
import { applyTheme, getStoredTheme, setTheme, type Theme } from '@/lib/theme';

const ORDER: Theme[] = ['system', 'light', 'dark'];

const ICONS: Record<Theme, typeof Sun> = {
  system: Monitor,
  light: Sun,
  dark: Moon,
};

const LABELS: Record<Theme, string> = {
  system: 'Sistema',
  light: 'Claro',
  dark: 'Escuro',
};

export function ThemeToggle() {
  const [theme, setLocal] = useState<Theme>('system');

  useEffect(() => {
    const t = getStoredTheme();
    setLocal(t);
    applyTheme(t);

    if (t === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = () => applyTheme('system');
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
  }, []);

  function cycle() {
    const next = ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
    setLocal(next);
    setTheme(next);
  }

  const Icon = ICONS[theme];

  return (
    <button
      type="button"
      onClick={cycle}
      title={`Tema: ${LABELS[theme]} (clique pra alternar)`}
      className="btn-ghost h-8 w-8 p-0 rounded-full"
      aria-label="Alternar tema"
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}
