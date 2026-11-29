#!/usr/bin/env node
// Builds content/pages/hyrespark.json: the rental fleet page (Hyrespark), a shop-like list of the machines that can be rented.
//   node tools/hyrespark-page.mjs
// The page is edited in the CMS afterwards (block "Hyrespark"); running this again overwrites those edits.
// Each machine points at its product page, which then shows "available to rent" and a rental quote button (render.mjs, rentalIndex).
// out: true = listed but greyed out (cannot be rented right now). Shown in sv, en, es, no (the product pages of the fleet exist there).
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "content/pages/hyrespark.json");
const LANGS = ["sv", "en", "es", "no"];
const L = (sv, en, es, no) => ({ sv, en, es, no });

const CAT = {
  attach: L("Borraggregat", "Drilling attachments", "Equipos de perforación", "Boreaggregater"),
  rig: L("Borriggar", "Drill rigs", "Perforadoras", "Borerigger"),
  grout: L("Injektering", "Grouting", "Inyección", "Injisering"),
};
const DPVH = { sv: "Visar och loggar tryck, flöde och volym (USB).", en: "Shows and logs pressure, flow and volume (USB).", es: "Muestra y registra presión, caudal y volumen (USB).", no: "Viser og logger trykk, strømning og volum (USB)." };

const FAQ_TITLE = { sv: "Vanliga frågor", en: "Common questions", es: "Preguntas frecuentes", no: "Vanlige spørsmål" };
const MACHINES = [
  {
    id: "hemh1000-20", title: "TEI HEMH1000-20", brand: "TEI Rock Drills", cat: "attach", href: "/produkter/tei/borrmaster/hemh",
    image: "/assets/img/hyr-hemh1000-1.webp", cover: true,
    alt: L("TEI HEMH1000-20 med vinsch, klar för leverans", "TEI HEMH1000-20 with winch, ready for delivery", "TEI HEMH1000-20 con cabrestante, lista para la entrega", "TEI HEMH1000-20 med vinsj, klar for levering"),
    text: L("Borrmast för grävmaskin, komplett utrustad för stagborrning.", "Excavator drill mast, fully equipped for anchor drilling.", "Mástil de perforación para excavadora, completamente equipado para anclajes.", "Boremast for gravemaskin, komplett utstyrt for stagboring."),
    plain: L("Borrar in stag i berg och jord. Monteras på en grävmaskin över 25 ton.", "Drills anchors into rock and soil. Mounts on an excavator over 25 tonnes.", "Perfora anclajes en roca y suelo. Se monta en una excavadora de más de 25 toneladas.", "Borer inn stag i fjell og jord. Monteres på en gravemaskin over 25 tonn."),
    bullets: {
      sv: ["Slaglängd 6 m (längd 7,2 m)", "Grävmaskin över 25 ton", "Topphammare TE1000 med T76-nacke, för stag T52, T73 och T103", "Vinsch, centraliserare samt klämma och brytare (265 mm)", "Fäste S60, lätt att byta tack vare bultplatta"],
      en: ["Stroke 6 m (length 7.2 m)", "Excavator over 25 tonnes", "TE1000 drifter with T76 shank, for T52, T73 and T103 anchors", "Winch, centralisers, clamp and breaker (265 mm)", "S60 mount, easy to change thanks to a bolt plate"],
      es: ["Carrera 6 m (longitud 7,2 m)", "Excavadora de más de 25 toneladas", "Martillo TE1000 con culata T76, para anclajes T52, T73 y T103", "Cabrestante, centradores, mordaza y rompedor (265 mm)", "Enganche S60, fácil de cambiar gracias a la placa atornillada"],
      no: ["Slaglengde 6 m (lengde 7,2 m)", "Gravemaskin over 25 tonn", "Topphammer TE1000 med T76-nakke, for stag T52, T73 og T103", "Vinsj, sentralisatorer samt klemme og bryter (265 mm)", "Feste S60, lett å bytte takket være boltplate"],
    },
    faq: {
      sv: [
        ["Kan HEMH1000-20 borra Ischebeck TITAN-stag?", "Ja. Topphammaren TE1000 med T76-nacke är gjord för självborrande stag med gängorna T52, T73 och T103, till exempel Ischebeck TITAN i de dimensionerna eller motsvarande stag från andra tillverkare."],
        ["Vilken grävmaskin behövs?", "En grävmaskin över 25 ton. Fästet är S60, och eftersom det sitter en bultplatta under kan det enkelt bytas mot det fäste din maskin har."],
        ["Vad ingår när jag hyr den?", "Borrmasten med vinsch, centraliserare, klämma och brytare (265 mm) och topphammaren TE1000. Fråga oss om stänger, kronor och annat du behöver till jobbet."],
      ],
      en: [
        ["Can the HEMH1000-20 drill Ischebeck TITAN anchors?", "Yes. The TE1000 drifter with T76 shank is made for self-drilling anchors with T52, T73 and T103 threads, for example Ischebeck TITAN in those sizes or matching anchors from other makers."],
        ["What excavator does it need?", "An excavator over 25 tonnes. The mount is S60, and as it sits on a bolted plate it is easy to change to the mount your machine has."],
        ["What is included when I rent it?", "The drill mast with winch, centralisers, clamp and breaker (265 mm) and the TE1000 drifter. Ask us about rods, bits and anything else the job needs."],
      ],
      es: [
        ["¿Puede la HEMH1000-20 perforar anclajes Ischebeck TITAN?", "Sí. El martillo TE1000 con culata T76 está hecho para anclajes autoperforantes con roscas T52, T73 y T103, por ejemplo Ischebeck TITAN en esas medidas o anclajes equivalentes de otros fabricantes."],
        ["¿Qué excavadora necesita?", "Una excavadora de más de 25 toneladas. El enganche es S60 y, como va sobre una placa atornillada, se cambia fácilmente por el de su máquina."],
        ["¿Qué incluye el alquiler?", "El mástil con cabrestante, centradores, mordaza y rompedor (265 mm) y el martillo TE1000. Pregúntenos por barras, brocas y lo demás que necesite el trabajo."],
      ],
      no: [
        ["Kan HEMH1000-20 bore Ischebeck TITAN-stag?", "Ja. Topphammeren TE1000 med T76-nakke er laget for selvborende stag med gjengene T52, T73 og T103, for eksempel Ischebeck TITAN i de dimensjonene eller tilsvarende stag fra andre produsenter."],
        ["Hvilken gravemaskin trengs?", "En gravemaskin over 25 tonn. Festet er S60, og siden det sitter på en boltet plate kan det enkelt byttes til festet maskinen din har."],
        ["Hva er med når jeg leier den?", "Boremasten med vinsj, sentralisatorer, klemme og bryter (265 mm) og topphammeren TE1000. Spør oss om stenger, kroner og annet du trenger til jobben."],
      ],
    },
    photos: [
      ["/assets/img/hyr-hemh1000-1.webp", L("TEI HEMH1000-20 med vinsch och borrstänger", "TEI HEMH1000-20 with winch and drill rods", "TEI HEMH1000-20 con cabrestante y barras", "TEI HEMH1000-20 med vinsj og borestenger")],
      ["/assets/img/hyr-hemh1000-2.webp", L("HEMH1000-20 hopfälld på pallar", "HEMH1000-20 folded on pallets", "HEMH1000-20 plegada sobre palés", "HEMH1000-20 sammenfoldet på paller")],
      ["/assets/img/hyr-hemh1000-3.webp", L("Topphammaren TE1000 och fästet", "The TE1000 drifter and the mount", "El martillo TE1000 y el enganche", "Topphammeren TE1000 og festet")],
      ["/assets/img/hyr-hemh1000-4.webp", L("Fäste och styrenhet på HEMH1000-20", "Mount and control unit of the HEMH1000-20", "Enganche y unidad de control de la HEMH1000-20", "Feste og styreenhet på HEMH1000-20")],
    ],
  },
  {
    id: "mr-6-pn", title: "Marini MR 6 PN", brand: "Marini", cat: "rig", href: "/produkter/marini/släntstabilisering/mr-6-pn",
    image: "/assets/img/hyr-mr6pn-1.webp", cover: true, // our own photo first; the model pictures follow in the gallery
    pics: ["/assets/img/marini-mr-mr-6-pn-iso.webp", "/assets/img/marini-mr-mr-6-pn-p1.webp", "/assets/img/marini-mr-mr-6-pn-p5.webp", "/assets/img/marini-mr-mr-6-pn-p3.webp", "/assets/img/marini-mr-mr-6-pn-p4.webp"],
    text: L("Kompakt, portabel pneumatisk mast för trånga utrymmen. Färdigmonterad för 1 m-stag, kan kortas för 0,5 m-stag.", "Compact, portable pneumatic mast for tight spaces. Set up for 1 m anchors, can be shortened for 0.5 m anchors.", "Mástil neumático compacto y portátil para espacios reducidos. Montado para anclajes de 1 m, se puede acortar para 0,5 m.", "Kompakt, portabel pneumatisk mast for trange rom. Ferdigmontert for 1 m stag, kan kortes for 0,5 m stag."),
    plain: L("Liten borrigg som går att bära in i källare och trånga utrymmen. Drivs med tryckluft.", "Small drill rig that can be carried into basements and tight spaces. Runs on compressed air.", "Perforadora pequeña que se puede llevar a sótanos y espacios estrechos. Funciona con aire comprimido.", "Liten borerigg som kan bæres inn i kjellere og trange rom. Drives med trykkluft."),
    bullets: {
      sv: ["Slaglängd upp till 1,2 m", "Stänger T40 (kan justeras till T30 och T52)", "Topphammare MA 100S 3R (pneumatisk)", "Luftbehov minst 10 000 l/min vid 6 bar", "Vikt cirka 300 kg"],
      en: ["Stroke up to 1.2 m", "T40 rods (can be adjusted to T30 and T52)", "MA 100S 3R drifter (pneumatic)", "Air demand at least 10,000 l/min at 6 bar", "Weight about 300 kg"],
      es: ["Carrera hasta 1,2 m", "Barras T40 (ajustable a T30 y T52)", "Martillo MA 100S 3R (neumático)", "Aire necesario mínimo 10 000 l/min a 6 bar", "Peso aprox. 300 kg"],
      no: ["Slaglengde opptil 1,2 m", "Stenger T40 (kan justeres til T30 og T52)", "Topphammer MA 100S 3R (pneumatisk)", "Luftbehov minst 10 000 l/min ved 6 bar", "Vekt cirka 300 kg"],
    },
    photos: [
      ["/assets/img/hyr-mr6pn-1.webp", L("Marini MR 6 PN i ett källarplan", "Marini MR 6 PN in a basement", "Marini MR 6 PN en un sótano", "Marini MR 6 PN i en kjeller")],
      ["/assets/img/hyr-mr6pn-2.webp", L("Marini MR 6 PN på hjul", "Marini MR 6 PN on wheels", "Marini MR 6 PN sobre ruedas", "Marini MR 6 PN på hjul")],
    ],
  },
  {
    id: "vd100", title: "VibroDrill VD100", brand: "Terra Infrastructure", cat: "attach", href: "/produkter/terra-infrastructure/vibrodrill/vibrodrill-vd100",
    image: "/assets/img/terra-infrastructure-vibrodrill-vibrodrill-vd100-hero.webp", cover: true, // the maker site file named vd100 shows the VD150
    pics: ["/assets/img/terra-infrastructure-vibrodrill-vibrodrill-vd100-hero.webp", "/assets/img/terra-infrastructure-vibrodrill-vibrodrill-vd100-2.webp"],
    text: L("Rotation med kontrollerad vibration för mikropålar och självborrande stag i svåra jordlager.", "Rotation with controlled vibration for micropiles and self-drilling anchors in difficult soils.", "Rotación con vibración controlada para micropilotes y anclajes autoperforantes en suelos difíciles.", "Rotasjon med kontrollert vibrasjon for mikropeler og selvborende stag i vanskelige jordlag."),
    plain: L("Borrar pålar och stag i lös eller stenig mark med hjälp av vibration. Monteras på grävmaskin eller borrigg.", "Drills piles and anchors in loose or stony ground using vibration. Mounts on an excavator or drill rig.", "Perfora pilotes y anclajes en terreno suelto o pedregoso mediante vibración. Se monta en una excavadora o perforadora.", "Borer peler og stag i løs eller steinete grunn ved hjelp av vibrasjon. Monteres på gravemaskin eller borerigg."),
    bullets: {
      sv: ["Borrdjup ner till 80 m", "Vridmoment max 15 kNm", "Dragkraft upp till 100 kN", "Bärare cirka 12-16 ton", "Vikt 1 050 kg"],
      en: ["Drilling depth down to 80 m", "Torque max 15 kNm", "Pull force up to 100 kN", "Carrier about 12-16 tonnes", "Weight 1,050 kg"],
      es: ["Profundidad hasta 80 m", "Par máx. 15 kNm", "Fuerza de tiro hasta 100 kN", "Portador aprox. 12-16 toneladas", "Peso 1 050 kg"],
      no: ["Boredybde ned til 80 m", "Dreiemoment maks 15 kNm", "Trekkraft opptil 100 kN", "Bærer cirka 12-16 tonn", "Vekt 1 050 kg"],
    },
  },
  {
    id: "ic-310", title: "HÄNY IC 310", brand: "HÄNY", cat: "grout", href: "/produkter/haeny/manuella-pumpar/ic-310-ic-311", options: ["dpvh"],
    image: "/assets/img/haeny-ic310-tile.webp",
    pics: ["/assets/img/haeny-manuella-pumpar-ic-310-ic-311-2.webp", "/assets/img/haeny-manuella-pumpar-ic-310-ic-311-3.webp", "/assets/img/haeny-manuella-pumpar-ic-310-ic-311-4.webp", "/assets/img/haeny-manuella-pumpar-ic-310-ic-311-5.webp", "/assets/img/haeny-manuella-pumpar-ic-310-ic-311-6.webp", "/assets/img/haeny-ic310-dim.webp"],
    text: L("Kompakt injekteringsanläggning för cementslurry: mixer, omrörare och pump i en enhet.", "Compact grouting plant for cement grout: mixer, agitator and pump in one unit.", "Planta de inyección compacta para lechada de cemento: mezclador, agitador y bomba en una unidad.", "Kompakt injiseringsanlegg for sementslurry: mikser, rører og pumpe i én enhet."),
    plain: L("Blandar och pumpar cementbruk för injektering. Allt i en enhet som är lätt att flytta.", "Mixes and pumps cement grout for grouting. All in one unit that is easy to move.", "Mezcla y bombea lechada de cemento para inyección. Todo en una unidad fácil de mover.", "Blander og pumper sementmørtel for injeksjon. Alt i én enhet som er lett å flytte."),
    bullets: {
      sv: ["Pumpkapacitet 1,5 m³/h", "Maxtryck 100 bar", "Mixer 100 l, omrörare 150 l", "Vikt 625 kg"],
      en: ["Pump capacity 1.5 m³/h", "Max pressure 100 bar", "Mixer 100 l, agitator 150 l", "Weight 625 kg"],
      es: ["Caudal 1,5 m³/h", "Presión máx. 100 bar", "Mezclador 100 l, agitador 150 l", "Peso 625 kg"],
      no: ["Pumpekapasitet 1,5 m³/t", "Maks trykk 100 bar", "Mikser 100 l, rører 150 l", "Vekt 625 kg"],
    },
  },
  {
    id: "ic-650-712", title: "HÄNY IC 650/712", brand: "HÄNY", cat: "grout", href: "/produkter/haeny/manuella-pumpar/ic-650-712v", options: ["dpvh"],
    image: "/assets/img/haeny-ic650-712v-tile.webp",
    pics: ["/assets/img/haeny-ic650-712v-model.webp", "/assets/img/haeny-ic650-712v-dim.webp"],
    text: L("Större kompakt injekteringsanläggning för stag, jordspik och berginjektering.", "Larger compact grouting plant for anchors, soil nails and rock grouting.", "Planta de inyección compacta más grande para anclajes, bulones e inyección en roca.", "Større kompakt injiseringsanlegg for stag, jordspiker og fjellinjisering."),
    plain: L("Större anläggning som blandar och pumpar cementbruk, för stora injekteringsjobb.", "Larger plant that mixes and pumps cement grout, for big grouting jobs.", "Planta más grande que mezcla y bombea lechada de cemento, para trabajos de inyección grandes.", "Større anlegg som blander og pumper sementmørtel, for store injeksjonsjobber."),
    bullets: {
      sv: ["Pumpkapacitet 4,9 m³/h", "Maxtryck 88 bar", "Mixer 260 l, omrörare 350 l", "Vikt 1 130 kg"],
      en: ["Pump capacity 4.9 m³/h", "Max pressure 88 bar", "Mixer 260 l, agitator 350 l", "Weight 1,130 kg"],
      es: ["Caudal 4,9 m³/h", "Presión máx. 88 bar", "Mezclador 260 l, agitador 350 l", "Peso 1 130 kg"],
      no: ["Pumpekapasitet 4,9 m³/t", "Maks trykk 88 bar", "Mikser 260 l, rører 350 l", "Vekt 1 130 kg"],
    },
  },
  {
    id: "ic-325", title: "HÄNY IC 325", brand: "HÄNY", cat: "grout", href: "/produkter/haeny/manuella-pumpar/ic-325-ic325-ccp", options: ["dpvh"],
    image: "/assets/img/haeny-ic325-tile.webp",
    pics: ["/assets/img/haeny-manuella-pumpar-ic-325-ic325-ccp-2.webp", "/assets/img/haeny-ic325-dim.webp"],
    text: L("Som IC 310 men med dubbelpump för ett jämnare flöde.", "Like the IC 310 but with a double pump for a smoother flow.", "Como la IC 310 pero con bomba doble para un caudal más uniforme.", "Som IC 310, men med dobbelpumpe for jevnere strømning."),
    plain: L("Blandar och pumpar cementbruk med ett extra jämnt flöde. Allt i en enhet.", "Mixes and pumps cement grout with an extra even flow. All in one unit.", "Mezcla y bombea lechada de cemento con un caudal muy uniforme. Todo en una unidad.", "Blander og pumper sementmørtel med ekstra jevn strøm. Alt i én enhet."),
    bullets: {
      sv: ["Pumpkapacitet 2 m³/h", "Maxtryck 100 bar", "Två kolvar (dubbelpump)", "Vikt 700 kg"],
      en: ["Pump capacity 2 m³/h", "Max pressure 100 bar", "Two pistons (double pump)", "Weight 700 kg"],
      es: ["Caudal 2 m³/h", "Presión máx. 100 bar", "Dos pistones (bomba doble)", "Peso 700 kg"],
      no: ["Pumpekapasitet 2 m³/t", "Maks trykk 100 bar", "To stempler (dobbelpumpe)", "Vekt 700 kg"],
    },
  },
  {
    id: "mr-c-30", title: "Marini MR-C 30", brand: "Marini", cat: "rig", href: "/produkter/marini/crawlers/mr-c-30", out: true,
    image: "/assets/img/marini-mrc-mr-c-30-tile.webp",
    pics: ["/assets/img/marini-mrc-mr-c-30-iso.webp", "/assets/img/marini-mrc-mr-c-30-p1.webp", "/assets/img/marini-mrc-mr-c-30-p2.webp", "/assets/img/marini-mrc-mr-c-30-p3.webp", "/assets/img/marini-mrc-mr-c-30-side.webp"],
    text: L("Hydraulisk larvrigg, anpassad för inomhusarbete.", "Hydraulic crawler rig, built for indoor work.", "Perforadora hidráulica sobre orugas, pensada para trabajos en interiores.", "Hydraulisk beltebor, tilpasset innendørsarbeid."),
    plain: L("Borrigg på band, byggd för att borra inomhus.", "Tracked drill rig, built for drilling indoors.", "Perforadora sobre orugas, diseñada para perforar en interiores.", "Borerigg på belter, bygget for boring innendørs."),
    bullets: {
      sv: ["Motoreffekt 33-55 kW", "Matningskraft 35 kN", "Slaglängd 1 200-2 200 mm", "Vikt 3 000 + 2 000 kg"],
      en: ["Engine power 33-55 kW", "Feed force 35 kN", "Stroke 1,200-2,200 mm", "Weight 3,000 + 2,000 kg"],
      es: ["Potencia 33-55 kW", "Fuerza de avance 35 kN", "Carrera 1 200-2 200 mm", "Peso 3 000 + 2 000 kg"],
      no: ["Motoreffekt 33-55 kW", "Matekraft 35 kN", "Slaglengde 1 200-2 200 mm", "Vekt 3 000 + 2 000 kg"],
    },
  },
];

