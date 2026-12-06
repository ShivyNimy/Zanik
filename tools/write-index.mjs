#!/usr/bin/env node
/* Writes downloads/index.json + downloads/INDEX.md from whatever is actually in the folder. */
import { readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dl = join(root, 'downloads');

const files = {};
for (const cat of ['android', 'desktop', 'portable']) {
  const dir = join(dl, cat);
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir)) {
    if (f.startsWith('.') || /readme/i.test(f)) continue;
    const st = statSync(join(dir, f));
    if (!st.isFile()) continue;
    files[f] = { category: cat, size: st.size, mb: +(st.size / 1048576).toFixed(1) };
  }
}

// keep the single-file copy in sync on every run
if (existsSync(join(root, 'Zanik.html'))) {
  const st = statSync(join(root, 'Zanik.html'));
  files['Zanik.html'] = { category: 'portable', size: st.size, mb: +(st.size / 1048576).toFixed(2) };
}

const info = {
  built: new Date().toISOString(),
  version: '1.0.0',
  files
};
writeFileSync(join(dl, 'index.json'), JSON.stringify(info, null, 2));

const mb = n => (n / 1048576).toFixed(1) + ' MB';
const rows = Object.entries(files)
  .sort((a, b) => b[1].size - a[1].size)
  .map(([name, m]) => {
    const link = m.category === 'portable' && name === 'Zanik.html'
      ? '../Zanik.html'
      : `${m.category}/${name}`;
    const plat = name.endsWith('.apk') ? 'Android 6+' :
      name.endsWith('.exe') ? 'Windows x64' :
      name.endsWith('.AppImage') ? 'Linux x64' : 'Any device';
    return `| [\`${name}\`](${link}) | ${plat} | ${mb(m.size)} |`;
  });

const md = `# ⚡ Zanik — downloads

Built automatically from source by
[\`.github/workflows/build.yml\`](../.github/workflows/build.yml).

| File | Platform | Size |
|---|---|---|
${rows.join('\n')}

**Web app (always current, installable as PWA):** https://zanik.vercel.app
**Download hub:** https://zanik.vercel.app/downloads
`;
writeFileSync(join(dl, 'INDEX.md'), md);

console.log('index written:', Object.keys(files).join(', '));
