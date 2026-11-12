/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#FBF8F1',
        paper: '#FFFFFF',
        ink: { DEFAULT: '#1F2A22', soft: '#56635A', faint: '#8A958D' },
        leaf: { 50: '#EEF6EF', 100: '#D8EBDB', 300: '#8CC197', 500: '#3E8E50', 600: '#2F7340', 700: '#245A33', 900: '#14321C' },
        tomato: { 50: '#FFF1EC', 100: '#FFDCD0', 500: '#E2552E', 600: '#C4421F' },
        turmeric: { 50: '#FFF8E6', 100: '#FDEBB8', 500: '#E0A21B', 600: '#B9820E' },
        line: '#E7E2D6',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: { card: '0 1px 2px rgba(31,42,34,.05), 0 4px 16px rgba(31,42,34,.05)' },
    },
  },
  plugins: [],
}
