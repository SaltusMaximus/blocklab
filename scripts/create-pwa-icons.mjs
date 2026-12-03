import sharp from 'sharp';
import fs from 'node:fs/promises';
const source=new URL('../public/icons/blocklab-icon.svg',import.meta.url);
const buffer=await fs.readFile(source);
for(const size of [192,512])await sharp(buffer).resize(size,size).png().toFile(new URL(`../public/icons/blocklab-${size}.png`,import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'));
await sharp(buffer).resize(180,180).png().toFile(new URL('../public/apple-touch-icon.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'));
