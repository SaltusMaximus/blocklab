import fs from 'node:fs';
for (const filename of ['package.json', 'package-lock.json']) {
  const file = new URL('../' + filename, import.meta.url);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  data.version = '2.3.0';
  if (data.packages?.['']) data.packages[''].version = '2.3.0';
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
}
const renderer = new URL('./render-construction-views.mjs', import.meta.url);
fs.writeFileSync(renderer, fs.readFileSync(renderer, 'utf8').replace('SVG for scalable vector diagrams', 'SVG copies with scalable labels'));
const downloadPage = new URL('../../../outputs/Construction-Examples-25/index.html', import.meta.url);
if (fs.existsSync(downloadPage)) fs.writeFileSync(downloadPage, fs.readFileSync(downloadPage, 'utf8').replace('SVG for scalable vector diagrams', 'SVG copies with scalable labels'));
