(function () {
"use strict";
var canvas=document.getElementById("world-map");
var viewport=document.getElementById("map-viewport");
var ctx=canvas.getContext("2d");
var militaryOverlay=document.getElementById("military-overlay");
var airDefense3DCanvas=document.createElement("canvas");airDefense3DCanvas.id="air-defense-3d";airDefense3DCanvas.setAttribute("aria-hidden","true");airDefense3DCanvas.style.position="absolute";airDefense3DCanvas.style.inset="0";airDefense3DCanvas.style.width="100%";airDefense3DCanvas.style.height="100%";airDefense3DCanvas.style.pointerEvents="none";airDefense3DCanvas.style.zIndex="2";if(militaryOverlay&&militaryOverlay.parentNode)militaryOverlay.parentNode.insertBefore(airDefense3DCanvas,militaryOverlay.nextSibling);
var airDefense3DRenderer=window.DeltaWarAirDefense3D?window.DeltaWarAirDefense3D.create(airDefense3DCanvas):null;
var helicopter3DCanvas=document.createElement("canvas");helicopter3DCanvas.id="helicopter-3d";helicopter3DCanvas.setAttribute("aria-hidden","true");helicopter3DCanvas.style.position="absolute";helicopter3DCanvas.style.inset="0";helicopter3DCanvas.style.width="100%";helicopter3DCanvas.style.height="100%";helicopter3DCanvas.style.pointerEvents="none";helicopter3DCanvas.style.zIndex="3";if(airDefense3DCanvas&&airDefense3DCanvas.parentNode)airDefense3DCanvas.parentNode.insertBefore(helicopter3DCanvas,airDefense3DCanvas.nextSibling);
var helicopter3DRenderer=window.DeltaWarHelicopter3D?window.DeltaWarHelicopter3D.create(helicopter3DCanvas):null;
var militaryCtx=militaryOverlay?militaryOverlay.getContext("2d"):null;
var militaryAnimationFrame=null;
var loading=document.getElementById("map-loading");
var selected=null,playerCountry=null,pendingCountry=null,features=[],provinceFeatures=[],selectedProvince=null,countryByIso={},countryNameByIso={},moduleViewCache={},activeModuleViewKey=null,mapBox=null,zoom=1,panX=0,panY=0,activeCountryTab=0,isChangingCampaign=false,activeDiplomacyView="overview",activeNewsCategory="diplomacy",activeEconomyView="overview",activeMilitaryView="overview",activeIntelligenceView="espionage",activeSettingsView="audio",activeRelationAction=null,relationActionTimer=null,activeDiplomacyTargetId=null;
var dragging=false,dragStart=null,dragMoved=false,lastToastTimer=null;
var battlefieldEffects=[],battlefieldSpriteAtlas=null,explosionAudioPool=[],explosionAudioCursor=0,tankVisualPreview=null,launcherVisualPreview=null,airDefenseVisualPreview=null,helicopterVisualPreview=null;
function stopRelationActionTimer(){if(relationActionTimer!==null){clearInterval(relationActionTimer);relationActionTimer=null;}}
function refreshDiplomacyAfterRelationTick(){var activeNav=document.querySelector('.nav-item.active'),card=byId('module-card');if(activeNav&&activeNav.getAttribute('data-section')==='Diplomacy'&&card&&card.style.display!=='none'){activeModuleViewKey=null;renderIntegratedDiplomacyModule(card);}}
function setActiveRelationAction(action){stopRelationActionTimer();activeRelationAction=action;if(!action)return;activeRelationAction.newsPending=true;relationActionTimer=setInterval(function(){var manager=window.DeltaWarAI&&window.DeltaWarAI.manager;if(!manager||!playerCountry||!activeRelationAction){stopRelationActionTimer();return;}var date=byId('game-date').textContent,time=byId('game-time').textContent,gameTime=date+'T'+time+':00Z',fromId='country-'+countryIso(playerCountry).toLowerCase(),result;if(activeRelationAction.newsPending){result=manager.changeDiplomaticRelations(fromId,activeRelationAction.targetId,activeRelationAction.delta,gameTime);if(result&&result.success)activeRelationAction.newsPending=false;}else{result=manager.changeDiplomaticRelationsSilently(fromId,activeRelationAction.targetId,activeRelationAction.delta);}if(!result||!result.success){stopRelationActionTimer();activeRelationAction=null;showToast('Automatic relation change stopped.');}refreshDiplomacyAfterRelationTick();},10000);}
function playExplosionSound(){
 var encoded=window.DeltaWarExplosionSoundBase64;if(!encoded||typeof Audio==="undefined")return;
 if(!explosionAudioPool.length){for(var i=0;i<4;i++){var audio=new Audio("data:audio/mpeg;base64,"+encoded);audio.preload="auto";audio.volume=.82;explosionAudioPool.push(audio);}}
 var player=explosionAudioPool[explosionAudioCursor%explosionAudioPool.length];explosionAudioCursor+=1;
 try{player.pause();player.currentTime=0;}catch(ignore){}
 var playback=player.play();if(playback&&playback.catch)playback.catch(function(){});
}
function getBattlefieldSpriteAtlas(){
 if(battlefieldSpriteAtlas)return battlefieldSpriteAtlas;
 var sheet=document.createElement("canvas");sheet.width=128;sheet.height=32;var g=sheet.getContext("2d");
 var colors=[["rgba(125,139,147,.42)","rgba(95,108,119,.02)"],["rgba(255,215,112,.95)","rgba(255,88,28,.02)"],["rgba(255,151,48,.9)","rgba(255,60,15,.02)"],["rgba(191,176,145,.36)","rgba(120,105,82,.01)"]];
 for(var i=0;i<4;i++){var grad=g.createRadialGradient(16+i*32,16,1,16+i*32,16,15);grad.addColorStop(0,colors[i][0]);grad.addColorStop(1,colors[i][1]);g.fillStyle=grad;g.beginPath();g.arc(16+i*32,16,15,0,Math.PI*2);g.fill();}
 battlefieldSpriteAtlas=sheet;return sheet;
}
function drawBattlefieldSprite(frame,x,y,size,alpha){var sheet=getBattlefieldSpriteAtlas();militaryCtx.save();militaryCtx.globalAlpha=alpha;militaryCtx.drawImage(sheet,frame*32,0,32,32,x-size/2,y-size/2,size,size);militaryCtx.restore();}
function addBattlefieldEffect(type,x,y,tx,ty,duration){
 var effect={type:type,x:x,y:y,tx:tx,ty:ty,start:Date.now(),duration:duration||1400,impactSpawned:false};
 if(type==="fighter-attack"&&window.DeltaWarFighterAudioBase64&&typeof Audio!=="undefined"){try{effect.flightAudio=new Audio("data:audio/mpeg;base64,"+window.DeltaWarFighterAudioBase64);effect.flightAudio.loop=true;effect.flightAudio.volume=0;var soundStart=effect.flightAudio.play();if(soundStart&&soundStart.catch)soundStart.catch(function(){});}catch(audioError){effect.flightAudio=null;}}
 battlefieldEffects.push(effect);
 if(battlefieldEffects.length>96){var removed=battlefieldEffects.shift();if(removed&&removed.flightAudio){try{removed.flightAudio.pause();removed.flightAudio.currentTime=0;}catch(ignoreAudio){}}}
}
function battlefieldPointByIso(iso){
 var f=features.find(function(item){return countryIso(item)===String(iso||"").toUpperCase();});
 return f&&mapBox?militaryFeaturePoint(f,mapBox):null;
}
function navalPointInRing(lon,lat,ring){var inside=false;for(var i=0,j=ring.length-1;i<ring.length;j=i++){var xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];if(((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi||1e-9)+xi))inside=!inside;}return inside;}
function navalPointIsLand(x,y,b){var lon=(x-b.x)/b.w*360-180,lat=90-(y-b.y)/b.h*180;for(var i=0;i<features.length;i++){var polys=featurePolygons(features[i]);for(var p=0;p<polys.length;p++){var poly=polys[p];if(!poly.length||!navalPointInRing(lon,lat,poly[0]))continue;var hole=false;for(var h=1;h<poly.length;h++)if(navalPointInRing(lon,lat,poly[h])){hole=true;break;}if(!hole)return true;}}return false;}
function buildNavalWaterRoute(sx,sy,tx,ty){if(!mapBox)return null;var cols=Math.max(2,Math.ceil(mapBox.w/24)),rows=Math.max(2,Math.ceil(mapBox.h/24)),water=new Array(cols*rows),centers=new Array(cols*rows);for(var y=0;y<rows;y++)for(var x=0;x<cols;x++){var id=y*cols+x,px=mapBox.x+(x+.5)*mapBox.w/cols,py=mapBox.y+(y+.5)*mapBox.h/rows;centers[id]=[px,py];water[id]=!navalPointIsLand(px,py,mapBox);}function nearest(px,py){var best=-1,dist=Infinity;for(var i=0;i<centers.length;i++)if(water[i]){var dx=centers[i][0]-px,dy=centers[i][1]-py,d=dx*dx+dy*dy;if(d<dist){dist=d;best=i;}}return best;}var start=nearest(sx,sy),goal=nearest(tx,ty);if(start<0||goal<0)return null;var queue=[start],head=0,prev=new Array(water.length);prev[start]=-2;var dirs=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];while(head<queue.length&&prev[goal]===undefined){var cur=queue[head++],cx=cur%cols,cy=Math.floor(cur/cols);for(var d=0;d<dirs.length;d++){var nx=cx+dirs[d][0],ny=cy+dirs[d][1];if(nx<0||ny<0||nx>=cols||ny>=rows)continue;var ni=ny*cols+nx;if(!water[ni]||prev[ni]!==undefined)continue;if(d>=4&&(!water[cy*cols+nx]||!water[ny*cols+cx]))continue;prev[ni]=cur;queue.push(ni);}}if(prev[goal]===undefined)return null;var ids=[],at=goal;while(at!==-2){ids.push(at);at=prev[at];}ids.reverse();var route=ids.map(function(id){return centers[id];});if(route.length>2){var smooth=[route[0]];for(var k=1;k<route.length-1;k++)smooth.push([(route[k-1][0]+2*route[k][0]+route[k+1][0])/4,(route[k-1][1]+2*route[k][1]+route[k+1][1])/4]);smooth.push(route[route.length-1]);route=smooth;}return route;}
function navalRoutePoint(route,t){if(!route||!route.length)return null;var lengths=[],total=0;for(var i=1;i<route.length;i++){var dx=route[i][0]-route[i-1][0],dy=route[i][1]-route[i-1][1],len=Math.sqrt(dx*dx+dy*dy);lengths.push(len);total+=len;}var target=total*Math.max(0,Math.min(1,t)),walk=0;for(var j=0;j<lengths.length;j++){if(walk+lengths[j]>=target){var q=lengths[j]?(target-walk)/lengths[j]:0;return {x:route[j][0]+(route[j+1][0]-route[j][0])*q,y:route[j][1]+(route[j+1][1]-route[j][1])*q,angle:Math.atan2(route[j+1][1]-route[j][1],route[j+1][0]-route[j][0])};}walk+=lengths[j];}var last=route[route.length-1],before=route[Math.max(0,route.length-2)];return {x:last[0],y:last[1],angle:Math.atan2(last[1]-before[1],last[0]-before[0])};}
function drawFighterJetGameSprite(x,y,angle,alpha,thrust){
 militaryCtx.save();militaryCtx.translate(x,y);militaryCtx.rotate(angle);militaryCtx.globalAlpha=alpha===undefined?1:alpha;
 militaryCtx.lineJoin="round";militaryCtx.lineCap="round";
 if(thrust){var glow=militaryCtx.createRadialGradient(-13,0,1,-17,0,13);glow.addColorStop(0,"rgba(170,245,255,.72)");glow.addColorStop(.38,"rgba(52,190,255,.42)");glow.addColorStop(1,"rgba(25,126,255,0)");militaryCtx.fillStyle=glow;militaryCtx.beginPath();militaryCtx.arc(-16,0,13,0,Math.PI*2);militaryCtx.fill();}
 var exhaust=militaryCtx.createLinearGradient(-13,0,-25,0);exhaust.addColorStop(0,"rgba(220,250,255,.95)");exhaust.addColorStop(.38,"rgba(78,203,255,.82)");exhaust.addColorStop(1,"rgba(39,125,255,0)");
 militaryCtx.fillStyle=exhaust;militaryCtx.beginPath();militaryCtx.moveTo(-12,-2.1);militaryCtx.lineTo(-26,0);militaryCtx.lineTo(-12,2.1);militaryCtx.closePath();militaryCtx.fill();
 militaryCtx.shadowColor="rgba(57,190,255,.62)";militaryCtx.shadowBlur=5;
 var metal=militaryCtx.createLinearGradient(0,-7,0,7);metal.addColorStop(0,"#e8f4f7");metal.addColorStop(.24,"#91aab8");metal.addColorStop(.56,"#526b7b");metal.addColorStop(1,"#243b4c");
 militaryCtx.fillStyle="#263d4d";militaryCtx.strokeStyle="#d7e8ee";militaryCtx.lineWidth=.85;
 militaryCtx.beginPath();militaryCtx.moveTo(16,0);militaryCtx.lineTo(5,-2.2);militaryCtx.lineTo(-8,-2.5);militaryCtx.lineTo(-15,-5.7);militaryCtx.lineTo(-12,-1.2);militaryCtx.lineTo(-17,-1.5);militaryCtx.lineTo(-19,-5.2);militaryCtx.lineTo(-22,-5.8);militaryCtx.lineTo(-21,-1.2);militaryCtx.lineTo(-16,0);militaryCtx.lineTo(-21,1.2);militaryCtx.lineTo(-22,5.8);militaryCtx.lineTo(-19,5.2);militaryCtx.lineTo(-17,1.5);militaryCtx.lineTo(-12,1.2);militaryCtx.lineTo(-15,5.7);militaryCtx.lineTo(-8,2.5);militaryCtx.lineTo(5,2.2);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle=metal;militaryCtx.beginPath();militaryCtx.moveTo(17,0);militaryCtx.lineTo(7,-1.25);militaryCtx.lineTo(-13,-1.35);militaryCtx.lineTo(-17,-.65);militaryCtx.lineTo(-17,.65);militaryCtx.lineTo(-13,1.35);militaryCtx.lineTo(7,1.25);militaryCtx.closePath();militaryCtx.fill();
 militaryCtx.fillStyle="#c6d9e2";militaryCtx.beginPath();militaryCtx.moveTo(3,-1.2);militaryCtx.lineTo(-5,-7.8);militaryCtx.lineTo(-10,-8.4);militaryCtx.lineTo(-7,-1.5);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.beginPath();militaryCtx.moveTo(3,1.2);militaryCtx.lineTo(-5,7.8);militaryCtx.lineTo(-10,8.4);militaryCtx.lineTo(-7,1.5);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#172e40";militaryCtx.beginPath();militaryCtx.moveTo(1,-1.4);militaryCtx.lineTo(6,-3.3);militaryCtx.lineTo(11,-1.1);militaryCtx.lineTo(11,1.1);militaryCtx.lineTo(6,3.3);militaryCtx.lineTo(1,1.4);militaryCtx.closePath();militaryCtx.fill();
 militaryCtx.fillStyle="#75d9f4";militaryCtx.strokeStyle="#e5fbff";militaryCtx.lineWidth=.55;militaryCtx.beginPath();militaryCtx.moveTo(5,-.95);militaryCtx.lineTo(10,-.7);militaryCtx.lineTo(12,0);militaryCtx.lineTo(10,.7);militaryCtx.lineTo(5,.95);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.strokeStyle="rgba(235,249,255,.62)";militaryCtx.lineWidth=.65;militaryCtx.beginPath();militaryCtx.moveTo(-9,-1.2);militaryCtx.lineTo(7,-1.2);militaryCtx.moveTo(-9,1.2);militaryCtx.lineTo(7,1.2);militaryCtx.stroke();
 militaryCtx.fillStyle="#d7e7ec";militaryCtx.beginPath();militaryCtx.moveTo(-13,-2.1);militaryCtx.lineTo(-19,-4.2);militaryCtx.lineTo(-17,-1.4);militaryCtx.closePath();militaryCtx.fill();militaryCtx.beginPath();militaryCtx.moveTo(-13,2.1);militaryCtx.lineTo(-19,4.2);militaryCtx.lineTo(-17,1.4);militaryCtx.closePath();militaryCtx.fill();
 militaryCtx.restore();
}
function drawMissileGameSprite(x,y,angle,alpha,scale,withExhaust){
 militaryCtx.save();militaryCtx.translate(x,y);militaryCtx.rotate(angle);militaryCtx.scale(scale||1,scale||1);militaryCtx.globalAlpha=alpha;
 if(withExhaust!==false){militaryCtx.shadowColor="rgba(255,132,52,.8)";militaryCtx.shadowBlur=7;
 var flame=militaryCtx.createLinearGradient(-19,0,-29,0);flame.addColorStop(0,"rgba(255,239,177,.95)");flame.addColorStop(.45,"rgba(255,139,55,.8)");flame.addColorStop(1,"rgba(255,82,28,0)");
 militaryCtx.fillStyle=flame;militaryCtx.beginPath();militaryCtx.moveTo(-17,-2);militaryCtx.lineTo(-29,0);militaryCtx.lineTo(-17,2);militaryCtx.closePath();militaryCtx.fill();}
 militaryCtx.shadowBlur=2;militaryCtx.lineJoin="round";militaryCtx.lineCap="round";
 var shell=militaryCtx.createLinearGradient(0,-5,0,5);shell.addColorStop(0,"#e0e8e8");shell.addColorStop(.32,"#83959a");shell.addColorStop(.68,"#45565d");shell.addColorStop(1,"#1d3039");
 militaryCtx.fillStyle="#263942";militaryCtx.strokeStyle="#d3e0df";militaryCtx.lineWidth=.8;
 militaryCtx.beginPath();militaryCtx.moveTo(-17,-2.8);militaryCtx.lineTo(9,-2.8);militaryCtx.lineTo(16,0);militaryCtx.lineTo(9,2.8);militaryCtx.lineTo(-17,2.8);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle=shell;militaryCtx.beginPath();militaryCtx.moveTo(-15,-2.1);militaryCtx.lineTo(8,-2.1);militaryCtx.lineTo(14,0);militaryCtx.lineTo(8,2.1);militaryCtx.lineTo(-15,2.1);militaryCtx.closePath();militaryCtx.fill();
 militaryCtx.strokeStyle="rgba(238,247,241,.58)";militaryCtx.lineWidth=.65;militaryCtx.beginPath();militaryCtx.moveTo(-12,-1.2);militaryCtx.lineTo(7,-1.2);militaryCtx.stroke();
 militaryCtx.strokeStyle="rgba(25,39,45,.85)";militaryCtx.lineWidth=1;militaryCtx.beginPath();militaryCtx.moveTo(-7,-2);militaryCtx.lineTo(-7,2);militaryCtx.moveTo(3,-2);militaryCtx.lineTo(3,2);militaryCtx.stroke();
 militaryCtx.fillStyle="#bdc9c4";militaryCtx.strokeStyle="#263941";militaryCtx.lineWidth=.7;
 militaryCtx.beginPath();militaryCtx.moveTo(-12,-2);militaryCtx.lineTo(-17,-6);militaryCtx.lineTo(-8,-3);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.beginPath();militaryCtx.moveTo(-12,2);militaryCtx.lineTo(-17,6);militaryCtx.lineTo(-8,3);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#ffcc78";militaryCtx.beginPath();militaryCtx.arc(-16,0,1.15,0,Math.PI*2);militaryCtx.fill();
 militaryCtx.restore();
}
window.DeltaWarMissileSpriteCanvas=function(withExhaust){var spriteCanvas=document.createElement("canvas");spriteCanvas.width=64;spriteCanvas.height=32;var previousContext=militaryCtx;militaryCtx=spriteCanvas.getContext("2d");try{drawMissileGameSprite(32,16,0,1,1,withExhaust!==false);}finally{militaryCtx=previousContext;}return spriteCanvas;};
function drawNavalShipGameSprite(x,y,angle,type,scale){
 militaryCtx.save();militaryCtx.translate(x,y);militaryCtx.rotate(angle);militaryCtx.scale(scale||1,scale||1);
 militaryCtx.lineJoin="round";militaryCtx.lineCap="round";
 var carrier=type==="carrier",hull=militaryCtx.createLinearGradient(-11,0,11,0);
 hull.addColorStop(0,"#263b49");hull.addColorStop(.48,"#78909b");hull.addColorStop(1,"#1d3341");
 militaryCtx.shadowColor="rgba(0,0,0,.7)";militaryCtx.shadowBlur=5;militaryCtx.shadowOffsetY=3;
 militaryCtx.fillStyle="rgba(99,210,232,.28)";militaryCtx.beginPath();militaryCtx.moveTo(-5,22);militaryCtx.quadraticCurveTo(-13,31,-18,35);militaryCtx.moveTo(5,22);militaryCtx.quadraticCurveTo(13,31,18,35);militaryCtx.strokeStyle="rgba(125,221,240,.62)";militaryCtx.lineWidth=1.5;militaryCtx.stroke();
 militaryCtx.beginPath();militaryCtx.moveTo(0,-27);militaryCtx.lineTo(9,-17);militaryCtx.lineTo(11,17);militaryCtx.lineTo(7,25);militaryCtx.lineTo(-7,25);militaryCtx.lineTo(-11,17);militaryCtx.lineTo(-9,-17);militaryCtx.closePath();militaryCtx.fillStyle=hull;militaryCtx.fill();militaryCtx.strokeStyle="#e0edf1";militaryCtx.lineWidth=1;militaryCtx.stroke();
 militaryCtx.shadowBlur=0;militaryCtx.shadowOffsetY=0;
 if(carrier){
  militaryCtx.fillStyle="#aebfc5";militaryCtx.strokeStyle="#f0f5f4";militaryCtx.lineWidth=.8;militaryCtx.fillRect(-7,-20,14,39);militaryCtx.strokeRect(-7,-20,14,39);
  militaryCtx.strokeStyle="#f0d58a";militaryCtx.lineWidth=1;militaryCtx.beginPath();militaryCtx.moveTo(0,-17);militaryCtx.lineTo(0,16);militaryCtx.moveTo(-4,-13);militaryCtx.lineTo(4,-13);militaryCtx.moveTo(-4,12);militaryCtx.lineTo(4,12);militaryCtx.stroke();
  militaryCtx.fillStyle="#405b69";militaryCtx.fillRect(4,-9,5,9);militaryCtx.fillStyle="#67d5ed";militaryCtx.fillRect(5,-7,3,3);militaryCtx.fillStyle="#d9e7e9";militaryCtx.fillRect(-2,-23,4,3);
 }else{
  militaryCtx.fillStyle="#a9bac1";militaryCtx.strokeStyle="#e5eef0";militaryCtx.lineWidth=.8;militaryCtx.fillRect(-5,-14,10,26);militaryCtx.strokeRect(-5,-14,10,26);
  [-10,1,12].forEach(function(py){militaryCtx.beginPath();militaryCtx.arc(0,py,3.1,0,Math.PI*2);militaryCtx.fillStyle="#526d7a";militaryCtx.fill();militaryCtx.stroke();militaryCtx.beginPath();militaryCtx.arc(0,py,1.3,0,Math.PI*2);militaryCtx.fillStyle="#e2edf0";militaryCtx.fill();});
  militaryCtx.strokeStyle="#e5eef0";militaryCtx.beginPath();militaryCtx.moveTo(0,-17);militaryCtx.lineTo(0,-22);militaryCtx.moveTo(0,15);militaryCtx.lineTo(0,20);militaryCtx.stroke();
 }
 militaryCtx.strokeStyle="rgba(230,244,247,.7)";militaryCtx.lineWidth=.7;militaryCtx.beginPath();militaryCtx.moveTo(-6,19);militaryCtx.lineTo(6,19);militaryCtx.stroke();militaryCtx.restore();
}
function drawBattlefieldEffects(time){
 if(!militaryCtx)return;
 var now=time||Date.now(),remaining=[],spawned=[];
 for(var i=0;i<battlefieldEffects.length;i++){
  var e=battlefieldEffects[i],p=Math.max(0,Math.min(1,(now-e.start)/e.duration)),x,y;
  militaryCtx.save();
  if(e.type==="fighter-attack"){
   if(e.flightAudio){var audioFade=Math.max(0,Math.min(1,p*10,(1-p)*7));e.flightAudio.volume=.46*audioFade;}
   var launchX=e.x+(e.tx-e.x)*.82,launchY=e.y+(e.ty-e.y)*.82,bend=-Math.min(42,Math.abs(e.tx-e.x)*.09),jetX=e.x,jetY=e.y,jetAngle=0;
   if(p<.38){var out=p/.38;jetX=e.x+(launchX-e.x)*out;jetY=e.y+(launchY-e.y)*out+Math.sin(out*Math.PI)*bend;jetAngle=Math.atan2((launchY-e.y)+bend*Math.PI*Math.cos(out*Math.PI),launchX-e.x);}
   else if(p<.56){var shot=(p-.38)/.18,mx=launchX+(e.tx-launchX)*shot,my=launchY+(e.ty-launchY)*shot+Math.sin(shot*Math.PI)*bend*.18;jetX=launchX;jetY=launchY;jetAngle=Math.atan2(e.ty-launchY,e.tx-launchX);var missileAngle=Math.atan2((e.ty-launchY)+bend*.18*Math.PI*Math.cos(shot*Math.PI),e.tx-launchX);militaryCtx.beginPath();militaryCtx.moveTo(launchX,launchY);militaryCtx.lineTo(mx,my);militaryCtx.strokeStyle="rgba(255,174,79,"+(1-shot)*.9+")";militaryCtx.lineWidth=1.5;militaryCtx.stroke();drawMissileGameSprite(mx,my,missileAngle,1,.58);
   }else{var back=(p-.56)/.44;jetX=launchX+(e.x-launchX)*back;jetY=launchY+(e.y-launchY)*back+Math.sin(back*Math.PI)*bend;jetAngle=Math.atan2((e.y-launchY)+bend*Math.PI*Math.cos(back*Math.PI),e.x-launchX);}
   if(p>=.56&&!e.impactSpawned){e.impactSpawned=true;spawned.push({type:"explosion",x:e.tx,y:e.ty,start:now,duration:950},{type:"smoke",x:e.tx,y:e.ty,start:now,duration:1900},{type:"fire",x:e.tx,y:e.ty,start:now,duration:1100});}
   militaryCtx.beginPath();militaryCtx.moveTo(e.x,e.y);militaryCtx.lineTo(jetX,jetY);militaryCtx.strokeStyle="rgba(108,220,255,"+(p<.56?.48:.3)+")";militaryCtx.lineWidth=1.5;militaryCtx.stroke();
   drawFighterJetGameSprite(jetX,jetY,jetAngle,1,true);militaryCtx.restore();
  }else if(e.type==="naval-attack"){
    if(!e.routeBuilt){e.route=buildNavalWaterRoute(e.x,e.y,e.tx,e.ty);e.routeBuilt=true;e.route=e.route||[[e.x,e.y],[e.tx,e.ty]];}
    var route=e.route,launch=navalRoutePoint(route,.82),shipX=e.x,shipY=e.y,shipAngle=0;
    if(p<.43){var outbound=navalRoutePoint(route,(p/.43)*.82);shipX=outbound.x;shipY=outbound.y;shipAngle=outbound.angle+Math.PI/2;}
    else if(p<.50){var shot=(p-.43)/.07,mx=launch.x+(e.tx-launch.x)*shot,my=launch.y+(e.ty-launch.y)*shot;shipX=launch.x;shipY=launch.y;shipAngle=launch.angle+Math.PI/2;militaryCtx.beginPath();militaryCtx.moveTo(launch.x,launch.y);militaryCtx.lineTo(mx,my);militaryCtx.strokeStyle="rgba(255,174,79,"+(1-shot)*.9+")";militaryCtx.lineWidth=1.5;militaryCtx.stroke();drawMissileGameSprite(mx,my,Math.atan2(e.ty-launch.y,e.tx-launch.x),1,.58);}
    else{var back=navalRoutePoint(route,.82*(1-(p-.50)/.50));shipX=back.x;shipY=back.y;shipAngle=back.angle+Math.PI*1.5;}
    shipY+=Math.sin(now*.003)*.65;
    if(p>=.50&&!e.impactSpawned){e.impactSpawned=true;spawned.push({type:"explosion",x:e.tx,y:e.ty,start:now,duration:950},{type:"smoke",x:e.tx,y:e.ty,start:now,duration:1900},{type:"fire",x:e.tx,y:e.ty,start:now,duration:1100});}
    militaryCtx.save();militaryCtx.globalAlpha=.6;militaryCtx.strokeStyle="rgba(115,210,231,.42)";militaryCtx.lineWidth=1.1;militaryCtx.beginPath();militaryCtx.moveTo(shipX-Math.cos(shipAngle)*7,shipY-Math.sin(shipAngle)*7);militaryCtx.lineTo(shipX-Math.cos(shipAngle)*20,shipY-Math.sin(shipAngle)*20);militaryCtx.stroke();militaryCtx.restore();
    drawNavalShipGameSprite(shipX,shipY,shipAngle,e.shipType||"battleship",.56);militaryCtx.restore();
   }else if(e.type==="missile"||e.type==="fighter-flight"||e.type==="aircraft"||e.type==="takeoff"||e.type==="landing"||e.type==="tank-move"||e.type==="naval-move"){
   var bend=e.type==="missile"?-Math.min(42,Math.abs(e.tx-e.x)*.09):-Math.min(18,Math.abs(e.tx-e.x)*.035);
   x=e.x+(e.tx-e.x)*p;y=e.y+(e.ty-e.y)*p+Math.sin(p*Math.PI)*bend+(e.type==="takeoff"?-p*13:e.type==="landing"?p*13:0);
   militaryCtx.beginPath();militaryCtx.moveTo(e.x,e.y);militaryCtx.quadraticCurveTo((e.x+e.tx)/2,(e.y+e.ty)/2+bend,x,y);
   militaryCtx.strokeStyle=e.type==="missile"?"rgba(255,174,79,"+(1-p)*.95+")":(e.type==="aircraft"||e.type==="takeoff"||e.type==="landing")?"rgba(108,220,255,"+(1-p)*.55+")":e.type==="tank-move"?"rgba(194,177,139,"+(1-p)*.55+")":"rgba(115,210,231,"+(1-p)*.65+")";
   militaryCtx.lineWidth=e.type==="missile"?2.5:1.6;militaryCtx.stroke();
   if(e.type==="missile"){
    var controlX=(e.x+e.tx)/2,controlY=(e.y+e.ty)/2+bend;
    var tangentX=2*(1-p)*(controlX-e.x)+2*p*(e.tx-controlX);
    var tangentY=2*(1-p)*(controlY-e.y)+2*p*(e.ty-controlY);
    drawMissileGameSprite(x,y,Math.atan2(tangentY,tangentX),Math.max(.35,1-p*.45));militaryCtx.restore();
    if(p>=1&&!e.impactSpawned){e.impactSpawned=true;spawned.push({type:"explosion",x:e.tx,y:e.ty,start:now,duration:950},{type:"smoke",x:e.tx,y:e.ty,start:now,duration:1900},{type:"fire",x:e.tx,y:e.ty,start:now,duration:1100});}
   }else if(e.type==="fighter-flight"){
    var jetControlX=(e.x+e.tx)/2,jetControlY=(e.y+e.ty)/2+bend,jetTangentX=2*(1-p)*(jetControlX-e.x)+2*p*(e.tx-jetControlX),jetTangentY=2*(1-p)*(jetControlY-e.y)+2*p*(e.ty-jetControlY);
    drawFighterJetGameSprite(x,y,Math.atan2(jetTangentY,jetTangentX),Math.max(.5,1-p*.38),true);militaryCtx.restore();
   }else if(e.type==="aircraft"||e.type==="takeoff"||e.type==="landing"){
    militaryCtx.translate(x,y);militaryCtx.rotate(Math.atan2(e.ty-e.y,e.tx-e.x));militaryCtx.fillStyle="#c9f5ff";militaryCtx.shadowColor="#4ddcff";militaryCtx.shadowBlur=5;militaryCtx.beginPath();militaryCtx.moveTo(7,0);militaryCtx.lineTo(-5,-3);militaryCtx.lineTo(-2,0);militaryCtx.lineTo(-5,3);militaryCtx.closePath();militaryCtx.fill();militaryCtx.restore();
   }else if(e.type==="tank-move"){
    for(var d=0;d<3;d++){var dp=(p+d*.13)%1,dx=e.x+(e.tx-e.x)*dp,dy=e.y+(e.ty-e.y)*dp+4;militaryCtx.globalAlpha=(1-p)*.22;militaryCtx.fillStyle="#c3b39a";militaryCtx.beginPath();militaryCtx.arc(dx,dy,2+d,0,Math.PI*2);militaryCtx.fill();}militaryCtx.restore();
   }else{
    militaryCtx.globalAlpha=(1-p)*.7;militaryCtx.strokeStyle="#8bd8ed";militaryCtx.lineWidth=1.3;
    for(var w=0;w<3;w++){militaryCtx.beginPath();militaryCtx.ellipse(x,y+5+w*2,5+w*4,2+w,0,0,Math.PI*2);militaryCtx.stroke();}militaryCtx.restore();
   }
  }else if(e.type==="explosion"){
   if(!e.soundPlayed){e.soundPlayed=true;playExplosionSound();}
   var radius=4+p*25;militaryCtx.globalAlpha=1-p;militaryCtx.strokeStyle="#ffb24e";militaryCtx.lineWidth=2;militaryCtx.beginPath();militaryCtx.arc(e.x,e.y,radius,0,Math.PI*2);militaryCtx.stroke();drawBattlefieldSprite(1,e.x,e.y,22+p*14,(1-p)*.85);militaryCtx.restore();
  }else if(e.type==="smoke"){
   for(var s=0;s<3;s++){var rise=p*20+s*5;drawBattlefieldSprite(0,e.x+Math.sin(now*.002+s)*4,e.y-rise,16+s*6,(1-p)*.5);}militaryCtx.restore();
  }else if(e.type==="fire"){
   drawBattlefieldSprite(2,e.x,e.y,17+Math.sin(now*.03)*3,(1-p)*.9);militaryCtx.restore();
  }else{militaryCtx.restore();}
  if(p<1)remaining.push(e);else if(e.flightAudio){try{e.flightAudio.pause();e.flightAudio.currentTime=0;}catch(stopAudio){}}
 }
 battlefieldEffects=remaining.concat(spawned);
}
function playBattlefieldEffectsPreview(){
 if(!mapBox||!viewport.clientWidth){showToast("Map is not ready for effects preview.");return;}
 var x=mapBox.x+mapBox.w*.34,y=mapBox.y+mapBox.h*.52,tx=mapBox.x+mapBox.w*.66,ty=mapBox.y+mapBox.h*.43;
 addBattlefieldEffect("missile",x,y,tx,ty,1750);addBattlefieldEffect("takeoff",x,y+28,tx,ty+18,1900);addBattlefieldEffect("landing",tx,ty+38,x+mapBox.w*.12,y+65,1600);
 addBattlefieldEffect("tank-move",x+8,y+50,x+mapBox.w*.16,y+47,1500);addBattlefieldEffect("naval-move",x+10,y+mapBox.h*.22,x+mapBox.w*.17,y+mapBox.h*.22,1700);
 addBattlefieldEffect("explosion",tx,ty+18,null,null,950);addBattlefieldEffect("smoke",tx,ty+18,null,null,2100);addBattlefieldEffect("fire",tx,ty+18,null,null,1200);
 drawMilitaryOverlay();showToast("Battlefield effects preview started.");
}

