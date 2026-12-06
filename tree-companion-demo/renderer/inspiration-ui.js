import {inspirationCount,fruitCapacity} from '../shared/inspiration-view.js';
let listKey='';
export function initInspirationUI(){
 const folder=document.getElementById('inspiration-folder'),open=document.getElementById('inspiration-open'),drop=document.getElementById('inspiration-drop');
 if(folder)folder.onclick=()=>window.tree.action('inspiration-folder');
 if(open)open.onclick=()=>window.tree.action('inspiration-open');
 if(drop){
  drop.ondragover=e=>{e.preventDefault();e.dataTransfer.dropEffect='move';drop.classList.add('dragover');};
  drop.ondragleave=()=>drop.classList.remove('dragover');
  drop.ondrop=async e=>{e.preventDefault();drop.classList.remove('dragover');const result=await window.tree.feed(Array.from(e.dataTransfer.files));const message=result?.error||(result?.failed?.length?`${result.failed.length} 个文件未收集：${result.failed[0].reason}`:'');if(message)document.getElementById('inspiration-feedback').textContent=message;};
 }
}
export function renderInspiration(state){
 const count=inspirationCount(state),total=state.inspirations?.length||0,folder=state.inspiration?.folder;
 const badge=document.getElementById('inspiration-count');
 if(badge){
  badge.textContent=`${Math.min(count,fruitCapacity)} / ${fruitCapacity} 颗果子 · 已收集 ${total} 份灵感`;
  document.getElementById('inspiration-path').textContent=folder?`保存位置：${folder}`:'先设置灵感文件夹；文件会移动到这里，原位置不保留。';
  document.getElementById('inspiration-folder').textContent=folder?'更换灵感文件夹':'设置灵感文件夹';
  document.getElementById('inspiration-open').disabled=!folder;
  document.getElementById('inspiration-feedback').textContent=count>=fruitCapacity?'果子结满了，继续收集会累计灵感数量。':'每收集一个新文件，就长出一颗果子；已在此文件夹中的文件也可以收集。';
  document.getElementById('inspiration-folder').disabled=Boolean(state.busy||state.scene||state.transfer);
  const records=(state.inspirations||[]).slice(-6).reverse(),key=records.map(r=>r.id).join(',');
  if(key!==listKey){listKey=key;const list=document.getElementById('inspiration-list');list.replaceChildren();for(const item of records){const button=document.createElement('button');button.textContent=item.name;button.title='在文件夹中查看这份灵感';button.onclick=()=>window.tree.action('inspiration-reveal',item.id);list.appendChild(button);}}
 }
 const petCount=document.getElementById('pet-fruit-count');if(petCount)petCount.textContent=total?`灵感 ${total} · 果实 ${Math.min(count,fruitCapacity)}`:'';
 const zone=document.getElementById('drop-zone');if(zone)zone.textContent=folder?'拖入文件 · 收集灵感':'拖入文件 · 设置灵感文件夹';
}
