/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        couch: {
          bg: '#0f1115',
          surface: '#171a21',
          card: '#1d212b',
          border: '#2a2f3a',
          accent: '#f5a623',
          accent2: '#6c8cff',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
