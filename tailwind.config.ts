import type { Config } from 'tailwindcss';

/** Colors are CSS variables (see globals.css) so tokens have one source of truth. */
const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: token('canvas'),
        surface: token('surface'),
        ink: token('ink'),
        muted: token('muted'),
        line: token('line'),
        night: token('night'),
        accent: token('accent'),
        'accent-strong': token('accent-strong'),
        safe: token('safe'),
        warning: token('warning'),
        overdue: token('overdue'),
      },
      borderRadius: { card: '1.25rem' },
      boxShadow: { card: '0 1px 2px rgb(0 0 0 / 0.04), 0 8px 24px -16px rgb(0 0 0 / 0.18)' },
      maxWidth: { shell: '32rem' },
      fontFamily: { sans: ['"Plus Jakarta Sans Variable"', 'system-ui', 'sans-serif'] },
    },
  },
} satisfies Config;
