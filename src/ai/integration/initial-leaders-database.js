(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
// Static opening snapshot, compiled from the source listed below.
var leaders = {
  BRN:{name:"Hassanal Bolkiah",role:"Sultan and Prime Minister"},
  KHM:{name:"Hun Manet",role:"Prime Minister"},
  IDN:{name:"Prabowo Subianto",role:"President"},
  LAO:{name:"Saleumxay Kommasith",role:"Prime Minister"},
  MYS:{name:"Anwar Ibrahim",role:"Prime Minister"},
  MMR:{name:"Min Aung Hlaing",role:"Head of State"},
  PHL:{name:"Bongbong Marcos",role:"President"},
  SGP:{name:"Lawrence Wong",role:"Prime Minister"},
  THA:{name:"Anutin Charnvirakul",role:"Prime Minister"},
  VNM:{name:"Lê Minh Hưng",role:"Prime Minister"},
  ARG:{name:"Javier Milei",role:"President"},
  AUS:{name:"Anthony Albanese",role:"Prime Minister"},
  BRA:{name:"Luiz Inácio Lula da Silva",role:"President"},
  CAN:{name:"Mark Carney",role:"Prime Minister"},
  CHN:{name:"Li Qiang",role:"Premier"},
  FRA:{name:"Sébastien Lecornu",role:"Prime Minister"},
  DEU:{name:"Friedrich Merz",role:"Chancellor"},
  IND:{name:"Narendra Modi",role:"Prime Minister"},
  ITA:{name:"Giorgia Meloni",role:"Prime Minister"},
  JPN:{name:"Sanae Takaichi",role:"Prime Minister"},
  MEX:{name:"Claudia Sheinbaum",role:"President"},
  RUS:{name:"Mikhail Mishustin",role:"Prime Minister"},
  SAU:{name:"Mohammed bin Salman",role:"Prime Minister"},
  ZAF:{name:"Cyril Ramaphosa",role:"President"},
  KOR:{name:"Lee Jae Myung",role:"President"},
  TUR:{name:"Recep Tayyip Erdoğan",role:"President"},
  GBR:{name:"Andy Burnham",role:"Prime Minister"},
  USA:{name:"Donald Trump",role:"President"}
};
ns.InitialLeadersData = {
  snapshotDate:"2026-12-15",
  coverage:"30 tracked ASEAN and G20 countries",
  source:"https://github.com/open-data-archive/world-leaders-current",
  sourceFile:"https://raw.githubusercontent.com/open-data-archive/world-leaders-current/main/data/current/all-leaders.json",
  leaders:leaders
};
}(typeof window !== "undefined" ? window : this));
