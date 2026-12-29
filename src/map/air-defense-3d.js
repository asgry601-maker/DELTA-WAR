(function(){
"use strict";
function create(canvas){
 var THREE=window.THREE;
 if(!THREE||!canvas)return null;
 var renderer;
 try{
  renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:true,preserveDrawingBuffer:false,powerPreference:"low-power"});
 }catch(error){return null;}
 renderer.setPixelRatio(1);
 renderer.setClearColor(0x000000,0);
 renderer.autoClear=true;
 if(renderer.outputEncoding!==undefined)renderer.outputEncoding=THREE.sRGBEncoding;
 var scene=new THREE.Scene();
 var camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,4000);
 camera.up.set(0,0,1);
 camera.position.set(0,-240,180);
 camera.lookAt(0,0,0);
 scene.add(new THREE.HemisphereLight(0xc9d9e8,0x263126,1.05));
 var keyLight=new THREE.DirectionalLight(0xffedcf,.92);
 keyLight.position.set(-90,-120,180);scene.add(keyLight);
 var fillLight=new THREE.DirectionalLight(0x8db7ce,.42);
 fillLight.position.set(110,80,100);scene.add(fillLight);
 var mats={
  armor:new THREE.MeshStandardMaterial({color:0x34483a,metalness:.38,roughness:.52}),
  armorLight:new THREE.MeshStandardMaterial({color:0x52654d,metalness:.34,roughness:.46}),
  armorDark:new THREE.MeshStandardMaterial({color:0x1b2b24,metalness:.3,roughness:.62}),
  steel:new THREE.MeshStandardMaterial({color:0x89969a,metalness:.58,roughness:.36}),
  steelDark:new THREE.MeshStandardMaterial({color:0x39464a,metalness:.5,roughness:.42}),
  rubber:new THREE.MeshStandardMaterial({color:0x101719,metalness:.08,roughness:.92}),
  missile:new THREE.MeshStandardMaterial({color:0xc2c9c1,metalness:.54,roughness:.38}),
  missileDark:new THREE.MeshStandardMaterial({color:0x65736d,metalness:.7,roughness:.42}),
  glass:new THREE.MeshStandardMaterial({color:0x28616a,metalness:.48,roughness:.25,emissive:0x092a30,emissiveIntensity:.35}),
  lamp:new THREE.MeshStandardMaterial({color:0x55d6e8,emissive:0x168fa8,emissiveIntensity:.85,metalness:.2,roughness:.3}),
  amber:new THREE.MeshStandardMaterial({color:0xf0b95c,emissive:0x8a4c13,emissiveIntensity:.45,metalness:.35,roughness:.4}),
  shadow:new THREE.MeshBasicMaterial({color:0x071018,transparent:true,opacity:.32,depthWrite:false,side:THREE.DoubleSide})
 };
 var boxGeo=new THREE.BoxGeometry(1,1,1);
 var cylGeo=new THREE.CylinderGeometry(1,1,1,16,1,false);
 var coneGeo=new THREE.ConeGeometry(1,1,12,1);
 var sphereGeo=new THREE.SphereGeometry(1,8,6);
 var torusGeo=new THREE.TorusGeometry(1,.12,6,20);
 var shadowGeo=new THREE.CircleGeometry(1,32);
 var cache=Object.create(null),cosGround=.6,renderWidth=0,renderHeight=0;
 function mesh(parent,geo,mat,x,y,z,sx,sy,sz,rx,ry,rz){
  var o=new THREE.Mesh(geo,mat);o.position.set(x||0,y||0,z||0);o.scale.set(sx||1,sy||1,sz||1);
  if(rx)o.rotation.x=rx;if(ry)o.rotation.y=ry;if(rz)o.rotation.z=rz;
  parent.add(o);return o;
 }
 function box(parent,x,y,z,w,d,h,mat){return mesh(parent,boxGeo,mat,x,y,z,w,d,h,0,0,0);}
 function cylinder(parent,x,y,z,r,h,mat,segments){
  var geo=segments?new THREE.CylinderGeometry(1,1,1,segments,1,false):cylGeo;
  return mesh(parent,geo,mat,x,y,z,r,h,r,Math.PI/2,0,0);
 }
 function bolt(parent,x,y,z,r,mat){return mesh(parent,sphereGeo,mat,x,y,z,r,r,r,0,0,0);}
 function torus(parent,x,y,z,r,t,mat){return mesh(parent,torusGeo,mat,x,y,z,r,r,1,0,0,0);}
 function makeInstallation(){
  var root=new THREE.Group();scene.add(root);
  var shadow=mesh(root,shadowGeo,mats.shadow,0,0,.15,39,29,1,0,0,0);
  // Heavy stationary foundation and layered steel deck.
  box(root,0,0,2.1,62,43,4.2,mats.steelDark);
  box(root,0,0,4.6,59,40,1.5,mats.armorDark);
  box(root,0,0,5.7,56,37,1.2,mats.armorLight);
  box(root,0,0,6.45,51,33,.65,mats.steel);
  box(root,0,0,6.9,48,30,.55,mats.armor);
  // Reinforced side beams, end plates and visible fasteners.
  for(var side=-1;side<=1;side+=2){
   box(root,0,side*18,5.1,54,2.2,3.2,mats.armorDark);
   box(root,0,side*19.25,5.3,46,.45,1.5,mats.steel);
   for(var b=0;b<7;b++)bolt(root,-22+b*7.2,side*19.55,6,.48,mats.steel);
  }
  for(var k=0;k<6;k++){
   box(root,-23+k*9.2,-14,8,1.1,2.2,2.2,mats.steelDark);
   box(root,-23+k*9.2,14,8,1.1,2.2,2.2,mats.steelDark);
  }
  // Armored launcher cradle, completely fixed to the platform.
  box(root,-5,0,9.2,39,28,4.2,mats.armorDark);
  box(root,-5,0,11.5,35,25,1.2,mats.armorLight);
  for(var rib=0;rib<5;rib++)box(root,-21+rib*8,-11,12.5,1.3,1.2,2.2,mats.steelDark);
  // Four exposed missiles on individual open cradles (no tubes or canisters).
  // Their familiar silver body, pointed nose and compact tail fins are retained.
  var missileParts=[],missileFlights=[];
  var missileTilt=Math.PI/2-.38;
  for(var row=0;row<2;row++)for(var col=0;col<2;col++){
   var x=-14+col*18,y=-7+row*14;
   var mount=new THREE.Group();mount.position.set(x,y,13.4);mount.rotation.x=missileTilt;root.add(mount);
   box(mount,0,0,1.0,8.2,7.2,1.8,mats.armorDark);
   box(mount,-2.15,0,2.2,1.15,1.25,3.2,mats.steelDark);
   box(mount,2.15,0,2.2,1.15,1.25,3.2,mats.steelDark);
   box(mount,-2.15,0,4.1,.72,1.45,5.4,mats.armorLight);
   box(mount,2.15,0,4.1,.72,1.45,5.4,mats.armorLight);
   box(mount,0,0,2.0,5.2,1.4,1.0,mats.steel);
   for(var boltSide=-1;boltSide<=1;boltSide+=2)bolt(mount,boltSide*3.35,0,1.8,.34,mats.steel);
   var missile=new THREE.Group();missile.position.set(x,y,13.7);missile.rotation.x=missileTilt;root.add(missile);
   cylinder(missile,0,0,5.2,1.12,8.8,mats.missile,16);
   mesh(missile,coneGeo,mats.steel,0,0,10.8,1.12,2.3,1.12,Math.PI/2,0,0);
   cylinder(missile,0,0,.8,.82,1.3,mats.missileDark,12);
   box(missile,-1.35,0,1.5,1.15,.42,1.7,mats.missileDark);
   box(missile,1.35,0,1.5,1.15,.42,1.7,mats.missileDark);
   box(missile,0,-1.35,1.5,.42,1.15,1.7,mats.missileDark);
   box(missile,0,1.35,1.5,.42,1.15,1.7,mats.missileDark);
   missileParts.push(missile);
  }
  // Side access panels, hinges, handles and status indicators.
  box(root,-5,-16,10,17,.8,5,mats.armorDark);
  box(root,-5,16,10,17,.8,5,mats.armorDark);
  for(var h=0;h<3;h++){
   cylinder(root,-12+h*7,-16.55,10,.42,1.1,mats.steel,8);
   cylinder(root,-12+h*7,16.55,10,.42,1.1,mats.steel,8);
  }
  bolt(root,-27,-14,7,.8,mats.amber);bolt(root,24,-14,7,.8,mats.lamp);
  // Independent radar pedestal; only the antenna assembly below rotates.
  var radarX=43,radarY=3;
  box(root,radarX,radarY,2.2,19,19,4.4,mats.steelDark);
  box(root,radarX,radarY,4.8,16,16,1.1,mats.armor);
  box(root,radarX,radarY,8,8,8,6,mats.armorDark);
  cylinder(root,radarX,radarY,13,2.1,7,mats.steel);
  cylinder(root,radarX,radarY,17,1.1,4,mats.steelDark);
  var rotating=new THREE.Group();rotating.position.set(radarX,radarY,19);root.add(rotating);
  cylinder(rotating,0,0,1.5,.75,3,mats.steel);
  box(rotating,0,0,5.8,22,2.2,8.5,mats.steelDark);
  box(rotating,0,-1.25,5.8,18,.45,6.7,mats.armorLight);
  box(rotating,0,1.25,5.8,18,.45,6.7,mats.steel);
  for(var a=-3;a<=3;a++)box(rotating,a*2.35,0,5.8,.35,2.7,7.2,mats.steelDark);
  box(rotating,0,0,10.6,26,1.4,1.1,mats.steel);
  box(rotating,0,0,1,2,2,2,mats.lamp);
  // Small warning beacons remain fixed to the radar base.
  bolt(root,radarX-7,radarY-7,6,.8,mats.amber);
  bolt(root,radarX+7,radarY+7,6,.8,mats.lamp);
  return {root:root,radar:rotating,missiles:missileParts,missileFlights:missileFlights,spent:0,shadow:shadow};
 }
 function getModel(item,index){
  var key=item.seed===undefined?"preview":String(item.seed);
  if(!cache[key])cache[key]=makeInstallation();
  return cache[key];
 }
 function render(items,w,h,time){
  if(!w||!h)return;
  var width=Math.max(1,Math.floor(w)),height=Math.max(1,Math.floor(h));
  if(renderWidth!==width||renderHeight!==height){renderer.setSize(width,height,false);renderWidth=width;renderHeight=height;}
  canvas.style.width=w+"px";canvas.style.height=h+"px";
  camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;
  camera.updateProjectionMatrix();
  var elev=Math.atan2(180,240),groundFactor=Math.sin(elev);
  cosGround=groundFactor;
  camera.position.set(0,-240,180);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
  for(var i=0;i<items.length;i++){
   var item=items[i],model=getModel(item,i);
   model.root.visible=true;
   model.root.position.set(item.x-w/2,(h/2-item.y)/groundFactor,0);
   var s=Math.max(.75,Math.min(2.25,item.scale||1.25));
   model.root.scale.set(s,s,s);
   model.radar.rotation.z=(time||0)*.00115;
   var spent=Math.max(0,Math.min(4,Math.floor(item.launchCount||0)));
   if(spent>model.spent){
    for(var fired=model.spent;fired<spent;fired++){
     var flight=model.missiles[fired].clone(true),origin=model.missiles[fired].position.clone();
     flight.position.copy(origin);flight.visible=true;model.root.add(flight);
     model.missileFlights.push({object:flight,origin:origin,start:time||0,duration:950});
    }
   }
   model.spent=spent;
   for(var m=0;m<model.missiles.length;m++)model.missiles[m].visible=m>=spent;
   for(var fi=model.missileFlights.length-1;fi>=0;fi--){
    var flightState=model.missileFlights[fi],progress=Math.max(0,Math.min(1,((time||0)-flightState.start)/flightState.duration));
    flightState.object.position.set(flightState.origin.x,flightState.origin.y-progress*31,flightState.origin.z+progress*13);
    flightState.object.visible=progress<1;
    if(progress>=1){model.root.remove(flightState.object);model.missileFlights.splice(fi,1);}
   }
  }
  for(var key in cache){if(Object.prototype.hasOwnProperty.call(cache,key)){var active=false;for(var j=0;j<items.length;j++)if((items[j].seed===undefined?"preview":String(items[j].seed))===key){active=true;break;}cache[key].root.visible=active;}}
  renderer.render(scene,camera);
 }
 return {render:render,renderer:renderer,scene:scene};
}
window.DeltaWarAirDefense3D={create:create};
})();