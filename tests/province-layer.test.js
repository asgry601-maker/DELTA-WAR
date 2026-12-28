"use strict";
var assert=require("assert");
var layer=require("../src/map/province-layer.js");
var data={type:"FeatureCollection",features:[
 {type:"Feature",properties:{ADM0_A3:"IRN",NAME_1:"Tehran"},geometry:{type:"Polygon",coordinates:[[[50,34],[52,34],[52,36],[50,36],[50,34]]]}},
 {type:"Feature",properties:{ADM0_A3:"IRN",NAME_1:"Fars"},geometry:{type:"Polygon",coordinates:[[[52,28],[55,28],[55,31],[52,31],[52,28]]]}},
 {type:"Feature",properties:{ADM0_A3:"BHR",NAME_1:"Capital"},geometry:{type:"Polygon",coordinates:[[[50,25],[51,25],[51,26],[50,26],[50,25]]]}}
]};
var prepared=layer.prepare(data,{IRN:{},USA:{}});
assert.strictEqual(prepared.length,2);
assert.strictEqual(prepared[0]._dwName,"Tehran");
assert.strictEqual(layer.visible(prepared,{minLon:49,maxLon:53,minLat:33,maxLat:37}).length,1);
assert.strictEqual(layer.pick(prepared,51,35,"IRN")._dwName,"Tehran");
assert.strictEqual(layer.pick(prepared,53,29,"IRN")._dwName,"Fars");
assert.strictEqual(layer.pick(prepared,50.5,25.5,"IRN"),null);
assert.strictEqual(layer.pick(prepared,50.5,25.5,null),null);
console.log("Province layer tests passed: country matching, viewport filtering, polygon picking.");
