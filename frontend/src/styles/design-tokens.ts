// Custom design tokens for VerseLab
export const tokens = {
  colors: {
    primary: '#1a1a1a',
    primaryDark: '#e5e5e5',
    primaryLight: '#404040',
    accent: '#2d2d2d',
    accentLight: '#525252',
    success: '#22c55e',
    warning: '#f59e0b',
    error: '#ef4444',
    // Dark theme surfaces
    darkBg: '#0d0d0d',
    darkSurface: '#151515',
    darkSurfaceHover: '#1f1f1f',
    darkBorder: '#262626',
    // Light theme surfaces
    lightBg: '#edeae5',
    lightSurface: '#ffffff',
    lightSurfaceHover: '#f5f3f0',
    lightBorder: '#d9d5cf',
  },
  gradients: {
    primary: 'linear-gradient(135deg, #1a1a1a 0%, #333333 100%)',
    primarySubtle: 'linear-gradient(135deg, #f5f3f0 0%, #edeae5 100%)',
    dark: 'linear-gradient(135deg, #0d0d0d 0%, #151515 50%, #1f1f1f 100%)',
    card: 'linear-gradient(135deg, #1a1a1a 0%, #2d2d2d 50%, #404040 100%)',
  },
  shadows: {
    soft: '0 1px 3px rgba(0, 0, 0, 0.06), 0 1px 2px rgba(0, 0, 0, 0.04)',
    medium: '0 4px 12px rgba(0, 0, 0, 0.08)',
    elevated: '0 8px 24px rgba(0, 0, 0, 0.1)',
  },
  glass: {
    // Only use on static elements (sidebar, modal backgrounds), NOT on editor panels
    background: 'rgba(255, 255, 255, 0.75)',
    backgroundDark: 'rgba(13, 13, 13, 0.85)',
    backdropFilter: 'blur(12px)',
  },
  radius: {
    sm: 6,
    md: 10,
    lg: 16,
    xl: 24,
  },
};
