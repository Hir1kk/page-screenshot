import sharp from 'sharp';

// Минималистичная иконка: тёмный фон, белый фотоаппарат.
const BG = '#151515';
const camera = (flash) => `
  <rect x="26" y="44" width="76" height="52" rx="12" fill="#fff"/>
  <rect x="48" y="33" width="32" height="18" rx="7" fill="#fff"/>
  <circle cx="64" cy="70" r="17" fill="${BG}"/>
  <circle cx="64" cy="70" r="8.5" fill="#fff"/>
  ${flash ? `<circle cx="91" cy="57" r="3.2" fill="${BG}"/>` : ''}`;
const svg = (flash) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="${BG}"/>${camera(flash)}</svg>`;

for (const s of [16, 32, 48, 128]) {
  await sharp(Buffer.from(svg(s >= 48)), { density: 384 }).resize(s, s).png().toFile(`public/icons/${s}.png`);
}
await sharp(Buffer.from(svg(true)), { density: 384 }).resize(512, 512).png().toFile('scripts/icon-preview.png');