function playTankVisualPreview(){
 if(!mapBox||!viewport.clientWidth){showToast("Map is not ready for tank preview.");return;}
 tankVisualPreview={x:mapBox.x+mapBox.w*.43,y:mapBox.y+mapBox.h*.53,start:Date.now(),duration:9000};
 drawMilitaryOverlay();showToast("Tank visual preview started · animated tracks.");
}

function playLauncherVisualPreview(){
 if(!mapBox||!viewport.clientWidth){showToast("Map is not ready for launcher preview.");return;}
 var sx=mapBox.x+mapBox.w*.43,sy=mapBox.y+mapBox.h*.53,tx=mapBox.x+mapBox.w*.68,ty=mapBox.y+mapBox.h*.36;
 launcherVisualPreview={x:sx,y:sy,start:Date.now(),duration:6500,missileStarted:false};
 drawMilitaryOverlay();showToast("Side-view launcher preview started.");
}

function playAirDefenseVisualPreview(){
 if(!mapBox||!viewport.clientWidth){showToast("Map is not ready for air-defense preview.");return;}
 airDefenseVisualPreview={x:mapBox.x+mapBox.w*.43,y:mapBox.y+mapBox.h*.53,launchCount:0};
 drawMilitaryOverlay();showToast("Air-defense test mode opened. Fire missiles one at a time.");
}
function setAirDefenseTestCount(nextCount){
 if(!airDefenseVisualPreview)return;
 airDefenseVisualPreview.launchCount=Math.max(0,Math.min(4,Math.floor(nextCount)));
 var countNode=document.getElementById("air-defense-test-count");
 if(countNode)countNode.textContent=(4-airDefenseVisualPreview.launchCount)+" / 4";
 var fireNode=document.getElementById("air-defense-test-fire");
 if(fireNode)fireNode.disabled=airDefenseVisualPreview.launchCount>=4;
 drawMilitaryOverlay();
}

function playHelicopterVisualPreview(){
 if(!mapBox||!viewport.clientWidth){showToast("Map is not ready for helicopter preview.");return;}
 helicopterVisualPreview={sx:mapBox.x+mapBox.w*.24,sy:mapBox.y+mapBox.h*.72,tx:mapBox.x+mapBox.w*.76,ty:mapBox.y+mapBox.h*.28,start:Date.now(),duration:6200};
 drawMilitaryOverlay();showToast("Apache-inspired attack helicopter visual test started. Campaign state is unchanged.");
}
function playFighterJetPreview(){
 if(!mapBox||!viewport.clientWidth){showToast("Map is not ready for aircraft preview.");return;}
 var sx=mapBox.x+mapBox.w*.25,sy=mapBox.y+mapBox.h*.62,tx=mapBox.x+mapBox.w*.75,ty=mapBox.y+mapBox.h*.34;
 addBattlefieldEffect("fighter-flight",sx,sy,tx,ty,2300);
 drawMilitaryOverlay();showToast("Fighter jet visual preview started.");
}
function fighterAttackDuration(sx,sy,tx,ty){var dx=tx-sx,dy=ty-sy,distance=Math.sqrt(dx*dx+dy*dy);return Math.max(9000,Math.min(18000,distance*22));}
function playFighterAttackPreview(){
 if(!mapBox||!viewport.clientWidth){showToast("Map is not ready for aircraft preview.");return;}
 var sx=mapBox.x+mapBox.w*.25,sy=mapBox.y+mapBox.h*.62,tx=mapBox.x+mapBox.w*.75,ty=mapBox.y+mapBox.h*.34;
 addBattlefieldEffect("fighter-attack",sx,sy,tx,ty,fighterAttackDuration(sx,sy,tx,ty));
 drawMilitaryOverlay();showToast("Fighter attack run started · return flight included.");
}

function playNavalAttackPreview(){
 if(!mapBox||!viewport.clientWidth){showToast("Map is not ready for naval preview.");return;}
 var sx=mapBox.x+mapBox.w*.25,sy=mapBox.y+mapBox.h*.7,tx=mapBox.x+mapBox.w*.72,ty=mapBox.y+mapBox.h*.62;
 addBattlefieldEffect("naval-attack",sx,sy,tx,ty,16000);battlefieldEffects[battlefieldEffects.length-1].shipType="carrier";drawMilitaryOverlay();showToast("Naval attack sequence started · return movement included.");
}

function playMissileImpactComboPreview(){
 if(!mapBox||!viewport.clientWidth){showToast("Map is not ready for effects preview.");return;}
 var sx=mapBox.x+mapBox.w*.29,sy=mapBox.y+mapBox.h*.57,tx=mapBox.x+mapBox.w*.69,ty=mapBox.y+mapBox.h*.42;
 addBattlefieldEffect("missile",sx,sy,tx,ty,1750);
 addBattlefieldEffect("smoke",sx,sy,0,0,520);
 drawMilitaryOverlay();showToast("Missile launched · impact sound and effects will trigger on collision.");
}

