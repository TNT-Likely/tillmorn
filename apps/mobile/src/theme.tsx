import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import { usePrefs } from '@/stores/prefs';

/**
 * v17 完整设计系统令牌 —— 所有颜色均由单一主题色(--acc)深浅派生:
 * - 默认静海蓝 #1677FF,设置页提供 6 个精选非橙色主题(★)
 * - 亮色:奶油暖白底 + 主题色微调深咖字 + 浅块/强调块 + 发光三段渐变主卡
 * - 暗色:暖深棕底 + 暖白字(不用纯黑/冷灰)
 * - 阴影、分割线、背景点缀、按钮与开关全部跟随当前主题色
 */
export const THEME_COLORS = [
  { name: '静海蓝', light: '#1677FF', dark: '#4096FF' },
  { name: '深海蓝', light: '#1E4FA8', dark: '#5487E8' },
  { name: '暮紫', light: '#6A5AE0', dark: '#9B8CFF' },
  { name: '玫瑰', light: '#C8486E', dark: '#F07C9D' },
  { name: '松绿', light: '#2E8466', dark: '#59C79B' },
  { name: '墨青', light: '#1F6F8B', dark: '#4CC2D4' },
] as const;

type RGB = [number, number, number];

function parseHex(hex: string): RGB {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function toHex([r, g, b]: RGB): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

/** CSS color-mix(in srgb, first (weight * 100)%, second) */
export function mixHex(first: string, second: string, weight: number): string {
  const [r1, g1, b1] = parseHex(first);
  const [r2, g2, b2] = parseHex(second);
  return toHex([
    r1 * weight + r2 * (1 - weight),
    g1 * weight + g2 * (1 - weight),
    b1 * weight + b2 * (1 - weight),
  ]);
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export type Tokens = {
  scheme: 'light' | 'dark';
  bg: string;
  surface: string;
  surface2: string;
  line: string;
  text: string;
  text2: string;
  text3: string;
  primary: string;
  deep: string;
  onPrimary: string;
  accentSoft: string;
  fill: string;
  dotMuted: string;
  green: string;
  red: string;
  heroBg: string;
  heroBorder: string;
  heroStart: string;
  heroMid: string;
  heroEnd: string;
  heroInk: string;
  heroMuted: string;
  ringGradient: readonly [string, string, string, string];
  cardShadow: string;
  heroShadow: string;
  accentShadow: string;
  topAura: string;
  themeName: string;
  themeLight: string;
  themeDark: string;
  decorative: {
    line: string;
    lineStrong: string;
    dot: string;
    glow: string;
    blobRight: string;
    blobLeft: string;
    blobWarm: string;
  };
  toast: {
    bg: string;
    ink: string;
    muted: string;
    accent: string;
  };
  panel: {
    bg: string;
    surface: string;
    raised: string;
    border: string;
    muted: string;
    action: string;
    onAction: string;
    accent: string;
    scrim: string;
    danger: string;
    dangerSoft: string;
    destructive: string;
    onDestructive: string;
    warning: string;
    warningSoft: string;
    success: string;
    successSoft: string;
  };
};

function buildTokens(scheme: 'dark' | 'light', themeIdx: number): Tokens {
  const dark = scheme === 'dark';
  const safeThemeIdx = Number.isFinite(themeIdx)
    ? Math.min(Math.max(Math.trunc(themeIdx), 0), THEME_COLORS.length - 1)
    : 0;
  const swatch = THEME_COLORS[safeThemeIdx] ?? THEME_COLORS[0]!;
  // v17 uses the same rich accent hue for light & dark, with slightly lifted luminance for dark-mode accents.
  const acc = swatch.light;
  const primary = dark ? mixHex(swatch.light, swatch.dark, 0.55) : swatch.light;

  const paper = dark ? mixHex(acc, '#15100D', 0.06) : mixHex(acc, '#FFF8EF', 0.05);
  const card = dark ? mixHex(acc, '#211914', 0.08) : '#FFFCF8';
  const ink = dark ? '#F7EDE4' : mixHex(acc, '#2E211A', 0.14);
  const ink2 = dark ? 'rgba(247,237,228,0.62)' : rgba(ink, 0.62);
  const ink3 = dark ? 'rgba(247,237,228,0.34)' : rgba(ink, 0.34);
  const deep = dark ? mixHex(acc, '#FFE9D6', 0.50) : mixHex(acc, '#2B140A', 0.62);
  const line = rgba(primary, dark ? 0.20 : 0.14);
  const fill = rgba(primary, dark ? 0.15 : 0.09);
  const soft = rgba(primary, dark ? 0.26 : 0.15);

  const heroStart = mixHex(acc, '#1B1020', 0.88);
  const heroMid = acc;
  const heroEnd = dark ? mixHex(acc, '#FFE4CC', 0.56) : mixHex(acc, '#FFE4CC', 0.48);

  const warn = dark ? '#F0937E' : '#B5452F';
  const warnSoft = dark ? 'rgba(240,147,126,0.16)' : 'rgba(181,69,47,0.12)';

  const cardShadowColor = rgba(mixHex(acc, '#3A1A00', 0.60), 0.16);
  const heroShadowColor = rgba(acc, 0.34);
  const accentShadowColor = rgba(acc, 0.36);

  return {
    scheme,
    bg: paper,
    surface: card,
    surface2: fill,
    line,
    text: ink,
    text2: ink2,
    text3: ink3,
    primary,
    deep,
    onPrimary: '#FFFFFF',
    accentSoft: soft,
    fill,
    dotMuted: mixHex(primary, card, 0.46),
    green: dark ? '#59C79B' : '#2E8466',
    red: warn,
    heroBg: rgba(primary, dark ? 0.18 : 0.10),
    heroBorder: rgba(primary, dark ? 0.36 : 0.26),
    heroStart,
    heroMid,
    heroEnd,
    heroInk: '#FFFFFF',
    heroMuted: 'rgba(255,255,255,0.82)',
    ringGradient: [
      mixHex(acc, '#120A14', 0.40),
      mixHex(acc, '#000000', 0.85),
      acc,
      mixHex(acc, '#FFE4CC', 0.45),
    ],
    cardShadow: dark ? 'none' : `0px 10px 24px -16px ${cardShadowColor}`,
    heroShadow: dark ? 'none' : `0px 20px 36px -22px ${heroShadowColor}`,
    accentShadow: dark ? 'none' : `0px 8px 18px -8px ${accentShadowColor}`,
    topAura: `radial-gradient(ellipse 130% 42% at 50% -8%, ${rgba(primary, dark ? 0.16 : 0.18)} 0%, transparent 62%)`,
    themeName: swatch.name,
    themeLight: swatch.light,
    themeDark: swatch.dark,
    decorative: {
      line: rgba(primary, dark ? 0.16 : 0.22),
      lineStrong: rgba(primary, dark ? 0.22 : 0.28),
      dot: rgba(primary, dark ? 0.30 : 0.36),
      glow: rgba(primary, dark ? 0.10 : 0.14),
      blobRight: `radial-gradient(ellipse 55% 26% at 105% 30%, ${rgba(primary, dark ? 0.14 : 0.20)} 0%, transparent 70%)`,
      blobLeft: `radial-gradient(ellipse 45% 22% at -5% 55%, ${rgba(primary, dark ? 0.06 : 0.09)} 0%, transparent 70%)`,
      blobWarm: `radial-gradient(ellipse 70% 30% at -10% 100%, ${dark ? 'rgba(255,190,150,0.09)' : 'rgba(255,190,150,0.24)'} 0%, transparent 70%)`,
    },
    toast: {
      bg: mixHex(acc, '#241A16', 0.10),
      ink: '#F7EDE4',
      muted: 'rgba(247,237,228,0.72)',
      accent: mixHex(acc, '#FFFFFF', 0.45),
    },
    panel: {
      bg: paper,
      surface: card,
      raised: fill,
      border: line,
      muted: ink2,
      action: primary,
      onAction: '#FFFFFF',
      accent: deep,
      scrim: dark ? 'rgba(10,7,5,0.68)' : 'rgba(24,14,10,0.42)',
      danger: warn,
      dangerSoft: warnSoft,
      destructive: warn,
      onDestructive: '#FFFFFF',
      warning: warn,
      warningSoft: warnSoft,
      success: dark ? '#6ED8AE' : '#237558',
      successSoft: dark ? 'rgba(89,199,155,0.18)' : 'rgba(46,132,102,0.13)',
    },
  };
}

const ThemeContext = createContext<Tokens>(buildTokens('light', 0));

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const { themeIdx, mode } = usePrefs();
  const [sysOverride, setSysOverride] = useState<'dark' | 'light'>(
    systemScheme === 'dark' ? 'dark' : 'light',
  );

  useEffect(() => {
    setSysOverride(systemScheme === 'dark' ? 'dark' : 'light');
  }, [systemScheme]);

  const scheme = mode === 'system' ? sysOverride : mode;
  const t = useMemo(() => buildTokens(scheme, themeIdx), [scheme, themeIdx]);
  return <ThemeContext.Provider value={t}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Tokens {
  return useContext(ThemeContext);
}
