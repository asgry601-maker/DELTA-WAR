(function (root) {
"use strict";
var ns = root.DeltaWarAI = root.DeltaWarAI || {};
// Static offline leader snapshot. Existing records retain their original source dates;
// Middle East additions were checked against sources available on 15 December 2026.
// The interface displays only the principal national leader, not the head of government.
var leaders = {
  SAH:{headOfState:"Brahim Ghali",headOfStateTitle:"President of the Sahrawi Arab Democratic Republic",headOfGovernment:"Bucharaya Hamudi Bayun",headOfGovernmentTitle:"Prime Minister"},
  COD:{headOfState:"Félix-Antoine Tshisekedi Tshilombo",headOfStateTitle:"President",headOfGovernment:"Judith Suminwa Tuluka",headOfGovernmentTitle:"Prime Minister"},
  SOM:{headOfState:"Hassan Sheikh Mohamud",headOfStateTitle:"President",headOfGovernment:"Hamza Abdi Barre",headOfGovernmentTitle:"Prime Minister"},
  KEN:{headOfState:"William Samoei Ruto",headOfStateTitle:"President",headOfGovernment:"William Samoei Ruto",headOfGovernmentTitle:"President"},
  TCD:{headOfState:"Mahamat Idriss Déby Itno",headOfStateTitle:"President",headOfGovernment:"Allah-Maye Halina",headOfGovernmentTitle:"Prime Minister"},
  LSO:{headOfState:"Letsie III",headOfStateTitle:"King",headOfGovernment:"Sam Matekane",headOfGovernmentTitle:"Prime Minister"},
  ZWE:{headOfState:"Emmerson Dambudzo Mnangagwa",headOfStateTitle:"President",headOfGovernment:"Emmerson Dambudzo Mnangagwa",headOfGovernmentTitle:"President"},
  MLI:{headOfState:"Assimi Goïta",headOfStateTitle:"President of the Transition",headOfGovernment:"Abdoulaye Maïga",headOfGovernmentTitle:"Prime Minister"},
  MRT:{headOfState:"Mohamed Ould Cheikh El Ghazouani",headOfStateTitle:"President",headOfGovernment:"Mokhtar Ould Djay",headOfGovernmentTitle:"Prime Minister"},
  BEN:{headOfState:"Romuald Wadagni",headOfStateTitle:"President",headOfGovernment:"Romuald Wadagni",headOfGovernmentTitle:"President"},
  NER:{headOfState:"Abdourahamane Tiani",headOfStateTitle:"President of the National Council for the Safeguard of the Homeland",headOfGovernment:"Ali Mahamane Lamine Zeine",headOfGovernmentTitle:"Prime Minister"},
  TGO:{headOfState:"Jean-Lucien Savi de Tové",headOfStateTitle:"President",headOfGovernment:"Faure Essozimna Gnassingbé",headOfGovernmentTitle:"President of the Council of Ministers"},
  CIV:{headOfState:"Alassane Ouattara",headOfStateTitle:"President",headOfGovernment:"Robert Beugré Mambé",headOfGovernmentTitle:"Prime Minister"},
  GIN:{headOfState:"Mamadi Doumbouya",headOfStateTitle:"President",headOfGovernment:"Bah Oury",headOfGovernmentTitle:"Prime Minister"},
  LBR:{headOfState:"Joseph Nyuma Boakai",headOfStateTitle:"President",headOfGovernment:"Joseph Nyuma Boakai",headOfGovernmentTitle:"President"},
  SLE:{headOfState:"Julius Maada Bio",headOfStateTitle:"President",headOfGovernment:"David Moinina Sengeh",headOfGovernmentTitle:"Chief Minister"},
  BFA:{headOfState:"Ibrahim Traoré",headOfStateTitle:"President of the Transition",headOfGovernment:"Rimtalba Jean Emmanuel Ouédraogo",headOfGovernmentTitle:"Prime Minister"},
  CAF:{headOfState:"Faustin-Archange Touadéra",headOfStateTitle:"President",headOfGovernment:"Félix Moloua",headOfGovernmentTitle:"Prime Minister"},
  GNQ:{headOfState:"Teodoro Obiang Nguema Mbasogo",headOfStateTitle:"President",headOfGovernment:"Manuel Osa Nsue Nsua",headOfGovernmentTitle:"Prime Minister"},
  ZMB:{headOfState:"Hakainde Hichilema",headOfStateTitle:"President",headOfGovernment:"Hakainde Hichilema",headOfGovernmentTitle:"President"},
  MOZ:{headOfState:"Daniel Francisco Chapo",headOfStateTitle:"President",headOfGovernment:"Maria Benvinda Delfina Levi",headOfGovernmentTitle:"Prime Minister"},
  SWZ:{headOfState:"Mswati III",headOfStateTitle:"King",headOfGovernment:"Russell Mmiso Dlamini",headOfGovernmentTitle:"Prime Minister"},
  AGO:{headOfState:"João Manuel Gonçalves Lourenço",headOfStateTitle:"President",headOfGovernment:"João Manuel Gonçalves Lourenço",headOfGovernmentTitle:"President"},
  BDI:{headOfState:"Évariste Ndayishimiye",headOfStateTitle:"President",headOfGovernment:"Nestor Ntahontuye",headOfGovernmentTitle:"Prime Minister"},
  GMB:{headOfState:"Adama Barrow",headOfStateTitle:"President",headOfGovernment:"Adama Barrow",headOfGovernmentTitle:"President"},
  DZA:{headOfState:"Abdelmadjid Tebboune",headOfStateTitle:"President",headOfGovernment:"Sifi Ghrieb",headOfGovernmentTitle:"Prime Minister"},
  ERI:{headOfState:"Isaias Afwerki",headOfStateTitle:"President",headOfGovernment:"Isaias Afwerki",headOfGovernmentTitle:"President"},
  LBY:{headOfState:"Mohamed al-Menfi",headOfStateTitle:"Chairman of the Presidential Council",headOfGovernment:"Abdul Hamid Dbeibeh",headOfGovernmentTitle:"Prime Minister of the Government of National Unity"},
  ETH:{headOfState:"Taye Atske Selassie",headOfStateTitle:"President",headOfGovernment:"Abiy Ahmed",headOfGovernmentTitle:"Prime Minister"},
  DJI:{headOfState:"Ismail Omar Guelleh",headOfStateTitle:"President",headOfGovernment:"Abdoulkader Kamil Mohamed",headOfGovernmentTitle:"Prime Minister"},
  RWA:{headOfState:"Paul Kagame",headOfStateTitle:"President",headOfGovernment:"Justin Nsengiyumva",headOfGovernmentTitle:"Prime Minister"},
  SDS:{headOfState:"Salva Kiir Mayardit",headOfStateTitle:"President",headOfGovernment:"Salva Kiir Mayardit",headOfGovernmentTitle:"President"},
  SOL:{headOfState:"Abdirahman Mohamed Abdullahi",headOfStateTitle:"President of Somaliland",headOfGovernment:"Abdirahman Mohamed Abdullahi",headOfGovernmentTitle:"President of Somaliland"},

  BRN:{headOfState:"Hassanal Bolkiah",headOfStateTitle:"Sultan",headOfGovernment:"Hassanal Bolkiah",headOfGovernmentTitle:"Prime Minister"},
  KHM:{headOfState:"Norodom Sihamoni",headOfStateTitle:"King",headOfGovernment:"Hun Manet",headOfGovernmentTitle:"Prime Minister"},
  KOS:{headOfState:"Justina Shiroka Pula",headOfStateTitle:"President",headOfGovernment:"Albin Kurti",headOfGovernmentTitle:"Prime Minister"},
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
  USA:{headOfState:"Donald J. Trump",headOfStateTitle:"President",headOfGovernment:"Donald J. Trump",headOfGovernmentTitle:"President"},
  BIH:{headOfState:"Denis Bećirović",headOfStateTitle:"Chairman of the Presidency",headOfGovernment:"Borjana Krišto",headOfGovernmentTitle:"Chairwoman of the Council of Ministers"},
  BWA:{headOfState:"Duma Boko",headOfStateTitle:"President",headOfGovernment:"Duma Boko",headOfGovernmentTitle:"President"},
  CMR:{headOfState:"Paul Biya",headOfStateTitle:"President",headOfGovernment:"Joseph Dion Ngute",headOfGovernmentTitle:"Prime Minister"},
  COG:{headOfState:"Denis Sassou Nguesso",headOfStateTitle:"President",headOfGovernment:"Anatole Collinet Makosso",headOfGovernmentTitle:"Prime Minister"},
  COM:{headOfState:"Azali Assoumani",headOfStateTitle:"President",headOfGovernment:"Azali Assoumani",headOfGovernmentTitle:"President"},
  CZE:{headOfState:"Petr Pavel",headOfStateTitle:"President",headOfGovernment:"Andrej Babiš",headOfGovernmentTitle:"Prime Minister"},
  GAB:{headOfState:"Brice Clotaire Oligui Nguema",headOfStateTitle:"President",headOfGovernment:"Hermann Immongault",headOfGovernmentTitle:"Vice President of the Government"},
  GNB:{headOfState:"Horta Inta-a",headOfStateTitle:"Transitional President",headOfGovernment:"Ilídio Vieira Té",headOfGovernmentTitle:"Prime Minister"},
  GUY:{headOfState:"Mohamed Irfaan Ali",headOfStateTitle:"President",headOfGovernment:"Mark Phillips",headOfGovernmentTitle:"Prime Minister"},
  JOR:{headOfState:"Abdullah II ibn Al Hussein",headOfStateTitle:"King",headOfGovernment:"Jafar Hassan",headOfGovernmentTitle:"Prime Minister"},
  KNA:{headOfState:"Charles III",headOfStateTitle:"King",headOfGovernment:"Terrance Drew",headOfGovernmentTitle:"Prime Minister"},
  LTU:{headOfState:"Gitanas Nausėda",headOfStateTitle:"President",headOfGovernment:"Inga Ruginienė",headOfGovernmentTitle:"Prime Minister"},
  MDG:{headOfState:"Michaël Randrianirina",headOfStateTitle:"Transitional President",headOfGovernment:"Mamitiana Rajaonarison",headOfGovernmentTitle:"Prime Minister"},
  MCO:{headOfState:"Albert II",headOfStateTitle:"Sovereign Prince",headOfGovernment:"Christophe Mirmand",headOfGovernmentTitle:"Minister of State"},
  MNE:{headOfState:"Jakov Milatović",headOfStateTitle:"President",headOfGovernment:"Milojko Spajić",headOfGovernmentTitle:"Prime Minister"},
  MAR:{headOfState:"Mohammed VI",headOfStateTitle:"King",headOfGovernment:"Fatima Ezzahra El Mansouri",headOfGovernmentTitle:"Head of Government"},
  NAM:{headOfState:"Netumbo Nandi-Ndaitwah",headOfStateTitle:"President",headOfGovernment:"Elijah Ngurare",headOfGovernmentTitle:"Prime Minister"},
  NPL:{headOfState:"Ram Chandra Paudel",headOfStateTitle:"President",headOfGovernment:"Balendra Shah",headOfGovernmentTitle:"Prime Minister"},
  NLD:{headOfState:"Willem-Alexander",headOfStateTitle:"King",headOfGovernment:"Rob Jetten",headOfGovernmentTitle:"Prime Minister"},
  PAN:{headOfState:"José Raúl Mulino Quintero",headOfStateTitle:"President",headOfGovernment:"José Raúl Mulino Quintero",headOfGovernmentTitle:"President"},
  PNG:{headOfState:"Charles III",headOfStateTitle:"King",headOfGovernment:"James Marape",headOfGovernmentTitle:"Prime Minister"},
  PRK:{headOfState:"Kim Jong Un",headOfStateTitle:"President of the State Affairs Commission",headOfGovernment:"Pak Thae Song",headOfGovernmentTitle:"Premier"},
  SDN:{headOfState:"Abdel-Fattah Al-Burhan",headOfStateTitle:"Chairman of the Transitional Sovereignty Council",headOfGovernment:"Kamil El-Tayeb Idris",headOfGovernmentTitle:"Transitional Prime Minister"},
  SRB:{headOfState:"Aleksandar Vučić",headOfStateTitle:"President",headOfGovernment:"Đuro Macut",headOfGovernmentTitle:"Prime Minister"},
  SUR:{headOfState:"Jennifer Geerlings-Simons",headOfStateTitle:"President",headOfGovernment:"Jennifer Geerlings-Simons",headOfGovernmentTitle:"President"},
  TTO:{headOfState:"Christine Kangaloo",headOfStateTitle:"President",headOfGovernment:"Kamla Persad-Bissessar",headOfGovernmentTitle:"Prime Minister"},
  TUN:{headOfState:"Kaïs Saïed",headOfStateTitle:"President",headOfGovernment:"Sarra Zaafrani Zenzri",headOfGovernmentTitle:"Head of Government"},
  TUV:{headOfState:"Charles III",headOfStateTitle:"King",headOfGovernment:"Feleti Penitala Teo",headOfGovernmentTitle:"Prime Minister"},
  UGA:{headOfState:"Yoweri Kaguta Museveni",headOfStateTitle:"President",headOfGovernment:"Robinah Nabbanja",headOfGovernmentTitle:"Prime Minister"},
  VUT:{headOfState:"Nikenike Vurobaravu",headOfStateTitle:"President",headOfGovernment:"Jotham Napat",headOfGovernmentTitle:"Prime Minister"},
  FJI:{headOfState:"Ratu Naiqama Lalabalavu",headOfStateTitle:"President",headOfGovernment:"Sitiveni Rabuka",headOfGovernmentTitle:"Prime Minister"},
  NZL:{headOfState:"Charles III",headOfStateTitle:"King of New Zealand",headOfGovernment:"Christopher Luxon",headOfGovernmentTitle:"Prime Minister (caretaker government)"},
  SLB:{headOfState:"Charles III",headOfStateTitle:"King of Solomon Islands",headOfGovernment:"Matthew Cooper Wale",headOfGovernmentTitle:"Prime Minister"},
  NCL:{headOfState:"Emmanuel Macron",headOfStateTitle:"President of the French Republic (sovereign state)",headOfGovernment:"Milakulo Tukumuli",headOfGovernmentTitle:"President of the Government of New Caledonia"},
  VEN:{headOfState:"Delcy Eloína Rodríguez Gómez",headOfStateTitle:"Acting President",headOfGovernment:"Delcy Eloína Rodríguez Gómez",headOfGovernmentTitle:"Acting President"},
  FSM:{headOfState:"Wesley W. Simina",headOfStateTitle:"President",headOfGovernment:"Wesley W. Simina",headOfGovernmentTitle:"President"},
  MWI:{headOfState:"Arthur Peter Mutharika",headOfStateTitle:"President",headOfGovernment:"Arthur Peter Mutharika",headOfGovernmentTitle:"President"},
  IRN:{headOfState:"Mojtaba Khamenei",headOfStateTitle:"Supreme Leader",headOfGovernment:"Masoud Pezeshkian",headOfGovernmentTitle:"President"},
  IRQ:{headOfState:"Nizar Amedi",headOfStateTitle:"President",headOfGovernment:"Ali al-Zaidi",headOfGovernmentTitle:"Prime Minister"},
  ARE:{headOfState:"Mohamed bin Zayed Al Nahyan",headOfStateTitle:"President",headOfGovernment:"Mohammed bin Rashid Al Maktoum",headOfGovernmentTitle:"Prime Minister"},
  QAT:{headOfState:"Tamim bin Hamad Al Thani",headOfStateTitle:"Amir",headOfGovernment:"Mohammed bin Abdulrahman Al Thani",headOfGovernmentTitle:"Prime Minister"},
  KWT:{headOfState:"Mishal Al-Ahmad Al-Jaber Al-Sabah",headOfStateTitle:"Amir",headOfGovernment:"Ahmad Abdullah Al-Ahmad Al-Sabah",headOfGovernmentTitle:"Prime Minister"},
  BHR:{headOfState:"Hamad bin Isa Al Khalifa",headOfStateTitle:"King",headOfGovernment:"Salman bin Hamad Al Khalifa",headOfGovernmentTitle:"Prime Minister"},
  OMN:{headOfState:"Haitham bin Tarik",headOfStateTitle:"Sultan",headOfGovernment:"Haitham bin Tarik",headOfGovernmentTitle:"Sultan (chairs the Council of Ministers)"},
  YEM:{headOfState:"Rashad al-Alimi",headOfStateTitle:"Chairman of the Presidential Leadership Council",headOfGovernment:"Shaya Mohsen al-Zindani",headOfGovernmentTitle:"Prime Minister"},
  LBN:{headOfState:"Joseph Aoun",headOfStateTitle:"President",headOfGovernment:"Nawaf Salam",headOfGovernmentTitle:"Prime Minister"},
  SYR:{headOfState:"Ahmed al-Sharaa",headOfStateTitle:"President",headOfGovernment:"Ahmed al-Sharaa",headOfGovernmentTitle:"President (head of government; no separate Prime Minister)"},
  ISR:{headOfState:"Isaac Herzog",headOfStateTitle:"President",headOfGovernment:"Gadi Eisenkot",headOfGovernmentTitle:"Prime Minister"},
  PSX:{headOfState:"Mahmoud Abbas",headOfStateTitle:"President",headOfGovernment:"Mohammad Mustafa",headOfGovernmentTitle:"Prime Minister"},
  EGY:{headOfState:"Abdel Fattah El-Sisi",headOfStateTitle:"President",headOfGovernment:"Mostafa Madbouly",headOfGovernmentTitle:"Prime Minister"},
  ARM:{headOfState:"Vahagn Khachaturyan",headOfStateTitle:"President",headOfGovernment:"Nikol Pashinyan",headOfGovernmentTitle:"Prime Minister"},
  AZE:{headOfState:"Ilham Aliyev",headOfStateTitle:"President",headOfGovernment:"Ali Asadov",headOfGovernmentTitle:"Prime Minister"},
  GEO:{headOfState:"Mikheil Kavelashvili",headOfStateTitle:"President",headOfGovernment:"Irakli Kobakhidze",headOfGovernmentTitle:"Prime Minister"},
  ALB:{headOfState:"Bajram Begaj",headOfStateTitle:"President",headOfGovernment:"Edi Rama",headOfGovernmentTitle:"Prime Minister"},
  BGR:{headOfState:"Iliana Iotova",headOfStateTitle:"President",headOfGovernment:"Rumen Radev",headOfGovernmentTitle:"Prime Minister"},
  HRV:{headOfState:"Zoran Milanović",headOfStateTitle:"President",headOfGovernment:"Andrej Plenković",headOfGovernmentTitle:"Prime Minister"},
  MKD:{headOfState:"Gordana Siljanovska-Davkova",headOfStateTitle:"President",headOfGovernment:"Hristijan Mickoski",headOfGovernmentTitle:"Prime Minister"},
  BLR:{headOfState:"Aleksandr Lukashenko",headOfStateTitle:"President",headOfGovernment:"Aleksandr Turchin",headOfGovernmentTitle:"Prime Minister"},
  MDA:{headOfState:"Maia Sandu",headOfStateTitle:"President",headOfGovernment:"Vasile Tofan",headOfGovernmentTitle:"Prime Minister"},
  POL:{headOfState:"Karol Nawrocki",headOfStateTitle:"President",headOfGovernment:"Donald Tusk",headOfGovernmentTitle:"Prime Minister"},
  ROU:{headOfState:"Nicușor Dan",headOfStateTitle:"President",headOfGovernment:"Ilie Bolojan",headOfGovernmentTitle:"Prime Minister"},
  UKR:{headOfState:"Volodymyr Zelenskyy",headOfStateTitle:"President",headOfGovernment:"Yulia Svyrydenko",headOfGovernmentTitle:"Prime Minister"},
  EST:{headOfState:"Ülle Madise",headOfStateTitle:"President",headOfGovernment:"Kristen Michal",headOfGovernmentTitle:"Prime Minister"},
  LVA:{headOfState:"Edgars Rinkēvičs",headOfStateTitle:"President",headOfGovernment:"Andris Kulbergs",headOfGovernmentTitle:"Prime Minister"},
  SVK:{headOfState:"Peter Pellegrini",headOfStateTitle:"President",headOfGovernment:"Robert Fico",headOfGovernmentTitle:"Prime Minister"},
  SVN:{headOfState:"Nataša Pirc Musar",headOfStateTitle:"President",headOfGovernment:"Janez Janša",headOfGovernmentTitle:"Prime Minister"},
  HUN:{headOfState:"András Baka",headOfStateTitle:"President",headOfGovernment:"Péter Magyar",headOfGovernmentTitle:"Prime Minister"},
  AND:{headOfState:"Joan Enric Vives Sicília and Emmanuel Macron",headOfStateTitle:"Co-Princes",headOfGovernment:"Xavier Espot Zamora",headOfGovernmentTitle:"Head of Government",leader:"Xavier Espot Zamora"},
  CHE:{headOfState:"Swiss Federal Council",headOfStateTitle:"Collective head of state",headOfGovernment:"Swiss Federal Council",headOfGovernmentTitle:"Federal executive",leader:"Guy Parmelin"},
  LIE:{headOfState:"Hans-Adam II",headOfStateTitle:"Prince",headOfGovernment:"Brigitte Haas",headOfGovernmentTitle:"Prime Minister",leader:"Brigitte Haas"},
  SMR:{headOfState:"Captains Regent",headOfStateTitle:"Joint heads of state",headOfGovernment:"Luca Beccari",headOfGovernmentTitle:"Secretary of State for Foreign and Political Affairs",leader:"Luca Beccari"},
  AUT:{headOfGovernment:"Christian Stocker",headOfGovernmentTitle:"Chancellor",leader:"Christian Stocker"},
  BEL:{headOfGovernment:"Bart De Wever",headOfGovernmentTitle:"Prime Minister",leader:"Bart De Wever"},
  CYP:{headOfState:"Nikos Christodoulides",headOfStateTitle:"President",headOfGovernment:"Nikos Christodoulides",headOfGovernmentTitle:"President",leader:"Nikos Christodoulides"},
  DNK:{headOfGovernment:"Mette Frederiksen",headOfGovernmentTitle:"Prime Minister",leader:"Mette Frederiksen"},
  FIN:{headOfGovernment:"Petteri Orpo",headOfGovernmentTitle:"Prime Minister",leader:"Petteri Orpo"},
  GRC:{headOfGovernment:"Kyriakos Mitsotakis",headOfGovernmentTitle:"Prime Minister",leader:"Kyriakos Mitsotakis"},
  IRL:{headOfGovernment:"Micheál Martin",headOfGovernmentTitle:"Taoiseach",leader:"Micheál Martin"},
  LUX:{headOfGovernment:"Luc Frieden",headOfGovernmentTitle:"Prime Minister",leader:"Luc Frieden"},
  MLT:{headOfGovernment:"Robert Abela",headOfGovernmentTitle:"Prime Minister",leader:"Robert Abela"},
  PRT:{headOfGovernment:"Luís Montenegro",headOfGovernmentTitle:"Prime Minister",leader:"Luís Montenegro"},
  ESP:{headOfGovernment:"Pedro Sánchez",headOfGovernmentTitle:"Acting President of the Government",leader:"Pedro Sánchez"},
  SWE:{headOfGovernment:"Ulf Kristersson",headOfGovernmentTitle:"Prime Minister",leader:"Ulf Kristersson"},
  NOR:{headOfGovernment:"Jonas Gahr Støre",headOfGovernmentTitle:"Prime Minister",leader:"Jonas Gahr Støre"},
  ISL:{headOfState:"Halla Tómasdóttir",headOfStateTitle:"President",headOfGovernment:"Kristrún Frostadóttir",headOfGovernmentTitle:"Prime Minister",leader:"Kristrún Frostadóttir"},
  AFG:{headOfState:"Hibatullah Akhundzada",headOfStateTitle:"Supreme Leader",leader:"Hibatullah Akhundzada"},
  BGD:{headOfState:"Mirza Fakhrul Islam Alamgir",headOfStateTitle:"President",headOfGovernment:"Tarique Rahman",headOfGovernmentTitle:"Prime Minister",leader:"Tarique Rahman"},
  BTN:{headOfGovernment:"Tshering Tobgay",headOfGovernmentTitle:"Prime Minister",leader:"Tshering Tobgay"},
  MDV:{headOfState:"Mohamed Muizzu",headOfStateTitle:"President",headOfGovernment:"Mohamed Muizzu",headOfGovernmentTitle:"President",leader:"Mohamed Muizzu"},
  MNG:{headOfState:"Sandag Byambatsogt",headOfStateTitle:"Acting President (Speaker exercising presidential powers)",headOfGovernment:"Uchral Nyam-Osor",headOfGovernmentTitle:"Prime Minister",leader:"Uchral Nyam-Osor"},
  PAK:{headOfGovernment:"Shehbaz Sharif",headOfGovernmentTitle:"Prime Minister",leader:"Shehbaz Sharif"},
  LKA:{headOfState:"Anura Kumara Dissanayake",headOfStateTitle:"President",headOfGovernment:"Harini Amarasuriya",headOfGovernmentTitle:"Prime Minister",leader:"Anura Kumara Dissanayake"},
  KAZ:{headOfState:"Kassym-Jomart Tokayev",headOfStateTitle:"President",headOfGovernment:"Olzhas Bektenov",headOfGovernmentTitle:"Prime Minister",leader:"Kassym-Jomart Tokayev"},
  KGZ:{headOfState:"Sadyr Japarov",headOfStateTitle:"President",headOfGovernment:"Adylbek Kasymaliev",headOfGovernmentTitle:"Chairman of the Cabinet of Ministers",leader:"Sadyr Japarov"},
  TJK:{headOfState:"Emomali Rahmon",headOfStateTitle:"President",headOfGovernment:"Qohir Rasulzoda",headOfGovernmentTitle:"Prime Minister",leader:"Emomali Rahmon"},
  TKM:{headOfState:"Serdar Berdimuhamedow",headOfStateTitle:"President",headOfGovernment:"Serdar Berdimuhamedow",headOfGovernmentTitle:"Chairman of the Cabinet of Ministers",leader:"Serdar Berdimuhamedow"},
  UZB:{headOfState:"Shavkat Mirziyoyev",headOfStateTitle:"President",headOfGovernment:"Abdulla Aripov",headOfGovernmentTitle:"Prime Minister",leader:"Shavkat Mirziyoyev"},
  TLS:{headOfState:"José Ramos-Horta",headOfStateTitle:"President",headOfGovernment:"Kay Rala Xanana Gusmão",headOfGovernmentTitle:"Prime Minister",leader:"José Ramos-Horta"},
  TWN:{headOfState:"Lai Ching-te",headOfStateTitle:"President",headOfGovernment:"Cho Jung-tai",headOfGovernmentTitle:"Premier",leader:"Lai Ching-te"},
  GHA:{headOfState:"John Dramani Mahama",headOfStateTitle:"President",headOfGovernment:"John Dramani Mahama",headOfGovernmentTitle:"President",leader:"John Dramani Mahama"},
  NGA:{headOfState:"Bola Ahmed Tinubu",headOfStateTitle:"President",headOfGovernment:"Bola Ahmed Tinubu",headOfGovernmentTitle:"President",leader:"Bola Ahmed Tinubu"},
  TZA:{headOfState:"Samia Suluhu Hassan",headOfStateTitle:"President",headOfGovernment:"Mwigulu Lameck Nchemba",headOfGovernmentTitle:"Prime Minister",leader:"Samia Suluhu Hassan"},
  SEN:{headOfState:"Bassirou Diomaye Faye",headOfStateTitle:"President",headOfGovernment:"Ahmadou Al Aminou Mohamed Lo",headOfGovernmentTitle:"Prime Minister",leader:"Bassirou Diomaye Faye"},
  GTM:{headOfState:"Bernardo Arévalo",headOfStateTitle:"President",headOfGovernment:"Bernardo Arévalo",headOfGovernmentTitle:"President",leader:"Bernardo Arévalo"},
  SLV:{headOfState:"Nayib Bukele",headOfStateTitle:"President",headOfGovernment:"Nayib Bukele",headOfGovernmentTitle:"President",leader:"Nayib Bukele"},
  BLZ:{headOfState:"Charles III",headOfStateTitle:"King",headOfGovernment:"John Briceño",headOfGovernmentTitle:"Prime Minister",leader:"John Briceño"},
  JAM:{headOfState:"Charles III",headOfStateTitle:"King",headOfGovernment:"Andrew Holness",headOfGovernmentTitle:"Prime Minister",leader:"Andrew Holness"},
  BHS:{headOfState:"Charles III",headOfStateTitle:"King",headOfGovernment:"Philip Davis",headOfGovernmentTitle:"Prime Minister",leader:"Philip Davis"},
  HTI:{headOfState:"No serving President",headOfStateTitle:"Presidential office vacant; executive responsibility held by the Council of Ministers",headOfGovernment:"Alix Didier Fils-Aimé",headOfGovernmentTitle:"Prime Minister"},
  DOM:{headOfState:"Luis Rodolfo Abinader Corona",headOfStateTitle:"President",headOfGovernment:"Luis Rodolfo Abinader Corona",headOfGovernmentTitle:"President"},
  GRL:{headOfState:"Frederik X",headOfStateTitle:"King of Denmark; head of state of the Kingdom of Denmark",headOfGovernment:"Jens-Frederik Nielsen",headOfGovernmentTitle:"Prime Minister of Greenland"},
  CRI:{headOfState:"Laura Fernández Delgado",headOfStateTitle:"President",headOfGovernment:"Laura Fernández Delgado",headOfGovernmentTitle:"President"},
  NIC:{headOfState:"Daniel Ortega Saavedra and Rosario Murillo",headOfStateTitle:"Co-Presidents",headOfGovernment:"Daniel Ortega Saavedra and Rosario Murillo",headOfGovernmentTitle:"Co-Presidents"},
  HND:{headOfState:"Nasry Juan Asfura Zablah",headOfStateTitle:"President",headOfGovernment:"Nasry Juan Asfura Zablah",headOfGovernmentTitle:"President"},
  PRI:{headOfState:"Donald J. Trump",headOfStateTitle:"President of the United States (sovereign state)",headOfGovernment:"Jenniffer González-Colón",headOfGovernmentTitle:"Governor of Puerto Rico"},
  CUB:{headOfState:"Miguel Mario Díaz-Canel Bermúdez",headOfStateTitle:"President of the Republic",headOfGovernment:"Manuel Marrero Cruz",headOfGovernmentTitle:"Prime Minister"},
  BOL:{headOfState:"Rodrigo Paz Pereira",headOfStateTitle:"President",headOfGovernment:"Rodrigo Paz Pereira",headOfGovernmentTitle:"President"},
  CHL:{headOfState:"José Antonio Kast Rist",headOfStateTitle:"President",headOfGovernment:"José Antonio Kast Rist",headOfGovernmentTitle:"President"},
  COL:{headOfState:"Abelardo De La Espriella",headOfStateTitle:"President",headOfGovernment:"Abelardo De La Espriella",headOfGovernmentTitle:"President"},
  ECU:{headOfState:"Daniel Noboa Azin",headOfStateTitle:"President",headOfGovernment:"Daniel Noboa Azin",headOfGovernmentTitle:"President"},
  FLK:{headOfState:"Colin Martin-Reynolds",headOfStateTitle:"Governor; representative of the British Crown",headOfGovernment:"Dr Andrea Clausen",headOfGovernmentTitle:"Chief Executive, Falkland Islands Government"},
  PER:{headOfState:"Keiko Fujimori",headOfStateTitle:"President",headOfGovernment:"Keiko Fujimori",headOfGovernmentTitle:"President"},
  PRY:{headOfState:"Pedro Alliana",headOfStateTitle:"President",headOfGovernment:"Pedro Alliana",headOfGovernmentTitle:"President"},
  URY:{headOfState:"Yamandú Orsi",headOfStateTitle:"President",headOfGovernment:"Yamandú Orsi",headOfGovernmentTitle:"President"},
  CYN:{headOfState:"Tufan Erhürman",headOfStateTitle:"President",leader:"Tufan Erhürman"}
};
Object.keys(leaders).forEach(function(code){leaders[code].leader=leaders[code].headOfState;});
// New Caledonia is a French dependency; display its locally elected government president.
leaders.NCL.leader="Milakulo Tukumuli";
// The Falkland Islands are a British Overseas Territory with a disputed sovereignty claim.
// Display the local Chief Executive while retaining the Governor in the head-of-state field.
leaders.FLK.leader="Dr Andrea Clausen";
// North American autonomous and dependent entities display their local executive leader.
leaders.GRL.leader="Jens-Frederik Nielsen";
leaders.PRI.leader="Jenniffer González-Colón";
// Haiti has no serving president in this snapshot; display the Prime Minister leading the Council of Ministers.
leaders.HTI.leader="Alix Didier Fils-Aimé";
// Israel: the prime minister is the principal executive political leader for the game display.
leaders.ISR.leader="Gadi Eisenkot";
// In parliamentary systems, display the principal executive political leader.
leaders.ARM.leader="Nikol Pashinyan";
leaders.GEO.leader="Irakli Kobakhidze";
// Display the principal political/executive leader in parliamentary systems.
leaders.ALB.leader="Edi Rama";
leaders.BGR.leader="Rumen Radev";
leaders.HRV.leader="Andrej Plenković";
leaders.MKD.leader="Hristijan Mickoski";
leaders.MDA.leader="Vasile Tofan";
leaders.POL.leader="Donald Tusk";
leaders.EST.leader="Kristen Michal";
leaders.LVA.leader="Andris Kulbergs";
leaders.SVK.leader="Robert Fico";
leaders.SVN.leader="Janez Janša";
leaders.HUN.leader="Péter Magyar";
leaders.MCO.leader="Christophe Mirmand";
leaders.ITA.leader="Giorgia Meloni";
leaders.LTU.leader="Inga Ruginienė";
// Kosovo: display the principal executive leader in its parliamentary system.
leaders.KOS.leader="Albin Kurti";
ns.InitialLeadersData = {
  snapshotDate:"2026-12-16",
  coverage:"133 countries and country entities across several regions; remaining map countries are explicitly unlisted until verified",
  source:"Mixed dated offline snapshot: UN Protocol public list (20 October 2026) plus regional cross-checks dated 15 December 2026",
  sourceUrl:"https://www.un.org/dgacm/sites/www.un.org.dgacm/files/Documents_Protocol/hspmfmlist.pdf",
  regionalSourceUrls:["https://readout.meforum.org/countries/","https://www.reuters.com/world/middle-east/iran-names-khameneis-son-mojtaba-new-supreme-leader-state-media-report-2026-03-08/","https://commonslibrary.parliament.uk/research-briefings/CBP-10829/","https://www.fm.gov.om/en/68337/","https://www.president.gov.il/en/president/","https://www.presidentalalimi.net/en/news2155.html"],
  leaders:leaders
};
}(typeof window !== "undefined" ? window : this));
