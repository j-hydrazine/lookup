// The final SVG is the user's unmodified artwork. Only intermediate layers are derived.
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const root=path.resolve(import.meta.dirname,'..'),dir=path.join(root,'assets/trees/camphor/canopy');
const svg=await fs.readFile(path.join(dir,'final.svg'),'utf8');
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage();
 const result=await page.evaluate(async svg=>{
  const doc=new DOMParser().parseFromString(svg,'image/svg+xml'),ns='http://www.w3.org/2000/svg';
  const root=document.importNode(doc.documentElement,true);document.body.appendChild(root);
  const group=root.querySelector('g[clip-path]');
  const trunkElements=[...group.children].filter(e=>e.tagName==='path'&&e.getAttribute('fill')==='#735139');
  if(trunkElements.length!==4)throw Error('Expected exactly four original tree trunks');
  const anchors=[[0,450],[50,956],[1200,956],[1470,440]];
  const trees=trunkElements.map((element,index)=>{
   const box=element.getBBox(),length=element.getTotalLength();
   const samples=Array.from({length:150},(_,i)=>{const p=element.getPointAtLength(length*i/149);return [p.x,p.y];});
   return {d:element.getAttribute('d'),color:element.getAttribute('fill'),anchor:anchors[index],bounds:[box.x,box.y,box.width,box.height],samples};
  });
  const leaves=[];
  // Exporters often split one outline into several M subpaths. Shared vertices
  // reunite those pieces so a complete leaf fades in together.
  function vertices(d){
   const tokens=d.match(/[a-df-zA-DF-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g)||[];
   const sizes={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,A:7,Z:0};
   let i=0,command='',x=0,y=0,start=[0,0];const result=[];
   while(i<tokens.length){
    if(/[a-z]/i.test(tokens[i]))command=tokens[i++];
    if(!(command in sizes))throw Error('Unsupported leaf path command '+command);
    const n=sizes[command];if(command==='Z'){[x,y]=start;result.push(`${x.toFixed(2)},${y.toFixed(2)}`);command='';continue;}
    const values=tokens.slice(i,i+n).map(Number);i+=n;
    if(command==='H')x=values[0];else if(command==='V')y=values[0];else [x,y]=values.slice(-2);
    result.push(`${x.toFixed(2)},${y.toFixed(2)}`);
    if(command==='M'){start=[x,y];command='L';}
   }
   return result;
  }
  let source=0;
  for(const element of [...group.children].filter(e=>e.tagName==='path'&&e.hasAttribute('stroke'))){
   for(const d of element.getAttribute('d').split(/(?=M)/).filter(Boolean)){
    const part=document.createElementNS(ns,'path');part.setAttribute('d',d);root.appendChild(part);
    const box=part.getBBox(),cx=box.x+box.width/2,cy=box.y+box.height/2;part.remove();
    const distances=trees.map(tree=>Math.min(...tree.samples.map(([x,y])=>(x-cx)**2+(y-cy)**2)));
    const tree=distances.indexOf(Math.min(...distances));
    leaves.push({source,vertices:vertices(d),d,color:element.getAttribute('stroke'),width:Number(element.getAttribute('stroke-width')||1),tree,cx,cy});
   }
   source++;
  }
  const parent=leaves.map((_,i)=>i),rootOf=i=>parent[i]===i?i:(parent[i]=rootOf(parent[i])),seen=new Map();
  leaves.forEach((leaf,i)=>{for(const vertex of leaf.vertices){const key=leaf.source+':'+vertex;if(seen.has(key))parent[rootOf(i)]=rootOf(seen.get(key));else seen.set(key,i);}});
  const groups=new Map();leaves.forEach((leaf,i)=>{const key=rootOf(i);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(leaf);delete leaf.vertices;delete leaf.source;});
  for(const members of groups.values()){const votes=trees.map((_,i)=>members.filter(l=>l.tree===i).length),tree=votes.indexOf(Math.max(...votes));for(const leaf of members)leaf.tree=tree;}
  for(const [i,tree]of trees.entries()){
   const assigned=[...groups.values()].filter(group=>group[0].tree===i).sort((a,b)=>Math.hypot(a[0].cx-tree.anchor[0],a[0].cy-tree.anchor[1])-Math.hypot(b[0].cx-tree.anchor[0],b[0].cy-tree.anchor[1]));
   assigned.forEach((group,index)=>group.forEach(leaf=>leaf.reveal=index/Math.max(1,assigned.length-1)));
   delete tree.samples;
  }
  const background=doc.cloneNode(true);for(const element of [...background.querySelector('g[clip-path]').children])if(element.tagName==='path')element.remove();
  const image=new Image();image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await image.decode();
  const c=document.createElement('canvas');c.width=1470;c.height=956;c.getContext('2d').drawImage(image,0,0);
  return {width:1470,height:956,trees,leaves,background:new XMLSerializer().serializeToString(background),preview:c.toDataURL().split(',')[1]};
 },svg);
 const {background,preview,...art}=result;
 await fs.writeFile(path.join(dir,'background.svg'),background);
 await fs.writeFile(path.join(root,'shared/canopy-art.generated.js'),'// Generated from the original full-screen SVG; final.svg stays unmodified.\nexport default '+JSON.stringify(art)+';\n');
 await fs.writeFile(path.join(root,'test-results/canopy-original.png'),Buffer.from(preview,'base64'));
 console.log(JSON.stringify({trees:art.trees.length,leafPaths:art.leaves.length,perTree:art.trees.map((_,i)=>art.leaves.filter(l=>l.tree===i).length)}));
}finally{await browser.close();}
