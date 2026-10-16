import type {Config} from 'tailwindcss'

export default {
  theme: {extend: {
    colors: {brand:'var(--ui-red)',ink:'var(--ui-black)',pearl:'var(--ui-pearl)',champagne:'var(--ui-gold)'},
    fontFamily: {display:['Manrope','sans-serif'],sans:['Inter','sans-serif'],arabic:['Cairo','sans-serif']},
    borderRadius: {card:'var(--ui-radius)',control:'var(--ui-control-radius)'},
    boxShadow: {card:'var(--ui-shadow)'},
  }},
} satisfies Config
