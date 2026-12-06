import art from './fruit-art.generated.js';
export const fruitCapacity=art.fruit.length;
export function inspirationCount(state){return Math.max(0,(state.inspirations?.length||0)-(state.fruitStart||0));}
