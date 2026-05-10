/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'artelus-blue': '#1B3A6B',
        'artelus-orange': '#E8561E',
        'artelus-orange-dark': '#C94A18',
      },
    },
  },
  plugins: [],
}
