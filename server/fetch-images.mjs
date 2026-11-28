// One-off script: downloads openly-licensed ethnic-wear photos from Wikimedia Commons
// and writes data/credits.json for attribution.
import fs from 'node:fs/promises';
const UA = { 'User-Agent': 'ethnic-wear-demo-store/1.0 (local dev)' };
const picks = {
  'hero-lehenga':   'File:Close-up of a red velvet lehenga with intricate gold embroidery, featuring a choli and a flowing skirt.jpg',
  'lehenga-studded':'File:Studded Lehenga.jpg',
  'lehenga-choli':  'File:Lehenga-Choli (6375587865).jpg',
  'ghagra-museum':  'File:Ghagra ensemble from India, 20th century, Honolulu Museum of Art.JPG',
  'gagra-choli':    'File:Gagra choli.jpg',
  'saree-sambhalpuri':'File:Sambhalpuri Saree (Blue).jpg',
  'saree-banarasi': 'File:Banarasi sari pallu by ashish4.JPG',
  'saree-bandhani': 'File:Crape silk fabric Banarasi work bandhani saree.jpg',
  'saree-embroidery':'File:Embroidery on a saree 01.jpg',
  'saree-woman':    'File:Inde bondo8658a.jpg',
  'kurta-woman':    'File:Kurta Indian Dress for Woman.jpg',
  'rajasthani':     'File:Rajasthani woman in traditional dress.jpg',
  'salwar-1':       'File:Shalwar kameez (1710604).jpg',
  'salwar-2':       'File:Shalwar kameez (1710606).jpg',
  'dupatta-1':      'File:Bandhani Dupatta (7034542551).jpg',
  'dupatta-2':      'File:Bandhani Dupatta (5788125979).jpg',
  'dupatta-lady':   'File:Lady in Bundi, Rajasthan.JPG',
};
const titles = Object.values(picks).map(t=>encodeURIComponent(t)).join('|');
const r = await fetch(`https://commons.wikimedia.org/w/api.php?action=query&titles=${titles}&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=900&format=json`, {headers:UA});
const pages = Object.values((await r.json()).query.pages);
const byTitle = Object.fromEntries(pages.map(p=>[p.title.replace(/_/g,' '),p]));
const credits = {};
for (const [slug,title] of Object.entries(picks)) {
  const p = byTitle[title]; if(!p?.imageinfo){console.log('MISSING',slug);continue}
  const i = p.imageinfo[0]; const m = i.extmetadata||{};
  const url = i.thumburl || i.url;
  const res = await fetch(url,{headers:UA});
  if(!res.ok){console.log('FAIL',slug,res.status);continue}
  await fs.writeFile(`public/images/${slug}.jpg`, Buffer.from(await res.arrayBuffer()));
  credits[slug]={title:p.title,page:i.descriptionurl,license:m.LicenseShortName?.value,author:(m.Artist?.value||'').replace(/<[^>]+>/g,'').trim()};
  console.log('ok',slug); await new Promise(r=>setTimeout(r,800));
}
await fs.writeFile('data/credits.json', JSON.stringify(credits,null,2));
