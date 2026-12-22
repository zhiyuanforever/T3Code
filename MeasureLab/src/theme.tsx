import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type ThemeMode = 'dark' | 'light';

export interface Palette {
  mode: ThemeMode;
  bg: string;
  panel: string;
  panel2: string;
  border: string;
  text: string;
  textDim: string;
  textMute: string;
  grid: string;
  gridStrong: string;
  accent: string;
  accent2: string;
  ok: string;
  warn: string;
  danger: string;
  /** 通道/曲线颜色序列：CH1 黄、CH2 青、CH3 品红、CH4 绿 … */
  series: string[];
  /** 示波器屏幕背景 */
  screen: string;
}

export const PALETTES: Record<ThemeMode, Palette> = {
  dark: {
    mode: 'dark',
    bg: '#070b11',
    panel: '#0e141d',
    panel2: '#131b26',
    border: '#223042',
    text: '#e6edf5',
    textDim: '#9fb0c3',
    textMute: '#5f7186',
    grid: 'rgba(120,150,180,0.12)',
    gridStrong: 'rgba(120,150,180,0.28)',
    accent: '#22d3ee',
    accent2: '#f5b83d',
    ok: '#34d399',
    warn: '#fbbf24',
    danger: '#f87171',
    series: ['#f7d046', '#22d3ee', '#f472b6', '#4ade80', '#a78bfa', '#fb923c', '#60a5fa', '#e879f9'],
    screen: '#04080d',
  },
  light: {
    mode: 'light',
    bg: '#eef2f6',
    panel: '#ffffff',
    panel2: '#f6f8fb',
    border: '#d5dde7',
    text: '#122033',
    textDim: '#4a5d73',
    textMute: '#8a9bb0',
    grid: 'rgba(30,60,100,0.09)',
    gridStrong: 'rgba(30,60,100,0.22)',
    accent: '#0e7490',
    accent2: '#b45309',
    ok: '#059669',
    warn: '#d97706',
    danger: '#dc2626',
    series: ['#c48a00', '#0891b2', '#db2777', '#16a34a', '#7c3aed', '#ea580c', '#2563eb', '#c026d3'],
    screen: '#f8fafc',
  },
};

interface ThemeCtx {
  mode: ThemeMode;
  palette: Palette;
  toggle: () => void;
  setMode: (m: ThemeMode) => void;
}

const Ctx = createContext<ThemeCtx>({
  mode: 'dark',
  palette: PALETTES.dark,
  toggle: () => {},
  setMode: () => {},
});

const KEY = 'measurelab.theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      const v = localStorage.getItem(KEY);
      if (v === 'light' || v === 'dark') return v;
    } catch {
      /* 忽略 */
    }
    return 'dark';
  });
  useEffect(() => {
    document.documentElement.dataset.theme = mode;
    try {
      localStorage.setItem(KEY, mode);
    } catch {
      /* 忽略 */
    }
  }, [mode]);
  const toggle = useCallback(() => setMode((m) => (m === 'dark' ? 'light' : 'dark')), []);
  const value = useMemo(() => ({ mode, palette: PALETTES[mode], toggle, setMode }), [mode, toggle]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useTheme = () => useContext(Ctx);
