import { createContext } from 'preact';
import { useContext } from 'preact/hooks';

export type Theme = {
  bgMain: string;
  bgCard: string;
  bgCardHover: string;
  bgElevated: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  accent: string;
  cardShadow: string;
  // Tier badge tokens
  urgentBadge: string;
  urgentBg: string;
  urgentBorder: string;
  reviewBadge: string;
  reviewBg: string;
  reviewBorder: string;
  routineBadge: string;
  routineBg: string;
  routineBorder: string;
  // Crisis banner
  crisisBg: string;
  crisisBorder: string;
  crisisText: string;
  // Action button
  buttonBg: string;
  buttonHover: string;
};

export const DARK: Theme = {
  bgMain:      '#0D1117',
  bgCard:      '#161B22',
  bgCardHover: '#1C2128',
  bgElevated:  '#21262D',
  textPrimary:   '#E6EDF3',
  textSecondary: '#8B949E',
  textMuted:     '#484F58',
  border:        '#21262D',
  accent:        '#6EA8FF',
  cardShadow:    '0 1px 3px rgba(0,0,0,0.4)',
  urgentBadge:   '#FF6B6B',
  urgentBg:      '#3D0000',
  urgentBorder:  '#FF6B6B',
  reviewBadge:   '#F0883E',
  reviewBg:      '#2D1A00',
  reviewBorder:  '#F0883E',
  routineBadge:  '#8B949E',
  routineBg:     '#21262D',
  routineBorder: '#30363D',
  crisisBg:     '#3D0000',
  crisisBorder: '#FF4444',
  crisisText:   '#FFB3B3',
  buttonBg:     '#238636',
  buttonHover:  '#2EA043',
};

export const LIGHT: Theme = {
  bgMain:      '#FFFFFF',
  bgCard:      '#F6F8FA',
  bgCardHover: '#EAEEF2',
  bgElevated:  '#EAEEF2',
  textPrimary:   '#24292F',
  textSecondary: '#57606A',
  textMuted:     '#8C959F',
  border:        '#D0D7DE',
  accent:        '#0969DA',
  cardShadow:    '0 1px 3px rgba(0,0,0,0.08)',
  urgentBadge:   '#CF222E',
  urgentBg:      '#FFF0F0',
  urgentBorder:  '#FFCDD2',
  reviewBadge:   '#BC4C00',
  reviewBg:      '#FFF8F0',
  reviewBorder:  '#FFD8B0',
  routineBadge:  '#57606A',
  routineBg:     '#F6F8FA',
  routineBorder: '#D0D7DE',
  crisisBg:     '#FFF0F0',
  crisisBorder: '#CF222E',
  crisisText:   '#A40E26',
  buttonBg:     '#1F883D',
  buttonHover:  '#2C974B',
};

type ThemeCtx = { t: Theme; isDark: boolean; toggleTheme: () => void };

export const ThemeContext = createContext<ThemeCtx>({
  t: DARK,
  isDark: true,
  toggleTheme: () => {},
});

export function useTheme(): ThemeCtx {
  return useContext(ThemeContext);
}
