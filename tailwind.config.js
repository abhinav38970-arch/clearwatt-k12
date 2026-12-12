/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F7F5F0',
        panel: '#FFFFFF',
        ink: '#181817',
        mute: '#575652',
        line: '#DFDDD6',
        pine: '#164E4A',
        moss: '#E7F0EE',
        clay: '#164E4A',
        claybg: '#E7F0EE',
        brass: '#164E4A',
        brassbg: '#E7F0EE',
        sea: '#1B4D3E',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['Newsreader', 'ui-serif', 'Georgia', 'serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        panel: 'none',
      },
    },
  },
  plugins: [],
}
