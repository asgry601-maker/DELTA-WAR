(function () {
"use strict";
var canvas=document.getElementById("world-map");
var viewport=document.getElementById("map-viewport");
var ctx=canvas.getContext("2d");
var loading=document.getElementById("map-loading");
var selected=null,features=[],mapBox=null,zoom=1,panX=0,panY=0;
var dragging=false,dragStart=null,dragMoved=false,lastToastTimer=null;
var palette=["#153f4d","#214b65","#34546a","#365b58","#475a72","#5c4d6c","#5a5945","#315e69","#4e596d","#4e6251","#6a514b","#38516b"];
function byId(id){return document.getElementById(id);}
function prop(feature,key){return feature.properties&&feature.properties[key];}
function countryName(feature){return prop(feature,"ADMIN")||prop(feature,"NAME")||prop(feature,"SOVEREIGNT")||"Unknown country";}
function stableColor(name){var n=0;for(var i=0;i<name.length;i++)n=(n*31+name.charCodeAt(i))|0;return palette[Math.abs(n)%palette.length];}
function flagForFeature(feature){
 var name=countryName(feature).toLowerCase(),p=feature.properties||{};
 if(name.indexOf("somaliland")!==-1)return '<span class="custom-flag somaliland"><i></i><i></i><i></i></span>';
 if(name.indexOf("northern cyprus")!==-1||name.indexOf("north cyprus")!==-1)return '<span class="custom-flag north-cyprus"><i>☾ ★</i></span>';
 var code=String(p.ISO_A2_EH||p.ISO_A2||"").toUpperCase();
 var map={"FRA":"FR","NOR":"NO","SOM":"SO","CYN":"CY","CYP":"CY","-99":""};
 if(map[p.ADM0_A3])code=map[p.ADM0_A3];
 if(!/^[A-Z]{2}$/.test(code))return '<span class="flag-fallback">FLAG</span>';
 return String.fromCodePoint(127397+code.charCodeAt(0),127397+code.charCodeAt(1));
}
function formatNumber(value){var n=Number(value);if(!isFinite(n)||n<=0)return "—";if(n>=1000000000)return (n/1000000000).toFixed(2)+"B";if(n>=1000000)return (n/1000000).toFixed(1)+"M";return Math.round(n).toLocaleString("en-US");}
function formatBillions(value){var n=Number(value);return isFinite(n)?"$"+n.toFixed(3)+"B":"—";}
function showToast(message){var t=byId("toast");t.textContent=message;t.classList.add("visible");if(lastToastTimer)clearTimeout(lastToastTimer);lastToastTimer=setTimeout(function(){t.classList.remove("visible");},1900);}
function resize(){var rect=viewport.getBoundingClientRect(),dpr=Math.min(window.devicePixelRatio||1,1.25);canvas.width=Math.max(1,Math.floor(rect.width*dpr));canvas.height=Math.max(1,Math.floor(rect.height*dpr));canvas.style.width=rect.width+"px";canvas.style.height=rect.height+"px";ctx.setTransform(dpr,0,0,dpr,0,0);draw();}
function getMapBox(){var w=viewport.clientWidth,h=viewport.clientHeight;var baseW=Math.min(w,h*2),baseH=baseW/2;return {x:(w-baseW)/2+panX,y:(h-baseH)/2+panY,w:baseW*zoom,h:baseH*zoom};}
function project(lon,lat,b){return [b.x+(lon+180)/360*b.w,b.y+(90-lat)/180*b.h];}
function pathRing(ring,b){if(!ring||!ring.length)return;var p=project(ring[0][0],ring[0][1],b);ctx.moveTo(p[0],p[1]);for(var i=1;i<ring.length;i++){p=project(ring[i][0],ring[i][1],b);ctx.lineTo(p[0],p[1]);}ctx.closePath();}
function featurePolygons(feature){var g=feature.geometry;if(!g)return [];if(g.type==="Polygon")return [g.coordinates];if(g.type==="MultiPolygon")return g.coordinates;return [];}
function drawFeature(feature,b,isSelected){var polys=featurePolygons(feature);ctx.beginPath();polys.forEach(function(rings){rings.forEach(function(ring){pathRing(ring,b);});});ctx.fillStyle=isSelected?"#0d6178":stableColor(countryName(feature));ctx.fill("evenodd");ctx.strokeStyle=isSelected?"#e1fbff":"rgba(91,218,242,.9)";ctx.lineWidth=isSelected?1.8:0.72;ctx.shadowColor=isSelected?"rgba(63,224,255,.95)":"rgba(0,171,221,.48)";ctx.shadowBlur=isSelected?10:2.8;ctx.stroke();ctx.shadowBlur=0;}
function ringAreaBounds(ring){var minX=180,maxX=-180,minY=90,maxY=-90,sx=0,sy=0;ring.forEach(function(p){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1]);sx+=p[0];sy+=p[1];});return {minX:minX,maxX:maxX,minY:minY,maxY:maxY,lon:sx/ring.length,lat:sy/ring.length,area:(maxX-minX)*(maxY-minY)};}
function drawLabels(b){
 ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";
 var labels=[];
 features.forEach(function(f){var polys=featurePolygons(f),best=null;polys.forEach(function(poly){if(!poly[0]||poly[0].length<4)return;var bb=ringAreaBounds(poly[0]);if(!best||bb.area>best.area)best=bb;});if(!best)return;
 var name=countryName(f).toUpperCase(),p=project(best.lon,best.lat,b);
 var size=zoom>2.5?8:zoom>1.5?7:6;
 labels.push({name:name,x:p[0],y:p[1],size:size,area:best.area});
 });
 labels.sort(function(a,b){return b.area-a.area;});var placed=[];
 labels.forEach(function(l){
  var size=l.size,w;ctx.font="600 "+size+"px Arial";w=ctx.measureText(l.name).width;
  var offsets=[0,7,-7,14,-14,21,-21],chosen=null;
  for(var i=0;i<offsets.length;i++){var x=l.x,y=l.y+offsets[i],box={x:x-w/2-2,y:y-size/2-2,w:w+4,h:size+4},clear=true;
   if(x<2||x+w/2>viewport.clientWidth-2||y<2||y>viewport.clientHeight-2)continue;
   for(var j=0;j<placed.length;j++){var q=placed[j];if(!(box.x+box.w<q.x||q.x+q.w<box.x||box.y+box.h<q.y||q.y+q.h<box.y)){clear=false;break;}}
   if(clear){chosen={x:x,y:y,box:box};break;}
  }
  if(!chosen){size=5;ctx.font="600 5px Arial";w=ctx.measureText(l.name).width;chosen={x:l.x,y:l.y,box:{x:l.x-w/2-1,y:l.y-3,w:w+2,h:6}};}
  placed.push(chosen.box);ctx.font="600 "+size+"px Arial";ctx.fillStyle="rgba(226,248,255,.92)";ctx.shadowColor="rgba(23,193,241,.48)";ctx.shadowBlur=2;ctx.fillText(l.name,chosen.x,chosen.y);
 });
 ctx.restore();
}
function drawOcean(b){var g=ctx.createLinearGradient(0,b.y,0,b.y+b.h);g.addColorStop(0,"#06345a");g.addColorStop(.5,"#052b4a");g.addColorStop(1,"#031a31");ctx.fillStyle=g;ctx.fillRect(0,0,viewport.clientWidth,viewport.clientHeight);ctx.save();ctx.beginPath();ctx.rect(b.x,b.y,b.w,b.h);ctx.clip();for(var i=0;i<55;i++){var x=b.x+(i*137%Math.max(1,b.w)),y=b.y+(i*79%Math.max(1,b.h));ctx.fillStyle="rgba(69,174,209,.025)";ctx.beginPath();ctx.ellipse(x,y,18+(i%7)*7,2+(i%3)*2,0,0,Math.PI*2);ctx.fill();}ctx.restore();}
function draw(){if(!ctx||!viewport.clientWidth)return;var w=viewport.clientWidth,h=viewport.clientHeight;ctx.clearRect(0,0,w,h);mapBox=getMapBox();drawOcean(mapBox);if(features.length){features.forEach(function(f){drawFeature(f,mapBox,f===selected);});drawLabels(mapBox);}else{ctx.fillStyle="#a9d8e9";ctx.font="14px Arial";ctx.textAlign="center";ctx.fillText("World geography is loading…",w/2,h/2);} }
function pointInRing(lon,lat,ring){var inside=false;for(var i=0,j=ring.length-1;i<ring.length;j=i++){var xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];var intersect=((yi>lat)!==(yj>lat))&&(lon<(xj-xi)*(lat-yi)/(yj-yi+0.0000001)+xi);if(intersect)inside=!inside;}return inside;}
function pointInFeature(lon,lat,feature){var polys=featurePolygons(feature);for(var p=0;p<polys.length;p++){var rings=polys[p];if(!rings.length||!pointInRing(lon,lat,rings[0]))continue;var inHole=false;for(var h=1;h<rings.length;h++){if(pointInRing(lon,lat,rings[h])){inHole=true;break;}}if(!inHole)return true;}return false;}
function pickCountry(clientX,clientY){var r=canvas.getBoundingClientRect(),x=clientX-r.left,y=clientY-r.top,b=mapBox;if(!b||x<b.x||x>b.x+b.w||y<b.y||y>b.y+b.h)return null;var lon=(x-b.x)/b.w*360-180,lat=90-(y-b.y)/b.h*180;for(var i=features.length-1;i>=0;i--){if(pointInFeature(lon,lat,features[i]))return features[i];}return null;}
function updateCountry(f){selected=f;if(!f)return;var name=countryName(f);byId("country-name").textContent=name.toUpperCase();byId("country-subtitle").textContent="Country overview";byId("country-population").textContent=formatNumber(prop(f,"POP_EST"));var area=Number(prop(f,"AREA_KM2"));byId("country-area").textContent=isFinite(area)&&area>0?formatNumber(area)+" km²":"—";byId("country-government").textContent=prop(f,"TYPE")||prop(f,"GOVT")||"Republic";byId("country-relations").textContent="Neutral";byId("country-flag").innerHTML=flagForFeature(f);byId("mini-highlight").style.left=(Math.max(5,Math.min(90,(Number(prop(f,"LABEL_X"))+180)/360*100||54)))+"%";draw();if(byId("country-tab-content"))showCountryTab(0);}
function setupInterface(){
  var card=document.querySelector(".country-card"),heading=document.querySelector(".country-heading");
  var tabs=document.createElement("div");tabs.className="country-tabs";tabs.id="country-tabs";
  ["GENERAL","ECONOMY","DIPLOMACY","MILITARY"].forEach(function(label,i){var b=document.createElement("button");b.type="button";b.textContent=label;b.className=i===0?"active":"";b.setAttribute("data-country-tab",String(i));b.addEventListener("click",function(){showCountryTab(i);});tabs.appendChild(b);});
  heading.parentNode.insertBefore(tabs,document.querySelector(".country-stats"));
  var content=document.createElement("div");content.id="country-tab-content";content.className="country-tab-content";
  document.querySelector(".country-stats").style.display="none";document.querySelector(".relations-row").style.display="none";document.querySelector(".mini-map").style.display="none";card.appendChild(content);showCountryTab(0);
  var module=document.createElement("aside");module.id="module-card";module.className="module-card";module.style.display="none";byId("map-viewport").appendChild(module);
}
function showCountryTab(index){
  document.querySelectorAll("[data-country-tab]").forEach(function(b){b.classList.toggle("active",Number(b.getAttribute("data-country-tab"))===index);});
  var f=selected,p=f&&f.properties||{},box=byId("country-tab-content");if(!box)return;var rows=[];
  function row(k,v){rows.push('<div class="info-row"><span>'+k+'</span><strong>'+((v===undefined||v===null||v==="")?"—":v)+'</strong></div>');}
  if(index===0){row("Capital",p.CAPITAL);row("Continent",p.CONTINENT);row("Population",formatNumber(p.POP_EST));row("Area",formatNumber(p.AREA_KM2)+" km²");row("Government",p.TYPE);row("Leader","Not initialized");}
  if(index===1){var iso=String(p.ADM0_A3||"").toUpperCase();if(!/^[A-Z]{3}$/.test(iso))iso=String(p.ISO_A3||p.SOV_A3||p.GU_A3||"").toUpperCase();var country=iso&&window.DeltaWarAI&&window.DeltaWarAI.manager?window.DeltaWarAI.manager.getCountry("country-"+iso.toLowerCase()):null;var fiscal=country&&country.economy?country.economy.fiscal:null;if(fiscal){row("GDP",formatBillions(fiscal.gdpUsdBillions));row("Annual government revenue",formatBillions(fiscal.annualRevenueUsdBillions));row("Annual government expenditure",formatBillions(fiscal.annualExpenditureUsdBillions));row("Annual balance",formatBillions(fiscal.annualBalanceUsdBillions));row("Revenue / GDP",Number(fiscal.revenuePercentOfGdp).toFixed(2)+"%");row("Expenditure / GDP",Number(fiscal.expenditurePercentOfGdp).toFixed(2)+"%");row("Reference year",fiscal.referenceYear+" · "+fiscal.observationType);row("Treasury cash",country.economy.treasuryCashBalance===null||country.economy.treasuryCashBalance===undefined?"Not started":formatBillions(country.economy.treasuryCashBalance));row("Simulated debt",country.economy.simulatedDebtBalance===undefined?"—":formatBillions(country.economy.simulatedDebtBalance));if(Number(country.economy.economyTurnCount)>0){row("Last 5h net",formatBillions(country.economy.lastTurnNet));row("Simulated turns",String(country.economy.economyTurnCount));}}else{row("GDP","Awaiting IMF data import");row("Annual government revenue","—");row("Annual government expenditure","—");row("Annual balance","—");row("Treasury cash","Not initialized");row("Source","IMF WEO import required");}}
  if(index===2){row("Relations with player","Neutral");row("Economic pacts","0");row("Military pacts","0");row("Allies","—");row("Wars","—");row("Active mediation","—");}
  if(index===3){row("Military upgrade","0 / 100");row("Technology","— / 100");row("Ground forces","0");row("Aircraft groups","0");row("Naval vessels","0");row("Military facilities","0");row("Air defense","0");}
  box.innerHTML=rows.join("");
}
function showModule(section){
  var card=byId("module-card"),country=document.querySelector(".country-card");if(section==="Map"){card.style.display="none";country.style.display="flex";return;}country.style.display="none";card.style.display="block";
  var data={Diplomacy:["DIPLOMACY","Treaties, relations, negotiations and mediation","The diplomacy interface is prepared. Game logic will be connected in a later milestone."],Economy:["ECONOMY","Budget, trade, industry, energy and finance","Import the IMF World Economic Outlook country dataset to initialize real GDP and annual government revenue and expenditure."],Military:["MILITARY","Forces, bases, production and upgrades","Military management interface is prepared; unit simulation is not yet implemented."],Intelligence:["INTELLIGENCE","World reports and country intelligence","Reports will be generated from actual game events in a later milestone."],Settings:["SETTINGS","Game preferences, audio and display","Settings controls will be connected in a later milestone."]}[section];
  card.innerHTML='<div class="eyebrow">DELTA WAR / '+section.toUpperCase()+'</div><h2>'+data[0]+'</h2><p class="module-subtitle">'+data[1]+'</p><div class="module-placeholder">'+data[2]+'</div>'+(section==="Economy"?'<div class="module-import"><p>Source: <a href="https://data.imf.org/datasets/WEO" target="_blank" rel="noopener noreferrer">Official IMF WEO database</a></p><label for="imf-reference-year">Reference year</label><input id="imf-reference-year" type="number" min="1980" max="2031" value="2025"><button type="button" id="imf-import-button">Import IMF WEO data file</button><input id="imf-import-file" type="file" accept=".csv,.txt,.tsv" style="display:none"><p id="imf-import-status">Use the IMF bulk download (tab-delimited file). Estimates are labelled separately. Treasury cash is not inferred.</p><p>Each +5h turn applies a proportional share of annual revenue and expenditure. Opening cash and debt start from a zero scenario baseline; they are not historical IMF balance-sheet figures.</p></div>':'');if(section==="Economy"){var importButton=byId("imf-import-button"),fileInput=byId("imf-import-file");importButton.addEventListener("click",function(){fileInput.click();});fileInput.addEventListener("change",function(){var file=fileInput.files&&fileInput.files[0];if(!file)return;var reader=new FileReader();reader.onload=function(){var referenceYear=Number(byId("imf-reference-year").value)||2025;var result=window.DeltaWarAI.manager.importIMFFiscalData(String(reader.result||""),referenceYear);var status=byId("imf-import-status");status.textContent=result.success?"Imported "+result.updated+" countries for "+result.referenceYear+" · Historical: "+result.historicalObservations+" · Estimated/projected: "+result.estimatedOrProjected+" · Skipped: "+result.skipped.length:("Import failed: "+(result.reason||"No country records updated"));showToast(result.success?"IMF fiscal data imported":"IMF import failed");if(selected)showCountryTab(1);};reader.onerror=function(){byId("imf-import-status").textContent="Could not read the selected file.";};reader.readAsText(file);});}
}
function loadMap(){var urls=["https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson","https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson"];function tryUrl(i){if(i>=urls.length){loading.textContent="WORLD MAP DATA COULD NOT BE LOADED · CHECK INTERNET";return;}fetch(urls[i]).then(function(r){if(!r.ok)throw new Error("HTTP "+r.status);return r.json();}).then(function(data){features=(data.features||[]).filter(function(f){return f.geometry&&f.geometry.coordinates;});if(window.DeltaWarAI&&window.DeltaWarAI.manager&&window.DeltaWarAI.MapCountrySync){var syncResult=window.DeltaWarAI.manager.syncMapCountries(window.DeltaWarAI.MapCountrySync.fromFeatures(features));if(syncResult.errors&&syncResult.errors.length)window.DeltaWarAI.manager.log("warning","map_country_sync_partial","Some map countries could not be synchronized.",{module:"world"});}loading.style.display="none";var iran=features.find(function(f){return countryName(f)==="Iran"||prop(f,"ISO_A3")==="IRN";});if(iran)updateCountry(iran);else draw();draw();}).catch(function(){tryUrl(i+1);});}tryUrl(0);}
function changeZoom(factor){var old=zoom;zoom=Math.max(1,Math.min(5,zoom*factor));var cx=viewport.clientWidth/2,cy=viewport.clientHeight/2;panX=(panX-cx)*zoom/old+cx;panY=(panY-cy)*zoom/old+cy;draw();}
canvas.addEventListener("pointerdown",function(e){if(e.button!==0)return;dragging=true;dragMoved=false;dragStart={x:e.clientX,y:e.clientY,panX:panX,panY:panY};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener("pointermove",function(e){if(!dragging||!dragStart)return;var dx=e.clientX-dragStart.x,dy=e.clientY-dragStart.y;if(Math.abs(dx)+Math.abs(dy)>4)dragMoved=true;if(dragMoved){panX=dragStart.panX+dx;panY=dragStart.panY+dy;draw();}});
canvas.addEventListener("pointerup",function(e){if(!dragging)return;dragging=false;canvas.classList.remove("dragging");if(!dragMoved){var f=pickCountry(e.clientX,e.clientY);if(f)updateCountry(f);else showToast("Select a country on the map");}dragStart=null;});
canvas.addEventListener("pointercancel",function(){dragging=false;dragStart=null;});
canvas.addEventListener("wheel",function(e){e.preventDefault();changeZoom(e.deltaY<0?1.12:1/1.12);},{passive:false});
byId("zoom-in").addEventListener("click",function(){changeZoom(1.2);});
byId("zoom-out").addEventListener("click",function(){changeZoom(1/1.2);});
byId("map-reset").addEventListener("click",function(){zoom=1;panX=0;panY=0;draw();});
document.querySelectorAll(".nav-item").forEach(function(button){button.addEventListener("click",function(){document.querySelectorAll(".nav-item").forEach(function(b){b.classList.remove("active");});button.classList.add("active");var section=button.getAttribute("data-section");showModule(section);});});
byId("next-turn").addEventListener("click",function(){var d=byId("game-date"),t=byId("game-time"),parts=d.textContent.split("-"),date=new Date(Date.UTC(+parts[0],+parts[1]-1,+parts[2]));var hm=t.textContent.split(":"),mins=(+hm[0])*60+(+hm[1])+300;date.setUTCDate(date.getUTCDate()+Math.floor(mins/1440));mins%=1440;d.textContent=date.toISOString().slice(0,10);t.textContent=String(Math.floor(mins/60)).padStart(2,"0")+":"+String(mins%60).padStart(2,"0");var simulation=window.DeltaWarAI&&window.DeltaWarAI.manager?window.DeltaWarAI.manager.advanceEconomy(5,d.textContent+"T"+t.textContent+":00Z"):null;if(simulation&&simulation.success){showToast("Time +5h · Economy updated for "+simulation.processed+" countries");}else if(simulation){showToast("Time +5h · Economy update skipped for "+simulation.skipped+" countries");}else{showToast("Game time advanced by 5 hours");}});
document.querySelectorAll(".icon-button").forEach(function(b){b.addEventListener("click",function(){showToast(b.getAttribute("aria-label")+" will be configured in a later phase.");});});
window.addEventListener("resize",resize);
setupInterface();resize();loadMap();
window.DeltaWar={getSelectedCountry:function(){return selected?{name:countryName(selected),properties:selected.properties}:null;},selectCountryByName:function(name){var f=features.find(function(x){return countryName(x).toLowerCase()===String(name).toLowerCase();});if(f){updateCountry(f);showModule("Map");var polys=featurePolygons(f);if(polys.length&&polys[0][0]&&polys[0][0][0]){var c=ringAreaBounds(polys[0][0]);zoom=Math.max(zoom,1.7);panX=viewport.clientWidth/2-(c.lon+180)/360*mapBox.w*zoom;panY=viewport.clientHeight/2-(90-c.lat)/180*mapBox.h*zoom;draw();}}return !!f;}};
})();