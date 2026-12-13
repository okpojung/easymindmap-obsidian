// Obsidian: screen = world * scale + translation.
// Core: screen = (world - center) * scale + center + pan, zoom in percent.
export function coreViewport(W:number,H:number,tx:number,ty:number,scale:number){
 const CX=W/2,CY=H/2;return {W,H,CX,CY,zoom:scale*100,panX:tx-CX*(1-scale),panY:ty-CY*(1-scale)};
}
export function hostPanForCore(W:number,H:number,panX:number,panY:number,scale:number){return {tx:panX+W/2*(1-scale),ty:panY+H/2*(1-scale)};}
