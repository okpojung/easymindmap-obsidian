export interface HelpAnchor {left:number;right:number;top:number;bottom:number}
/** Prefer next to the minimap; fall back above it on narrow screens. */
export function helpPopupPosition(anchor:HelpAnchor|null,width:number,height:number,W:number,H:number){
 const gap=8,maxX=Math.max(0,W-width-gap),maxY=Math.max(0,H-height-gap),minX=Math.min(gap,maxX),minY=Math.min(gap,maxY);
 let x=(W-width)/2,y=(H-height)/2;
 if(anchor){y=anchor.top;if(anchor.left-width-gap>=minX)x=anchor.left-width-gap;else if(anchor.right+gap+width<=W-gap)x=anchor.right+gap;else{x=anchor.right-width;y=anchor.top-height-gap>=minY?anchor.top-height-gap:anchor.bottom+gap;}}
 return{x:Math.max(minX,Math.min(maxX,x)),y:Math.max(minY,Math.min(maxY,y))};
}
