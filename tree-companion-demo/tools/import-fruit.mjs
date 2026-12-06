import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve(import.meta.dirname,'..'),directory=path.join(root,'assets/trees/camphor');
const svg=await fs.readFile(path.join(directory,'originals/香樟-结果.svg'),'utf8');
const mature=await fs.readFile(path.join(directory,'mature.svg'),'utf8');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 const result=await page.evaluate(async({svg,mature})=>{
  const parse=s=>new DOMParser().parseFromString(s,'image/svg+xml'),doc=parse(svg),reference=parse(mature);
  const firstPoint=e=>e.querySelector('path[fill="#735139"]').getAttribute('d').match(/^M([\d.]+)\s+([\d.]+)/).slice(1).map(Number);
  const [x,y]=firstPoint(doc),[mx,my]=firstPoint(reference),box=reference.documentElement.getAttribute('viewBox').split(/\s+/).map(Number);
  // Align the same trunk and root without redrawing or resizing any source element.
  const offset=[box[0]+x-mx,box[1]+y-my];
  doc.documentElement.setAttribute('width','480');doc.documentElement.setAttribute('height','480');doc.documentElement.setAttribute('viewBox',`${offset[0]} ${offset[1]} 480 480`);
  const fruit=[...doc.querySelectorAll('path[stroke="#FF8A41"]')].map((e,i)=>({id:i,d:e.getAttribute('d'),color:e.getAttribute('stroke'),width:Number(e.getAttribute('stroke-width'))}));
  if(!fruit.length)throw Error('No original fruit paths found');
  const serialize=e=>new XMLSerializer().serializeToString(e),full=serialize(doc),base=doc.cloneNode(true);
  for(const e of base.querySelectorAll('path[stroke="#FF8A41"]'))e.remove();
  const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(full);await image.decode();
  const c=document.createElement('canvas');c.width=c.height=480;c.getContext('2d').drawImage(image,0,0);
  return {full,base:serialize(base),art:{offset,fruit},preview:c.toDataURL().split(',')[1]};
 },{svg,mature});
 await fs.writeFile(path.join(directory,'fruiting.svg'),result.full);
 await fs.writeFile(path.join(directory,'fruiting-base.svg'),result.base);
 await fs.writeFile(path.join(root,'shared/fruit-art.generated.js'),'// Generated from the user-provided fruiting SVG.\nexport default '+JSON.stringify(result.art)+';\n');
 await fs.writeFile(path.join(root,'test-results/fruiting-original.png'),Buffer.from(result.preview,'base64'));
 console.log(JSON.stringify({fruit:result.art.fruit.length,offset:result.art.offset}));
}finally{await browser.close();}
