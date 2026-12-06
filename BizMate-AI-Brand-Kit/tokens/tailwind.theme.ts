// tailwind.theme.ts — Drop into tailwind.config.ts for Next.js BizMate AI
export const bizmateTheme = {
  colors: {
    cosmic: {
      void: '#060714',
      navy: '#0A0D1E',
      surface: '#11162F',
      border: 'rgba(139, 92, 246, 0.24)',
    },
    brand: {
      violet: '#7C3AED',
      purple: '#8B5CF6',
      indigo: '#6366F1',
      cyan: '#22D3EE',
    },
    kpi: {
      sales: '#10B981',
      orders: '#3B82F6',
      customers: '#8B5CF6',
      leads: '#F59E0B',
      danger: '#EF4444',
    },
  },
  fontFamily: {
    arabic: ['Cairo', 'IBM Plex Sans Arabic', 'sans-serif'],
    sans: ['Plus Jakarta Sans', 'Inter', 'sans-serif'],
    mono: ['JetBrains Mono', 'monospace'],
  },
  borderRadius: {
    card: '16px',
    modal: '20px',
    control: '10px',
  },
  boxShadow: {
    'neon-violet': '0 0 24px rgba(139, 92, 246, 0.35)',
    'neon-cyan': '0 0 24px rgba(34, 211, 238, 0.30)',
    'glass': '0 8px 32px rgba(2, 6, 23, 0.55)',
  },
};