var palette=["#526b5b","#68785e","#8a795e","#536f70","#7c8068","#766c59","#53675b","#8a755e","#65756c","#6f806b","#80685b","#5b7477"];
function byId(id){return document.getElementById(id);}
function prop(feature,key){return feature.properties&&feature.properties[key];}
function countryName(feature){return prop(feature,"ADMIN")||prop(feature,"NAME")||prop(feature,"SOVEREIGNT")||"Unknown country";}
function stableColor(name){var n=0;for(var i=0;i<name.length;i++)n=(n*31+name.charCodeAt(i))|0;return palette[Math.abs(n)%palette.length];}
function flagForFeature(feature){
 var name=countryName(feature).toLowerCase(),p=feature.properties||{};
 if(name.indexOf("somaliland")!==-1)return '<span class="custom-flag somaliland"><i></i><i></i><i></i></span>';
 if(name.indexOf("northern cyprus")!==-1||name.indexOf("north cyprus")!==-1)return '<span class="custom-flag north-cyprus"><i>☾ ★</i></span>';
 var code=String(p.ISO_A2_EH||p.ISO_A2||p["ISO3166-1-Alpha-2"]||"").toLowerCase();
 if(p.ADM0_A3==="KOS"||p.ADM0_A3==="XKX")code="xk";
 if(p.ADM0_A3==="PSX"||p.ADM0_A3==="PSE")code="ps";
 if(p.ADM0_A3==="SDS"||p.ADM0_A3==="SSD")code="ss";
 if(p.ADM0_A3==="VAT")code="va";
 if(p.ADM0_A3==="GRL")code="gl";
 if(p.ADM0_A3==="PRI")code="pr";
 if(!/^[a-z]{2}$/.test(code))return '<span class="flag-fallback">—</span>';
 return '<span class="fi fi-'+code+' flag-icon-local" role="img" aria-label="'+countryName(feature)+' flag"></span>';
}
function formatNumber(value){var n=Number(value);if(!isFinite(n)||n<=0)return "—";if(n>=1000000000)return (n/1000000000).toFixed(2)+"B";if(n>=1000000)return (n/1000000).toFixed(1)+"M";return Math.round(n).toLocaleString("en-US");}
function formatBillions(value){var n=Number(value);return isFinite(n)?"$"+n.toFixed(3)+"B":"—";}
function formatLiveBillions(value){var n=Number(value);if(!isFinite(n))return "—";var decimals=Math.abs(n)>=1000?3:5;return "$"+n.toFixed(decimals)+"B";}
function countryIso(feature){var p=feature&&feature.properties||{},keys=["ADM0_A3","ISO_A3","ISO_A3_EH","SOV_A3","GU_A3"],value,i;for(i=0;i<keys.length;i+=1){value=p[keys[i]];if(value===undefined||value===null)continue;value=String(value).trim().toUpperCase();if(/^[A-Z]{3}$/.test(value))return value;}return "";}
var UN_MEMBER_ISO3=["AFG","AGO","ALB","AND","ARE","ARG","ARM","ATG","AUS","AUT","AZE","BDI","BEL","BEN","BFA","BGD","BGR","BHR","BHS","BIH","BLR","BLZ","BOL","BRA","BRB","BRN","BTN","BWA","CAF","CAN","CHE","CHL","CHN","CIV","CMR","COD","COG","COL","COM","CPV","CRI","CUB","CYP","CZE","DEU","DJI","DMA","DNK","DOM","DZA","ECU","EGY","ERI","ESP","EST","ETH","FIN","FJI","FRA","FSM","GAB","GBR","GEO","GHA","GIN","GMB","GNB","GNQ","GRC","GRD","GTM","GUY","HND","HRV","HTI","HUN","IDN","IND","IRL","IRN","IRQ","ISL","ISR","ITA","JAM","JOR","JPN","KAZ","KEN","KGZ","KHM","KIR","KNA","KOR","KWT","LAO","LBN","LBR","LBY","LCA","LIE","LKA","LSO","LTU","LUX","LVA","MAR","MCO","MDA","MDG","MDV","MEX","MHL","MKD","MLI","MLT","MMR","MNE","MNG","MOZ","MRT","MUS","MWI","MYS","NAM","NER","NGA","NIC","NLD","NOR","NPL","NRU","NZL","OMN","PAK","PAN","PER","PHL","PLW","PNG","POL","PRK","PRT","PRY","QAT","ROU","RUS","RWA","SAU","SDN","SEN","SGP","SLB","SLE","SLV","SMR","SOM","SRB","SSD","STP","SUR","SVK","SVN","SWE","SWZ","SYC","SYR","TCD","TGO","THA","TJK","TKM","TLS","TON","TTO","TUN","TUR","TUV","TZA","UGA","UKR","URY","USA","UZB","VCT","VEN","VNM","VUT","WSM","YEM","ZAF","ZMB","ZWE"];
var EXTRA_MAP_ISO3=["PSE","VAT","TWN","KOS","GRL","PRI"];
var FALLBACK_TO_GAME_CODE={SSD:"SDS",PSE:"PSX",XKX:"KOS"};
function normalizeMapFeature(feature){
 var p=feature&&feature.properties||{},iso=String(p.ISO_A3_EH||p.ISO_A3||p["ISO3166-1-Alpha-3"]||"").trim().toUpperCase(),name=p.ADMIN||p.NAME||p.name||"";
 if(!p.ADM0_A3&&/^kosovo$/i.test(name)){p.ADM0_A3="KOS";p.ADMIN=name;p.NAME=name;p.ISO_A2_EH="XK";p.ISO_A3_EH="";}
 else if(!p.ADM0_A3&&iso&&iso!=="-99"){p.ADM0_A3=FALLBACK_TO_GAME_CODE[iso]||iso;p.ISO_A3_EH=iso;p.ISO_A3=iso;p.ADMIN=name;p.NAME=name;p.ISO_A2_EH=String(p["ISO3166-1-Alpha-2"]||"").toUpperCase();if(iso==="TWN")p.ISO_A2_EH="TW";if(iso==="XKX")p.ISO_A2_EH="XK";}
 if(!p.POP_EST&&p.ADM0_A3){var datasetCode={SDS:"SSD",PSX:"PSE",KOS:"XKX"}[p.ADM0_A3]||iso,economyData=window.DeltaWarAI&&window.DeltaWarAI.InitialEconomyData,record=economyData&&economyData.countries&&economyData.countries[datasetCode];if(record&&Number(record.population)>0)p.POP_EST=Number(record.population);}
 feature.properties=p;return feature;
}
function isAutonomousTerritory(feature){var code=countryIso(feature);return code==="GRL"||code==="PRI";}
function isSelectableCountry(feature){
 var p=feature&&feature.properties||{},iso=String(p.ISO_A3_EH||p.ISO_A3||p["ISO3166-1-Alpha-3"]||"").trim().toUpperCase(),gameCode=String(p.ADM0_A3||"").trim().toUpperCase();
 if(UN_MEMBER_ISO3.indexOf(iso)!==-1)return true;
 if(EXTRA_MAP_ISO3.indexOf(iso)!==-1||["KOS","TWN","PSX"].indexOf(gameCode)!==-1)return true;
 return false;
}
function economyForFeature(feature){var iso=countryIso(feature),manager=window.DeltaWarAI&&window.DeltaWarAI.manager;return iso&&manager?manager.getCountry("country-"+iso.toLowerCase()):null;}
function setPlayerCountry(feature){playerCountry=feature;var playerRecord=economyForFeature(feature),manager=window.DeltaWarAI&&window.DeltaWarAI.manager;if(manager){manager.playerCountryId="country-"+countryIso(feature).toLowerCase();manager.saveAI();}updateNotificationIndicator();var chip=byId("player-country-chip");byId("player-country-name").textContent=countryName(feature).toUpperCase();byId("player-country-flag").innerHTML=flagForFeature(feature);chip.hidden=false;updateCountry(feature);}
function updateNotificationIndicator(){var button=document.querySelector('.icon-button[aria-label="Notifications"]'),newsNav=document.querySelector('.nav-item[data-section="News"]'),manager=window.DeltaWarAI&&window.DeltaWarAI.manager;if(!manager)return;var counts=manager.getUnreadNewsCounts(),player=manager.playerCountryId?manager.getCountry(manager.playerCountryId):null,pending=(player&&player.diplomacy&&player.diplomacy.pendingProposals||[]).filter(function(p){return p.status==="pending";}).length,total=counts.total+pending;if(button){button.classList.toggle("has-unread",total>0);button.title=total?"Notifications · "+counts.total+" unread news · "+pending+" pending proposals":"Notifications";}if(newsNav){newsNav.classList.toggle("has-unread",total>0);newsNav.setAttribute("data-unread-count",String(total));}}
function showToast(message){var t=byId("toast");t.textContent=message;t.classList.add("visible");if(lastToastTimer)clearTimeout(lastToastTimer);lastToastTimer=setTimeout(function(){t.classList.remove("visible");},1900);}
function resize(){var rect=viewport.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.25);canvas.width=Math.max(1,Math.floor(rect.width*dpr));canvas.height=Math.max(1,Math.floor(rect.height*dpr));canvas.style.width=rect.width+"px";canvas.style.height=rect.height+"px";ctx.setTransform(dpr,0,0,dpr,0,0);if(airDefense3DCanvas){airDefense3DCanvas.width=Math.max(1,Math.floor(rect.width*dpr));airDefense3DCanvas.height=Math.max(1,Math.floor(rect.height*dpr));airDefense3DCanvas.style.width=rect.width+"px";airDefense3DCanvas.style.height=rect.height+"px";}if(helicopter3DCanvas){helicopter3DCanvas.width=Math.max(1,Math.floor(rect.width*dpr));helicopter3DCanvas.height=Math.max(1,Math.floor(rect.height*dpr));helicopter3DCanvas.style.width=rect.width+"px";helicopter3DCanvas.style.height=rect.height+"px";}if(militaryOverlay&&militaryCtx){militaryOverlay.width=Math.max(1,Math.floor(rect.width*dpr));militaryOverlay.height=Math.max(1,Math.floor(rect.height*dpr));militaryOverlay.style.width=rect.width+"px";militaryOverlay.style.height=rect.height+"px";militaryCtx.setTransform(dpr,0,0,dpr,0,0);}draw();}
function getMapBox(){return window.DeltaWarMapCamera.getMapBox(viewport.clientWidth,viewport.clientHeight,zoom,panX,panY);}
function project(lon,lat,b){return [b.x+(lon+180)/360*b.w,b.y+(90-lat)/180*b.h];}
function pathRing(ring,b){if(!ring||!ring.length)return;var p=project(ring[0][0],ring[0][1],b);ctx.moveTo(p[0],p[1]);for(var i=1;i<ring.length;i++){p=project(ring[i][0],ring[i][1],b);ctx.lineTo(p[0],p[1]);}ctx.closePath();}
function featurePolygons(feature){var g=feature.geometry;if(!g)return [];if(g.type==="Polygon")return [g.coordinates];if(g.type==="MultiPolygon")return g.coordinates;return [];}
var terrainPatterns={};
function terrainType(feature){
 var name=countryName(feature).toLowerCase(),p=feature.properties||{},continent=String(p.CONTINENT||"").toLowerCase();
 if(/saudi|yemen|oman|united arab emirates|qatar|kuwait|bahrain|egypt|libya|algeria|morocco|mauritania|mali|niger|chad|sudan|somalia|namibia|botswana/.test(name))return "desert";
 if(/nepal|bhutan|switzerland|austria|georgia|armenia|tajikistan|kyrgyzstan|afghanistan|chile|peru|bolivia/.test(name))return "mountain";
 if(/congo|gabon|equatorial guinea|central african republic|suriname|guyana|papua new guinea|indonesia|malaysia/.test(name))return "forest";
 if(continent==="antarctica")return "ice";
 return "plains";
}
function getTerrainPattern(type){
 if(terrainPatterns[type])return terrainPatterns[type];
 var tile=document.createElement("canvas");tile.width=tile.height=64;var t=tile.getContext("2d");
 if(type==="desert"){
  t.strokeStyle="rgba(226,190,126,.23)";t.lineWidth=1;
  for(var y=5;y<64;y+=11){t.beginPath();for(var x=0;x<=64;x+=4)t.lineTo(x,y+Math.sin((x+y)*.12)*2);t.stroke();}
  for(var d=0;d<18;d++){t.fillStyle="rgba(255,224,165,.16)";t.fillRect((d*29)%64,(d*17)%64,1.5,1.5);}
 }else if(type==="mountain"){
  t.strokeStyle="rgba(225,237,226,.25)";t.lineWidth=1.1;
  for(var m=0;m<8;m++){var mx=(m*23)%64,my=(m*37)%64;t.beginPath();t.moveTo(mx-9,my+8);t.lineTo(mx,my-7);t.lineTo(mx+10,my+8);t.stroke();t.strokeStyle="rgba(12,30,39,.2)";t.beginPath();t.moveTo(mx-4,my+2);t.lineTo(mx,my-4);t.lineTo(mx+5,my+3);t.stroke();t.strokeStyle="rgba(225,237,226,.25)";}
 }else if(type==="forest"){
  for(var f=0;f<18;f++){var fx=(f*31)%64,fy=(f*19)%64;t.fillStyle="rgba(7,38,31,.24)";t.beginPath();t.moveTo(fx,fy-4);t.lineTo(fx-3,fy+2);t.lineTo(fx+3,fy+2);t.closePath();t.fill();t.fillRect(fx-.6,fy+1,1.2,3);}
 }else if(type==="ice"){
  t.strokeStyle="rgba(224,247,255,.22)";for(var q=0;q<12;q++){t.beginPath();t.moveTo((q*17)%64,0);t.lineTo((q*17+21)%64,64);t.stroke();}
 }else{
  for(var n=0;n<40;n++){t.fillStyle=n%2?"rgba(203,221,166,.11)":"rgba(8,38,33,.12)";t.fillRect((n*19)%64,(n*43)%64,1.4,1.4);}
  t.strokeStyle="rgba(215,230,188,.1)";t.beginPath();t.moveTo(0,32);t.quadraticCurveTo(32,23,64,32);t.stroke();
 }
 terrainPatterns[type]=ctx.createPattern(tile,"repeat");return terrainPatterns[type];
}
function drawFeature(feature,b,isSelected){
 var polys=featurePolygons(feature),name=countryName(feature),type=terrainType(feature),base=isSelected?"#397c7b":stableColor(name);
 ctx.beginPath();polys.forEach(function(rings){rings.forEach(function(ring){pathRing(ring,b);});});
 var shade=ctx.createLinearGradient(b.x,b.y,b.x+b.w*.35,b.y+b.h);
 shade.addColorStop(0,isSelected?"rgba(101,202,190,.98)":"rgba(121,155,128,.94)");
 shade.addColorStop(.52,base);shade.addColorStop(1,"rgba(8,31,37,.96)");
 ctx.fillStyle=shade;ctx.fill("evenodd");
 ctx.save();ctx.globalAlpha=isSelected ? .24 : .34;ctx.fillStyle=getTerrainPattern(type);ctx.fill("evenodd");ctx.restore();
 ctx.strokeStyle="rgba(3,19,29,.92)";ctx.lineWidth=Math.max(.45,.62/Math.max(1,zoom*.35));ctx.shadowBlur=0;ctx.stroke();
 ctx.strokeStyle=isSelected?"rgba(216,255,247,.98)":"rgba(139,190,184,.68)";
 ctx.lineWidth=isSelected?1.55:Math.max(.35,.52/Math.max(1,zoom*.28));
 if(isSelected){ctx.shadowColor="rgba(79,230,211,.7)";ctx.shadowBlur=5;}ctx.stroke();ctx.shadowBlur=0;
}
function ringAreaBounds(ring){var minX=180,maxX=-180,minY=90,maxY=-90,sx=0,sy=0;ring.forEach(function(p){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);sx+=p[0];sy+=p[1];});return {minX:minX,maxX:maxX,minY:minY,maxY:maxY,lon:sx/ring.length,lat:sy/ring.length,area:(maxX-minX)*(maxY-minY)};}
function drawLabels(b){
 ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";
 features.forEach(function(f){
  var p=f.properties||{},lon=p.LABEL_X===undefined||p.LABEL_X===null?NaN:Number(p.LABEL_X),lat=p.LABEL_Y===undefined||p.LABEL_Y===null?NaN:Number(p.LABEL_Y);
  if(!isFinite(lon)||!isFinite(lat)){
   var polygons=featurePolygons(f),bestRing=null,bestArea=-1;
   polygons.forEach(function(poly){var ring=poly&&poly[0];if(!ring||!ring.length)return;var bounds=ringAreaBounds(ring);if(bounds.area>bestArea){bestArea=bounds.area;bestRing=ring;}});
   if(!bestRing)return;
   var minLon=180,maxLon=-180,minLat=90,maxLat=-90;
   bestRing.forEach(function(point){minLon=Math.min(minLon,point[0]);maxLon=Math.max(maxLon,point[0]);minLat=Math.min(minLat,point[1]);maxLat=Math.max(maxLat,point[1]);});
   lon=(minLon+maxLon)/2;lat=(minLat+maxLat)/2;
  }
  if(zoom>3.2)return;
  var pt=project(lon,lat,b),size=6.5;
  if(pt[0]<0||pt[0]>viewport.clientWidth||pt[1]<0||pt[1]>viewport.clientHeight)return;
  ctx.font="600 "+size+"px Arial";ctx.lineWidth=2.2;ctx.strokeStyle="rgba(1,13,24,.88)";ctx.strokeText(countryName(f).toUpperCase(),pt[0],pt[1]);
  ctx.fillStyle="rgba(236,250,255,.96)";ctx.shadowColor="rgba(23,193,241,.35)";ctx.shadowBlur=1;ctx.fillText(countryName(f).toUpperCase(),pt[0],pt[1]);
 });ctx.restore();
}
function drawOcean(b){
 var w=viewport.clientWidth,h=viewport.clientHeight,g=ctx.createLinearGradient(0,0,0,h);
 g.addColorStop(0,"#0b4260");g.addColorStop(.48,"#07334d");g.addColorStop(1,"#031a2b");ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 var glow=ctx.createRadialGradient(w*.48,h*.38,8,w*.48,h*.38,Math.max(w,h)*.72);glow.addColorStop(0,"rgba(37,111,132,.18)");glow.addColorStop(1,"rgba(0,9,20,.25)");ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 ctx.save();ctx.beginPath();ctx.rect(b.x,b.y,b.w,b.h);ctx.clip();
 ctx.strokeStyle="rgba(111,194,207,.075)";ctx.lineWidth=1;
 for(var i=0;i<24;i++){var x=b.x+(i*173%Math.max(1,b.w)),y=b.y+(i*97%Math.max(1,b.h));ctx.beginPath();ctx.ellipse(x,y,24+(i%6)*18,4+(i%4)*3,(i%5)*.12,0,Math.PI*2);ctx.stroke();}
 ctx.restore();
}
function draw(){
 if(!ctx||!viewport.clientWidth)return;
 var selectionScreen=byId("country-select-screen");
 if(selectionScreen&&!selectionScreen.classList.contains("is-hidden"))return;
 var w=viewport.clientWidth,h=viewport.clientHeight;
 mapBox=getMapBox();var b=mapBox;
 ctx.clearRect(0,0,w,h);drawOcean(b);
 if(!features.length){ctx.fillStyle="#a9d8e9";ctx.font="14px Arial";ctx.textAlign="center";ctx.fillText("World geography is loading…",w/2,h/2);return;}
 for(var i=0;i<features.length;i++)drawFeature(features[i],b,false);
 drawLabels(b);
 if(selected)drawFeature(selected,b,true);
 drawProvinceBoundaries(b);drawCountryBoundaryOverlay(b);
 drawMilitaryOverlay();
}

