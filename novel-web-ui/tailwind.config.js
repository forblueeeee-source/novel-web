/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        typewriter: ['"Courier Prime"', 'Courier', 'monospace'],
        handwriting: ['"Caveat"', 'cursive'],
      },
      colors: {
        wood: {
          light: '#DEB887',
          DEFAULT: '#8B4513',
          dark: '#5D4037',
        },
        paper: {
          DEFAULT: '#F5F5DC', // Beige/Cream
          shadow: '#D8D8C0',
        },
        ink: {
          DEFAULT: '#1A1A1A',
          faded: '#333333',
        },
        highlight: '#D4AF37', // Gold/Brass accent
      },
      boxShadow: {
        'retro': '4px 4px 0px 0px rgba(0,0,0,0.3)',
        'paper': '2px 2px 5px rgba(0,0,0,0.1), -1px -1px 2px rgba(255,255,255,0.5)',
      },
      animation: {
        'type-bounce': 'typeBounce 0.1s ease-in-out',
      },
      keyframes: {
        typeBounce: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(1px)' },
        }
      }
    },
  },
  plugins: [],
}
