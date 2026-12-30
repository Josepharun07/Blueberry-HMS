// Blueberry Hills staff desk palette. The same values back the CSS variables in src/index.css.
const blueberry = {
  50: '#f3f3fa',
  100: '#e8e8f5',
  200: '#d2d2ec',
  300: '#b0b0dc',
  400: '#8585c4',
  500: '#5a59a6',
  600: '#403f8a',
  700: '#33326f',
  800: '#28275a',
  900: '#1e1d45',
  950: '#151433',
}

const mist = {
  50: '#f7f7fa',
  100: '#eff0f4',
  200: '#e0e1e9',
  300: '#c9cad6',
  400: '#6f7186',
  500: '#5c5e73',
  600: '#4f5166',
  700: '#3c3e54',
  800: '#2b2c42',
  900: '#1f2034',
  950: '#141522',
}

const tea = {
  50: '#f1f7f3',
  100: '#e2efe7',
  200: '#c3dfcd',
  300: '#9cc8ad',
  400: '#6fae88',
  500: '#3f8259',
  600: '#2f6e49',
  700: '#27603f',
  800: '#215237',
  900: '#183c28',
  950: '#0f2619',
}

const berry = {
  50: '#fbf2f3',
  100: '#f7e3e6',
  200: '#ecc6cc',
  300: '#dd9ea8',
  400: '#c96f7e',
  500: '#b04a5b',
  600: '#a23a4c',
  700: '#8f3042',
  800: '#7c2939',
  900: '#5f1f2c',
  950: '#3d141c',
}

const cardamom = {
  50: '#fbf6ec',
  100: '#f6ecd6',
  200: '#ecd9b0',
  300: '#dfc184',
  400: '#c9a25a',
  500: '#9a7429',
  600: '#85621f',
  700: '#76561b',
  800: '#664a17',
  900: '#4d3711',
  950: '#33240b',
}

const clay = {
  50: '#fbf3ee',
  100: '#f6e6dc',
  200: '#eccdb9',
  300: '#deae90',
  400: '#c98a63',
  500: '#a8643c',
  600: '#96552f',
  700: '#844a29',
  800: '#724024',
  900: '#55301b',
  950: '#381f11',
}

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: blueberry,
        blue: blueberry,
        gray: mist,
        green: tea,
        emerald: tea,
        success: tea,
        red: berry,
        error: berry,
        yellow: cardamom,
        amber: cardamom,
        warning: cardamom,
        orange: clay,
      },
      fontFamily: {
        sans: ['"Figtree Variable"', 'ui-sans-serif', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'sans-serif'],
      },
      borderRadius: {
        DEFAULT: '2px',
        sm: '2px',
        md: '2px',
        lg: '2px',
        xl: '2px',
        '2xl': '2px',
        '3xl': '2px',
      },
      boxShadow: {
        sm: '0 0 0 1px #e0e1e9',
        DEFAULT: '0 0 0 1px #e0e1e9',
        md: '0 0 0 1px #c9cad6',
        lg: '0 12px 32px rgba(30, 29, 69, 0.10)',
        xl: '0 18px 48px rgba(30, 29, 69, 0.14)',
      },
    },
  },
  plugins: [],
}
