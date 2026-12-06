import {treeStages, treeColors} from './camphor-art.generated.js';
export {treeStages, treeColors};

export function treeStage(growth = 0) {
  const level = Number.isFinite(growth) ? Math.max(0, Math.min(12, Math.round(growth))) : 0;
  return treeStages.findLast(stage => level >= stage.min);
}

// Native geometry uses the same aligned source art as the transparent desktop PNGs.
// Coordinates retain the existing 96-unit canvas and root at (48,85).
export function treePolygons(growth) {
  return treeStage(growth).rectangles.map(([x,y,width,height,color]) => ({color, points:[
    [x/5,y/5], [(x+width)/5,y/5], [(x+width)/5,(y+height)/5], [x/5,(y+height)/5],
  ]}));
}
