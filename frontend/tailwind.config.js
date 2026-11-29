/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#eef8f3',
          100: '#d6eee0',
          200: '#afdcbf',
          300: '#7ec399',
          400: '#4da674',
          500: '#2d6a4f',
          600: '#1b4332',
          700: '#143326',
          800: '#0f261d',
          900: '#0a1913',
        },
        sage: {
          50: '#f4f7f4',
          100: '#e5ece6',
          200: '#cddbc0',
          300: '#adc4b1',
          400: '#84a98c',
          500: '#698f72',
          600: '#52735a',
        },
        amber: {
          50: '#fffbeb',
          100: '#fef3c7',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
        },
        charcoal: {
          50: '#f9fafb',
          100: '#f3f4f6',
          200: '#e5e7eb',
          700: '#374151',
          800: '#1f2937',
          900: '#111827',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      }
    },
  },
  plugins: [],
}
