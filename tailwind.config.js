/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        rosa: { DEFAULT: '#C98A9B', suave: '#F3E4E8', borde: '#E7CBD3' },
        ciruela: { DEFAULT: '#5B2A4A', claro: '#7A4466' },
        crema: '#FBF6F2',
        tinta: { DEFAULT: '#2E2A2B', suave: '#6B6264' },
        alerta: { DEFAULT: '#D94F4F', suave: '#FBE9E9' },
      },
      fontFamily: {
        titulo: ['"Playfair Display"', 'Georgia', 'serif'],
        texto: ['Lato', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
