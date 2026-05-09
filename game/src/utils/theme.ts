import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

export type Theme = {
  bgMain: string;
  bgCard: string;
  bgElevated: string;
  bgCardHover: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderSubtle: string;
};

export const DARK = {
  bgMain:      '#0f1117',
  bgCard:      '#111827',
  bgElevated:  '#1f2937',
  bgCardHover: '#1a2233',
  textPrimary:   '#f3f4f6',
  textSecondary: '#9ca3af',
  textMuted:     '#6b7280',
  border:        '#374151',
  borderSubtle:  '#1f2937',
} as const;

export const LIGHT = {
  bgMain:      '#ffffff',
  bgCard:      '#f9fafb',
  bgElevated:  '#f3f4f6',
  bgCardHover: '#edf0f3',
  textPrimary:   '#111827',
  textSecondary: '#374151',
  textMuted:     '#6b7280',
  border:        '#e5e7eb',
  borderSubtle:  '#e5e7eb',
} as const;

type ThemeCtx = { t: Theme; isDark: boolean; toggleTheme: () => void };

export const ThemeContext = createContext<ThemeCtx>({
  t: DARK,
  isDark: true,
  toggleTheme: () => {},
});

export function useTheme(): ThemeCtx {
  return useContext(ThemeContext);
}
