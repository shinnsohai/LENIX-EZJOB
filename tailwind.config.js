import animate from 'tailwindcss-animate';

// Every value is an HSL triplet defined in index.css, once for light and once
// for dark, so a component using these names needs no `dark:` classes.
const token = (name) => `hsl(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
    darkMode: 'class',
    content: [
        './index.html',
        './App.tsx',
        './index.tsx',
        './pages/**/*.{ts,tsx}',
        './components/**/*.{ts,tsx}',
        './contexts/**/*.{ts,tsx}',
    ],
    theme: {
        extend: {
            colors: {
                background: token('background'),
                foreground: token('foreground'),
                card: { DEFAULT: token('card'), foreground: token('card-foreground') },
                popover: { DEFAULT: token('popover'), foreground: token('popover-foreground') },
                primary: { DEFAULT: token('primary'), foreground: token('primary-foreground') },
                secondary: { DEFAULT: token('secondary'), foreground: token('secondary-foreground') },
                muted: { DEFAULT: token('muted'), foreground: token('muted-foreground') },
                accent: { DEFAULT: token('accent'), foreground: token('accent-foreground') },
                destructive: { DEFAULT: token('destructive'), foreground: token('destructive-foreground') },
                success: { DEFAULT: token('success'), foreground: token('success-foreground') },
                warning: token('warning'),
                border: token('border'),
                input: token('input'),
                ring: token('ring'),
            },
            fontFamily: {
                sans: ['Inter', 'sans-serif'],
                mono: ['JetBrains Mono', 'monospace'],
                display: ['Outfit', 'Inter', 'sans-serif'],
            },
        },
    },
    plugins: [animate],
};
