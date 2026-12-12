/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#ebe6dc',
        panel: '#f7f4ee',
        ink: '#1a1916',
        mute: '#5e584e',
        line: '#d5cfc3',
        pine: '#1b4336',
        moss: '#e5f0e9',
        clay: '#8d322c',
        claybg: '#f8ece8',
        brass: '#8a5a28',
        brassbg: '#f6f0e2',
        sea: '#1c3d5a',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['Newsreader', 'ui-serif', 'Georgia', 'serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        panel: '0 1px 0 rgba(26, 25, 22, 0.04)',
      },
    },
  },
  plugins: [],
}
