/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'accent-primary': '#58cc4c',
        'surface-primary': '#0c1a0e',
        'surface-secondary': '#12261a',
        'txt-primary': '#f2f8f0',
        'txt-secondary': '#b9d1b0',
        'txt-tertiary': '#7d977a',
        'interactive-hover': 'rgba(255, 255, 255, 0.08)',
      },
    },
  },
  plugins: [],
};
