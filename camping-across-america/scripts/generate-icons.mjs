import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const source = path.join(root, 'assets', 'logo-clean.png');
const outDir = path.join(root, 'public', 'icons');
await mkdir(outDir, { recursive: true });

// Sample the logo's outer green so the squared icon corners blend seamlessly.
const { data } = await sharp(source).extract({ left: 34, top: 512, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
const green = { r: data[0], g: data[1], b: data[2] };
const greenHex = `#${[green.r, green.g, green.b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
console.log('Sampled icon background:', greenHex);

// Replace the cream outer corners with the badge green so maskable icons are
// clean full-bleed squares with no pale slivers under Android's circle mask.
const raw = await sharp(source).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const pixels = Buffer.from(raw.data);
const { width, height, channels } = raw.info;
const cornerSize = Math.round(width * 0.12);
for (let y = 0; y < height; y += 1) {
  for (let x = 0; x < width; x += 1) {
    const inCorner = (x < cornerSize || x >= width - cornerSize) && (y < cornerSize || y >= height - cornerSize);
    if (!inCorner) continue;
    const i = (y * width + x) * channels;
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    if (r > 145 && g > 135 && b > 95) {
      pixels[i] = green.r;
      pixels[i + 1] = green.g;
      pixels[i + 2] = green.b;
    }
  }
}
const cleanedLogo = await sharp(pixels, { raw: { width, height, channels } }).png().toBuffer();
const squaredLogo = await sharp(cleanedLogo).flatten({ background: greenHex }).png().toBuffer();

async function writeStandardIcon(size, name) {
  const file = path.join(outDir, name);
  await sharp(squaredLogo).resize(size, size, { fit: 'cover', kernel: 'lanczos3' }).png({ compressionLevel: 9 }).toFile(file);
  console.log('wrote', path.relative(root, file), `${size}x${size}`);
}

async function writeMaskableIcon(size, name) {
  const logoSize = Math.round(size * 0.78);
  const offset = Math.round((size - logoSize) / 2);
  const file = path.join(outDir, name);
  await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: greenHex,
    },
  })
    .composite([
      {
        input: await sharp(cleanedLogo).flatten({ background: greenHex }).resize(logoSize, logoSize, { fit: 'cover' }).png().toBuffer(),
        left: offset,
        top: offset,
      },
    ])
    .flatten({ background: greenHex })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(file);
  console.log('wrote', path.relative(root, file), `${size}x${size} (maskable)`);
}

await writeStandardIcon(512, 'icon-512.png');
await writeStandardIcon(192, 'icon-192.png');
await writeStandardIcon(180, 'apple-touch-icon.png');
await writeStandardIcon(32, 'favicon-32.png');
await writeStandardIcon(16, 'favicon-16.png');
await writeMaskableIcon(512, 'icon-maskable-512.png');
await writeMaskableIcon(192, 'icon-maskable-192.png');
