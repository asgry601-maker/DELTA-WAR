"use strict";
// Regression coverage for the staged high-range map camera.
var assert=require("assert");
var camera=require("../src/map/map-camera.js");
function near(a,b){assert(Math.abs(a-b)<1e-8,"expected "+a+" ≈ "+b);}
var width=1280,height=720,state={zoom:1,panX:0,panY:0},anchorX=813,anchorY=322;
var before=camera.getMapBox(width,height,state.zoom,state.panX,state.panY);
var u=(anchorX-before.x)/before.w,v=(anchorY-before.y)/before.h;
var next=camera.zoomAroundPoint(state,width,height,1.8,anchorX,anchorY,1,256);
var after=camera.getMapBox(width,height,next.zoom,next.panX,next.panY);
near(after.x+u*after.w,anchorX);near(after.y+v*after.h,anchorY);
var deep=camera.zoomAroundPoint(next,width,height,2,anchorX,anchorY,1,256);
assert.strictEqual(deep.zoom,3.6);
var max=camera.zoomAroundPoint({zoom:200,panX:0,panY:0},width,height,2,640,360,1,256);
assert.strictEqual(max.zoom,256);
var surface=camera.zoomAroundPoint({zoom:128,panX:0,panY:0},width,height,2,anchorX,anchorY,1,256);\nassert.strictEqual(surface.zoom,256);\nvar min=camera.zoomAroundPoint({zoom:1.05,panX:0,panY:0},width,height,.1,640,360,1,256);
assert.strictEqual(min.zoom,1);
var roundTrip=camera.zoomAroundPoint(next,width,height,1/1.8,anchorX,anchorY,1,256);
near(roundTrip.zoom,1);
near(roundTrip.panX,0);near(roundTrip.panY,0);
console.log("Map camera tests passed: cursor anchoring, continuous zoom, min/max limits, round trip.");
