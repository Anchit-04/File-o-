/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'neon-blue': '#00f3ff',
        'retro-black': '#000000',
        'retro-white': '#ffffff',
      },
      fontFamily: {
        'pixel': ['"VT323"', 'monospace'],
        'terminal': ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'neon': '0 0 10px #00f3ff, 0 0 20px #00f3ff, 0 0 30px #00f3ff',
        'neon-red': '0 0 10px #ff0000, 0 0 20px #ff0000, 0 0 30px #ff0000',
      },
      animation: {
        'scan-line': 'scanLine 8s linear infinite',
        'blink': 'blink 1s step-end infinite',
        'flash-red': 'flashRed 0.5s step-end infinite',
      },
      keyframes: {
        scanLine: {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100%)' },
        },
        blink: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0' },
        },
        flashRed: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.3' },
        },
      },
    },
  },
  plugins: [],
}