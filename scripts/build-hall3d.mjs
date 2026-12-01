/** Build responsive transparent assets from the approved 17-table render. No original files are changed. */
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'src', 'assets', 'source', 'hall3d-17.png');
const OUT = join(ROOT, 'src', 'assets', 'img');
const info = await sharp(SRC).metadata();
if (!info.width || !info.height || !info.hasAlpha) throw new Error('The approved room cutout must have dimensions and transparency');
// Never enlarge the generated source or advertise a larger srcset width than the real pixels.
const widths = [...new Set([640, 960, 1440, 1800, info.width].filter(w => w <= info.width))].sort((a,b) => a-b);
const meta = { ratio: +(info.width / info.height).toFixed(5), source: { w: info.width, h: info.height }, variants: [] };
for (const w of widths) {
  const stem = join(OUT, `hall3d-${w}`);
  const pipe = sharp(SRC).resize({ width: w, withoutEnlargement: true });
  await pipe.clone().avif({ quality: 80, effort: 5 }).toFile(`${stem}.avif`);
  await pipe.clone().webp({ quality: 92, alphaQuality: 100 }).toFile(`${stem}.webp`);
  meta.variants.push({ w, width: w, height: Math.round(info.height * w / info.width) });
}
await writeFile(join(OUT, 'hall3d-meta.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('hall3d17', meta.ratio, meta.variants.map(v => `${v.width}x${v.height}`).join(', '));