function navalWaterRoute(startX,startY,endX,endY){
 if(!mapBox||!features.length)return null;
 var step=4,cols=90,rows=45;
 function cellPoint(ix,iy){return project(-178+ix*step,88-iy*step,mapBox);}
 function isWater(ix,iy){var lon=-178+ix*step,lat=88-iy*step;for(var k=0;k<features.length;k++){if(pointInFeature(lon,lat,features[k]))return false;}return true;}
 function nearestWater(x,y){var best=-1,bestD=Infinity;for(var yy=0;yy<rows;yy++)for(var xx=0;xx<cols;xx++){var pt=cellPoint(xx,yy),dx=pt[0]-x,dy=pt[1]-y,d=dx*dx+dy*dy;if(d<bestD&&isWater(xx,yy)){bestD=d;best=yy*cols+xx;}}return best;}
 var start=nearestWater(startX,startY),goal=nearestWater(endX,endY);if(start<0||goal<0)return null;
 var total=cols*rows,prev=new Int32Array(total),seen=new Uint8Array(total),queue=new Int32Array(total),head=0,tail=0;for(var z=0;z<total;z++)prev[z]=-1;
 queue[tail++]=start;seen[start]=1;
 var dirs=[[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]];
 while(head<tail&&!seen[goal]){var cur=queue[head++],cx=cur%cols,cy=Math.floor(cur/cols);for(var d=0;d<dirs.length;d++){var nx=cx+dirs[d][0],ny=cy+dirs[d][1];if(nx<0||ny<0||nx>=cols||ny>=rows)continue;var ni=ny*cols+nx;if(seen[ni]||!isWater(nx,ny))continue;seen[ni]=1;prev[ni]=cur;queue[tail++]=ni;if(ni===goal)break;}}
 if(!seen[goal])return null;
 var ids=[],at=goal;while(at!==-1){ids.push(at);if(at===start)break;at=prev[at];}ids.reverse();
 var route=[ [startX,startY] ];for(var n=0;n<ids.length;n++){var id=ids[n],pt=cellPoint(id%cols,Math.floor(id/cols));if(n===0||n===ids.length-1||n%2===0)route.push(pt);}route.push([endX,endY]);
 return route;
}
function navalRoutePoint(route,t){
 if(!route||route.length<2)return null;var lengths=[],total=0;
 for(var i=1;i<route.length;i++){var dx=route[i][0]-route[i-1][0],dy=route[i][1]-route[i-1][1],len=Math.sqrt(dx*dx+dy*dy);lengths.push(len);total+=len;}
 var target=total*Math.max(0,Math.min(1,t)),walk=0;
 for(var j=0;j<lengths.length;j++){if(walk+lengths[j]>=target||j===lengths.length-1){var f=lengths[j]?((target-walk)/lengths[j]):0;return {x:route[j][0]+(route[j+1][0]-route[j][0])*f,y:route[j][1]+(route[j+1][1]-route[j][1])*f,angle:Math.atan2(route[j+1][1]-route[j][1],route[j+1][0]-route[j][0])};}walk+=lengths[j];}
 return null;
}
function militaryFeaturePoint(feature,b){
 var p=feature.properties||{},lon=p.LABEL_X===undefined||p.LABEL_X===null?NaN:Number(p.LABEL_X),lat=p.LABEL_Y===undefined||p.LABEL_Y===null?NaN:Number(p.LABEL_Y);
 if(!isFinite(lon)||!isFinite(lat)){
  var polys=featurePolygons(feature),best=null,bestArea=-1;
  polys.forEach(function(poly){if(!poly||!poly[0]||!poly[0].length)return;var bounds=ringAreaBounds(poly[0]);if(bounds.area>bestArea){bestArea=bounds.area;best=bounds;}});
  if(!best)return null;lon=(best.minX+best.maxX)/2;lat=(best.minY+best.maxY)/2;
 }
 return project(lon,lat,b);
}
function militarySpriteType(name,domain){
 var n=String(name||"").toLowerCase().replace(/[_-]+/g," ");
 if(/air defense|air-defense|anti air|antiair|sam battery/.test(n))return "air-defense";
 if(/carrier/.test(n))return "carrier";
 if(/battleship|destroyer|frigate|warship|naval/.test(n))return "battleship";
 if(/missile|rocket|launcher/.test(n))return "launcher";
 if(/helicopter|heli/.test(n))return "helicopter";
 if(/bomber/.test(n))return "bomber";
 if(/transport|cargo aircraft/.test(n))return "transport";
 if(/fighter|jet/.test(n))return "fighter";
 if(/tank|armou?r|mbt|tracked/.test(n))return "tank";
 if(domain==="land")return "tank";
 if(domain==="air")return "fighter";
 if(domain==="naval")return "battleship";
 return null;
}
function militaryCount(value){
 if(value&&typeof value==="object")value=value.count!==undefined?value.count:(value.quantity!==undefined?value.quantity:value.amount);
 var n=Number(value);return isFinite(n)&&n>0?n:0;
}
function collectMilitaryMarkers(){
 var manager=window.DeltaWarAI&&window.DeltaWarAI.manager,markers=[],index=0;
 if(!manager||!manager.getCountry)return markers;
 features.forEach(function(feature){
  var iso=countryIso(feature),country=iso?manager.getCountry("country-"+iso.toLowerCase()):null;
  if(!country)return;
  var point=militaryFeaturePoint(feature,mapBox);if(!point)return;
  var military=country.military||{},forces=military.forces||{},groups=["land","air","naval"],counts={},markerIndex=0;
  groups.forEach(function(domain){
   var group=forces[domain]||military[domain]||{};
   function add(name,value){
    var type=militarySpriteType(name,domain),count=militaryCount(value);
    if(!type||!count)return;
    counts[type]=(counts[type]||0)+count;
   }
   if(Array.isArray(group))group.forEach(function(item){if(typeof item==="string")add(item,1);else if(item&&typeof item==="object")add(item.name||item.type||item.unitType||item.id||domain,item);});
   else if(group&&typeof group==="object")Object.keys(group).forEach(function(key){var value=group[key];if(value&&typeof value==="object")add(value.name||value.type||value.unitType||key,value);else add(key,value);});
  });
  Object.keys(counts).forEach(function(type){var slot=markerIndex++,col=slot%3,row=Math.floor(slot/3);markers.push({type:type,x:point[0]+(col-1)*17,y:point[1]+row*16,count:counts[type],seed:(index++)*1.7});});
  var facilities=Array.isArray(military.facilities)?military.facilities:[];
  var infra=country.infrastructure||{};
  function addFacility(item,kind){
   var name=typeof item==="string"?item:(item&&(item.name||item.type||item.kind||item.id))||kind;
   var n=String(name).toLowerCase(),type=/airport|air base|airfield/.test(n)?"airfield":/port|shipyard|dock|naval base/.test(n)?"naval-base":"base";
   var slot=markerIndex++,col=slot%3,row=Math.floor(slot/3);
   markers.push({type:type,x:point[0]+(col-1)*17,y:point[1]+row*16,count:0,seed:(index++)*1.7});
  }
  facilities.forEach(function(item){addFacility(item,"base");});
  (Array.isArray(infra.airports)?infra.airports:[]).forEach(function(item){addFacility(item,"airfield");});
  (Array.isArray(infra.ports)?infra.ports:[]).forEach(function(item){addFacility(item,"naval base");});
  (Array.isArray(infra.factories)?infra.factories:[]).forEach(function(item){addFacility(item,"factory");});
 });
 return markers;
}
function drawTankGameSprite(phase){
 var treadOffset=(phase*13)%5;
 militaryCtx.save();militaryCtx.lineJoin="round";militaryCtx.lineCap="round";
 // Twin continuous tracks, viewed from above.
 var track=militaryCtx.createLinearGradient(-11,0,11,0);track.addColorStop(0,"#172a32");track.addColorStop(.22,"#52636a");track.addColorStop(.5,"#263b43");track.addColorStop(.8,"#64747a");track.addColorStop(1,"#172a32");
 [-8.2,8.2].forEach(function(tx){
  militaryCtx.fillStyle="#101e25";militaryCtx.strokeStyle="#b6c6c8";militaryCtx.lineWidth=.75;
  militaryCtx.beginPath();militaryCtx.roundRect?militaryCtx.roundRect(tx-2.7,-12,5.4,24,2):militaryCtx.rect(tx-2.7,-12,5.4,24);militaryCtx.fill();militaryCtx.stroke();
  militaryCtx.fillStyle=track;militaryCtx.fillRect(tx-1.9,-10.8,3.8,21.6);
  militaryCtx.save();militaryCtx.beginPath();militaryCtx.rect(tx-1.8,-10.5,3.6,21);militaryCtx.clip();
  for(var tread=-12;tread<14;tread+=4){var yy=tread+treadOffset;militaryCtx.strokeStyle="rgba(220,232,229,.7)";militaryCtx.lineWidth=.8;militaryCtx.beginPath();militaryCtx.moveTo(tx-1.7,yy);militaryCtx.lineTo(tx+1.7,yy+1.2);militaryCtx.stroke();}
  militaryCtx.restore();
  for(var wheel=-8;wheel<=8;wheel+=5.3){militaryCtx.fillStyle="#8a9a9d";militaryCtx.strokeStyle="#1a2a31";militaryCtx.lineWidth=.65;militaryCtx.beginPath();militaryCtx.arc(tx,wheel,1.35,0,Math.PI*2);militaryCtx.fill();militaryCtx.stroke();militaryCtx.fillStyle="#354b53";militaryCtx.beginPath();militaryCtx.arc(tx,wheel,.55,0,Math.PI*2);militaryCtx.fill();}
 });
 // Armoured hull with a raised front glacis and rear engine deck.
 var hull=militaryCtx.createLinearGradient(-6,0,6,0);hull.addColorStop(0,"#344b4d");hull.addColorStop(.22,"#9eae9d");hull.addColorStop(.5,"#657d70");hull.addColorStop(.78,"#aebba4");hull.addColorStop(1,"#2b4242");
 militaryCtx.shadowColor="rgba(0,0,0,.72)";militaryCtx.shadowBlur=3;militaryCtx.shadowOffsetY=2;
 militaryCtx.fillStyle=hull;militaryCtx.strokeStyle="#d5e0cb";militaryCtx.lineWidth=.9;
 militaryCtx.beginPath();militaryCtx.moveTo(-5.3,-10);militaryCtx.lineTo(4.5,-10);militaryCtx.lineTo(5.8,-6);militaryCtx.lineTo(5.8,8);militaryCtx.lineTo(3.8,11);militaryCtx.lineTo(-3.8,11);militaryCtx.lineTo(-5.8,8);militaryCtx.lineTo(-5.8,-6);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.shadowBlur=0;militaryCtx.shadowOffsetY=0;
 militaryCtx.fillStyle="rgba(20,39,39,.45)";militaryCtx.fillRect(-3.7,5.8,7.4,3.2);
 militaryCtx.strokeStyle="rgba(218,231,207,.6)";militaryCtx.lineWidth=.7;militaryCtx.beginPath();militaryCtx.moveTo(-3.8,-7.2);militaryCtx.lineTo(3.8,-7.2);militaryCtx.moveTo(-4.2,4.7);militaryCtx.lineTo(4.2,4.7);militaryCtx.stroke();
 militaryCtx.fillStyle="#3c5550";militaryCtx.strokeStyle="#c8d7c4";militaryCtx.lineWidth=.85;
 militaryCtx.beginPath();militaryCtx.moveTo(-3.5,-8.5);militaryCtx.lineTo(3.5,-8.5);militaryCtx.lineTo(4.2,-4.8);militaryCtx.lineTo(3.4,-2.8);militaryCtx.lineTo(-3.4,-2.8);militaryCtx.lineTo(-4.2,-4.8);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 // Turret ring and compact angular turret.
 militaryCtx.fillStyle="#253a39";militaryCtx.strokeStyle="#d1ddc8";militaryCtx.lineWidth=.8;militaryCtx.beginPath();militaryCtx.ellipse(0,-.2,4.7,5.2,0,0,Math.PI*2);militaryCtx.fill();militaryCtx.stroke();
 var turret=militaryCtx.createLinearGradient(-4,0,4,0);turret.addColorStop(0,"#405951");turret.addColorStop(.5,"#a1b29b");turret.addColorStop(1,"#344c43");
 militaryCtx.fillStyle=turret;militaryCtx.strokeStyle="#e0e8d5";militaryCtx.lineWidth=.8;militaryCtx.beginPath();militaryCtx.moveTo(-3.7,-3.3);militaryCtx.lineTo(-2.8,-5.1);militaryCtx.lineTo(2.8,-5.1);militaryCtx.lineTo(3.7,-3.3);militaryCtx.lineTo(3.7,2.4);militaryCtx.lineTo(2.2,4);militaryCtx.lineTo(-2.2,4);militaryCtx.lineTo(-3.7,2.4);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#263b3b";militaryCtx.beginPath();militaryCtx.arc(0,-.4,1.8,0,Math.PI*2);militaryCtx.fill();
 // Barrel is a simple visual element, not a functional firing simulation.
 militaryCtx.strokeStyle="#1b2b30";militaryCtx.lineWidth=3.1;militaryCtx.beginPath();militaryCtx.moveTo(0,-3.5);militaryCtx.lineTo(0,-15.5);militaryCtx.stroke();
 militaryCtx.strokeStyle="#c8d5cb";militaryCtx.lineWidth=1.55;militaryCtx.beginPath();militaryCtx.moveTo(-.25,-5);militaryCtx.lineTo(-.25,-15.1);militaryCtx.stroke();
 militaryCtx.fillStyle="#d5dfd1";militaryCtx.fillRect(-1.35,-15.8,2.7,1.4);
 // Small optics and restrained cyan status glint match the game's existing unit palette.
 militaryCtx.fillStyle="#70d7e8";militaryCtx.shadowColor="#4bc8e3";militaryCtx.shadowBlur=3;militaryCtx.beginPath();militaryCtx.arc(2.2,-3.1,.7,0,Math.PI*2);militaryCtx.fill();
 militaryCtx.shadowBlur=0;militaryCtx.fillStyle="rgba(232,239,220,.72)";militaryCtx.fillRect(-3.2,7.2,1.2,1.1);militaryCtx.fillRect(2,7.2,1.2,1.1);
 militaryCtx.restore();
}
function drawLauncherTruckGameSprite(phase,lift){
 var pulse=(Math.sin(phase*1.35)+1)*.5,glint=.22+pulse*.22,angle=Math.max(0,Math.min(1,lift||0))*-.82;
 militaryCtx.save();militaryCtx.lineJoin="round";militaryCtx.lineCap="round";
 // Stylized side-profile launcher truck. The raised deck is a visual game animation only.
 militaryCtx.shadowColor="rgba(0,0,0,.72)";militaryCtx.shadowBlur=5;militaryCtx.shadowOffsetY=3;
 militaryCtx.fillStyle="rgba(3,8,10,.5)";militaryCtx.beginPath();militaryCtx.ellipse(0,9,34,13,0,0,Math.PI*2);militaryCtx.fill();
 var armor=militaryCtx.createLinearGradient(0,-8,0,15);armor.addColorStop(0,"#a4b096");armor.addColorStop(.38,"#596e50");armor.addColorStop(1,"#1b3028");
 // Six large visible wheels, hubs and sidewall rings.
 [-22,-10,5,19].forEach(function(wx){militaryCtx.fillStyle="#101719";militaryCtx.beginPath();militaryCtx.arc(wx,10,5.1,0,Math.PI*2);militaryCtx.fill();militaryCtx.strokeStyle="#657267";militaryCtx.lineWidth=1;militaryCtx.stroke();militaryCtx.fillStyle="#879484";militaryCtx.beginPath();militaryCtx.arc(wx,10,2.4,0,Math.PI*2);militaryCtx.fill();militaryCtx.fillStyle="#d0d8c6";militaryCtx.fillRect(wx-.55,8.5,1.1,3);});
 militaryCtx.shadowBlur=0;militaryCtx.shadowOffsetY=0;
 // Long armored chassis and visible side panels.
 militaryCtx.fillStyle=armor;militaryCtx.strokeStyle="#c7d2bd";militaryCtx.lineWidth=1;
 militaryCtx.beginPath();militaryCtx.moveTo(-31,-1);militaryCtx.lineTo(25,-1);militaryCtx.lineTo(29,4);militaryCtx.lineTo(28,10);militaryCtx.lineTo(-29,10);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#263b2d";militaryCtx.fillRect(-28,1,51,3);
 militaryCtx.strokeStyle="rgba(224,235,216,.55)";militaryCtx.lineWidth=.7;
 [-25,-16,-7,2,11,20].forEach(function(px){militaryCtx.beginPath();militaryCtx.moveTo(px,4);militaryCtx.lineTo(px+4,4);militaryCtx.stroke();});
 // Cab at the front, with broad windshield and side window.
 militaryCtx.fillStyle="#536b4e";militaryCtx.strokeStyle="#d1ddc8";militaryCtx.lineWidth=1;
 militaryCtx.beginPath();militaryCtx.moveTo(15,-2);militaryCtx.lineTo(18,-12);militaryCtx.lineTo(28,-12);militaryCtx.lineTo(33,-5);militaryCtx.lineTo(33,5);militaryCtx.lineTo(16,5);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#24404a";militaryCtx.strokeStyle="#9bb9bc";
 militaryCtx.beginPath();militaryCtx.moveTo(20,-10);militaryCtx.lineTo(27,-10);militaryCtx.lineTo(30,-5);militaryCtx.lineTo(19,-5);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#162a30";militaryCtx.fillRect(20,-3,10,5);
 militaryCtx.fillStyle="#e0b56d";militaryCtx.fillRect(30,1,3,2);militaryCtx.fillStyle="#d9e3cf";militaryCtx.fillRect(32,5,3,1.5);
 militaryCtx.strokeStyle="#b9c9b5";militaryCtx.beginPath();militaryCtx.moveTo(17,-4);militaryCtx.lineTo(13,-6);militaryCtx.stroke();
 // Rear platform hinge and a clean, enclosed launcher deck that rises during preview.
 militaryCtx.fillStyle="#26382c";militaryCtx.fillRect(-27,-5,38,5);militaryCtx.strokeStyle="#9eae99";militaryCtx.strokeRect(-27,-5,38,5);
 militaryCtx.save();militaryCtx.translate(-13,-5);militaryCtx.rotate(angle);
 militaryCtx.fillStyle="#344a37";militaryCtx.strokeStyle="#d1ddc7";militaryCtx.lineWidth=1;
 militaryCtx.fillRect(-2,-4,34,8);militaryCtx.strokeRect(-2,-4,34,8);
 var pod=militaryCtx.createLinearGradient(0,-5,0,5);pod.addColorStop(0,"#aab59d");pod.addColorStop(.45,"#60765b");pod.addColorStop(1,"#263b2e");
 militaryCtx.fillStyle=pod;militaryCtx.strokeStyle="#d6e0d0";
 militaryCtx.beginPath();militaryCtx.moveTo(0,-5);militaryCtx.lineTo(29,-5);militaryCtx.lineTo(33,-2);militaryCtx.lineTo(33,2);militaryCtx.lineTo(29,5);militaryCtx.lineTo(0,5);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="rgba(20,37,28,.62)";militaryCtx.fillRect(5,-2.5,23,5);
 militaryCtx.strokeStyle="rgba(229,238,220,.65)";militaryCtx.beginPath();militaryCtx.moveTo(7,-3);militaryCtx.lineTo(7,3);militaryCtx.moveTo(25,-3);militaryCtx.lineTo(25,3);militaryCtx.stroke();
 militaryCtx.fillStyle="#6ed4df";militaryCtx.shadowColor="#69d9e8";militaryCtx.shadowBlur=2.5;militaryCtx.fillRect(27,-1,2,2);
 militaryCtx.restore();
 // Small amber marker and fictional DW side insignia.
 militaryCtx.shadowBlur=0;militaryCtx.fillStyle="#d7a85f";militaryCtx.fillRect(-29,-1,2,2);
 militaryCtx.fillStyle="rgba(232,239,220,.85)";militaryCtx.font="bold 3.2px Arial";militaryCtx.textAlign="center";militaryCtx.fillText("DW",1,8);
 militaryCtx.fillStyle="rgba(226,237,221,"+glint+")";militaryCtx.fillRect(-26,6,2,1);militaryCtx.fillRect(25,6,2,1);
 militaryCtx.restore();
}
function drawAirDefenseGameSprite(phase,launchCount){
 var radarAngle=phase*2.15,missileSlots=[[-11,-10],[1,-10],[-11,1],[1,1]];
 militaryCtx.save();militaryCtx.lineJoin="round";militaryCtx.lineCap="round";
 // Ground-anchored armored installation: layered foundation, no vehicle chassis.
 militaryCtx.shadowColor="rgba(0,0,0,.62)";militaryCtx.shadowBlur=5;militaryCtx.shadowOffsetY=3;
 var foundation=militaryCtx.createLinearGradient(0,12,0,23);
 foundation.addColorStop(0,"#657568");foundation.addColorStop(.35,"#34483c");foundation.addColorStop(1,"#17271f");
 militaryCtx.fillStyle=foundation;militaryCtx.strokeStyle="#9aa99a";militaryCtx.lineWidth=1;
 militaryCtx.beginPath();militaryCtx.moveTo(-29,17);militaryCtx.lineTo(-25,12);militaryCtx.lineTo(23,12);militaryCtx.lineTo(29,17);militaryCtx.lineTo(27,22);militaryCtx.lineTo(-27,22);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.shadowBlur=0;militaryCtx.fillStyle="#182820";militaryCtx.fillRect(-24,18,48,2);
 // Reinforced fixed pedestal and armored launcher housing.
 var housing=militaryCtx.createLinearGradient(-22,-7,22,12);
 housing.addColorStop(0,"#82917d");housing.addColorStop(.22,"#52684f");housing.addColorStop(.58,"#344b3b");housing.addColorStop(1,"#1d3028");
 militaryCtx.fillStyle=housing;militaryCtx.strokeStyle="#a9b5a2";militaryCtx.lineWidth=1;
 militaryCtx.beginPath();militaryCtx.moveTo(-23,12);militaryCtx.lineTo(-21,-3);militaryCtx.lineTo(-16,-9);militaryCtx.lineTo(16,-9);militaryCtx.lineTo(22,-3);militaryCtx.lineTo(24,12);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#26392f";militaryCtx.fillRect(-18,8,36,3);
 militaryCtx.strokeStyle="rgba(196,209,187,.55)";militaryCtx.lineWidth=.65;
 for(var rib=-16;rib<=16;rib+=8){militaryCtx.beginPath();militaryCtx.moveTo(rib,5);militaryCtx.lineTo(rib+1,-4);militaryCtx.stroke();}
 // Four distinct missile canisters, deliberately arranged as two upper and two lower.
 for(var mi=0;mi<4;mi++){
  var mx=missileSlots[mi][0],my=missileSlots[mi][1],spent=mi<launchCount;
  militaryCtx.save();militaryCtx.translate(mx,my);
  militaryCtx.fillStyle="#17251e";militaryCtx.strokeStyle="#b6c1ae";militaryCtx.lineWidth=.8;
  militaryCtx.beginPath();militaryCtx.roundRect(-4.1,-6.2,8.2,14.4,1.5);militaryCtx.fill();militaryCtx.stroke();
  if(!spent){
   var tube=militaryCtx.createLinearGradient(-3,0,3,0);tube.addColorStop(0,"#25382d");tube.addColorStop(.45,"#a0aa91");tube.addColorStop(1,"#34483a");
   militaryCtx.fillStyle=tube;militaryCtx.fillRect(-2.9,-5.2,5.8,12.4);
   militaryCtx.fillStyle="#c4cbb8";militaryCtx.fillRect(-2.5,-5.5,5,1.2);
   militaryCtx.fillStyle="#1a2921";militaryCtx.fillRect(-2.2,5.8,4.4,1);
   militaryCtx.fillStyle="rgba(223,230,212,.45)";militaryCtx.fillRect(-1.9,-3.8,.7,7.5);
  }else{militaryCtx.fillStyle="#26332b";militaryCtx.fillRect(-2.8,-4.8,5.6,11.4);}
  militaryCtx.fillStyle="#d0a45f";militaryCtx.fillRect(-3.2,-6.7,6.4,1);
  militaryCtx.restore();
 }
 // Bolted side plates, access panels and restrained status lamps.
 militaryCtx.strokeStyle="rgba(202,214,195,.72)";militaryCtx.lineWidth=.65;
 militaryCtx.strokeRect(-20,2,6,5);militaryCtx.strokeRect(14,2,6,5);
 for(var bi=0;bi<6;bi++){militaryCtx.fillStyle="#c0c8b7";militaryCtx.beginPath();militaryCtx.arc(-19+bi*7.5,14,.55,0,Math.PI*2);militaryCtx.fill();}
 militaryCtx.fillStyle="#e0b65f";militaryCtx.fillRect(-22,9,2,1.4);militaryCtx.fillStyle="#72c9d0";militaryCtx.fillRect(20,9,2,1.4);
 // Independent radar pedestal beside the launcher; only its antenna assembly rotates.
 militaryCtx.save();militaryCtx.translate(39,7);
 militaryCtx.shadowColor="rgba(0,0,0,.45)";militaryCtx.shadowBlur=2;
 militaryCtx.fillStyle="#26392f";militaryCtx.strokeStyle="#a8b5a1";militaryCtx.lineWidth=.8;
 militaryCtx.beginPath();militaryCtx.moveTo(-7,15);militaryCtx.lineTo(-5,9);militaryCtx.lineTo(5,9);militaryCtx.lineTo(7,15);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#53664e";militaryCtx.fillRect(-2.2,-4,4.4,14);
 militaryCtx.strokeStyle="#bac6b2";militaryCtx.lineWidth=1.1;militaryCtx.beginPath();militaryCtx.moveTo(0,0);militaryCtx.lineTo(0,-11);militaryCtx.stroke();
 militaryCtx.translate(0,-12);militaryCtx.rotate(radarAngle);
 // Distinct asymmetrical rotating cross-arm and directional radar face make rotation unmistakable.
 militaryCtx.strokeStyle="#d4dfca";militaryCtx.lineWidth=2.1;militaryCtx.beginPath();militaryCtx.moveTo(-9,0);militaryCtx.lineTo(9,0);militaryCtx.stroke();
 militaryCtx.fillStyle="#8fa18a";militaryCtx.fillRect(-10,-2.2,5,4.4);
 militaryCtx.fillStyle="#b8c6ad";militaryCtx.beginPath();militaryCtx.moveTo(5,-4);militaryCtx.lineTo(12,-2);militaryCtx.lineTo(12,2);militaryCtx.lineTo(5,4);militaryCtx.closePath();militaryCtx.fill();militaryCtx.strokeStyle="#dce8d2";militaryCtx.stroke();
 militaryCtx.fillStyle="rgba(82,210,226,.24)";militaryCtx.beginPath();militaryCtx.moveTo(12,-2);militaryCtx.lineTo(23,-7);militaryCtx.lineTo(23,7);militaryCtx.closePath();militaryCtx.fill();
 militaryCtx.restore();
 // Faint scanning sweep and pulse are independent of the launcher body.
 militaryCtx.save();militaryCtx.translate(39,-5);militaryCtx.rotate(radarAngle*.42);
 militaryCtx.strokeStyle="rgba(87,211,225,.35)";militaryCtx.lineWidth=.7;militaryCtx.beginPath();militaryCtx.arc(0,0,16,-.48,.48);militaryCtx.stroke();
 militaryCtx.restore();
 militaryCtx.restore();
}
function drawHelicopterTopSprite(phase){
 militaryCtx.save();militaryCtx.lineJoin="round";militaryCtx.lineCap="round";
 // Soft rotor shadow and four-blade main rotor.
 militaryCtx.fillStyle="rgba(5,13,13,.22)";militaryCtx.beginPath();militaryCtx.ellipse(0,-1,22,18,0,0,Math.PI*2);militaryCtx.fill();
 militaryCtx.save();militaryCtx.translate(0,-2);militaryCtx.rotate(phase*3.1);
 militaryCtx.strokeStyle="rgba(192,211,198,.78)";militaryCtx.lineWidth=2.2;militaryCtx.beginPath();militaryCtx.moveTo(-20,0);militaryCtx.lineTo(20,0);militaryCtx.moveTo(0,-20);militaryCtx.lineTo(0,20);militaryCtx.stroke();
 militaryCtx.strokeStyle="rgba(36,51,43,.9)";militaryCtx.lineWidth=3.4;militaryCtx.beginPath();militaryCtx.moveTo(-16,0);militaryCtx.lineTo(16,0);militaryCtx.moveTo(0,-16);militaryCtx.lineTo(0,16);militaryCtx.stroke();militaryCtx.restore();
 // Stub wings and compact engine shoulders.
 var armor=militaryCtx.createLinearGradient(-15,0,15,0);armor.addColorStop(0,"#293c30");armor.addColorStop(.28,"#718267");armor.addColorStop(.55,"#a4b097");armor.addColorStop(1,"#344a38");
 militaryCtx.fillStyle="#26392f";militaryCtx.strokeStyle="#c7d4be";militaryCtx.lineWidth=.85;
 militaryCtx.beginPath();militaryCtx.moveTo(-4,-2);militaryCtx.lineTo(-16,1);militaryCtx.lineTo(-17,5);militaryCtx.lineTo(-5,5);militaryCtx.moveTo(4,-2);militaryCtx.lineTo(16,1);militaryCtx.lineTo(17,5);militaryCtx.lineTo(5,5);militaryCtx.stroke();
 militaryCtx.fillStyle=armor;militaryCtx.beginPath();militaryCtx.moveTo(-3,-8);militaryCtx.lineTo(3,-8);militaryCtx.lineTo(5,2);militaryCtx.lineTo(4,10);militaryCtx.lineTo(1,18);militaryCtx.lineTo(-1,18);militaryCtx.lineTo(-4,10);militaryCtx.lineTo(-5,2);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 // Tandem cockpit glazing, nose and tail boom.
 militaryCtx.fillStyle="#21434b";militaryCtx.strokeStyle="#9ec0bd";militaryCtx.lineWidth=.8;
 militaryCtx.beginPath();militaryCtx.ellipse(0,-9,2.7,4.2,0,0,Math.PI*2);militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.beginPath();militaryCtx.ellipse(0,-2.2,2.8,3.8,0,0,Math.PI*2);militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#9aa98d";militaryCtx.beginPath();militaryCtx.moveTo(-1.5,12);militaryCtx.lineTo(1.5,12);militaryCtx.lineTo(1.1,22);militaryCtx.lineTo(-1.1,22);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 militaryCtx.fillStyle="#3f5744";militaryCtx.beginPath();militaryCtx.moveTo(-1.1,19);militaryCtx.lineTo(-4,23);militaryCtx.lineTo(4,23);militaryCtx.lineTo(1.1,19);militaryCtx.closePath();militaryCtx.fill();militaryCtx.stroke();
 // Tail rotor spins independently at the rear.
 militaryCtx.save();militaryCtx.translate(0,22);militaryCtx.rotate(-phase*5.2);militaryCtx.strokeStyle="#d0d9c9";militaryCtx.lineWidth=1.3;militaryCtx.beginPath();militaryCtx.moveTo(-4.3,0);militaryCtx.lineTo(4.3,0);militaryCtx.moveTo(0,-4.3);militaryCtx.lineTo(0,4.3);militaryCtx.stroke();militaryCtx.restore();
 // Landing skids, engine highlights and navigation lights.
 militaryCtx.strokeStyle="#202e2a";militaryCtx.lineWidth=1.8;militaryCtx.beginPath();militaryCtx.moveTo(-6,-7);militaryCtx.lineTo(-6,13);militaryCtx.moveTo(6,-7);militaryCtx.lineTo(6,13);militaryCtx.moveTo(-9,13);militaryCtx.lineTo(-3,13);militaryCtx.moveTo(3,13);militaryCtx.lineTo(9,13);militaryCtx.stroke();
 militaryCtx.fillStyle="#b9c6a9";militaryCtx.fillRect(-3.8,1.2,1.1,4.5);militaryCtx.fillRect(2.7,1.2,1.1,4.5);
 militaryCtx.fillStyle="#e0b65f";militaryCtx.fillRect(-16,2,1.8,1.4);militaryCtx.fillStyle="#72d8e8";militaryCtx.fillRect(14,2,1.8,1.4);
 militaryCtx.restore();
}
function drawMilitarySprite(marker,time){
 var x=marker.x,y=marker.y,phase=time*.0015+(marker.seed||0),bob=Math.sin(phase)*.7,type=marker.type;
 if(type==="fighter"||type==="bomber"||type==="transport")x+=Math.sin(phase*.7)*1.15;
 var scale=type==="carrier"||type==="battleship"?.58:type==="tank"?Math.min(1.8,1+Math.log(Math.max(1,zoom))*.12):type==="air-defense"?Math.min(1.85,1.25+Math.log(Math.max(1,zoom))*.1):1;
 militaryCtx.save();militaryCtx.translate(x,y+bob);if(type==="launcher")militaryCtx.rotate(0);militaryCtx.scale(scale,scale);
 militaryCtx.lineJoin="round";militaryCtx.lineCap="round";militaryCtx.lineWidth=1;
 militaryCtx.shadowColor="rgba(0,0,0,.7)";militaryCtx.shadowBlur=4;militaryCtx.shadowOffsetY=2;
 var body="#9eb4bf",edge="#e0edf1",dark="#263b49",accent="#55c9e8";
 function path(points,fill,stroke){militaryCtx.beginPath();militaryCtx.moveTo(points[0][0],points[0][1]);for(var i=1;i<points.length;i++)militaryCtx.lineTo(points[i][0],points[i][1]);militaryCtx.closePath();militaryCtx.fillStyle=fill;militaryCtx.fill();militaryCtx.strokeStyle=stroke||edge;militaryCtx.stroke();}
 function rect(x0,y0,w,h,fill,stroke){militaryCtx.fillStyle=fill;militaryCtx.fillRect(x0,y0,w,h);militaryCtx.strokeStyle=stroke||edge;militaryCtx.strokeRect(x0,y0,w,h);}
 function circle(cx,cy,r,fill){militaryCtx.beginPath();militaryCtx.arc(cx,cy,r,0,Math.PI*2);militaryCtx.fillStyle=fill;militaryCtx.fill();militaryCtx.strokeStyle=edge;militaryCtx.stroke();}
 if(type==="tank"){
  drawTankGameSprite(phase);
 }else if(type==="fighter"){
  drawFighterJetGameSprite(0,0,-Math.PI/2,1,false);
 }else if(type==="bomber"||type==="transport"){
  var wing=type==="fighter"?8:type==="bomber"?10:11,bodyHalf=type==="transport"?3.2:2.1,tail=type==="fighter"?5:type==="bomber"?4:4;
  path([[0,-10],[-2,-3],[-wing,-1],[-wing+1,2],[-2,1],[-3,7],[-tail,9],[0,8],[tail,9],[3,7],[2,1],[wing-1,2],[wing,-1],[2,-3]],body,edge);
  militaryCtx.beginPath();militaryCtx.moveTo(0,-8);militaryCtx.lineTo(0,7);militaryCtx.strokeStyle=accent;militaryCtx.lineWidth=1;militaryCtx.stroke();
  if(type==="transport"){rect(-4,-2,8,2,dark,edge);rect(-3,3,6,2,dark,edge);}
  if(type==="bomber"){militaryCtx.beginPath();militaryCtx.moveTo(-7,-1);militaryCtx.lineTo(7,-1);militaryCtx.strokeStyle=dark;militaryCtx.stroke();}
 }else if(type==="helicopter"){
  drawHelicopterTopSprite(phase);
}else if(type==="battleship"||type==="carrier"){
  drawNavalShipGameSprite(0,0,-Math.PI/2,type,1);
 }else if(type==="air-defense"){
  // Rendered by the dedicated offline WebGL 1 model layer below.
 }else if(type==="launcher"){
  drawLauncherTruckGameSprite(phase,marker.launcherLift||0);
 }else if(type==="airfield"){
  militaryCtx.save();militaryCtx.rotate(-.18);rect(-3,-11,6,22,"#344b58",edge);militaryCtx.setLineDash([2,2]);militaryCtx.strokeStyle="#f3d88e";militaryCtx.beginPath();militaryCtx.moveTo(0,-9);militaryCtx.lineTo(0,9);militaryCtx.stroke();militaryCtx.restore();circle(0,0,2,accent);
 }else if(type==="naval-base"){
  path([[-10,-5],[6,-5],[10,0],[6,5],[-10,5]],dark,edge);rect(-6,-3,8,6,body,edge);rect(3,-2,3,4,accent,edge);
 }else{
  path([[-8,-7],[5,-7],[9,-2],[9,7],[-8,7]],dark,edge);rect(-5,-4,5,5,body,edge);rect(2,-4,4,8,accent,edge);
 }
 militaryCtx.restore();
 if(marker.count>0){
  militaryCtx.save();militaryCtx.font="bold 8px Arial";militaryCtx.textAlign="center";militaryCtx.textBaseline="middle";
  var label=marker.count>999?"999+":String(Math.round(marker.count));
  var bx=marker.x+10,by=marker.y-9;
  militaryCtx.fillStyle="rgba(3,16,29,.94)";militaryCtx.strokeStyle="rgba(103,218,244,.9)";militaryCtx.lineWidth=.8;
  militaryCtx.beginPath();militaryCtx.arc(bx,by,7,0,Math.PI*2);militaryCtx.fill();militaryCtx.stroke();
  militaryCtx.fillStyle="#effbff";militaryCtx.fillText(label,bx,by+.3);militaryCtx.restore();
 }
}
function drawMilitaryOverlay(){
 if(!militaryCtx||!militaryOverlay)return;
 var w=viewport.clientWidth,h=viewport.clientHeight;
 militaryCtx.clearRect(0,0,w,h);
 if(!mapBox||!features.length)return;
 var markers=collectMilitaryMarkers(),time=Date.now(),airDefenseModels=[],helicopterModels=[],useHelicopter3D=!!helicopter3DRenderer&&(zoom>=2.6||!!helicopterVisualPreview);
 for(var i=0;i<markers.length;i++){
  if(markers[i].type==="air-defense"){
   airDefenseModels.push({x:markers[i].x,y:markers[i].y,scale:Math.min(1.85,1.25+Math.log(Math.max(1,zoom))*.1),phase:time*.0015+(markers[i].seed||0),launchCount:markers[i].defenseLaunchCount||0});
  }else if(markers[i].type==="helicopter"&&useHelicopter3D){
   helicopterModels.push({x:markers[i].x,y:markers[i].y,scale:Math.min(1.65,1.15+Math.log(Math.max(1,zoom))*.1),seed:markers[i].seed});
  }else{
   drawMilitarySprite(markers[i],time);
  }
 }
 if(helicopterVisualPreview){
  var elapsed=time-helicopterVisualPreview.start;
  if(elapsed<helicopterVisualPreview.duration){
   var progress=Math.max(0,Math.min(1,elapsed/helicopterVisualPreview.duration));
   var hx=helicopterVisualPreview.sx+(helicopterVisualPreview.tx-helicopterVisualPreview.sx)*progress;
   var hy=helicopterVisualPreview.sy+(helicopterVisualPreview.ty-helicopterVisualPreview.sy)*progress;
   var heading=Math.atan2(-(helicopterVisualPreview.tx-helicopterVisualPreview.sx),(helicopterVisualPreview.sy-helicopterVisualPreview.ty)/0.6);
   if(useHelicopter3D)helicopterModels.push({x:hx,y:hy,scale:Math.min(1.7,1.25+Math.log(Math.max(1,zoom))*.1),seed:"helicopter-visual-preview",heading:heading});
   else drawMilitarySprite({type:"helicopter",x:hx,y:hy,count:0,seed:0},time);
  }else{
   helicopterVisualPreview=null;
  }
 }
 if(tankVisualPreview){if(time-tankVisualPreview.start<tankVisualPreview.duration){drawMilitarySprite({type:"tank",x:tankVisualPreview.x,y:tankVisualPreview.y,count:0,seed:0},time);}else{tankVisualPreview=null;}}
 if(launcherVisualPreview){var launcherElapsed=time-launcherVisualPreview.start,launcherLift=Math.max(0,Math.min(1,launcherElapsed/1050));launcherLift=launcherLift<1?launcherLift*launcherLift*(3-2*launcherLift):1;if(launcherElapsed<launcherVisualPreview.duration){drawMilitarySprite({type:"launcher",x:launcherVisualPreview.x,y:launcherVisualPreview.y,count:0,seed:0,launcherLift:launcherLift},time);if(launcherElapsed>1250&&!launcherVisualPreview.missileStarted){launcherVisualPreview.missileStarted=true;var ltx=mapBox.x+mapBox.w*.68,lty=mapBox.y+mapBox.h*.36;addBattlefieldEffect("missile",launcherVisualPreview.x+24,launcherVisualPreview.y-13,ltx,lty,2600);}}else{launcherVisualPreview=null;}}
 if(airDefenseVisualPreview){airDefenseModels.push({x:airDefenseVisualPreview.x,y:airDefenseVisualPreview.y,scale:Math.min(1.85,1.25+Math.log(Math.max(1,zoom))*.1),phase:time*.00215,launchCount:airDefenseVisualPreview.launchCount||0,seed:"air-defense-test"});}
 if(airDefense3DRenderer)airDefense3DRenderer.render(airDefenseModels,w,h,time);else{for(var ai=0;ai<airDefenseModels.length;ai++){militaryCtx.save();militaryCtx.translate(airDefenseModels[ai].x,airDefenseModels[ai].y);militaryCtx.scale(airDefenseModels[ai].scale,airDefenseModels[ai].scale);drawAirDefenseGameSprite(time*.0015,airDefenseModels[ai].launchCount);militaryCtx.restore();}}
 if(helicopter3DRenderer)helicopter3DRenderer.render(helicopterModels,w,h,time);
 drawBattlefieldEffects(time);
 if(markers.length||battlefieldEffects.length||tankVisualPreview||launcherVisualPreview||airDefenseVisualPreview||helicopterVisualPreview){
  if(!militaryAnimationFrame)militaryAnimationFrame=requestAnimationFrame(function tick(){militaryAnimationFrame=null;drawMilitaryOverlay();});
 }else if(militaryAnimationFrame){cancelAnimationFrame(militaryAnimationFrame);militaryAnimationFrame=null;}
}
function pointInRing(lon,lat,ring){var inside=false;for(var i=0,j=ring.length-1;i<ring.length;j=i++){var xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];var intersect=((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi+0.0000001)+xi);if(intersect)inside=!inside;}return inside;}
function pointInFeature(lon,lat,feature){var polys=featurePolygons(feature);for(var p=0;p<polys.length;p++){var rings=polys[p];if(!rings.length||!pointInRing(lon,lat,rings[0]))continue;var inHole=false;for(var h=1;h<rings.length;h++){if(pointInRing(lon,lat,rings[h])){inHole=true;break;}}if(!inHole)return true;}return false;}
function mapProvinceBounds(b){return {minLon:Math.max(-180,(0-b.x)/b.w*360-180),maxLon:Math.min(180,(viewport.clientWidth-b.x)/b.w*360-180),minLat:Math.max(-90,90-(viewport.clientHeight-b.y)/b.h*180),maxLat:Math.min(90,90-(0-b.y)/b.h*180)};}
function visibleProvinceFeatures(b){if(zoom<4.2||!window.DeltaWarProvinceLayer||!provinceFeatures.length)return [];return window.DeltaWarProvinceLayer.visible(provinceFeatures,mapProvinceBounds(b||mapBox));}
function drawProvinceBoundaries(b){var visible=visibleProvinceFeatures(b);if(!visible.length)return;ctx.save();ctx.lineJoin="round";ctx.lineCap="round";for(var i=0;i<visible.length;i++){var f=visible[i],polys=featurePolygons(f);ctx.beginPath();polys.forEach(function(rings){rings.forEach(function(ring){pathRing(ring,b);});});ctx.strokeStyle="rgba(4,22,34,.96)";ctx.lineWidth=f===selectedProvince?3.2:2.1;ctx.stroke();ctx.strokeStyle=f===selectedProvince?"rgba(255,218,126,1)":"rgba(164,218,220,.94)";ctx.lineWidth=f===selectedProvince?2.35:Math.max(.9,1.2+Math.min(.35,Math.log(Math.max(1,zoom))*.08));ctx.stroke();}ctx.restore();}
function drawCountryBoundaryOverlay(b){ctx.save();ctx.lineJoin="round";ctx.lineCap="round";ctx.shadowBlur=2;for(var i=0;i<features.length;i++){var f=features[i],polys=featurePolygons(f),isSelected=selected&&countryIso(f)===countryIso(selected);ctx.beginPath();polys.forEach(function(rings){rings.forEach(function(ring){pathRing(ring,b);});});ctx.strokeStyle=isSelected?"rgba(255,211,119,.98)":"rgba(48,190,218,.94)";ctx.shadowColor=isSelected?"rgba(255,191,91,.58)":"rgba(30,190,222,.32)";ctx.lineWidth=isSelected?3.0:Math.max(1.15,Math.min(2.45,1.15+Math.log(Math.max(1,zoom))*.24));ctx.stroke();}ctx.restore();}
function pickProvince(clientX,clientY){if(zoom<4.2||!window.DeltaWarProvinceLayer)return null;var r=canvas.getBoundingClientRect(),x=clientX-r.left,y=clientY-r.top,b=mapBox;if(!b||x<b.x||x>b.x+b.w||y<b.y||y>b.y+b.h)return null;var lon=(x-b.x)/b.w*360-180,lat=90-(y-b.y)/b.h*180,visible=visibleProvinceFeatures(b),code=selected?countryIso(selected):null;return window.DeltaWarProvinceLayer.pick(visible,lon,lat,code);}
function pickCountry(clientX,clientY){var r=canvas.getBoundingClientRect(),x=clientX-r.left,y=clientY-r.top,b=mapBox;if(!b||x<b.x||x>b.x+b.w||y<b.y||y>b.y+b.h)return null;var lon=(x-b.x)/b.w*360-180,lat=90-(y-b.y)/b.h*180;for(var i=features.length-1;i>=0;i--){if(pointInFeature(lon,lat,features[i]))return features[i];}return null;}
function updateProvince(province){if(!province)return;selectedProvince=province;var parent=countryByIso[province._dwCode],p=province.properties||{},name=province._dwName||p.NAME_1||p.name||"Province";if(parent)selected=parent;byId("country-name").textContent=String(name).toUpperCase();byId("country-subtitle").textContent="Province of "+(parent?countryName(parent):province._dwCode);byId("country-population").textContent="—";byId("country-area").textContent="—";byId("country-government").textContent=p.TYPE_1||"Administrative division";byId("country-relations").textContent=parent?"Part of "+countryName(parent):"Administrative division";if(parent)byId("country-flag").innerHTML=flagForFeature(parent);draw();showToast("Selected province: "+name);}
function updateCountry(f){selectedProvince=null;selected=f;if(!f)return;var name=countryName(f);byId("country-name").textContent=name.toUpperCase();byId("country-subtitle").textContent=isAutonomousTerritory(f)?"Autonomous territory · playable campaign":"Country overview";byId("country-population").textContent=formatNumber(prop(f,"POP_EST"));var area=Number(prop(f,"AREA_KM2"));byId("country-area").textContent=isFinite(area)&&area>0?formatNumber(area)+" km²":"—";byId("country-government").textContent=prop(f,"TYPE")||prop(f,"GOVT")||"Republic";byId("country-relations").textContent="Neutral";byId("country-flag").innerHTML=flagForFeature(f);byId("mini-highlight").style.left=(Math.max(5,Math.min(90,(Number(prop(f,"LABEL_X"))+180)/360*100||54)))+"%";draw();if(byId("country-tab-content"))showCountryTab(0);if(byId("module-card")&&byId("module-card").style.display!=="none"&&document.querySelector(".nav-item.active")){var activeSection=document.querySelector(".nav-item.active").getAttribute("data-section");if(activeSection==="Economy")renderEconomyModule(byId("module-card"));else if(activeSection==="Military")renderMilitaryModule(byId("module-card"));}}
function renderCountryOptions(query){var list=byId("country-options");if(!list)return;var q=String(query||"").toLowerCase(),items=features.filter(function(f){return countryName(f).toLowerCase().indexOf(q)!==-1;});items.sort(function(a,b){return countryName(a).localeCompare(countryName(b));});list.innerHTML="";if(!items.length){var empty=document.createElement("div");empty.className="selection-loading";empty.textContent="No matching countries";list.appendChild(empty);return;}var fragment=document.createDocumentFragment();items.forEach(function(feature){var button=document.createElement("button");button.type="button";button.className="country-option"+(pendingCountry===feature?" selected":"");var flag=document.createElement("span");flag.className="country-option-flag";flag.innerHTML=flagForFeature(feature);var name=document.createElement("span");name.className="country-option-name";name.textContent=countryName(feature);var code=document.createElement("small");code.textContent=countryIso(feature);button.appendChild(flag);button.appendChild(name);button.appendChild(code);button.addEventListener("click",function(){pendingCountry=feature;byId("selection-preview-flag").innerHTML=flagForFeature(feature);byId("selection-preview-name").textContent=countryName(feature);byId("start-game").disabled=false;var options=list.querySelectorAll(".country-option");for(var i=0;i<options.length;i++){options[i].classList.toggle("selected",options[i]===button);}});fragment.appendChild(button);});list.appendChild(fragment);}
function startSelectedCampaign(){
 if(!pendingCountry)return;
 if(isChangingCampaign){
  var iso=countryIso(pendingCountry);
  try{
   if(!iso)throw new Error("country_iso_unavailable");
   window.sessionStorage.setItem("delta-war-next-campaign",iso);
   window.localStorage.removeItem("delta-war-ai-save-v1");
   window.location.reload();
  }catch(error){showToast("Could not safely reset the campaign. Check browser storage settings.");}
  return;
 }
 setPlayerCountry(pendingCountry);byId("country-select-screen").classList.add("is-hidden");showModule("Map");
}
function openCountryChange(){
 if(!playerCountry)return;
 isChangingCampaign=true;pendingCountry=playerCountry;
 byId("campaign-title").textContent="Start a new campaign";
 byId("campaign-intro").textContent="Choose a new country. Your current campaign and its saved progress will be cleared, and a fresh game will begin.";
 byId("start-game").innerHTML='START NEW CAMPAIGN <span>›</span>';
 byId("start-game").disabled=false;
 byId("cancel-country-change").hidden=false;
 byId("selection-preview-flag").innerHTML=flagForFeature(playerCountry);
 byId("selection-preview-name").textContent=countryName(playerCountry);
 byId("country-search").value="";
 renderCountryOptions("");
 byId("country-select-screen").classList.remove("is-hidden");
}
function cancelCountryChange(){
 isChangingCampaign=false;pendingCountry=null;
 byId("country-select-screen").classList.add("is-hidden");
 byId("campaign-title").textContent="Choose your nation";
 byId("campaign-intro").textContent="Select the country you want to lead. Your campaign will begin with its national economy and position on the world map.";
 byId("start-game").innerHTML='START CAMPAIGN <span>›</span>';
 byId("start-game").disabled=true;
 byId("cancel-country-change").hidden=true;
 byId("selection-preview-flag").textContent="—";
 byId("selection-preview-name").textContent="No country selected";
}
function setupCountrySelection(){
 byId("country-search").addEventListener("input",function(){renderCountryOptions(this.value);});
 byId("start-game").addEventListener("click",startSelectedCampaign);
 byId("change-country").addEventListener("click",openCountryChange);
 byId("cancel-country-change").addEventListener("click",cancelCountryChange);
}
function setupInterface(){
  var card=document.querySelector(".country-card"),heading=document.querySelector(".country-heading");
  var ownButton=document.createElement("button");ownButton.type="button";ownButton.id="show-player-country";ownButton.className="show-player-country";ownButton.textContent="MY COUNTRY";ownButton.addEventListener("click",function(){if(playerCountry){updateCountry(playerCountry);var active=document.querySelector(".nav-item.active");if(byId("module-card").style.display!=="none"&&active&&active.getAttribute("data-section")==="Economy"){var key="Economy:"+(countryIso(playerCountry)||"none");moduleViewCache[key]=byId("module-card").innerHTML;activeModuleViewKey=key;}}});heading.appendChild(ownButton);
  var tabs=document.createElement("div");tabs.className="country-tabs";tabs.id="country-tabs";
  ["GENERAL","ECONOMY","DIPLOMACY","MILITARY"].forEach(function(label,i){var b=document.createElement("button");b.type="button";b.textContent=label;b.className=i===0?"active":"";b.setAttribute("data-country-tab",String(i));b.addEventListener("click",function(){showCountryTab(i);});tabs.appendChild(b);});
  card.insertBefore(tabs,document.querySelector(".country-stats"));
  var content=document.createElement("div");content.id="country-tab-content";content.className="country-tab-content";
  document.querySelector(".country-stats").style.display="none";document.querySelector(".relations-row").style.display="none";document.querySelector(".mini-map").style.display="none";card.appendChild(content);showCountryTab(0);
  var module=document.createElement("aside");module.id="module-card";module.className="module-card";module.style.display="none";module.addEventListener("click",function(event){var target=event.target;while(target&&target!==module&&target.getAttribute("data-action")!=="show-player-country")target=target.parentNode;if(target&&target!==module&&playerCountry){updateCountry(playerCountry);var active=document.querySelector(".nav-item.active"),section=active?active.getAttribute("data-section"):"Economy";showModule(section);}});byId("map-viewport").appendChild(module);
}
function showCountryTab(index){
  activeCountryTab=index;
  document.querySelectorAll("[data-country-tab]").forEach(function(b){b.classList.toggle("active",Number(b.getAttribute("data-country-tab"))===index);});
  var f=selected,p=f&&f.properties||{},box=byId("country-tab-content");if(!box)return;var rows=[];
  function row(k,v){rows.push('<div class="info-row"><span>'+k+'</span><strong>'+((v===undefined||v===null||v==="")?"—":v)+'</strong></div>');}
  if(index===0){
    row("Capital",p.CAPITAL);row("Continent",p.CONTINENT);if(isAutonomousTerritory(f))row("Political status",countryIso(f)==="GRL"?"Autonomous territory within the Kingdom of Denmark":"Unincorporated territory of the United States");row("Population",formatNumber(p.POP_EST));row("Area",formatNumber(p.AREA_KM2)+" km²");row("Government",p.TYPE);
    var iso=countryIso(f),leaderData=window.DeltaWarAI&&window.DeltaWarAI.InitialLeadersData,leader=leaderData&&leaderData.leaders&&leaderData.leaders[iso];
    if(leader){
      row("Leader",leader.leader||leader.headOfState);
    }else{row("Leader","Not listed in offline snapshot");}
  }
  if(index===1){
    var country=economyForFeature(f),economy=country&&country.economy||{},fiscal=economy.fiscal||{},initial=economy.initialEconomy||fiscal;
    if(country&&initial){
      row("GDP",formatBillions(initial.gdpUsdBillions));
      row("Annual government revenue",formatBillions(initial.annualRevenueUsdBillions));
      row("Annual government expenditure",formatBillions(initial.annualExpenditureUsdBillions));
      row("Annual balance",formatBillions(initial.annualBalanceUsdBillions));
      row("Treasury cash",economy.treasuryCashBalance===null||economy.treasuryCashBalance===undefined?"Not initialized":formatLiveBillions(economy.treasuryCashBalance));
      row("Government debt",economy.simulatedDebtBalance===null||economy.simulatedDebtBalance===undefined?formatLiveBillions(initial.governmentDebtUsdBillions):formatLiveBillions(economy.simulatedDebtBalance));
      row("Reference year",initial.referenceYear);
      if(Number(economy.economyTurnCount)>0){row("Last 5h net",formatLiveBillions(economy.lastTurnNet));row("Simulated turns",String(economy.economyTurnCount));}
    }else{
      row("GDP","Economy baseline unavailable");row("Annual government revenue","—");row("Annual government expenditure","—");row("Annual balance","—");row("Treasury cash","Not initialized");row("Source","Offline country baseline");
    }
  }
  if(index===2){
    var diplomaticCountry=economyForFeature(f),diplomacy=diplomaticCountry&&diplomaticCountry.diplomacy||{},manager=window.DeltaWarAI&&window.DeltaWarAI.manager,playerRecord=playerCountry?economyForFeature(playerCountry):null,relationship=null;
    if(diplomaticCountry&&playerRecord&&diplomaticCountry.countryId!==playerRecord.countryId&&manager){relationship=manager.getRelationship(diplomaticCountry.countryId,playerRecord.countryId);}
    if(diplomaticCountry&&playerRecord&&diplomaticCountry.countryId===playerRecord.countryId){row("Relations with player","Your country");}
    if(diplomaticCountry&&playerRecord&&diplomaticCountry.countryId!==playerRecord.countryId){
      var playerOrgs=playerRecord.diplomacy&&playerRecord.diplomacy.organizations||[],countryOrgs=diplomacy.organizations||[];
      var sharedOrgs=countryOrgs.filter(function(item){return playerOrgs.some(function(other){return other.organizationId===item.organizationId&&item.status==="member"&&other.status==="member";});}).map(function(item){return item.organizationId;});
      row("Shared organizations with player",sharedOrgs.length?sharedOrgs.join(" · "):"None recorded");
    }
    else if(relationship){var relationScore=Number(relationship.relation)||0;row("Relations with player",relationScore>=60?"Friendly":relationScore>=25?"Positive":relationScore<=-60?"Hostile":relationScore<=-25?"Strained":"Neutral");row("Trust",String(relationship.trust)+"/100");row("Tension",String(relationship.tension)+"/100");}
    else{row("Relations with player","No specific bilateral baseline recorded");}
    if(relationship&&relationship.conflictStatus&&relationship.conflictStatus!=="none"){row("Conflict status",relationship.conflictStatus.replace(/_/g," ").toUpperCase());if(relationship.notes)row("Situation",relationship.notes);}
    else{row("Conflict status","No active interstate conflict recorded");}
    var organizations=diplomacy.organizations||[];
    row("International organizations",organizations.length?organizations.map(function(item){return item.organizationId+" ("+item.status.replace(/_/g," ")+")";}).join(" · "):"No recorded membership");
    var treaties=relationship&&relationship.treaties||[];
    row("Bilateral treaties",treaties.length?treaties.join(" · "):"No bilateral treaty record");
    var sanctions=diplomacy.sanctionsRegimes||[];
    row("Sanctions regimes",sanctions.length?sanctions.map(function(item){return item.issuer+" · "+item.scope.replace(/_/g," ");}).join(" · "):"No recorded EU country regime");
    row("Snapshot date",diplomacy.snapshotDate||"2026-12-13");
  }
  if(index===3){var militaryCountry=economyForFeature(f),military=militaryCountry&&militaryCountry.military||{},militaryReport=window.DeltaWarAI&&window.DeltaWarAI.MilitaryAI?window.DeltaWarAI.MilitaryAI.analyze(military):null;row("National strength",String(Number(military.strength)||0)+"/100");row("Overall capacity",militaryReport?militaryReport.overallCapacity+"/100":"—");row("Readiness",String(Number(military.readiness)||0)+"/100");row("Equipment condition",String(Number(military.equipmentCondition)||0)+"/100");row("Training",String(Number(military.training)||0)+"/100");row("Logistics capacity",String(Number(military.logisticsCapacity)||0)+"/100");row("Technology",String(Number(military.technology)||0)+"/100");row("AI defense status",military.aiMilitaryStatus?military.aiMilitaryStatus.replace(/_/g," "):"No AI decision yet");row("Last AI defense spending",formatLiveBillions(military.lastAIMilitarySpending||0));}
  box.innerHTML=rows.join("");
}
function renderEconomyModule(card){
 var f=selected||playerCountry,c=economyForFeature(f),e=c&&c.economy||{},d=e.initialEconomy||e.fiscal||{},m=window.DeltaWarAI&&window.DeltaWarAI.manager;card.innerHTML="";
 function row(p,k,v){var x=document.createElement("div");x.className="diplomacy-row";var a=document.createElement("strong");a.textContent=k;var z=document.createElement("span");z.className="diplomacy-status";z.textContent=v;x.appendChild(a);x.appendChild(z);p.appendChild(x);}
 function section(t){var x=document.createElement("section");x.className="diplomacy-section";var h=document.createElement("h3");h.textContent=t;x.appendChild(h);card.appendChild(x);return x;}
 var h=document.createElement("div");h.className="eyebrow";h.textContent="DELTA WAR / ECONOMY";card.appendChild(h);var t=document.createElement("h2");t.textContent="NATIONAL ECONOMY";card.appendChild(t);
 var own=document.createElement("button");own.type="button";own.className="show-player-country";own.setAttribute("data-action","show-player-country");own.textContent="MY COUNTRY";card.appendChild(own);
 var sub=document.createElement("p");sub.className="module-subtitle";sub.textContent=f?"Economic administration · "+countryName(f):"Choose a country";card.appendChild(sub);
 var tabs=document.createElement("div");tabs.className="diplomacy-view-tabs";[["OVERVIEW","overview"],["BUDGET","budget"],["TAX & DEBT","tax"],["INVESTMENT","investment"],["TRADE","trade"]].forEach(function(v){var b=document.createElement("button");b.type="button";b.className="diplomacy-view-tab"+(activeEconomyView===v[1]?" active":"");b.textContent=v[0];b.onclick=function(){activeEconomyView=v[1];renderEconomyModule(card);};tabs.appendChild(b);});card.appendChild(tabs);
 if(!f||!c||!d.gdpUsdBillions){var empty=document.createElement("div");empty.className="module-placeholder";empty.textContent="Offline economy data is not available for this country.";card.appendChild(empty);return;}
 var p=section(activeEconomyView.toUpperCase());
 if(activeEconomyView==="overview"){[["GDP",formatBillions(d.gdpUsdBillions)],["Treasury",formatLiveBillions(e.treasuryCashBalance||0)],["Annual revenue",formatBillions(d.annualRevenueUsdBillions)],["Annual expenditure",formatBillions(d.annualExpenditureUsdBillions)],["Annual balance",formatBillions(d.annualBalanceUsdBillions)],["Government debt",formatLiveBillions(e.simulatedDebtBalance===undefined?d.governmentDebtUsdBillions:e.simulatedDebtBalance)],["AI fiscal policy",e.aiEconomicStatus||"Awaiting review"],["Economic pacts",String(m&&m.getEconomicPactCount?m.getEconomicPactCount(c.countryId):0)]].forEach(function(x){row(p,x[0],x[1]);});}
 if(activeEconomyView==="budget"){[["Annual revenue",formatBillions(d.annualRevenueUsdBillions)],["Annual expenditure",formatBillions(d.annualExpenditureUsdBillions)],["Annual balance",formatBillions(d.annualBalanceUsdBillions)],["Treasury",formatLiveBillions(e.treasuryCashBalance||0)],["Last AI investment",formatLiveBillions(e.lastAIInvestment||0)]].forEach(function(x){row(p,x[0],x[1]);});}
 if(activeEconomyView==="tax"){[["Tax policy",String(e.taxPolicy||"medium").toUpperCase()],["Government debt",formatLiveBillions(e.simulatedDebtBalance===undefined?d.governmentDebtUsdBillions:e.simulatedDebtBalance)],["Loan status",e.loanStatus||"No active loan"],["Credit standing",e.creditStanding||"Not rated"]].forEach(function(x){row(p,x[0],x[1]);});var n=document.createElement("div");n.className="module-placeholder";n.textContent="Tax-rate controls and lender repayment actions will be connected with the player economy simulation.";card.appendChild(n);}
 if(activeEconomyView==="investment"){[["Current investment",formatLiveBillions(e.investment||0)],["Last AI investment",formatLiveBillions(e.lastAIInvestment||0)],["Planned allocation",e.aiBudgetPlan?formatLiveBillions(e.aiBudgetPlan.investmentAllocation):"—"],["Actual allocation",e.aiBudgetPlan?formatLiveBillions(e.aiBudgetPlan.actualInvestment):"—"]].forEach(function(x){row(p,x[0],x[1]);});var n2=document.createElement("div");n2.className="module-placeholder";n2.textContent="Factory, renewable-energy and production investment controls will be connected in the construction phase.";card.appendChild(n2);}
 if(activeEconomyView==="trade"){[["Civilian trade","Energy & Goods"],["Military trade","Separate cargo category"],["Active routes",String((e.tradeRoutes||[]).length)],["Delivered income",formatLiveBillions(e.tradeIncome||0)]].forEach(function(x){row(p,x[0],x[1]);});var n3=document.createElement("div");n3.className="module-placeholder";n3.textContent="Trade routes, transport aircraft and delivery income will be activated with the trade simulation.";card.appendChild(n3);}
}
function renderMilitaryModule(card){
 var f=selected||playerCountry,c=economyForFeature(f),v=c&&c.military||{},m=window.DeltaWarAI&&window.DeltaWarAI.manager;card.innerHTML="";
 function row(p,k,x){var r=document.createElement("div");r.className="diplomacy-row";var a=document.createElement("strong");a.textContent=k;var z=document.createElement("span");z.className="diplomacy-status";z.textContent=x;r.appendChild(a);r.appendChild(z);p.appendChild(r);}
 function section(t){var x=document.createElement("section");x.className="diplomacy-section";var h=document.createElement("h3");h.textContent=t;x.appendChild(h);card.appendChild(x);return x;}
 var h=document.createElement("div");h.className="eyebrow";h.textContent="DELTA WAR / MILITARY";card.appendChild(h);var t=document.createElement("h2");t.textContent="NATIONAL DEFENSE";card.appendChild(t);
 var own=document.createElement("button");own.type="button";own.className="show-player-country";own.setAttribute("data-action","show-player-country");own.textContent="MY COUNTRY";card.appendChild(own);
 var sub=document.createElement("p");sub.className="module-subtitle";sub.textContent=f?"Military administration · "+countryName(f):"Choose a country";card.appendChild(sub);
 var tabs=document.createElement("div");tabs.className="diplomacy-view-tabs";[["OVERVIEW","overview"],["LAND","land"],["AIR","air"],["NAVAL","naval"],["TECH","technology"],["BASES","bases"]].forEach(function(x){var b=document.createElement("button");b.type="button";b.className="diplomacy-view-tab"+(activeMilitaryView===x[1]?" active":"");b.textContent=x[0];b.onclick=function(){activeMilitaryView=x[1];renderMilitaryModule(card);};tabs.appendChild(b);});card.appendChild(tabs);
 if(!f||!c){var empty=document.createElement("div");empty.className="module-placeholder";empty.textContent="Select a country to view its military profile.";card.appendChild(empty);return;}
 var report=window.DeltaWarAI&&window.DeltaWarAI.MilitaryAI?window.DeltaWarAI.MilitaryAI.analyze(v):null,p=section(activeMilitaryView.toUpperCase());
 if(activeMilitaryView==="overview"){[["National strength",Number(v.strength||0).toFixed(1)+"/100"],["Overall capacity",report?report.overallCapacity.toFixed(1)+"/100":"—"],["Readiness",Number(v.readiness||0).toFixed(1)+"/100"],["Equipment condition",Number(v.equipmentCondition||0).toFixed(1)+"/100"],["Training",Number(v.training||0).toFixed(1)+"/100"],["Logistics",Number(v.logisticsCapacity||0).toFixed(1)+"/100"],["Technology",Number(v.technology||0).toFixed(1)+"/100"],["AI defense policy",v.aiMilitaryStatus||"Awaiting review"],["Last AI review",v.aiLastRoutineAt||"Not reviewed"]].forEach(function(x){row(p,x[0],x[1]);});var note=document.createElement("div");note.className="module-placeholder";note.textContent=c.countryId===m.playerCountryId?"Your country is excluded from autonomous AI decisions. Player military controls will change its statistics when activated.":"AI military review runs once per 24 in-game hours and requires available national funds.";card.appendChild(note);}
 if(["land","air","naval"].indexOf(activeMilitaryView)!==-1){var forces=v.forces||{},group=forces[activeMilitaryView]||v[activeMilitaryView]||{};if(Array.isArray(group)&&group.length)group.forEach(function(u){row(p,u.name||u.type||"Unit",String(u.count||u.quantity||0));});else if(group&&typeof group==="object"&&!Array.isArray(group)&&Object.keys(group).length)Object.keys(group).forEach(function(k){var n=group[k];row(p,k.replace(/_/g," ").toUpperCase(),typeof n==="object"?String(n.count||n.quantity||"—"):String(n));});else row(p,"No units recorded","Unit production is a later milestone.");if(activeMilitaryView==="air")row(p,"Air defense",String(v.airDefense||0));if(activeMilitaryView==="naval")row(p,"Sea access",c.geography&&c.geography.seaAccess?"AVAILABLE":"NOT RECORDED");}
 if(activeMilitaryView==="land"){var tankTest=document.createElement("button");tankTest.type="button";tankTest.className="tank-preview-button";tankTest.textContent="▣  TEST TANK VISUAL";tankTest.setAttribute("aria-label","Preview animated tank sprite on the map");tankTest.addEventListener("click",playTankVisualPreview);card.appendChild(tankTest);var launcherTest=document.createElement("button");launcherTest.type="button";launcherTest.className="launcher-preview-button";launcherTest.textContent="🚚  TEST ROCKET LAUNCHER TRUCK";launcherTest.setAttribute("aria-label","Preview fictional launcher truck and existing missile visual");launcherTest.addEventListener("click",playLauncherVisualPreview);card.appendChild(launcherTest);}if(activeMilitaryView==="air"){var defenseTest=document.createElement("button");defenseTest.type="button";defenseTest.className="battlefield-combo-button";defenseTest.textContent="▣  OPEN AIR DEFENSE TEST MODE";defenseTest.setAttribute("aria-label","Open manual air defense visual test mode");defenseTest.addEventListener("click",function(){playAirDefenseVisualPreview();var panel=document.getElementById("air-defense-test-panel");if(!panel){panel=document.createElement("div");panel.id="air-defense-test-panel";panel.style.cssText="margin:12px 0;padding:14px;border:1px solid rgba(112,190,204,.42);border-radius:10px;background:rgba(5,20,31,.94);color:#eaf4f5;display:flex;flex-wrap:wrap;align-items:center;gap:10px";panel.innerHTML='<strong style="width:100%;font-size:12px;letter-spacing:1px">AIR DEFENSE · VISUAL TEST</strong><span style="font-size:12px;color:#a9c2c8">Remaining missiles: <b id="air-defense-test-count">4 / 4</b></span><button id="air-defense-test-fire" type="button" class="battlefield-combo-button">FIRE NEXT MISSILE</button><button id="air-defense-test-reset" type="button" class="battlefield-combo-button">RESET 4 MISSILES</button><button id="air-defense-test-close" type="button" class="battlefield-combo-button">CLOSE TEST</button><small style="width:100%;color:#91a7ad">Visual-only test. Does not change campaign ammunition or combat state.</small>';card.appendChild(panel);document.getElementById("air-defense-test-fire").addEventListener("click",function(){setAirDefenseTestCount((airDefenseVisualPreview?airDefenseVisualPreview.launchCount:0)+1);});document.getElementById("air-defense-test-reset").addEventListener("click",function(){setAirDefenseTestCount(0);});document.getElementById("air-defense-test-close").addEventListener("click",function(){airDefenseVisualPreview=null;panel.remove();drawMilitaryOverlay();});}var count=document.getElementById("air-defense-test-count");if(count)count.textContent="4 / 4";});card.appendChild(defenseTest);var jetTest=document.createElement("button");jetTest.type="button";jetTest.className="fighter-preview-button";jetTest.textContent="✈  TEST FIGHTER JET";jetTest.setAttribute("aria-label","Test fighter jet visual movement");jetTest.addEventListener("click",playFighterJetPreview);card.appendChild(jetTest);var attackTest=document.createElement("button");attackTest.type="button";attackTest.className="battlefield-combo-button";attackTest.textContent="✦  TEST FIGHTER ATTACK + RETURN";attackTest.setAttribute("aria-label","Test fighter attack, missile impact and return flight");attackTest.addEventListener("click",playFighterAttackPreview);card.appendChild(attackTest);var helicopterTest=document.createElement("button");helicopterTest.type="button";helicopterTest.className="battlefield-combo-button";helicopterTest.textContent="🚁  TEST ATTACK HELICOPTER";helicopterTest.setAttribute("aria-label","Test Apache-inspired attack helicopter visual");helicopterTest.addEventListener("click",playHelicopterVisualPreview);card.appendChild(helicopterTest);}if(activeMilitaryView==="naval"){var navalTest=document.createElement("button");navalTest.type="button";navalTest.className="battlefield-combo-button";navalTest.textContent="⚓  TEST NAVAL ATTACK + RETURN";navalTest.setAttribute("aria-label","Test naval ship movement, impact effects and return");navalTest.addEventListener("click",playNavalAttackPreview);card.appendChild(navalTest);}
 if(activeMilitaryView==="technology"){row(p,"Technology level",Number(v.technology||0).toFixed(1)+"/100");row(p,"Upgrade progress",Number(v.upgradeProgress||0).toFixed(1)+"/100");row(p,"Nuclear research",Number(v.technology||0)>=50?"UNLOCKED":"LOCKED · level 50");row(p,"Carrier & bomber research",Number(v.technology||0)>=70?"UNLOCKED":"LOCKED · level 70");row(p,"Capability allocation",formatLiveBillions(v.aiMilitaryBudgetPlan&&v.aiMilitaryBudgetPlan.plannedCapabilityDevelopment||0));}
 if(activeMilitaryView==="bases"){(v.facilities||[]).forEach(function(x){row(p,x.name||x.type||"Base",x.health===undefined?"—":String(x.health)+"%");});row(p,"Air bases",String((c.infrastructure&&c.infrastructure.airports||[]).length));row(p,"Naval ports",String((c.infrastructure&&c.infrastructure.ports||[]).length));row(p,"Air defense",String(v.airDefense||0));if(!(v.facilities||[]).length)row(p,"No base records","Construction is not connected yet.");}
  if(activeMilitaryView==="overview"){var preview=document.createElement("button");preview.type="button";preview.className="battlefield-preview-button";preview.textContent="▶  PREVIEW BATTLEFIELD EFFECTS";preview.setAttribute("aria-label","Preview battlefield visual effects");preview.addEventListener("click",playBattlefieldEffectsPreview);card.appendChild(preview);var combo=document.createElement("button");combo.type="button";combo.className="battlefield-combo-button";combo.textContent="✦  TEST MISSILE + IMPACT COMBO";combo.setAttribute("aria-label","Test combined missile trajectory and impact effects");combo.addEventListener("click",playMissileImpactComboPreview);card.appendChild(combo);}
}
function renderDiplomacyModule(card){
  card.innerHTML="";
  var data=window.DeltaWarAI&&window.DeltaWarAI.InitialDiplomacyData,manager=window.DeltaWarAI&&window.DeltaWarAI.manager,player=playerCountry?economyForFeature(playerCountry):null;
  var title=document.createElement("div");title.className="eyebrow";title.textContent="DELTA WAR / DIPLOMACY";
  var heading=document.createElement("h2");heading.textContent="WORLD RELATIONS";
  var subtitle=document.createElement("p");subtitle.className="module-subtitle";subtitle.textContent="Opening diplomatic snapshot · 13 December 2026 · Offline data";
  card.appendChild(title);card.appendChild(heading);card.appendChild(subtitle);
  function section(label){var wrap=document.createElement("section");wrap.className="diplomacy-section";var h=document.createElement("h3");h.textContent=label;wrap.appendChild(h);card.appendChild(wrap);return wrap;}
  function row(parent,left,right,detail){var item=document.createElement("div");item.className="diplomacy-row";var copy=document.createElement("div");copy.className="diplomacy-row-copy";var strong=document.createElement("strong");strong.textContent=left;copy.appendChild(strong);if(detail){var small=document.createElement("small");small.textContent=detail;copy.appendChild(small);}var status=document.createElement("span");status.className="diplomacy-status";status.textContent=right;item.appendChild(copy);item.appendChild(status);parent.appendChild(item);}
  var isoNames=countryNameByIso;
  var own=section("YOUR COUNTRY'S INTERNATIONAL MEMBERSHIPS");
  var memberships=player&&player.diplomacy&&player.diplomacy.organizations||[];
  function addMembershipDisclosure(membership){
    var org=(data&&data.organizations||[]).filter(function(candidate){return candidate.id===membership.organizationId;})[0];
    var item=document.createElement("div");item.className="diplomacy-row";
    var copy=document.createElement("div");copy.className="diplomacy-row-copy";
    var name=document.createElement("strong");name.textContent=membership.organizationId;copy.appendChild(name);
    var detail=document.createElement("small");detail.textContent=membership.category||"International organization";copy.appendChild(detail);
    var details=document.createElement("details");details.className="diplomacy-members-details";
    var summary=document.createElement("summary");summary.textContent=membership.status.replace(/_/g," ").toUpperCase();details.appendChild(summary);
    item.appendChild(copy);item.appendChild(details);own.appendChild(item);
    var list=document.createElement("div");list.className="diplomacy-members-list";
    var listHeading=document.createElement("strong");listHeading.textContent="MEMBER COUNTRIES";list.appendChild(listHeading);
    var ul=document.createElement("ul");
    (org&&org.members||[]).map(function(code){return isoNames[code]||code;}).sort(function(a,b){return a.localeCompare(b);}).forEach(function(country){var li=document.createElement("li");li.textContent=country;ul.appendChild(li);});
    list.appendChild(ul);details.appendChild(list);
    if(org&&org.disputedMembers&&org.disputedMembers.length){var disputed=document.createElement("small");disputed.className="diplomacy-members-note";disputed.textContent="Disputed status: "+org.disputedMembers.map(function(x){return isoNames[x.iso3]||x.iso3;}).join(", ");details.appendChild(disputed);}
    if(membership.note){var noteText=document.createElement("small");noteText.className="diplomacy-members-note";noteText.textContent=membership.note;details.appendChild(noteText);}
    if(!org){var unavailable=document.createElement("small");unavailable.className="diplomacy-members-note";unavailable.textContent="Member list is not available in the offline snapshot.";list.appendChild(unavailable);}
  }
  if(memberships.length){memberships.forEach(addMembershipDisclosure);}
  else{row(own,"No recorded membership","—","Choose a country to view its starting diplomatic position.");}
  var conflictSection=section("ACTIVE INTERSTATE CONFLICTS");
  var conflicts=data&&data.conflicts||[];
  if(conflicts.length){conflicts.forEach(function(item){var a=isoNames[item.a],b=isoNames[item.b];row(conflictSection,(a||item.a)+" — "+(b||item.b),item.conflictStatus.replace(/_/g," "),item.summary);});}
  else{row(conflictSection,"No active conflict records","—","No conflict data is available in this snapshot.");}
  var sanctionsSection=section("SANCTIONS AFFECTING YOUR COUNTRY");
  var regimes=player&&player.diplomacy&&player.diplomacy.sanctionsRegimes||[];
  if(regimes.length){regimes.forEach(function(item){row(sanctionsSection,item.issuer+" restrictive measures",item.scope.replace(/_/g," "),item.note);});}
  else{row(sanctionsSection,"No recorded country-based EU sanctions regime","—","This does not rule out individual or thematic measures.");}
  var orgSection=section("INTERNATIONAL ORGANIZATIONS IN THE BASELINE");
  (data&&data.organizations||[]).forEach(function(org){
    var item=document.createElement("div");item.className="diplomacy-row";
    var copy=document.createElement("div");copy.className="diplomacy-row-copy";
    var name=document.createElement("strong");name.textContent=org.name||org.id;copy.appendChild(name);
    var detail=document.createElement("small");detail.textContent=org.obligation||"International organization";copy.appendChild(detail);
    var details=document.createElement("details");details.className="diplomacy-members-details";
    var summary=document.createElement("summary");summary.textContent=org.members.length+" MEMBERS";details.appendChild(summary);
    item.appendChild(copy);item.appendChild(details);orgSection.appendChild(item);
    var list=document.createElement("div");list.className="diplomacy-members-list";
    var heading=document.createElement("strong");heading.textContent="MEMBER COUNTRIES";list.appendChild(heading);
    var ul=document.createElement("ul");
    org.members.map(function(code){return isoNames[code]||code;}).sort(function(a,b){return a.localeCompare(b);}).forEach(function(countryName){var li=document.createElement("li");li.textContent=countryName;ul.appendChild(li);});
    list.appendChild(ul);
    details.appendChild(list);
    if(org.disputedMembers&&org.disputedMembers.length){var disputed=document.createElement("small");disputed.className="diplomacy-members-note";disputed.textContent="Disputed status: "+org.disputedMembers.map(function(x){return isoNames[x.iso3]||x.iso3;}).join(", ");details.appendChild(disputed);}
    if(org.participationSuspended&&org.participationSuspended.length){var suspended=document.createElement("small");suspended.className="diplomacy-members-note";suspended.textContent="Participation suspended: "+org.participationSuspended.map(function(x){return isoNames[x.iso3]||x.iso3;}).join(", ");details.appendChild(suspended);}
  });
  var note=document.createElement("div");note.className="module-placeholder";note.textContent="This is a researched static starting snapshot, not a live feed. Membership in the same organization does not automatically mean two countries have identical bilateral relations. A complete country-to-country friendship and trade-agreement matrix is still being expanded; unverified pairs are not assigned invented scores.";card.appendChild(note);
}

