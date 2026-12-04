// Makes the PNG icons from public/favicon.svg (T12.2):
//   node scripts/make-icons.mjs
// favicon-32.png for browsers without SVG favicons, apple-touch-icon.png
// (180 × 180, on the studio color: iOS shows no transparency).
import sharp from 'sharp';

const svg = 'public/favicon.svg';
await sharp(svg, { density: 300 }).resize(32, 32).png().toFile('public/favicon-32.png');
const icon = await sharp(svg, { density: 600 }).resize(132, 132).png().toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: '#f3f5f8' } })
  .composite([{ input: icon, gravity: 'center' }])
  .png()
  .toFile('public/apple-touch-icon.png');
console.log('favicon-32.png, apple-touch-icon.png written');
