/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#F6F4EE',
        panel: '#ffffff',
        ink: '#181A18',
        mute: '#5c584e',
        line: '#d9d3c7',
        pine: '#1B4D3E',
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