// Diplomacy and news panels render from the same persisted campaign state.
// Economic treaty changes invalidate the displayed pact-growth summary.
function renderDiplomacyVisualDashboard(card,manager,player,pending){
 var records=manager.relationships.records||{},items=[];
 Object.keys(records).forEach(function(key){var r=records[key];if(!r||(r.countryA!==player.countryId&&r.countryB!==player.countryId))return;var otherId=r.countryA===player.countryId?r.countryB:r.countryA,other=manager.getCountry(otherId);items.push({record:r,country:other,id:otherId});});
 items.sort(function(a,b){return Number(b.record.relation||0)-Number(a.record.relation||0);});
 var alliances=items.filter(function(x){return (x.record.treaties||[]).indexOf("mutual_defense")!==-1;});
 var economic=items.filter(function(x){return (x.record.treaties||[]).indexOf("economic_pact")!==-1;});
 var wars=items.filter(function(x){return x.record.conflictStatus==="active_war";});
 var wrap=document.createElement("section");wrap.className="geo-dashboard";
 var metrics=document.createElement("div");metrics.className="geo-metrics";
 [[String(items.length),"RECORDED RELATIONS"],[String(alliances.length),"MILITARY ALLIANCES"],[String(economic.length),"ECONOMIC PACTS"],[String(wars.length),"ACTIVE WARS"],[String(pending.length),"PENDING OFFERS"]].forEach(function(x){var tile=document.createElement("div");tile.className="geo-metric";var value=document.createElement("strong");value.textContent=x[0];var label=document.createElement("span");label.textContent=x[1];tile.appendChild(value);tile.appendChild(label);metrics.appendChild(tile);});
 wrap.appendChild(metrics);
 function heading(text){var h=document.createElement("h3");h.className="geo-section-title";h.textContent=text;wrap.appendChild(h);}
 function statusCard(item,kind,label){var r=item.record,box=document.createElement("div");box.className="geo-status-card "+kind;var top=document.createElement("div");top.className="geo-status-top";var name=document.createElement("strong");name.textContent=item.country&&item.country.identity&&item.country.identity.name||item.id;var badge=document.createElement("span");badge.className="geo-pill";badge.textContent=label;top.appendChild(name);top.appendChild(badge);box.appendChild(top);var detail=document.createElement("small");detail.textContent="Relations "+Number(r.relation||0)+" · Trust "+Number(r.trust||0)+"/100";box.appendChild(detail);return box;}
 heading("BILATERAL RELATIONSHIP MONITOR");
 var relationGrid=document.createElement("div");relationGrid.className="geo-relation-grid";
 items.slice(0,12).forEach(function(item){var r=item.record,score=Math.max(0,Math.min(100,(Number(r.relation||0)+100)/2)),state=Number(r.relation)<=-30?"hostile":Number(r.relation)>=30?"friendly":"neutral",box=document.createElement("div");box.className="geo-relation-card "+state;var top=document.createElement("div");top.className="geo-status-top";var name=document.createElement("strong");name.textContent=item.country&&item.country.identity&&item.country.identity.name||item.id;var val=document.createElement("b");val.textContent=(Number(r.relation)>0?"+":"")+Number(r.relation);top.appendChild(name);top.appendChild(val);var track=document.createElement("div");track.className="geo-meter-track";var fill=document.createElement("span");fill.style.width=score+"%";track.appendChild(fill);var note=document.createElement("small");note.textContent=state.toUpperCase()+" · TRUST "+Number(r.trust||0)+" · TENSION "+Number(r.tension||0)+(activeRelationAction&&activeRelationAction.targetId===item.id?" · LIVE "+(activeRelationAction.delta>0?"+1":"-1")+"/MIN":"");box.appendChild(top);box.appendChild(track);box.appendChild(note);relationGrid.appendChild(box);});
 if(!items.length){var empty=document.createElement("p");empty.className="geo-empty";empty.textContent="No bilateral relationship records are available yet.";relationGrid.appendChild(empty);}
 wrap.appendChild(relationGrid);
 heading("TREATY AND ALLIANCE STATUS");
 var treatyGrid=document.createElement("div");treatyGrid.className="geo-status-grid";
 alliances.forEach(function(x){treatyGrid.appendChild(statusCard(x,"alliance","MILITARY ALLIANCE"));});
 economic.forEach(function(x){treatyGrid.appendChild(statusCard(x,"economic","ECONOMIC PACT"));});
 if(!alliances.length&&!economic.length){var noTreaties=document.createElement("p");noTreaties.className="geo-empty";noTreaties.textContent="No active military alliances or economic pacts are recorded.";treatyGrid.appendChild(noTreaties);}
 wrap.appendChild(treatyGrid);
 heading("WAR STATUS");
 var warGrid=document.createElement("div");warGrid.className="geo-war-grid";
 wars.forEach(function(x){var box=document.createElement("div");box.className="geo-war-card";var name=document.createElement("strong");name.textContent=x.country&&x.country.identity&&x.country.identity.name||x.id;var state=document.createElement("span");state.className="geo-pill danger";state.textContent="ACTIVE WAR";var detail=document.createElement("small");detail.textContent="Bilateral conflict record · updated "+(x.record.updatedAt?new Date(x.record.updatedAt).toLocaleString():"date unavailable");box.appendChild(name);box.appendChild(state);box.appendChild(detail);warGrid.appendChild(box);});
 if(!wars.length){var peace=document.createElement("p");peace.className="geo-empty";peace.textContent="No active wars are recorded in the current diplomatic state.";warGrid.appendChild(peace);}
 wrap.appendChild(warGrid);card.appendChild(wrap);
}
function renderIntegratedDiplomacyModule(card){
  card.innerHTML="";
  var manager=window.DeltaWarAI&&window.DeltaWarAI.manager,player=playerCountry?economyForFeature(playerCountry):null;updateNotificationIndicator();
  var title=document.createElement("div");title.className="eyebrow";title.textContent="DELTA WAR / DIPLOMACY";
  var heading=document.createElement("h2");heading.textContent="DIPLOMATIC COUNCIL";
  var subtitle=document.createElement("p");subtitle.className="module-subtitle";subtitle.textContent="Autonomous country decisions · routine reviews every 24 hours · immediate event reactions";
  card.appendChild(title);card.appendChild(heading);card.appendChild(subtitle);
  if(!manager||!player){var empty=document.createElement("div");empty.className="module-placeholder";empty.textContent="Start a campaign to activate diplomatic decision-making.";card.appendChild(empty);return;}
  var proposals=player.diplomacy&&player.diplomacy.pendingProposals||[];
  var pending=proposals.filter(function(p){return p.status==="pending";});
  function button(label,view){var b=document.createElement("button");b.type="button";b.className="diplomacy-view-tab"+(activeDiplomacyView===view?" active":"");b.textContent=label;b.addEventListener("click",function(){activeDiplomacyView=view;delete moduleViewCache["Diplomacy:"+countryIso(playerCountry)];activeModuleViewKey=null;renderIntegratedDiplomacyModule(card);});return b;}
  var tabs=document.createElement("div");tabs.className="diplomacy-view-tabs";
  tabs.appendChild(button("OVERVIEW","overview"));tabs.appendChild(button("PROPOSALS"+(pending.length?" · "+pending.length:""),"proposals"));tabs.appendChild(button("TREATIES","treaties"));tabs.appendChild(button("RELATIONS","relations"));tabs.appendChild(button("ORGANIZATIONS","organizations"));tabs.appendChild(button("ACTIONS","actions"));card.appendChild(tabs);
  function section(label){var wrap=document.createElement("section");wrap.className="diplomacy-section";var h=document.createElement("h3");h.textContent=label;wrap.appendChild(h);card.appendChild(wrap);return wrap;}
  function row(parent,left,right,detail){var item=document.createElement("div");item.className="diplomacy-row";var copy=document.createElement("div");copy.className="diplomacy-row-copy";var strong=document.createElement("strong");strong.textContent=left;copy.appendChild(strong);if(detail){var small=document.createElement("small");small.textContent=detail;copy.appendChild(small);}var status=document.createElement("span");status.className="diplomacy-status";status.textContent=right;item.appendChild(copy);item.appendChild(status);parent.appendChild(item);return item;}
  var records=manager.relationships.records||{};
  var active=[];
  Object.keys(records).forEach(function(key){var r=records[key];if(r&&(r.countryA===player.countryId||r.countryB===player.countryId)&&(r.treaties||[]).length)active.push(r);});
  if(activeDiplomacyView==="overview"){
    renderDiplomacyVisualDashboard(card,manager,player,pending);
    var latest=manager.listNews({category:"diplomacy"}).slice(0,5),news=section("LATEST DIPLOMATIC DEVELOPMENTS");
    if(latest.length)latest.forEach(function(n){row(news,n.title,n.read?"READ":"NEW",n.summary);});
    else row(news,"No diplomatic developments yet","—","New proposals and treaty changes will appear here.");
  }
  if(activeDiplomacyView==="proposals"){
    var proposalSection=section("PROPOSALS REQUIRING YOUR DECISION");
    if(!pending.length)row(proposalSection,"No pending proposals","—","AI countries may send offers as relations and shared interests develop.");
    pending.forEach(function(p){
      var item=row(proposalSection,p.fromCountryName,p.type.replace(/_/g," ").toUpperCase(),"AI assessment "+p.score+"/100 · Effective relations "+p.effectiveRelation);
      var actions=document.createElement("div");actions.className="diplomacy-actions";
      [["ACCEPT",true],["REJECT",false]].forEach(function(choice){var b=document.createElement("button");b.type="button";b.className=choice[1]?"diplomacy-accept":"diplomacy-reject";b.textContent=choice[0];b.addEventListener("click",function(){var result=manager.respondToDiplomaticProposal(player.countryId,p.proposalId,choice[1],byId("game-date").textContent+"T"+byId("game-time").textContent+":00Z");if(result.success){delete moduleViewCache["Diplomacy:"+countryIso(playerCountry)];activeModuleViewKey=null;renderIntegratedDiplomacyModule(card);showToast(choice[1]?"Diplomatic proposal accepted":"Diplomatic proposal rejected");}else showToast("Diplomatic action failed: "+result.reason);});actions.appendChild(b);});
      item.appendChild(actions);
    });
  }
  if(activeDiplomacyView==="treaties"){
    var treatySection=section("ACTIVE BILATERAL TREATIES");
    if(!active.length)row(treatySection,"No active bilateral treaties","—","Accepted agreements will be listed here.");
    active.forEach(function(r){var otherId=r.countryA===player.countryId?r.countryB:r.countryA,other=manager.getCountry(otherId);(r.treaties||[]).forEach(function(t){var item=row(treatySection,other&&other.identity.name||otherId,t.replace(/_/g," ").toUpperCase(),"Relations "+r.relation+" · Trust "+r.trust+"/100");var cancel=document.createElement("button");cancel.type="button";cancel.className="diplomacy-reject";cancel.textContent="CANCEL";if(t==="peace_pact"&&Number(r.relation)>-30){cancel.disabled=true;cancel.title="A peace pact can only be broken at relations of -30 or lower.";}cancel.addEventListener("click",function(){var result=manager.cancelDiplomaticTreaty(player.countryId,otherId,t,byId("game-date").textContent+"T"+byId("game-time").textContent+":00Z");if(result.success){activeModuleViewKey=null;renderIntegratedDiplomacyModule(card);showToast("Treaty cancelled");}else showToast("Treaty cannot be cancelled: "+result.reason);});item.appendChild(cancel);});});
  }
  if(activeDiplomacyView==="relations"){
    var relationSection=section("BILATERAL RELATIONS");
    manager.listCountryIds().filter(function(id){return id!==player.countryId;}).map(function(id){var c=manager.getCountry(id),r=manager.getRelationship(player.countryId,id);return {country:c,record:r};}).sort(function(a,b){return Number(b.record&&b.record.relation||0)-Number(a.record&&a.record.relation||0);}).slice(0,80).forEach(function(item){var r=item.record;row(relationSection,item.country.identity.name,r?(r.relation>=30?"POSITIVE":r.relation<=-30?"STRAINED":"NEUTRAL"):"NO BASELINE",r?"Relations "+r.relation+" · Trust "+r.trust+" · Tension "+r.tension:"No bilateral score recorded");});
  }
  if(activeDiplomacyView==="actions"){
    var actionSection=section("DIPLOMATIC ACTION CENTER");
    var label=document.createElement("label");label.className="intel-control-label";label.textContent="COUNTRY";actionSection.appendChild(label);
    var target=document.createElement("select");target.className="intel-select";target.id="diplomacy-target";
    manager.listCountryIds().filter(function(id){return id!==player.countryId;}).sort().forEach(function(id){var c=manager.getCountry(id),o=document.createElement("option");o.value=id;o.textContent=c&&c.identity.name||id;target.appendChild(o);});if(activeRelationAction)activeDiplomacyTargetId=activeRelationAction.targetId;if(activeDiplomacyTargetId&&manager.getCountry(activeDiplomacyTargetId))target.value=activeDiplomacyTargetId;actionSection.appendChild(target);
    var treatyLabel=document.createElement("label");treatyLabel.className="intel-control-label";treatyLabel.textContent="TREATY TYPE";actionSection.appendChild(treatyLabel);
    var treaty=document.createElement("select");treaty.className="intel-select";
    [["economic_pact","Economic pact"],["mutual_defense","Military pact"],["peace_pact","Peace pact"],["non_aggression","Non-aggression"],["diplomatic_cooperation","Diplomatic cooperation"],["trade_agreement","Trade agreement"],["aid_agreement","Aid agreement"]].forEach(function(x){var o=document.createElement("option");o.value=x[0];o.textContent=x[1];treaty.appendChild(o);});actionSection.appendChild(treaty);
    var controls=document.createElement("div");controls.className="diplomacy-actions";actionSection.appendChild(controls);
    function redraw(){activeModuleViewKey=null;renderIntegratedDiplomacyModule(card);}
    [[1,"IMPROVE RELATIONS +1 / 10 SECONDS"],[-1,"HARM RELATIONS -1 / 10 SECONDS"]].forEach(function(x){var b=document.createElement("button");b.type="button";b.className="diplomacy-accept";b.textContent=activeRelationAction&&activeRelationAction.targetId===target.value&&activeRelationAction.delta===x[0]?"STOP":x[1];b.onclick=function(){if(activeRelationAction&&activeRelationAction.targetId===target.value&&activeRelationAction.delta===x[0])setActiveRelationAction(null);else setActiveRelationAction({targetId:target.value,delta:x[0]});redraw();};controls.appendChild(b);});
    var offer=document.createElement("button");offer.type="button";offer.className="diplomacy-accept";offer.textContent="SEND TREATY OFFER";offer.onclick=function(){var result=manager.proposeDiplomaticTreaty(player.countryId,target.value,treaty.value,byId("game-date").textContent+"T"+byId("game-time").textContent+":00Z");if(result.success){showToast(result.accepted?"AI accepted the treaty":"AI declined the treaty");redraw();}else showToast("Offer unavailable: "+result.reason);};controls.appendChild(offer);
    var relation=manager.getRelationship(player.countryId,target.value);
    var war=document.createElement("button");war.type="button";war.className="diplomacy-reject";war.textContent="DECLARE WAR";war.disabled=!(relation&&Number(relation.relation)<-30&&!(relation.treaties||[]).includes("peace_pact")&&relation.conflictStatus!=="active_war");war.title=war.disabled?"Requires relations below -30, no peace pact and no existing war.":"";war.onclick=function(){var result=manager.declareDiplomaticWar(player.countryId,target.value,byId("game-date").textContent+"T"+byId("game-time").textContent+":00Z");if(result.success){activeRelationAction=null;showToast("War status recorded");redraw();}else showToast("Action unavailable: "+result.reason);};controls.appendChild(war);
    var ceasefire=document.createElement("button");ceasefire.type="button";ceasefire.className="diplomacy-accept";ceasefire.textContent="REQUEST CEASEFIRE";ceasefire.disabled=!(relation&&relation.conflictStatus==="active_war");ceasefire.onclick=function(){var result=manager.requestCeasefire(player.countryId,target.value,byId("game-date").textContent+"T"+byId("game-time").textContent+":00Z");if(result.success){showToast("Ceasefire recorded");redraw();}else showToast("Action unavailable: "+result.reason);};controls.appendChild(ceasefire);
    row(actionSection,"Current relations",relation?String(relation.relation)+"/100":"No baseline",activeRelationAction&&activeRelationAction.targetId===target.value?"Live change active: "+(activeRelationAction.delta>0?"+1":"-1")+" relation point every 10 real-time seconds":"No automatic relation change active");
    if(activeRelationAction){var stop=document.createElement("button");stop.type="button";stop.className="diplomacy-reject";stop.textContent="STOP RELATION ACTION";stop.onclick=function(){setActiveRelationAction(null);redraw();};controls.appendChild(stop);}target.onchange=function(){activeDiplomacyTargetId=target.value;activeModuleViewKey=null;renderIntegratedDiplomacyModule(card);};
  }
  if(activeDiplomacyView==="organizations"){
    var orgSection=section("YOUR INTERNATIONAL MEMBERSHIPS"),memberships=player.diplomacy&&player.diplomacy.organizations||[],data=window.DeltaWarAI&&window.DeltaWarAI.InitialDiplomacyData;
    if(!memberships.length)row(orgSection,"No recorded memberships","—","Starting snapshot data.");
    memberships.forEach(function(m){var org=(data&&data.organizations||[]).filter(function(x){return x.id===m.organizationId;})[0];row(orgSection,m.organizationId,m.status.replace(/_/g," ").toUpperCase(),org&&org.obligation||m.category||"International organization");});
    var conflicts=section("RECORDED INTERNATIONAL CONFLICTS");(data&&data.conflicts||[]).forEach(function(c){row(conflicts,(countryNameByIso[c.a]||c.a)+" — "+(countryNameByIso[c.b]||c.b),c.conflictStatus.replace(/_/g," "),c.summary);});
  }
}
function renderNewsModule(card){
  card.innerHTML="";
  var manager=window.DeltaWarAI&&window.DeltaWarAI.manager;updateNotificationIndicator();
  var title=document.createElement("div");title.className="eyebrow";title.textContent="DELTA WAR / WORLD NEWS";
  var heading=document.createElement("h2");heading.textContent="WORLD NEWS";
  var subtitle=document.createElement("p");subtitle.className="module-subtitle";subtitle.textContent="Live campaign event stream · diplomacy · economy · war";
  card.appendChild(title);card.appendChild(heading);card.appendChild(subtitle);
  if(!manager){var empty=document.createElement("div");empty.className="module-placeholder";empty.textContent="News will appear after a campaign starts.";card.appendChild(empty);return;}
  var tabs=document.createElement("div");tabs.className="diplomacy-view-tabs";
  [["DIPLOMACY","diplomacy"],["ECONOMY","economy"],["WAR","war"]].forEach(function(x){var b=document.createElement("button");b.type="button";b.className="diplomacy-view-tab"+(activeNewsCategory===x[1]?" active":"");b.textContent=x[0];b.addEventListener("click",function(){activeNewsCategory=x[1];activeModuleViewKey=null;renderNewsModule(card);});tabs.appendChild(b);});card.appendChild(tabs);
  var unread=manager.getUnreadNewsCounts(),items=manager.listNews({category:activeNewsCategory});
  items.sort(function(a,b){var at=Date.parse(a.gameTime||"")||Number(a.createdAt)||0,bt=Date.parse(b.gameTime||"")||Number(b.createdAt)||0;return bt-at;});
  var list=document.createElement("section");list.className="geo-news-timeline";var h=document.createElement("h3");h.className="geo-section-title";h.textContent="TIMELINE · "+String(unread[activeNewsCategory]||0)+" UNREAD";list.appendChild(h);card.appendChild(list);
  items.slice(0,80).forEach(function(n){var article=document.createElement("article");article.className="geo-news-card"+(n.read?" is-read":"");var rail=document.createElement("span");rail.className="geo-news-rail";var body=document.createElement("div");body.className="geo-news-body";var top=document.createElement("div");top.className="geo-news-top";var category=document.createElement("span");category.className="geo-news-category";category.textContent=activeNewsCategory.toUpperCase();var status=document.createElement("span");status.className="geo-pill"+(n.read?"":" new");status.textContent=n.read?"READ":"NEW";top.appendChild(category);top.appendChild(status);var titleText=document.createElement("strong");titleText.className="geo-news-title";titleText.textContent=n.title;var summary=document.createElement("p");summary.className="geo-news-summary";summary.textContent=n.summary;var names=Array.isArray(n.countryNames)&&n.countryNames.length?n.countryNames.join(" · "):(Array.isArray(n.countries)?n.countries.join(" · "):"");var meta=document.createElement("small");meta.className="geo-news-meta";meta.textContent=[n.gameTime||"Campaign event",names].filter(Boolean).join(" · ");var details=document.createElement("p");details.className="geo-news-details";details.textContent="Source: "+(n.source||"campaign event")+" · Importance: "+(Number(n.importance)||0)+"/100 · Event: "+(n.eventId||"not linked");details.hidden=true;var actions=document.createElement("div");actions.className="geo-news-actions";var expand=document.createElement("button");expand.type="button";expand.className="geo-news-action";expand.textContent="VIEW DETAILS";expand.addEventListener("click",function(){details.hidden=!details.hidden;expand.textContent=details.hidden?"VIEW DETAILS":"HIDE DETAILS";});actions.appendChild(expand);if(!n.read){var mark=document.createElement("button");mark.type="button";mark.className="geo-news-action primary";mark.textContent="MARK READ";mark.addEventListener("click",function(){manager.markNewsRead(n.newsId);renderNewsModule(card);});actions.appendChild(mark);}body.appendChild(top);body.appendChild(titleText);body.appendChild(summary);body.appendChild(meta);body.appendChild(details);body.appendChild(actions);article.appendChild(rail);article.appendChild(body);list.appendChild(article);});
  if(!items.length){var empty=document.createElement("div");empty.className="module-placeholder";empty.textContent="No campaign events are recorded in this category yet.";list.appendChild(empty);}
  var markAll=document.createElement("button");markAll.type="button";markAll.className="diplomacy-accept geo-mark-all";markAll.textContent="MARK ALL AS READ";markAll.addEventListener("click",function(){manager.markAllNewsRead(activeNewsCategory);renderNewsModule(card);});list.appendChild(markAll);
}
function renderIntelligenceModule(card){
 card.innerHTML="";var m=window.DeltaWarAI&&window.DeltaWarAI.manager,p=playerCountry?economyForFeature(playerCountry):null;
 var h=document.createElement("div");h.className="eyebrow";h.textContent="DELTA WAR / INTELLIGENCE";card.appendChild(h);var t=document.createElement("h2");t.textContent="NATIONAL INTELLIGENCE";card.appendChild(t);
 var sub=document.createElement("p");sub.className="module-subtitle";sub.textContent="Espionage operations · counterintelligence · classified reports";card.appendChild(sub);
 if(!m||!p){var e=document.createElement("div");e.className="module-placeholder";e.textContent="Start a campaign to activate intelligence services.";card.appendChild(e);return;}
 var intel=p.intelligence||{};
 function tab(label,view){var b=document.createElement("button");b.type="button";b.className="diplomacy-view-tab"+(activeIntelligenceView===view?" active":"");b.textContent=label;b.onclick=function(){activeIntelligenceView=view;renderIntelligenceModule(card);};return b;}
 var tabs=document.createElement("div");tabs.className="diplomacy-view-tabs";[["ESPIONAGE","espionage"],["COUNTERINTEL","counter"],["REPORTS","reports"],["KNOWN DATA","known"]].forEach(function(x){tabs.appendChild(tab(x[0],x[1]));});card.appendChild(tabs);
 function section(label){var x=document.createElement("section");x.className="diplomacy-section";var h=document.createElement("h3");h.textContent=label;x.appendChild(h);card.appendChild(x);return x;}
 function row(parent,k,v,detail){var x=document.createElement("div");x.className="diplomacy-row";var a=document.createElement("div");a.className="diplomacy-row-copy";var b=document.createElement("strong");b.textContent=k;a.appendChild(b);if(detail){var q=document.createElement("small");q.textContent=detail;a.appendChild(q);}var z=document.createElement("span");z.className="diplomacy-status";z.textContent=v;x.appendChild(a);x.appendChild(z);parent.appendChild(x);return x;}
 function button(parent,label,fn,cls){var b=document.createElement("button");b.type="button";b.className=cls||"diplomacy-accept";b.textContent=label;b.onclick=fn;parent.appendChild(b);}
 function meter(parent,label,value){var x=document.createElement("div");x.className="intel-meter";var h=document.createElement("div");h.className="intel-meter-head";var a=document.createElement("strong");a.textContent=label;var b=document.createElement("span");b.textContent=Number(value||0)+"/100";h.appendChild(a);h.appendChild(b);var track=document.createElement("div");track.className="intel-meter-track";var fill=document.createElement("span");fill.style.width=Math.max(0,Math.min(100,Number(value)||0))+"%";track.appendChild(fill);x.appendChild(h);x.appendChild(track);parent.appendChild(x);}
 var date=byId("game-date").textContent,usage=intel.dailyOperations||{},used=usage.day===date?Number(usage.count)||0:0;
 if(activeIntelligenceView==="espionage"){
  var status=section("SPY NETWORK");meter(status,"Spy network",intel.spyNetwork===undefined?50:intel.spyNetwork);row(status,"Daily operations remaining",String(Math.max(0,2-used))+"/2","Two distinct target countries per in-game day.");
  var form=section("NEW INTELLIGENCE OPERATION");var label=document.createElement("label");label.className="intel-control-label";label.textContent="TARGET COUNTRY";form.appendChild(label);var target=document.createElement("select");target.className="intel-select";target.id="intel-target";
  m.listCountryIds().filter(function(id){return id!==p.countryId;}).sort().forEach(function(id){var c=m.getCountry(id),o=document.createElement("option");o.value=id;o.textContent=c&&c.identity.name||id;target.appendChild(o);});form.appendChild(target);
  var typeLabel=document.createElement("label");typeLabel.className="intel-control-label";typeLabel.textContent="INFORMATION TYPE";form.appendChild(typeLabel);var type=document.createElement("select");type.className="intel-select";[["economy","ECONOMY"],["military","MILITARY"],["technology","TECHNOLOGY"]].forEach(function(x){var o=document.createElement("option");o.value=x[0];o.textContent=x[1];type.appendChild(o);});form.appendChild(type);
  button(form,"GATHER INTELLIGENCE",function(){var result=m.gatherIntelligence(p.countryId,target.value,type.value,date+"T"+byId("game-time").textContent+":00Z");if(result.success){showToast(result.report.success?"Intelligence report acquired":"Operation failed · no report acquired");renderIntelligenceModule(card);}else showToast("Operation unavailable: "+result.reason);});
  button(form,"UPGRADE SPY NETWORK +3",function(){var result=m.upgradeIntelligence(p.countryId,"spyNetwork");if(result.success){showToast("Spy network upgraded to "+result.level);renderIntelligenceModule(card);}else showToast("Upgrade unavailable: "+result.reason);},"diplomacy-view-tab");
 }
 if(activeIntelligenceView==="counter"){var sec=section("COUNTERINTELLIGENCE");meter(sec,"National protection",intel.counterintelligence===undefined?30:intel.counterintelligence);row(sec,"Security threshold","50+","Higher values reduce foreign operation success.");button(sec,"UPGRADE COUNTERINTELLIGENCE +3",function(){var result=m.upgradeIntelligence(p.countryId,"counterintelligence");if(result.success){showToast("Counterintelligence upgraded to "+result.level);renderIntelligenceModule(card);}else showToast("Upgrade unavailable: "+result.reason);});}
 if(activeIntelligenceView==="reports"){var rep=section("RECENT INTELLIGENCE REPORTS"),items=intel.reports||[];if(!items.length)row(rep,"No reports acquired","—");items.slice(0,30).forEach(function(report){var entry=row(rep,report.targetCountryName||report.targetCountryId,report.success?"ACQUIRED":"FAILED",report.type.toUpperCase()+" · chance "+report.chance+"% · "+report.gameTime);entry.className+=" geo-intel-report"+(report.success?" acquired":" failed");});}
 if(activeIntelligenceView==="known"){var known=section("KNOWN INFORMATION"),records=intel.knownInformation||{},ids=Object.keys(records);if(!ids.length)row(known,"No intelligence stored","—");ids.forEach(function(id){var c=m.getCountry(id);Object.keys(records[id]||{}).forEach(function(type){row(known,c&&c.identity.name||id,type.toUpperCase(),"Acquired "+records[id][type].acquiredAt);});});}
 var note=document.createElement("div");note.className="module-placeholder";note.textContent="Each mission reveals one information category. Maximum two distinct target countries per in-game day. Upgrades increase the selected intelligence level by 3 points.";card.appendChild(note);
}
function renderSettingsModule(card){
 card.innerHTML="";var h=document.createElement("div");h.className="eyebrow";h.textContent="DELTA WAR / SETTINGS";card.appendChild(h);var t=document.createElement("h2");t.textContent="GAME SETTINGS";card.appendChild(t);
 var sub=document.createElement("p");sub.className="module-subtitle";sub.textContent="Campaign preferences and interface configuration";card.appendChild(sub);
 var tabs=document.createElement("div");tabs.className="diplomacy-view-tabs";[["AUDIO","audio"],["DISPLAY","display"],["GAMEPLAY","gameplay"],["SAVE","save"]].forEach(function(x){var b=document.createElement("button");b.type="button";b.className="diplomacy-view-tab"+(activeSettingsView===x[1]?" active":"");b.textContent=x[0];b.onclick=function(){activeSettingsView=x[1];renderSettingsModule(card);};tabs.appendChild(b);});card.appendChild(tabs);
 function row(k,v,d){var x=document.createElement("div");x.className="diplomacy-row";var a=document.createElement("div");a.className="diplomacy-row-copy";var b=document.createElement("strong");b.textContent=k;a.appendChild(b);if(d){var q=document.createElement("small");q.textContent=d;a.appendChild(q);}var z=document.createElement("span");z.className="diplomacy-status";z.textContent=v;x.appendChild(a);x.appendChild(z);card.appendChild(x);}
 if(activeSettingsView==="audio"){row("Music library","Loaded","Bundled and user-added soundtrack");row("Volume / mute","Audio player controls","The player exposes its own volume and mute controls.");}
 if(activeSettingsView==="display"){row("Map renderer","2D vector","Optimized for legacy graphics hardware");row("Zoom","Active","Mouse wheel and map controls");row("Effects","Default","Graphics options will be connected in a later visual pass.");}
 if(activeSettingsView==="gameplay"){row("Turn length","5 / 10 / 24 hours","Selectable campaign time step");row("AI countries","Autonomous","The player country is excluded from autonomous decisions.");row("Difficulty","Campaign default","Difficulty tuning will be connected to campaign setup.");}
 if(activeSettingsView==="save"){row("Campaign state","Auto-save","Country, economy, diplomacy and intelligence data are persisted.");row("Exit","Save before close","The Exit control saves the current campaign.");}
}

