import {shape,palette} from '../shared/shape.js';
import {treeStages,treeStage} from '../shared/tree-art.js';
import fs from 'node:fs/promises';
import path from 'node:path';
const target=path.resolve(import.meta.dirname,'../../esp-mosaico-vibe/projects/tree_companion_demo/components/app_game_runtime/private/generated/plant_shapes.h');
let source='/* Generated from supplied camphor artwork via shared/shape.js. */\n#pragma once\n#include <stdint.h>\ntypedef struct { int16_t x1,y1,x2,y2,x3,y3; uint8_t color; } plant_triangle_t;\n';
source+='static const uint32_t plant_palette[] = {'+palette.map(c=>'0x'+c.slice(1)).join(',')+'};\n';
for(const stage of treeStages){const commands=shape(stage.min);source+=`static const plant_triangle_t plant_shape_${stage.id}[] = {\n`;for(let i=0;i<commands.length;i+=4)source+=commands.slice(i,i+4).map(r=>'{'+r.join(',')+'}').join(',')+',\n';source+='};\n';}
source+='static const plant_triangle_t *const plant_shapes[] = {'+Array.from({length:13},(_,i)=>'plant_shape_'+treeStage(i).id).join(',')+'};\n';
source+='static const unsigned plant_shape_sizes[] = {'+Array.from({length:13},(_,i)=>shape(i).length).join(',')+'};\n';
if(process.argv.includes('--check')){if(await fs.readFile(target,'utf8')!==source)throw new Error('native shapes need regeneration');}else{await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,source);console.log(target);}
