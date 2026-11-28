/** Rangreza design tokens → Tailwind (see DESIGN_SYSTEM.md). Built at install time, no CDN. */
module.exports = {
  content: ['./public/**/*.html', './public/**/*.js'],
  theme: {
    extend: {
      colors: {
        sindoor: '#7a1230', 'sindoor-deep': '#4a0a1c', haldi: '#e9a820', zari: '#c79a3b',
        mor: '#0f5c5e', kesar: '#e4572e', malmal: '#fbf3e4', sandal: '#f1e2c6', kajal: '#241418',
      },
      boxShadow: { soft: '0 18px 40px -22px rgba(122,18,48,.45)', lift: '0 30px 60px -24px rgba(122,18,48,.55)' },
    },
  },
};
