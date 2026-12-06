// Appearance nicknames until the three tree species are named.
export const treeChoices = [
  {id:'pink', name:'Blossom', color:'粉色的小树', line:'把温柔，长进每一天。', detail:'一点粉色，一点柔软，陪日子慢慢舒展。'},
  {id:'green', name:'Sprout', color:'绿色的小树', line:'留一片绿，陪你慢慢来。', detail:'把清新的绿意，安放在你触手可及的地方。'},
  {id:'gold', name:'Sunny', color:'金色的小树', line:'攒一点光，照亮小日常。', detail:'带着暖暖的颜色，和你一起收集平凡的好时光。'}
];
export const choiceAsset = id => new URL(`../assets/trees/choices/${id}.svg`, import.meta.url).href;
