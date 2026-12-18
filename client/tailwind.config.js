/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', '"Segoe UI"', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#f0f7ff',
          100: '#e0effe',
          200: '#bae0fd',
          300: '#7cc8fb',
          400: '#36abf6',
          500: '#0c8fe9',
          600: '#0070c7',
          700: '#0159a1',
          800: '#064b84',
          900: '#0b3f6e',
          950: '#072849',
        },
        outlook: {
          blue: '#0078d4',
          hover: '#106ebe',
          dark: '#005a9e',
          light: '#eff6fc'
        }
      }
    },
  },
  plugins: [],
}
