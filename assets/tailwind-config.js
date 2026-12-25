// Shared Tailwind theme for every page (index, about, admin)
tailwind.config = {
    theme: {
        extend: {
            colors: {
                darkBg: '#0B0B0B',
                cardBg: '#141414',
                accent: '#EE620B',
                glow: '#C2410C',
                textMain: '#F5F1EA',
                textMuted: '#A1A1A1',
                borderSubtle: 'rgba(255, 255, 255, 0.08)'
            },
            fontFamily: {
                sans: ['Inter', 'sans-serif'],
                serif: ['Playfair Display', 'serif']
            }
        }
    }
};
