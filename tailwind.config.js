/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0E242C', mare: '#16363F', nevoeiro: '#EDF0EE', granito: '#6B777C', pedra: '#D9DDD9',
        azulejo: '#1C4CAE', azulejo2: '#143A8A', areia: '#DCD3C2', ok: '#2F7A57', alerta: '#B7791F', erro: '#B3362F'
      },
      fontFamily: {
        display: ['Newsreader', 'Georgia', 'serif'],
        sans: ['"Hanken Grotesk"', 'system-ui', 'sans-serif']
      },
      letterSpacing: { tightest: '-0.035em' },
      transitionTimingFunction: { suave: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    }
  },
  plugins: []
}
