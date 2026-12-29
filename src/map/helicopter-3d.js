(function(){
"use strict";
function create(canvas){
 var THREE=window.THREE;
 if(!THREE||!canvas)return null;
 var renderer;
 try{
  renderer=new THREE.WebGLRenderer({canvas:canvas,alpha:true,antialias:false,preserveDrawingBuffer:false,powerPreference:"low-power"});
 }catch(error){return null;}
 renderer.setPixelRatio(1);
 renderer.setClearColor(0x000000,0);
 renderer.autoClear=true;
 if(renderer.outputEncoding!==undefined)renderer.outputEncoding=THREE.sRGBEncoding;
 var scene=new THREE.Scene();
 var camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,3000);
 camera.up.set(0,0,1);
 camera.position.set(0,-240,180);
 camera.lookAt(0,0,0);
 scene.add(new THREE.HemisphereLight(0xd7e3e5,0x263328,.95));
 var key=new THREE.DirectionalLight(0xffedcf,.9);
 key.position.set(-85,-120,160);scene.add(key);
 var fill=new THREE.DirectionalLight(0x8db7ce,.38);
 fill.position.set(100,75,90);scene.add(fill);
 var mats={
  armor:new THREE.MeshStandardMaterial({color:0x455b3f,metalness:.38,roughness:.58}),
  armorLight:new THREE.MeshStandardMaterial({color:0x718365,metalness:.34,roughness:.48}),
  armorDark:new THREE.MeshStandardMaterial({color:0x24352b,metalness:.3,roughness:.68}),
  steel:new THREE.MeshStandardMaterial({color:0x89969a,metalness:.58,roughness:.4}),
  steelDark:new THREE.MeshStandardMaterial({color:0x303d3a,metalness:.48,roughness:.5}),
  glass:new THREE.MeshStandardMaterial({color:0x28616a,metalness:.42,roughness:.28,emissive:0x092a30,emissiveIntensity:.3}),
  rotor:new THREE.MeshStandardMaterial({color:0x202c2b,metalness:.25,roughness:.7}),
  rotorEdge:new THREE.MeshStandardMaterial({color:0x73847b,metalness:.35,roughness:.55}),
  lamp:new THREE.MeshStandardMaterial({color:0x55d6e8,emissive:0x168fa8,emissiveIntensity:.7,roughness:.35}),
  amber:new THREE.MeshStandardMaterial({color:0xe5ae5b,emissive:0x7d4212,emissiveIntensity:.35,roughness:.4}),
  shadow:new THREE.MeshBasicMaterial({color:0x071018,transparent:true,opacity:.27,depthWrite:false,side:THREE.DoubleSide})
 };
 var boxGeo=new THREE.BoxGeometry(1,1,1);
 var sphereGeo=new THREE.SphereGeometry(1,10,7);
 var cylinderGeo=new THREE.CylinderGeometry(1,1,1,10,1,false);
 var coneGeo=new THREE.ConeGeometry(1,1,9,1);
 var shadowGeo=new THREE.CircleGeometry(1,24);
 var cache=Object.create(null),groundFactor=Math.sin(Math.atan2(180,240)),renderWidth=0,renderHeight=0;
 function box(parent,x,y,z,w,d,h,mat){
  var o=new THREE.Mesh(boxGeo,mat);o.position.set(x,y,z);o.scale.set(w,d,h);parent.add(o);return o;
 }
 function ellipsoid(parent,x,y,z,sx,sy,sz,mat){
  var o=new THREE.Mesh(sphereGeo,mat);o.position.set(x,y,z);o.scale.set(sx,sy,sz);parent.add(o);return o;
 }
 function cylinder(parent,x,y,z,r,len,mat,axis){
  var o=new THREE.Mesh(cylinderGeo,mat);o.position.set(x,y,z);o.scale.set(r,len,r);
  if(axis==="z")o.rotation.x=Math.PI/2;
  parent.add(o);return o;
 }
 function makeHelicopter(){
  var root=new THREE.Group();scene.add(root);
  var shadow=new THREE.Mesh(shadowGeo,mats.shadow);shadow.position.set(0,-1,.12);shadow.scale.set(27,20,1);root.add(shadow);
  // Compact armored fuselage with a narrow nose and tandem cockpit glazing.
  ellipsoid(root,0,-2,2.3,5.1,13.2,3.8,mats.armor);
  ellipsoid(root,0,-2.3,4.8,4.2,9.8,1.1,mats.armorLight);
  var nose=new THREE.Mesh(coneGeo,mats.armorLight);nose.position.set(0,10.8,2.5);nose.scale.set(2.9,8.5,2.7);root.add(nose);
  ellipsoid(root,0,7.2,5.2,3.45,4.6,1.95,mats.glass);
  ellipsoid(root,0,.8,5.45,3.55,4.8,2.0,mats.glass);
  // Twin engine housings and short fixed side wings define the Apache-inspired silhouette.
  box(root,-3.45,-4.4,6.3,2.4,10.5,2.1,mats.armorDark);
  box(root,3.45,-4.4,6.3,2.4,10.5,2.1,mats.armorDark);
  box(root,-10,-3.2,2.7,11,5.1,1.25,mats.armor);
  box(root,10,-3.2,2.7,11,5.1,1.25,mats.armor);
  box(root,-15,-3.2,2.45,1.1,4.3,.8,mats.armorDark);
  box(root,15,-3.2,2.45,1.1,4.3,.8,mats.armorDark);
  // Slim tail boom, vertical fin and horizontal stabilizer.
  cylinder(root,0,-16.3,3.1,.85,19,mats.armorLight);
  box(root,0,-24.4,5.25,1.35,4.2,5.7,mats.armorDark);
  box(root,0,-18.3,3.6,12.5,2.6,.9,mats.armor);
  // Fixed landing skids and their simple support struts.
  cylinder(root,-6.2,-2.2,-3.3,.48,31,mats.steelDark);
  cylinder(root,6.2,-2.2,-3.3,.48,31,mats.steelDark);
  for(var s=-1;s<=1;s+=2){
   cylinder(root,s*5.2,-9,-.3,.36,5.8,mats.steel,"z");
   cylinder(root,s*5.2,5.2,-.3,.36,5.8,mats.steel,"z");
  }
  // Main rotor mast and four animated blades; geometry is cosmetic only.
  cylinder(root,0,-2,8.4,.82,5.6,mats.steel,"z");
  var rotor=new THREE.Group();rotor.position.set(0,-2,11.4);root.add(rotor);
  cylinder(rotor,0,0,0,.92,1.8,mats.steel,"z");
  for(var i=0;i<4;i++){
   var blade=box(rotor,0,0,.85,30,1.05,.34,i%2?mats.rotor:mats.rotorEdge);
   blade.rotation.z=i*Math.PI/2;
  }
  // Small tail rotor in its own animated group.
  var tailRotor=new THREE.Group();tailRotor.position.set(0,-25.5,6.25);tailRotor.rotation.x=Math.PI/2;root.add(tailRotor);
  cylinder(tailRotor,0,0,0,.62,1.4,mats.steel,"z");
  for(var t=0;t<4;t++){
   var tailBlade=box(tailRotor,0,0,.65,8,.62,.26,t%2?mats.rotor:mats.rotorEdge);
   tailBlade.rotation.z=t*Math.PI/2;
  }
  // Non-functional optical housing and restrained navigation lights.
  ellipsoid(root,0,17.4,1.6,1.35,1.55,1.1,mats.steelDark);
  ellipsoid(root,0,17.8,1.8,.72,.82,.62,mats.glass);
  ellipsoid(root,-15,-3.2,3.2,.42,.55,.42,mats.amber);
  ellipsoid(root,15,-3.2,3.2,.42,.55,.42,mats.lamp);
  return {root:root,rotor:rotor,tailRotor:tailRotor,shadow:shadow};
 }
 function getModel(item){
  var key=item.seed===undefined?"default":String(item.seed);
  if(!cache[key])cache[key]=makeHelicopter();
  return cache[key];
 }
 function render(items,w,h,time){
  if(!w||!h)return;
  var width=Math.max(1,Math.floor(w)),height=Math.max(1,Math.floor(h));
  if(renderWidth!==width||renderHeight!==height){renderer.setSize(width,height,false);renderWidth=width;renderHeight=height;}
  canvas.style.width=w+"px";canvas.style.height=h+"px";
  camera.left=-w/2;camera.right=w/2;camera.top=h/2;camera.bottom=-h/2;
  camera.updateProjectionMatrix();camera.position.set(0,-240,180);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
  for(var i=0;i<items.length;i++){
   var item=items[i],model=getModel(item),phase=typeof item.seed==="number"?item.seed:0;
   model.root.visible=true;
   model.root.position.set(item.x-w/2,(h/2-item.y)/groundFactor,Math.sin((time||0)*.003+phase)*.34);
   var scale=Math.max(.65,Math.min(1.65,item.scale||1.1));
   model.root.scale.set(scale,scale,scale);
   model.root.rotation.z=Number(item.heading)||0;
   model.rotor.rotation.z=(time||0)*.009+phase;
   model.tailRotor.rotation.z=(time||0)*.027+phase*.7;
  }
  for(var key in cache)if(Object.prototype.hasOwnProperty.call(cache,key)){
   var active=false;
   for(var j=0;j<items.length;j++)if((items[j].seed===undefined?"default":String(items[j].seed))===key){active=true;break;}
   cache[key].root.visible=active;
  }
  renderer.render(scene,camera);
 }
 return {render:render,renderer:renderer,scene:scene};
}
window.DeltaWarHelicopter3D={create:create};
})();