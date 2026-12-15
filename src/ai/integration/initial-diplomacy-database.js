(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
var VERSION = "initial-diplomacy-2026-12-13-v1";
var SOURCES = {
  nato: "https://www.nato.int/en/about-us/organization/nato-member-countries",
  eu: "https://eur-lex.europa.eu/EN/legal-content/glossary/member-states.html",
  asean: "https://asean.org/member-states",
  brics: "https://www.pib.gov.in/PressNoteDetails.aspx?ModuleId=3&NoteId=159946&id=159946&lang=1&reg=3",
  bricsSaudiStatus: "https://www.cbr.ru/eng/about_br/ip/momo/brics",
  sco: "https://eng.sectsco.org/20260306/2185609.html",
  gcc: "https://www.gcc-sg.org/en/AboutUs/MemberStates/Pages/default.aspx",
  csto: "https://en.odkb-csto.org/news/news_odkb/k-godovshchine-podpisaniya-ustava-odkb/",
  cstoArmenia: "https://en.odkb-csto.org/news/news_odkb/generalnyy-sekretar-odkb-dal-intervyu-tass/",
  euSanctions: "https://www.consilium.europa.eu/topics/sanctions/",
  ukraineWar: "https://understandingwar.org/research/russia-ukraine/russian-offensive-campaign-assessment-december-11-2026/",
  iranConflict: "https://www.everycrsreport.com/reports/R48887.html"
};
var organizations = [
  { id:"NATO", name:"North Atlantic Treaty Organization", category:"collective_defence", obligation:"Article 5 collective-defence alliance", members:[
    "ALB","BEL","BGR","CAN","HRV","CZE","DNK","EST","FIN","FRA","DEU","GRC","HUN","ISL","ITA","LVA","LTU","LUX","MNE","MKD","NLD","NOR","POL","PRT","ROU","SVK","SVN","ESP","SWE","TUR","GBR","USA"
  ], source:SOURCES.nato },
  { id:"EU", name:"European Union", category:"political_economic_union", obligation:"Political and economic union; Article 42(7) mutual-assistance clause is not the same as NATO membership", members:[
    "AUT","BEL","BGR","HRV","CYP","CZE","DNK","EST","FIN","FRA","DEU","GRC","HUN","IRL","ITA","LVA","LTU","LUX","MLT","NLD","POL","PRT","ROU","SVK","SVN","ESP","SWE"
  ], source:SOURCES.eu },
  { id:"ASEAN", name:"Association of Southeast Asian Nations", category:"regional_cooperation", obligation:"Regional political and economic cooperation; not a collective-defence alliance", members:[
    "BRN","KHM","IDN","LAO","MYS","MMR","PHL","SGP","THA","TLS","VNM"
  ], source:SOURCES.asean },
  { id:"BRICS", name:"BRICS", category:"political_economic_coordination", obligation:"Political and economic coordination forum; not a mutual-defence treaty", members:[
    "BRA","CHN","EGY","ETH","IND","IDN","IRN","RUS","ZAF","ARE"
  ], disputedMembers:[
    { iso3:"SAU", status:"membership_status_disputed", note:"Some official sources list Saudi Arabia among the 11 members, while the Bank of Russia describes it as an invited country. Do not treat this as an unambiguous full membership." }
  ], partners:[
    "BLR","BOL","CUB","KAZ","MYS","NGA","THA","UGA","UZB","VNM"
  ], source:SOURCES.brics, statusSources:[SOURCES.bricsSaudiStatus] },
  { id:"SCO", name:"Shanghai Cooperation Organisation", category:"regional_security_cooperation", obligation:"Regional security, political and economic cooperation; membership alone does not create a NATO-style mutual-defence guarantee", members:[
    "BLR","IND","IRN","KAZ","CHN","KGZ","PAK","RUS","TJK","UZB"
  ], observers:["AFG","MNG"], dialoguePartners:[
    "AZE","ARM","BHR","KHM","EGY","KWT","LAO","MDV","MMR","NPL","QAT","SAU","LKA","TUR","ARE"
  ], source:SOURCES.sco },
  { id:"GCC", name:"Cooperation Council for the Arab States of the Gulf", category:"regional_cooperation_with_defence_framework", obligation:"Regional political and economic cooperation with a joint-defence framework", members:[
    "BHR","KWT","OMN","QAT","SAU","ARE"
  ], source:SOURCES.gcc },
  { id:"CSTO", name:"Collective Security Treaty Organization", category:"collective_defence", obligation:"Collective-security treaty framework", members:[
    "BLR","KAZ","KGZ","RUS","TJK"
  ], participationSuspended:[
    { iso3:"ARM", status:"member_participation_suspended", note:"Armenia remains a CSTO member according to the organization's statements, but has suspended participation in its activities." }
  ], source:SOURCES.csto, statusSources:[SOURCES.cstoArmenia] }
];
var euSanctionTargets = [
  "AFG","BLR","BIH","BDI","CAF","COD","GTM","GIN","GNB","HTI","IRN","IRQ","LBN","LBY","MLI","MDA","MMR","NIC","NER","PRK","RUS","SOM","SSD","SDN","SYR","TUN","TUR","UKR","VEN","YEM","ZWE"
];
var conflicts = [
  { a:"RUS", b:"UKR", relation:-100, trust:0, tension:100, status:"hostile", conflictStatus:"active_war", confidence:"high", summary:"Ongoing interstate war; temporary holiday ceasefire proposals do not mean a peace agreement or an active general ceasefire on the snapshot date.", source:SOURCES.ukraineWar, sourceDate:"2026-12-11" },
  { a:"IRN", b:"ISR", relation:-100, trust:0, tension:100, status:"hostile", conflictStatus:"armed_conflict", confidence:"medium", summary:"The 2026 regional armed conflict includes direct hostilities involving Iran and Israel; the snapshot records hostilities, not a settled peace.", source:SOURCES.iranConflict, sourceDate:"2026-09-18" },
  { a:"IRN", b:"USA", relation:-100, trust:0, tension:100, status:"hostile", conflictStatus:"armed_conflict_or_intermittent_hostilities", confidence:"medium", summary:"The 2026 conflict and subsequent intermittent hostilities are recorded separately from a formal declaration of war.", source:SOURCES.iranConflict, sourceDate:"2026-09-18" }
];
var sanctions = [{ id:"EU_RESTRICTIVE_MEASURES", issuer:"EU", targets:euSanctionTargets, scope:"targeted_or_regime_specific", note:"The EU country regimes are not blanket embargoes against every person or all trade. Individual measures and legal restrictions vary by regime.", source:SOURCES.euSanctions }];
function membershipsFor(iso3) {
  var list=[];
  organizations.forEach(function(org) {
    if(org.members.indexOf(iso3)!==-1) list.push({ organizationId:org.id, status:"member", category:org.category, obligation:org.obligation, source:org.source });
    (org.disputedMembers||[]).forEach(function(item){if(item.iso3===iso3)list.push({organizationId:org.id,status:item.status,note:item.note,source:org.source});});
    (org.partners||[]).forEach(function(code){if(code===iso3)list.push({organizationId:org.id,status:"partner",category:org.category,source:org.source});});
    (org.observers||[]).forEach(function(code){if(code===iso3)list.push({organizationId:org.id,status:"observer",category:org.category,source:org.source});});
    (org.dialoguePartners||[]).forEach(function(code){if(code===iso3)list.push({organizationId:org.id,status:"dialogue_partner",category:org.category,source:org.source});});
    (org.participationSuspended||[]).forEach(function(item){if(item.iso3===iso3)list.push({organizationId:org.id,status:item.status,note:item.note,category:org.category,source:org.source});});
  });
  return list;
}
function build(manager) {
  if(!manager||!manager.countries||!manager.relationships)return {success:false,reason:"manager_unavailable"};
  var ids=manager.listCountryIds(),byIso={},updatedCountries=0,addedRelationships=0,updatedSanctions=0;
  ids.forEach(function(id){
    var country=manager.countries.countries[id],iso=country&&country.identity&&country.identity.iso3;
    if(iso)byIso[String(iso).toUpperCase()]=country;
  });
  ids.forEach(function(id){
    var country=manager.countries.countries[id],iso=country&&country.identity&&String(country.identity.iso3||"").toUpperCase();
    if(!country||!iso)return;
    country.diplomacy=country.diplomacy||{};
    if(country.diplomacy.initialDiplomacyVersion===VERSION)return;
    country.diplomacy.organizations=membershipsFor(iso);
    country.diplomacy.sanctionsRegimes=sanctions.filter(function(regime){return regime.targets.indexOf(iso)!==-1;}).map(function(regime){return {id:regime.id,issuer:regime.issuer,scope:regime.scope,note:regime.note,source:regime.source};});
    country.diplomacy.initialDiplomacyVersion=VERSION;
    country.diplomacy.snapshotDate="2026-12-13";
    updatedCountries+=1;
  });
  conflicts.forEach(function(item){
    var a=byIso[item.a],b=byIso[item.b];
    if(!a||!b)return;
    var key=[a.countryId,b.countryId].sort().join("::");
    if(manager.relationships.records[key])return;
    manager.relationships.set({
      countryA:a.countryId,countryB:b.countryId,relation:item.relation,trust:item.trust,tension:item.tension,
      status:item.status,conflictStatus:item.conflictStatus,source:item.source,sourceDate:item.sourceDate,
      confidence:item.confidence,isInitialBaseline:true,sharedTreaties:[],treaties:[],
      notes:item.summary,updatedAt:Date.parse("2026-12-13T00:00:00Z")
    });
    addedRelationships+=1;
  });
  if(updatedCountries||addedRelationships||updatedSanctions)manager.saveAI();
  return {success:true,version:VERSION,snapshotDate:"2026-12-13",countriesUpdated:updatedCountries,conflictsAdded:addedRelationships,organizations:organizations.length,sanctionsRegimes:sanctions.length};
}
ns.InitialDiplomacyData= {version:VERSION,snapshotDate:"2026-12-13",organizations:organizations,sanctions:sanctions,conflicts:conflicts,sources:SOURCES};
ns.InitialDiplomacyDatabase={build:build};
}(typeof window !== "undefined" ? window : this));
