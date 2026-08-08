/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/renderer/index.html', './src/renderer/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // A dark, low-chroma shell so box art is the brightest thing on screen.
        ink: {
          900: '#0b0e14',
          800: '#11151f',
          700: '#171c28',
          600: '#1f2634',
          500: '#2b3444',
          400: '#3d4859'
        },
        accent: {
          DEFAULT: '#6ea8fe',
          muted: '#3f6ba8'
        }
      },
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['Cascadia Code', 'Consolas', 'ui-monospace', 'monospace']
      }
    }
  },
  plugins: []
}
