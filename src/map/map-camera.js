(function(root,factory){if(typeof module==="object"&&module.exports)module.exports=factory();else root.DeltaWarMapCamera=factory();}(typeof window!=="undefined"?window:this,function(){
"use strict";
function clamp(value,min,max){return Math.max(min,Math.min(max,value));}
function getMapBox(width,height,zoom,panX,panY){
 var baseW=Math.min(width,height*2),baseH=baseW/2,baseX=(width-baseW)/2,baseY=(height-baseH)/2;
 var originX=(width-width*zoom)/2+panX,originY=(height-height*zoom)/2+panY;
 return {x:originX+baseX*zoom,y:originY+baseY*zoom,w:baseW*zoom,h:baseH*zoom};
}
function zoomAroundPoint(state,width,height,factor,anchorX,anchorY,minZoom,maxZoom){
 var oldZoom=clamp(Number(state.zoom)||1,minZoom,maxZoom),oldX=Number(state.panX)||0,oldY=Number(state.panY)||0;
 var cx=anchorX===undefined?width/2:anchorX,cy=anchorY===undefined?height/2:anchorY;
 var oldBox=getMapBox(width,height,oldZoom,oldX,oldY);
 var u=(cx-oldBox.x)/Math.max(1,oldBox.w),v=(cy-oldBox.y)/Math.max(1,oldBox.h);
 var nextZoom=clamp(oldZoom*factor,minZoom,maxZoom),nextBox=getMapBox(width,height,nextZoom,oldX,oldY);
 return {zoom:nextZoom,panX:oldX+cx-(nextBox.x+u*nextBox.w),panY:oldY+cy-(nextBox.y+v*nextBox.h)};
}
return {clamp:clamp,getMapBox:getMapBox,zoomAroundPoint:zoomAroundPoint};
}));