const PAGE = {
  sv: {
    title: "Hyrespark", h1: "Hyrespark",
    lead: "Hyr maskinen du behöver. Välj en maskin och skicka en förfrågan, så återkommer vi med pris och leveransdag.",
    description: "Hyr borrmast för grävmaskin, borriggar och injekteringsanläggningar från TEI, Marini, HÄNY och Terra. Lägg maskinerna i en förfrågan och få hyrespris.",
    steps: ["Välj maskiner och tillval", "Ange startdatum, hyresperiod och ort", "Vi återkommer med hyrespris och när maskinen är ledig"],
  },
  en: {
    title: "Rental fleet", h1: "Rental fleet",
    lead: "Rent the machine you need. Pick a machine and send a request, and we come back with a price and a delivery day.",
    description: "Rent an excavator drill mast, drill rigs and grouting plants from TEI, Marini, HÄNY and Terra. Add the machines to one request and get a rental price.",
    steps: ["Pick machines and options", "Give a start date, rental period and place", "We come back with the rental price and when the machine is free"],
  },
  es: {
    title: "Parque de alquiler", h1: "Parque de alquiler", navShort: "Alquiler",
    lead: "Alquile la máquina que necesita. Elija una máquina y envíe una solicitud, y le respondemos con precio y día de entrega.",
    description: "Alquile un mástil de perforación para excavadora, perforadoras y plantas de inyección de TEI, Marini, HÄNY y Terra. Una sola solicitud, precio de alquiler.",
    steps: ["Elija máquinas y opciones", "Indique fecha de inicio, periodo y lugar", "Le respondemos con el precio y cuándo está libre la máquina"],
  },
  no: {
    title: "Utleiepark", h1: "Utleiepark",
    lead: "Lei maskinen du trenger. Velg en maskin og send en forespørsel, så kommer vi tilbake med pris og leveringsdag.",
    description: "Lei boremast for gravemaskin, borerigger og injiseringsanlegg fra TEI, Marini, HÄNY og Terra. Legg maskinene i én forespørsel og få leiepris.",
    steps: ["Velg maskiner og tilvalg", "Oppgi startdato, leieperiode og sted", "Vi kommer tilbake med leiepris og når maskinen er ledig"],
  },
};

