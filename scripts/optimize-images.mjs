import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { basename, extname, join } from 'node:path';

const srcDir = join(process.cwd(), 'Public/images');
const destDir = join(process.cwd(), 'public/images');
mkdirSync(destDir, { recursive: true });

const files = readdirSync(srcDir);
for (const file of files) {
  const input = join(srcDir, file);
  const stem = file === 'family.jpg.jpg' ? 'family' : basename(file, extname(file));
  const output = join(destDir, `${stem}.webp`);
  const result = spawnSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      input,
      '-vf',
      "scale='min(900,iw)':-2",
      '-c:v',
      'libwebp',
      '-quality',
      '72',
      '-compression_level',
      '6',
      output,
    ],
    { stdio: 'pipe' },
  );
  if (result.status !== 0) {
    console.error(`Failed to convert ${file}: ${result.stderr?.toString() ?? ''}`);
    process.exit(1);
  }
  const size = statSync(output).size;
  console.log(`${file} -> ${stem}.webp (${Math.round(size / 1024)} KB)`);
  if (size > 100 * 1024) {
    const tighter = spawnSync(
      'ffmpeg',
      [
        '-y',
        '-i',
        input,
        '-vf',
        "scale='min(720,iw)':-2",
        '-c:v',
        'libwebp',
        '-quality',
        '58',
        '-compression_level',
        '6',
        output,
      ],
      { stdio: 'pipe' },
    );
    if (tighter.status !== 0) {
      console.error(`Failed tighter convert ${file}`);
      process.exit(1);
    }
    console.log(`  recompressed to ${Math.round(statSync(output).size / 1024)} KB`);
  }
}

for (const leftover of readdirSync(destDir)) {
  if (!leftover.endsWith('.webp')) unlinkSync(join(destDir, leftover));
}
