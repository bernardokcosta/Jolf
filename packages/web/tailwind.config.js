/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      screens: {
        // Janela baixa (celular deitado).
        short: { raw: '(max-height: 519px)' },
        // Mesma condição de useCompactLayout.
        compact: { raw: '(max-width: 767px), (max-height: 479px)' },
        // Ponteiro principal é o dedo: alvos de pelo menos 44px.
        coarse: { raw: '(pointer: coarse)' },
      },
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