const PIC = L("bild", "picture", "imagen", "bilde");
const i18n = {};
for (const l of LANGS) {
  const p = PAGE[l];
  const items = MACHINES.map((m) => {
    const it = { id: m.id, title: m.title, brand: m.brand, cat: CAT[m.cat][l], href: m.href, image: m.image };
    if (m.cover) it.cover = true;
    if (m.alt) it.alt = m.alt[l];
    it.text = m.text[l];
    if (m.plain) it.plain = m.plain[l];
    it.bullets = m.bullets[l];
    if (m.out) it.out = true;
    if (m.options) it.options = m.options;
    // the gallery: own photos of the rental unit first, then pictures of the model from its product page (checked: no people)
    const gal = (m.photos || []).map(([src, alt]) => ({ src, alt: alt[l], own: true }));
    (m.pics || []).forEach((src) => gal.push({ src, alt: `${m.title}, ${PIC[l]} ${gal.length + 1}` }));
    if (gal.length) it.photos = gal;
    return it;
  });
  i18n[l] = {
    title: p.title, h1: p.h1, ...(p.navShort ? { navShort: p.navShort } : {}), lead: p.lead, description: p.description,
    blocks: [{ type: "rental", look: "m", steps: p.steps, items, options: [{ key: "dpvh", title: "DPV-H dataloggare".replace("dataloggare", { sv: "dataloggare", en: "data logger", es: "registrador de datos", no: "datalogger" }[l]), text: DPVH[l], href: "/produkter/haeny/manuella-pumpar/dataloggare-dpv" }] }],
  };
}

