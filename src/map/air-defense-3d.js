(function(){
"use strict";
function create(canvas){
 var gl=canvas.getContext("webgl",{alpha:true,antialias:true,preserveDrawingBuffer:false})||canvas.getContext("experimental-webgl");
 if(!gl)return null;
 var vs="attribute vec3 a_position;attribute vec3 a_color;uniform vec2 u_resolution;uniform mat4 u_model;varying vec3 v_color;void main(){vec4 p=u_model*vec4(a_position,1.0);float sx=p.x+p.y*0.48;float sy=p.z-p.y*0.28;vec2 clip=vec2(sx/u_resolution.x*2.0-1.0,1.0-sy/u_resolution.y*2.0);gl_Position=vec4(clip,p.y/180.0,1.0);v_color=a_color;}";
 var fs="precision mediump float;varying vec3 v_color;void main(){gl_FragColor=vec4(v_color,1.0);}";
 function shader(type,src){var sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(sh));return sh;}
 var program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,vs));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
 gl.useProgram(program);
 var pos=gl.createBuffer(),col=gl.createBuffer(),aPos=gl.getAttribLocation(program,"a_position"),aColor=gl.getAttribLocation(program,"a_color"),uRes=gl.getUniformLocation(program,"u_resolution"),uModel=gl.getUniformLocation(program,"u_model");
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 function identity(){return [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];}
 function mul(a,b){var o=new Array(16);for(var c=0;c<4;c++)for(var r=0;r<4;r++)o[c*4+r]=a[r]*b[c*4]+a[4+r]*b[c*4+1]+a[8+r]*b[c*4+2]+a[12+r]*b[c*4+3];return o;}
 function tr(m,x,y,z){var t=identity();t[12]=x;t[13]=y;t[14]=z;return mul(m,t);}
 function sc(m,x,y,z){var t=identity();t[0]=x;t[5]=y;t[10]=z;return mul(m,t);}
 function rx(m,a){var c=Math.cos(a),s=Math.sin(a),t=identity();t[5]=c;t[6]=s;t[9]=-s;t[10]=c;return mul(m,t);}
 function ry(m,a){var c=Math.cos(a),s=Math.sin(a),t=identity();t[0]=c;t[2]=-s;t[8]=s;t[10]=c;return mul(m,t);}
 function rz(m,a){var c=Math.cos(a),s=Math.sin(a),t=identity();t[0]=c;t[1]=s;t[4]=-s;t[5]=c;return mul(m,t);}
 function color(hex){return hex;}
 var verts=[],colors=[];
 function face(points,c){for(var i=0;i<points.length;i++){verts.push(points[i][0],points[i][1],points[i][2]);colors.push(c[0],c[1],c[2]);}}
 function boxGeom(){verts=[];colors=[];var x=0.5,y=0.5,z=0.5;
 face([[-x,-y,z],[x,-y,z],[x,y,z],[-x,-y,z],[x,y,z],[-x,y,z]],[.48,.57,.43]);
 face([[-x,-y,-z],[-x,y,-z],[x,y,-z],[-x,-y,-z],[x,y,-z],[x,-y,-z]],[.12,.19,.15]);
 face([[-x,y,-z],[-x,y,z],[x,y,z],[-x,y,-z],[x,y,z],[x,y,-z]],[.29,.39,.31]);
 face([[-x,-y,-z],[x,-y,-z],[x,-y,z],[-x,-y,-z],[x,-y,z],[-x,-y,z]],[.63,.69,.57]);
 face([[x,-y,-z],[x,y,-z],[x,y,z],[x,-y,-z],[x,y,z],[x,-y,z]],[.23,.32,.25]);
 face([[-x,-y,-z],[-x,-y,z],[-x,y,z],[-x,-y,-z],[-x,y,z],[-x,y,-z]],[.35,.44,.35]);
 return new Float32Array(verts);}
 var box=boxGeom();
 function cylinderGeom(segments,r1,r2){verts=[];colors=[];for(var i=0;i<segments;i++){var a=i/segments*Math.PI*2,b=(i+1)/segments*Math.PI*2;var p1=[Math.cos(a)*r1,Math.sin(a)*r1,-.5],p2=[Math.cos(b)*r1,Math.sin(b)*r1,-.5],p3=[Math.cos(b)*r2,Math.sin(b)*r2,.5],p4=[Math.cos(a)*r2,Math.sin(a)*r2,.5];face([p1,p2,p3,p1,p3,p4],[.43,.51,.4]);face([[0,0,.5],p4,p3],[.7,.74,.64]);face([[0,0,-.5],p2,p1],[.18,.25,.2]);}return new Float32Array(verts);}
 var cyl=cylinderGeom(12,.5,.5),cone=cylinderGeom(12,.48,.12);
 function uploadGeometry(data,buffer,attrib,size){gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(attrib);gl.vertexAttribPointer(attrib,size,gl.FLOAT,false,0,0);}
 function drawGeom(geometry,matrix,baseColor){uploadGeometry(geometry,pos,aPos,3);var cs=new Float32Array(geometry.length);for(var i=0;i<geometry.length/3;i++){cs[i*3]=baseColor[0];cs[i*3+1]=baseColor[1];cs[i*3+2]=baseColor[2];}uploadGeometry(cs,col,aColor,3);gl.uniformMatrix4fv(uModel,false,new Float32Array(matrix));gl.drawArrays(gl.TRIANGLES,0,geometry.length/3);}
 function cube(m,x,y,z,w,d,h,tint){var model=tr(m,x,y,z);model=sc(model,w,d,h);drawGeom(box,model,tint||[1,1,1]);}
 function tube(m,x,y,z,r,h,angle,tint,taper){var model=tr(m,x,y,z);model=rz(model,angle||0);model=rx(model,Math.PI/2);model=sc(model,r*2,r*2,h);drawGeom(taper?cone:cyl,model,tint||[1,1,1]);}
 function install(item,time){
  var scale=Math.max(.85,Math.min(2.5,item.scale||1.3)),root=tr(identity(),item.x,item.y,0);root=sc(root,scale,scale,scale);
  // Fixed concrete-and-steel installation foundation.
  cube(root,0,0,2,58,42,4,[.38,.43,.36]);cube(root,0,0,5,49,34,3,[.22,.3,.24]);
  // Raised armored pedestal and top deck.
  cube(root,-5,0,10,31,25,7,[.35,.45,.34]);cube(root,-5,0,14,35,27,2,[.57,.62,.51]);
  cube(root,-5,0,16,30,22,2,[.24,.34,.27]);
  // Four separate launch tubes, clearly arranged in two rows of two.
  for(var i=0;i<4;i++){var spent=i<(item.launchCount||0),xx=-15+(i%2)*18,yy=-7+Math.floor(i/2)*14;
   cube(root,xx,yy,21,10,10,3,[.16,.22,.18]);
   if(!spent){tube(root,xx,yy,31,4.0,22,-.10,[.62,.68,.57],false);tube(root,xx,yy,43,3.8,3,-.10,[.76,.78,.68],true);cube(root,xx,yy,21,9,9,2,[.26,.34,.27]);}
   else{tube(root,xx,yy,30,3.7,18,-.1,[.19,.25,.2],false);}
  }
  // Armor ribs, side access doors, bolts and status lamps.
  for(var k=0;k<5;k++)cube(root,-18+k*6,-13,9,1,1,7,[.67,.71,.61]);
  cube(root,-5,-13,10,11,1,6,[.2,.27,.22]);cube(root,-5,13,10,11,1,6,[.2,.27,.22]);
  cube(root,-27,-9,8,2,2,2,[.9,.65,.25]);cube(root,17,-9,8,2,2,2,[.25,.78,.86]);
  // Independent radar pedestal on the right, with a rotating 3-D mast and directional reflector.
  var radar=tr(root,30,11,8);cube(radar,0,0,3,14,13,6,[.25,.34,.27]);cube(radar,0,0,9,5,5,8,[.43,.51,.4]);
  var sweep=rz(tr(radar,0,0,18),time*.00215);
  cube(sweep,0,0,0,2,2,15,[.62,.68,.57]);
  cube(sweep,0,0,8,21,2,2,[.75,.79,.69]);
  cube(sweep,8,0,10,9,3,8,[.54,.64,.53]);
  cube(sweep,12,0,10,2,5,10,[.28,.72,.8]);
  // Small offset counterweight makes rotation visually obvious from any map zoom.
  cube(sweep,-8,0,8,5,4,4,[.34,.43,.35]);
 }
 function render(items,w,h,time){
  var dpr=Math.min(window.devicePixelRatio||1,1.25),bw=Math.max(1,Math.floor(w*dpr)),bh=Math.max(1,Math.floor(h*dpr));
  if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;canvas.style.width=w+"px";canvas.style.height=h+"px";}
  gl.viewport(0,0,bw,bh);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniform2f(uRes,w,h);
  for(var i=0;i<items.length;i++)install(items[i],time);
 }
 return {render:render};
}
window.DeltaWarAirDefense3D={create:create};
})();