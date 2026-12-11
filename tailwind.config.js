/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Paleta de marca SnapFlowH2O (DA-BFP-9).
        brand: {
          blue: '#0E4E8A',
          turquoise: '#23B5D3',
          emerald: '#1FA97A',
          charcoal: '#2E3A46',
        },
      },
      fontFamily: {
        sans: ['Arial', 'Helvetica', 'Segoe UI', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