const page = {
  path: "/hyrespark", updated: new Date().toISOString().slice(0, 10), template: "page", order: 2.5, published: true,
  hideIn: ["lt", "lv", "et", "ru"], noMenu: true, i18n,
};
fs.writeFileSync(OUT, JSON.stringify(page, null, 2) + "\n");
console.log("wrote", path.relative(ROOT, OUT));

// one page per machine: /hyrespark/<id> (block "rentitem" shows that machine from the list above, so its texts live in one place)
const DIR = path.join(ROOT, "content/pages/hyrespark");
fs.mkdirSync(DIR, { recursive: true });
for (const f of fs.readdirSync(DIR)) if (f.endsWith(".json") && !MACHINES.some((m) => m.id + ".json" === f)) fs.unlinkSync(path.join(DIR, f));
MACHINES.forEach((m, n) => {
  const tr = {};
  for (const l of LANGS) {
    let desc = `${m.text[l]} ${m.bullets[l].slice(0, 3).join(", ")}.`.replace(/\s+/g, " ");
    if (desc.length > 158) desc = desc.slice(0, desc.lastIndexOf(" ", 150)).replace(/[,.]$/, "") + ".";
    const blocks = [{ type: "rentitem", id: m.id }];
    if (m.faq && m.faq[l]) blocks.push({ type: "faq", title: FAQ_TITLE[l], items: m.faq[l].map(([q, a]) => ({ q, a })) });
    tr[l] = { title: m.title, h1: m.title, description: desc, blocks };
  }
  const p = { path: "/hyrespark/" + m.id, updated: page.updated, template: "page", order: n + 1, published: true, i18n: tr };
  fs.writeFileSync(path.join(DIR, m.id + ".json"), JSON.stringify(p, null, 2) + "\n");
});
console.log("wrote", MACHINES.length, "machine pages");
