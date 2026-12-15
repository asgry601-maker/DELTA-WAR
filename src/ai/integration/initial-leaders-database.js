(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
// Static opening snapshot sourced from the UN Protocol public list dated 20 October 2026.
// Display policy: show Head of State as the country's leader and Head of Government separately when distinct.
var leaders = {
  BRN:{headOfState:"Hassanal Bolkiah",headOfStateTitle:"Sultan",headOfGovernment:"Hassanal Bolkiah",headOfGovernmentTitle:"Prime Minister"},
  KHM:{headOfState:"Norodom Sihamoni",headOfStateTitle:"King",headOfGovernment:"Hun Manet",headOfGovernmentTitle:"Prime Minister"},
  IDN:{headOfState:"Prabowo Subianto",headOfStateTitle:"President",headOfGovernment:"Prabowo Subianto",headOfGovernmentTitle:"President"},
  LAO:{headOfState:"Thongloun Sisoulith",headOfStateTitle:"President",headOfGovernment:"Saleumxay Kommasith",headOfGovernmentTitle:"Prime Minister"},
  MYS:{headOfState:"Sultan Ibrahim",headOfStateTitle:"Yang di-Pertuan Agong",headOfGovernment:"Anwar Ibrahim",headOfGovernmentTitle:"Prime Minister"},
  MMR:{headOfState:"Min Aung Hlaing",headOfStateTitle:"President",headOfGovernment:"Min Aung Hlaing",headOfGovernmentTitle:"President"},
  PHL:{headOfState:"Ferdinand Marcos Jr.",headOfStateTitle:"President",headOfGovernment:"Ferdinand Marcos Jr.",headOfGovernmentTitle:"President"},
  SGP:{headOfState:"Tharman Shanmugaratnam",headOfStateTitle:"President",headOfGovernment:"Lawrence Wong",headOfGovernmentTitle:"Prime Minister"},
  THA:{headOfState:"Vajiralongkorn",headOfStateTitle:"King",headOfGovernment:"Anutin Charnvirakul",headOfGovernmentTitle:"Prime Minister"},
  VNM:{headOfState:"Tô Lâm",headOfStateTitle:"President",headOfGovernment:"Lê Minh Hưng",headOfGovernmentTitle:"Prime Minister"},
  ARG:{headOfState:"Javier Milei",headOfStateTitle:"President",headOfGovernment:"Javier Milei",headOfGovernmentTitle:"President"},
  AUS:{headOfState:"Charles III",headOfStateTitle:"King",headOfGovernment:"Anthony Albanese",headOfGovernmentTitle:"Prime Minister"},
  BRA:{headOfState:"Luiz Inácio Lula da Silva",headOfStateTitle:"President",headOfGovernment:"Luiz Inácio Lula da Silva",headOfGovernmentTitle:"President"},
  CAN:{headOfState:"Charles III",headOfStateTitle:"King",headOfGovernment:"Mark Carney",headOfGovernmentTitle:"Prime Minister"},
  CHN:{headOfState:"Xi Jinping",headOfStateTitle:"President",headOfGovernment:"Li Qiang",headOfGovernmentTitle:"Premier"},
  FRA:{headOfState:"Emmanuel Macron",headOfStateTitle:"President",headOfGovernment:"Sébastien Lecornu",headOfGovernmentTitle:"Prime Minister"},
  DEU:{headOfState:"Frank-Walter Steinmeier",headOfStateTitle:"Federal President",headOfGovernment:"Friedrich Merz",headOfGovernmentTitle:"Chancellor"},
  IND:{headOfState:"Droupadi Murmu",headOfStateTitle:"President",headOfGovernment:"Narendra Modi",headOfGovernmentTitle:"Prime Minister"},
  ITA:{headOfState:"Sergio Mattarella",headOfStateTitle:"President",headOfGovernment:"Giorgia Meloni",headOfGovernmentTitle:"Prime Minister"},
  JPN:{headOfState:"Naruhito",headOfStateTitle:"Emperor",headOfGovernment:"Sanae Takaichi",headOfGovernmentTitle:"Prime Minister"},
  MEX:{headOfState:"Claudia Sheinbaum",headOfStateTitle:"President",headOfGovernment:"Claudia Sheinbaum",headOfGovernmentTitle:"President"},
  RUS:{headOfState:"Vladimir Putin",headOfStateTitle:"President",headOfGovernment:"Mikhail Mishustin",headOfGovernmentTitle:"Prime Minister"},
  SAU:{headOfState:"Salman bin Abdulaziz Al Saud",headOfStateTitle:"King",headOfGovernment:"Mohammed bin Salman",headOfGovernmentTitle:"Crown Prince and Prime Minister"},
  ZAF:{headOfState:"Cyril Ramaphosa",headOfStateTitle:"President",headOfGovernment:"Cyril Ramaphosa",headOfGovernmentTitle:"President"},
  KOR:{headOfState:"Lee Jae Myung",headOfStateTitle:"President",headOfGovernment:"Han Seong-sook",headOfGovernmentTitle:"Prime Minister"},
  TUR:{headOfState:"Recep Tayyip Erdoğan",headOfStateTitle:"President",headOfGovernment:"Recep Tayyip Erdoğan",headOfGovernmentTitle:"President"},
  GBR:{headOfState:"Charles III",headOfStateTitle:"King",headOfGovernment:"Andy Burnham",headOfGovernmentTitle:"Prime Minister"},
  USA:{headOfState:"Donald J. Trump",headOfStateTitle:"President",headOfGovernment:"Donald J. Trump",headOfGovernmentTitle:"President"}
};
ns.InitialLeadersData = {
  snapshotDate:"2026-10-20",
  coverage:"28 sovereign countries from the ASEAN and G20 game subset",
  source:"United Nations Protocol and Liaison Services — Public List dated 20 October 2026",
  sourceUrl:"https://www.un.org/dgacm/sites/www.un.org.dgacm/files/Documents_Protocol/hspmfmlist.pdf",
  leaders:leaders
};
}(typeof window !== "undefined" ? window : this));
