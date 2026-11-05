import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const svgsDir = path.join(root, 'apps/mobile/assets/svgs');
const outDir = path.join(root, 'apps/mobile/assets');

const INK = '#0A0A0A';
const PAPER = '#FAFAFA';

const logoDark = await fs.readFile(path.join(svgsDir, '01-logo-on-dark.svg'));

const buildMarkSvg = ({ width, height, fg, bg, withBg }) => {
  const bgRect = withBg
    ? `<rect width="${width}" height="${height}" fill="${bg}"/>`
    : '';
  return Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">
  ${bgRect}
  <g transform="translate(180 200)">
    <path d="M 0 0
             L 270 0
             A 215 215 0 0 1 485 215
             L 485 215
             L 570 170
             L 570 410
             L 485 365
             L 485 365
             A 215 215 0 0 1 270 580
             L 170 580
             L 0 730
             Z"
          fill="${fg}"/>
    <g fill="${withBg ? bg : 'transparent'}">
      <rect x="125" y="232" width="34" height="116" rx="6"/>
      <rect x="180" y="185" width="34" height="210" rx="6"/>
      <rect x="235" y="138" width="34" height="304" rx="6"/>
      <rect x="290" y="185" width="34" height="210" rx="6"/>
      <rect x="345" y="232" width="34" height="116" rx="6"/>
    </g>
  </g>
</svg>
`);
};

const iconSvg = buildMarkSvg({ width: 1024, height: 1024, fg: PAPER, bg: INK, withBg: true });
await sharp(iconSvg, { density: 600 })
  .resize(1024, 1024)
  .flatten({ background: INK })
  .removeAlpha()
  .png({ compressionLevel: 9 })
  .toFile(path.join(outDir, 'icon.png'));

const adaptiveFgSvg = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <mask id="cut" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
      <rect width="1024" height="1024" fill="white"/>
      <g fill="black">
        <rect x="305" y="432" width="34" height="116" rx="6"/>
        <rect x="360" y="385" width="34" height="210" rx="6"/>
        <rect x="415" y="338" width="34" height="304" rx="6"/>
        <rect x="470" y="385" width="34" height="210" rx="6"/>
        <rect x="525" y="432" width="34" height="116" rx="6"/>
      </g>
    </mask>
  </defs>
  <path d="M 180 200
           L 450 200
           A 215 215 0 0 1 665 415
           L 665 415
           L 750 370
           L 750 610
           L 665 565
           L 665 565
           A 215 215 0 0 1 450 780
           L 350 780
           L 180 930
           Z"
        fill="${PAPER}"
        mask="url(#cut)"/>
</svg>
`);
await sharp(adaptiveFgSvg, { density: 600 })
  .resize(1024, 1024)
  .png({ compressionLevel: 9 })
  .toFile(path.join(outDir, 'adaptive-icon.png'));

const apertureBuf = await sharp(logoDark, { density: 600 })
  .resize(440, 440)
  .png()
  .toBuffer();

await sharp({
  create: {
    width: 1242,
    height: 2436,
    channels: 3,
    background: { r: 10, g: 10, b: 10 },
  },
})
  .composite([{ input: apertureBuf, gravity: 'center' }])
  .flatten({ background: INK })
  .png({ compressionLevel: 9 })
  .toFile(path.join(outDir, 'splash.png'));

await sharp(iconSvg, { density: 600 })
  .resize(48, 48)
  .flatten({ background: INK })
  .removeAlpha()
  .png()
  .toFile(path.join(outDir, 'favicon.png'));

const verify = async (file) => {
  const meta = await sharp(path.join(outDir, file)).metadata();
  return `${file}: ${meta.width}x${meta.height} channels=${meta.channels} hasAlpha=${meta.hasAlpha}`;
};
console.log(await verify('icon.png'));
console.log(await verify('adaptive-icon.png'));
console.log(await verify('splash.png'));
console.log(await verify('favicon.png'));
