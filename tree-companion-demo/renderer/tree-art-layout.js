import {treeChoices,choiceAsset} from '../shared/tree-choices.js';
const NS='http://www.w3.org/2000/svg',art=new Map();
// Layout uses the painted pixels, not the export canvas. The pink SVG has
// substantial transparent margins, unlike the two embedded-PNG SVGs.
await Promise.all(treeChoices.map(async tree=>{
 const image=new Image();image.src=choiceAsset(tree.id);await image.decode();
 const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0);
 const {data}=ctx.getImageData(0,0,canvas.width,canvas.height);
 let x0=canvas.width,y0=canvas.height,x1=-1,y1=-1;
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(data[(y*canvas.width+x)*4+3]>16){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
 if(x1<0)throw new Error(`Empty tree art: ${tree.id}`);
 art.set(tree.id,{src:image.src,width:canvas.width,height:canvas.height,viewBox:`${x0} ${y0} ${x1-x0+1} ${y1-y0+1}`});
}));
export function setTreeArt(svg,id){
 const item=art.get(id);if(!item)return;
 svg.setAttribute('viewBox',item.viewBox);svg.setAttribute('preserveAspectRatio','xMidYMax meet');svg.dataset.treeArt=id;
 const image=svg.querySelector('image')||document.createElementNS(NS,'image');
 image.setAttribute('href',item.src);image.setAttribute('width',String(item.width));image.setAttribute('height',String(item.height));
 if(!image.parentNode)svg.append(image);
}
export function createTreeArt(id,label=''){
 const svg=document.createElementNS(NS,'svg');svg.setAttribute('role','img');svg.setAttribute('aria-label',label);svg.setAttribute('focusable','false');
 setTreeArt(svg,id);return svg;
}