function showModule(section){
 var card=byId("module-card"),country=document.querySelector(".country-card"),key=section;
 if(section==="Map"){card.setAttribute("data-module","map");country.setAttribute("data-module","country");card.style.display="none";country.style.display="flex";activeModuleViewKey=null;draw();return;}
 card.setAttribute("data-module",String(section||"map").toLowerCase());country.setAttribute("data-module","country");country.style.display="none";card.style.display="block";
 if(section==="Economy")key="Economy:"+(countryIso(selected||playerCountry)||"none");
 else if(section==="Diplomacy")key="Diplomacy:"+(countryIso(playerCountry)||"none");
 else if(section==="News")key="News";
 else if(section==="Military")key="Military:"+(countryIso(selected||playerCountry)||"none");
 if(activeModuleViewKey===key&&card.childNodes.length&&["Economy","Diplomacy","Intelligence","News","Military","Settings"].indexOf(section)===-1)return;
 if(["Economy","Diplomacy","Intelligence","News","Military","Settings"].indexOf(section)===-1&&Object.prototype.hasOwnProperty.call(moduleViewCache,key)){card.innerHTML=moduleViewCache[key];activeModuleViewKey=key;return;}
 if(section==="Economy")renderEconomyModule(card);
 else if(section==="Diplomacy")renderIntegratedDiplomacyModule(card);
 else if(section==="News")renderNewsModule(card);
 else if(section==="Military")renderMilitaryModule(card);
 else if(section==="Intelligence")renderIntelligenceModule(card);
 else if(section==="Settings")renderSettingsModule(card);
 else{card.innerHTML='<div class="eyebrow">DELTA WAR / '+section.toUpperCase()+'</div><h2>'+section.toUpperCase()+'</h2><p class="module-subtitle">Campaign interface</p>';}
 moduleViewCache[key]=card.innerHTML;activeModuleViewKey=key;
}
function loadMap(){
 function syncWorldData(){
  try{
   if(window.DeltaWarAI&&window.DeltaWarAI.manager&&window.DeltaWarAI.MapCountrySync){
    var syncResult=window.DeltaWarAI.manager.syncMapCountries(window.DeltaWarAI.MapCountrySync.fromFeatures(features));
    if(syncResult.errors&&syncResult.errors.length)window.DeltaWarAI.manager.log("warning","map_country_sync_partial","Some map countries could not be synchronized.",{module:"world"});
    if(window.DeltaWarAI.InitialEconomyDatabase){
     var initialResult=window.DeltaWarAI.InitialEconomyDatabase.build(window.DeltaWarAI.manager,features,window.DeltaWarAI.InitialEconomyData);
     if(!initialResult.success)window.DeltaWarAI.manager.log("warning","initial_economy_partial","Some initial economy records could not be built.",{module:"economy",updated:initialResult.updated,failed:initialResult.failed.length});
    }
    if(window.DeltaWarAI.InitialDiplomacyDatabase){
     var diplomacyResult=window.DeltaWarAI.InitialDiplomacyDatabase.build(window.DeltaWarAI.manager);
     if(!diplomacyResult.success)window.DeltaWarAI.manager.log("warning","initial_diplomacy_partial","Some initial diplomacy records could not be built.",{module:"diplomacy"});
    }
    if(window.DeltaWarAI.manager.playerCountryId&&!playerCountry){var savedIso=String(window.DeltaWarAI.manager.playerCountryId).replace(/^country-/,"").toUpperCase(),savedFeature=features.find(function(feature){return countryIso(feature)===savedIso;});if(savedFeature){setPlayerCountry(savedFeature);byId("country-select-screen").classList.add("is-hidden");}}
   }
  }catch(aiError){
   try{if(window.DeltaWarAI&&window.DeltaWarAI.manager)window.DeltaWarAI.manager.log("error","initial_world_sync_failed","Initial country data could not be fully synchronized.",{module:"world",message:String(aiError&&aiError.message||aiError)});}catch(logError){}
  }
 }
 var data=window.DeltaWarWorldMap;
 if(!data||!Array.isArray(data.features)){
  loading.textContent="OFFLINE WORLD MAP FILE IS MISSING · REINSTALL GAME DATA";
  return;
 }
 try{
  features=data.features.filter(function(f){return f.geometry&&f.geometry.coordinates;}).map(normalizeMapFeature).filter(isSelectableCountry);
  if(!features.length)throw new Error("No selectable country features found");
  countryNameByIso={};countryByIso={};
  features.forEach(function(feature){var iso=countryIso(feature);if(iso){countryNameByIso[iso]=countryName(feature);countryByIso[iso]=feature;}});
  provinceFeatures=window.DeltaWarProvinceLayer?window.DeltaWarProvinceLayer.prepare(window.DeltaWarAdmin1,countryByIso):[];
  loading.style.display="none";
  var nextCampaign=null;
  try{nextCampaign=window.sessionStorage.getItem("delta-war-next-campaign");if(nextCampaign)window.sessionStorage.removeItem("delta-war-next-campaign");}catch(storageError){}
  if(nextCampaign){
   var nextFeature=features.find(function(f){return countryIso(f)===nextCampaign;});
   if(nextFeature){pendingCountry=nextFeature;setPlayerCountry(nextFeature);byId("country-select-screen").classList.add("is-hidden");showModule("Map");}
   else{renderCountryOptions(byId("country-search").value);showToast("Saved country selection was not found. Choose a country again.");}
  }else{renderCountryOptions(byId("country-search").value);}
  draw();
  window.setTimeout(syncWorldData,0);
 }catch(mapError){
  loading.textContent="OFFLINE WORLD MAP DATA IS INVALID · REINSTALL GAME DATA";
  if(window.console&&console.error)console.error("offline_map_load_failed",mapError);
 }
}
var cameraAnimation=null;
function changeZoom(factor,anchorX,anchorY){
 var w=viewport.clientWidth,h=viewport.clientHeight,cx=anchorX===undefined?w/2:anchorX,cy=anchorY===undefined?h/2:anchorY;
 var target=window.DeltaWarMapCamera.zoomAroundPoint({zoom:zoom,panX:panX,panY:panY},w,h,factor,cx,cy,1,256);
 if(Math.abs(target.zoom-zoom)<.0001)return;
 animateCamera(target.zoom,target.panX,target.panY);
}
function animateCamera(targetZoom,targetX,targetY){
 if(cameraAnimation)cancelAnimationFrame(cameraAnimation);
 var startZoom=zoom,startX=panX,startY=panY,start=Date.now(),duration=190;
 function frame(){var t=Math.min(1,(Date.now()-start)/duration),ease=1-Math.pow(1-t,3);zoom=startZoom+(targetZoom-startZoom)*ease;panX=startX+(targetX-startX)*ease;panY=startY+(targetY-startY)*ease;draw();if(t<1)cameraAnimation=requestAnimationFrame(frame);else cameraAnimation=null;}
 cameraAnimation=requestAnimationFrame(frame);
}
canvas.addEventListener("pointerdown",function(e){if(e.button!==0)return;dragging=true;dragMoved=false;dragStart={x:e.clientX,y:e.clientY,panX:panX,panY:panY};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener("pointermove",function(e){if(!dragging||!dragStart)return;var dx=e.clientX-dragStart.x,dy=e.clientY-dragStart.y;if(dx*dx+dy*dy>36)dragMoved=true;if(dragMoved){panX=dragStart.panX+dx;panY=dragStart.panY+dy;draw();}});
canvas.addEventListener("pointerup",function(e){if(!dragging)return;dragging=false;canvas.classList.remove("dragging");if(!dragMoved){var province=pickProvince(e.clientX,e.clientY);if(province)updateProvince(province);else{var f=pickCountry(e.clientX,e.clientY);if(f)updateCountry(f);else showToast("Select a country or province on the map");}}dragStart=null;});
canvas.addEventListener("pointercancel",function(){dragging=false;dragStart=null;});
canvas.addEventListener("wheel",function(e){e.preventDefault();var rect=canvas.getBoundingClientRect();changeZoom(e.deltaY<0?1.12:1/1.12,e.clientX-rect.left,e.clientY-rect.top);},{passive:false});
byId("zoom-in").addEventListener("click",function(){changeZoom(1.2);});
byId("zoom-out").addEventListener("click",function(){changeZoom(1/1.2);});
byId("map-reset").addEventListener("click",function(){animateCamera(1,0,0);});
document.querySelectorAll(".nav-item").forEach(function(button){button.addEventListener("click",function(){document.querySelectorAll(".nav-item").forEach(function(b){b.classList.remove("active");});button.classList.add("active");var section=button.getAttribute("data-section");showModule(section);});});
byId("next-turn").addEventListener("click",function(){
 var step=byId("time-step"),hours=step?Math.max(1,Number(step.value)||5):5;
 var d=byId("game-date"),t=byId("game-time"),parts=d.textContent.split("-"),date=new Date(Date.UTC(+parts[0],+parts[1]-1,+parts[2]));
 var hm=t.textContent.split(":"),mins=(+hm[0])*60+(+hm[1])+hours*60;
 date.setUTCDate(date.getUTCDate()+Math.floor(mins/1440));mins%=1440;
 d.textContent=date.toISOString().slice(0,10);t.textContent=String(Math.floor(mins/60)).padStart(2,"0")+":"+String(mins%60).padStart(2,"0");
 var manager=window.DeltaWarAI&&window.DeltaWarAI.manager,gameTime=d.textContent+"T"+t.textContent+":00Z";
 var simulation=manager?manager.advanceEconomy(hours,gameTime):null;
 var economyCycle=manager&&manager.runEconomyCycle?manager.runEconomyCycle(gameTime):null;
 var militaryCycle=manager&&manager.runMilitaryCycle?manager.runMilitaryCycle(gameTime):null;
 var diplomacyCycle=manager&&manager.runDiplomacyCycle?manager.runDiplomacyCycle(gameTime):null;
 updateNotificationIndicator();
 var activeNav=document.querySelector(".nav-item.active"),activeSection=activeNav&&activeNav.getAttribute("data-section");
 if(activeSection==="Economy"&&byId("module-card").style.display!=="none"){var economyKey="Economy:"+(countryIso(selected||playerCountry)||"none");delete moduleViewCache[economyKey];activeModuleViewKey=null;showModule("Economy");}
 else if(activeSection==="Map"&&(activeCountryTab===1||activeCountryTab===2||activeCountryTab===3)){showCountryTab(activeCountryTab);}
 else if(activeSection==="Diplomacy"||activeSection==="News"||activeSection==="Military"||activeSection==="Intelligence"){activeModuleViewKey=null;showModule(activeSection);}
 var aiActionCount=(diplomacyCycle&&diplomacyCycle.actions?diplomacyCycle.actions.length:0)+(economyCycle&&economyCycle.actions?economyCycle.actions.length:0)+(militaryCycle&&militaryCycle.actions?militaryCycle.actions.length:0);
 if(aiActionCount)showToast("Time +"+hours+"h · "+aiActionCount+" AI decision(s) executed");
 else if(simulation&&simulation.success)showToast("Time +"+hours+"h · Economy updated for "+simulation.processed+" countries");
 else if(simulation)showToast("Time +"+hours+"h · Economy update skipped for "+simulation.skipped+" countries");
 else showToast("Game time advanced by "+hours+" hours");
});

document.querySelectorAll(".icon-button").forEach(function(b){b.addEventListener("click",function(){var label=b.getAttribute("aria-label");if(label==="Settings"){document.querySelectorAll(".nav-item").forEach(function(n){n.classList.toggle("active",n.getAttribute("data-section")==="Settings");});showModule("Settings");}else if(label==="Exit"){var saveManager=window.DeltaWarAI&&window.DeltaWarAI.manager;if(saveManager)saveManager.saveAI();showToast("Campaign saved.");window.close();}else if(label==="Notifications"){var manager=window.DeltaWarAI&&window.DeltaWarAI.manager;if(manager){var counts=manager.getUnreadNewsCounts();showModule("News");document.querySelectorAll(".nav-item").forEach(function(n){n.classList.toggle("active",n.getAttribute("data-section")==="News");});showToast("Unread news: "+counts.total+" · Diplomacy "+counts.diplomacy+" · Economy "+counts.economy+" · War "+counts.war);}else showToast("No campaign news yet.");}else showToast(label+" will be configured in a later phase.");});});
window.addEventListener("resize",resize);
setupInterface();setupCountrySelection();resize();loadMap();
window.DeltaWarBattlefieldEffects={fighterAttack:function(fromIso,toIso){var a=battlefieldPointByIso(fromIso),b=battlefieldPointByIso(toIso);if(!a||!b)return false;addBattlefieldEffect("fighter-attack",a[0],a[1],b[0],b[1],fighterAttackDuration(a[0],a[1],b[0],b[1]));drawMilitaryOverlay();return true;},launchMissile:function(fromIso,toIso){var a=battlefieldPointByIso(fromIso),b=battlefieldPointByIso(toIso);if(!a||!b)return false;addBattlefieldEffect("missile",a[0],a[1],b[0],b[1],1750);drawMilitaryOverlay();return true;},aircraftMovement:function(fromIso,toIso,phase){var a=battlefieldPointByIso(fromIso),b=battlefieldPointByIso(toIso);if(!a||!b)return false;addBattlefieldEffect(phase==="landing"?"landing":"takeoff",a[0],a[1],b[0],b[1],phase==="landing"?1600:1900);drawMilitaryOverlay();return true;},tankMovement:function(fromIso,toIso){var a=battlefieldPointByIso(fromIso),b=battlefieldPointByIso(toIso);if(!a||!b)return false;addBattlefieldEffect("tank-move",a[0],a[1],b[0],b[1],1500);drawMilitaryOverlay();return true;},navalMovement:function(fromIso,toIso){var a=battlefieldPointByIso(fromIso),b=battlefieldPointByIso(toIso);if(!a||!b)return false;addBattlefieldEffect("naval-move",a[0],a[1],b[0],b[1],1700);drawMilitaryOverlay();return true;},navalAttack:function(fromIso,toIso,shipType){var a=battlefieldPointByIso(fromIso),b=battlefieldPointByIso(toIso);if(!a||!b)return false;addBattlefieldEffect("naval-attack",a[0],a[1],b[0],b[1],16000);battlefieldEffects[battlefieldEffects.length-1].shipType=shipType==="carrier"?"carrier":"battleship";drawMilitaryOverlay();return true;},explosionAt:function(iso){var p=battlefieldPointByIso(iso);if(!p)return false;addBattlefieldEffect("explosion",p[0],p[1],null,null,950);addBattlefieldEffect("smoke",p[0],p[1],null,null,1900);addBattlefieldEffect("fire",p[0],p[1],null,null,1100);drawMilitaryOverlay();return true;}};
window.DeltaWar={getSelectedCountry:function(){return selected?{name:countryName(selected),properties:selected.properties}:null;},getPlayerCountry:function(){return playerCountry?{name:countryName(playerCountry),properties:playerCountry.properties}:null;},selectCountryByName:function(name){var f=features.find(function(x){return countryName(x).toLowerCase()===String(name).toLowerCase();});if(f){updateCountry(f);showModule("Map");var polys=featurePolygons(f);if(polys.length&&polys[0][0]&&polys[0][0][0]){var c=ringAreaBounds(polys[0][0]);zoom=Math.max(zoom,1.7);var w=viewport.clientWidth,h=viewport.clientHeight,baseW=Math.min(w,h*2),baseH=baseW/2,baseX=(w-baseW)/2,baseY=(h-baseH)/2;panX=w/2-(w-w*zoom)/2-baseX*zoom-(c.lon+180)/360*baseW*zoom;panY=h/2-(h-h*zoom)/2-baseY*zoom-(90-c.lat)/180*baseH*zoom;draw();}}return !!f;}};
})();