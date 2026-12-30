// Which pictures get which treatment for dark pages. Everything not named here is judged by the build itself:
// photo (left alone), cut (white background removed) or ink (drawing/chart: untouched file, inverted by the dark stylesheet).
export const LOGO = /^(logo-|kund-|haeny-150-years$|weber-logo$|flexo-tekniikka-logo-sq$|geobrugg(-1)?$|mapei(-1)?$|(ahlm|brutus|weber|ram-board|reed|terra-infrastructure|kraft-tool)(-1)?$|ecobeton(-[12]|-ercole|-brickcover|-evercrete-vetrofluid|-everwood)?$|tei(-[12])?$|marini(-[123])?$|haeny(-6|-automatiska-pumpar-1)?$|jean-lutz$)/;
export const AS_IS = /^kund-implenia$/; // cut out, colours untouched
export const BRIM = /^(logo-)?haeny(-6|-automatiska-pumpar-1)?$|reed|kraft-tool|ischebeck/; // solid signs: a thin brim instead of recolouring
const bottle = { floor: 246, islands: 0 }, white = { floor: 250, islands: 0, gap: 9, main: true }, mirror = { pale: .585 }, shade = { pale: .78 };
const fine = { floor: 253 };
const floorShade = (pale) => ({ pale }), rod = [[396, 22], [430, 22], [470, 25], [510, 26], [541, 28], [541, 43], [510, 42], [470, 39], [430, 38], [398, 36]].map(([x, y]) => [x / 597, y / 332]);
// floor under and inside the seam roller; outline drawn on a 900 px wide view
const seamer = (dy, h) => ({ lit: 125, floors: [[[240, 415], [280, 426], [370, 498], [430, 558], [462, 600], [458, 640], [475, 670], [510, 703], [530, 697], [715, 630], [722, 590], [800, 590], [800, 775], [240, 775]], [[536, 395], [655, 390], [660, 512], [530, 554]]].map((a) => a.map(([x, y]) => [x / 900, (y + dy) / h])) });
const bags = ["weber-rep-25", "weber-rep-45"].flatMap((n) => [n, n + "-main", n + "-tile"]); // white print on the bag stays
export const RULES = {
  ...Object.fromEntries(bags.map((n) => [n, { islands: 0 }])), "ram-board-seamer-main": seamer(0, 775), "ram-board-seamer-tile": seamer(62, 900),
  "marini-drill-driller-id": { guard: rod },
  "marini-drill-driller": { lit: 150, floors: [[[0, .913], [.05, .92], [.167, .9315], [.356, .95], [.5, .9465], [.589, .924], [.655, .901], [1, .883], [1, 1], [0, 1]]] },
  "marini-drill-driller-tile": { lit: 150, floors: [[[.2, .857], [.222, .859], [.256, .8755], [.411, .892], [.511, .889], [.567, .8645], [.589, .8555], [.8, .836], [.8, .95], [.2, .95]]] },
  "marini-drill-big-driller": floorShade(.8), "marini-drill-big-driller-tile": floorShade(.8), "marini-rustica-2": floorShade(.64),
  "marini-saw-gran-fil-super-electronic": floorShade(.72), "marini-saw-gran-fil-super-electronic-tile": floorShade(.66),
  ...Object.fromEntries(["", "-4", ...["2-3", "2-4", "3", "3-3", "3-4", "5-5", "5-6", "6", "6-3", "6-4"].map((x) => "-mr-" + x)].map((x) => ["marini-slantstabilisering" + x, fine])), "marini-crawlers": { floor: 246 },
  "ecobeton-brickcover-2": bottle, "ecobeton-everwood-2": bottle, "mapei-montocryl-main": bottle, "mapei-montocryl-tile": bottle,
  "ecobeton-ercole-2": white, "ecobeton-microbond-2": white, "mapei-planitop-rasa-ripara-r4-main": white, "mapei-planitop-rasa-ripara-r4-tile": white,
  "haeny-ccp-tile": mirror, "haeny-tile-ccp": mirror, "ahlm-st-1": { floor: 240 },
  "terra-infrastructure-vibrodrill-1": { pale: .8, lit: 165, floors: [[[.588, .661], [.707, .661], [.754, .751], [.815, .794], [.588, .81]], [[.254, .751], [.427, .763], [.427, .834], [.254, .834]]] },
  "terra-infrastructure-vibrodrill-vibrodrill-vd100-1": { pale: .8, lit: 165, floors: [[[.604, .599], [.653, .667], [.727, .698], [.851, .676], [.9, .7], [.9, .8], [.581, .8]], [[.367, .73], [.55, .73], [.55, .8], [.367, .8]]] },
  "tei-borriggar-td75-2": { floors: [[[0, 740], [40, 740], [180, 770], [240, 800], [310, 790], [325, 700], [385, 684], [560, 708], [570, 732], [605, 732], [880, 750], [905, 752], [1108, 772], [1112, 806], [1152, 806], [1160, 768], [1200, 755], [1200, 873], [0, 873]], [[995, 612], [1075, 612], [1090, 680], [975, 692]]].map((a) => a.map(([x, y]) => [x / 1200, y / 873])) },
};
export const INK = /-(dim|chart|side|matt|plan)$|^(tei-borrmaster-mph-3|tei-borriggar-(td75-)?3|tei-borrmaster-hem-8|tei-topphammare-4|tei-rotationshammare-3|haeny-4|haeny-tech-plunger-xray)$/;
export const NOT_INK = /^(ahlm-|ram-board-seamer)/;
/** Small white gaps inside a machine (see gaps() in cutout.mjs). WHITE: pictures where the white is real (packaging, white silos and rigs, chrome glints,
    screens, photos). RENDER: drawn from 3D models, clean enough to open the smallest gaps and the red mesh. Points are [x, y] shares of the picture. */
const WHITE = /^(weber|mapei|ecobeton|ram-board|kraft|brutus|ahlm|jean-lutz|om-oss|terra-|tei-(topp|rotations|borriggar)|tei-borrmaster-mp260|haeny-5$|haeny-(ccp-(spez-)?model|ccp-spez-tile|finder-mcm|zmp936-model)$|haeny-manuella-pumpar-)/;
const RENDER = /^marini-(mr-|mrc-|crawlers$|slantstabilisering)/;
const signs = { safe: [[.31, .09, .4, .32]] }, screen = { safe: [[.1, .1, .9, .8]] };
const POINTS = {
  "marini-powerpacks-2": { few: 6, least: 0, safe: [[.02, .31, .32, .42], [.38, .3, .62, .42], [.74, .3, .99, .42], [.02, .57, .27, .75], [.4, .58, .64, .75], [.73, .585, .97, .75]] }, "terra-infrastructure-vibrodrill-1": { open: [[.718, .194], [.129, .39], [.934, .69]] }, "terra-infrastructure-vibrodrill-vibrodrill-vd100-1": { open: [[.656, .163], [.066, .342], [.872, .616]] },
  "ahlm-tb-10": { open: [[.185, .887], [.123, .344]] },
  "marini-drill-hor-drill-id": { keep: [[.587, .445], [.509, .516], [.292, .7], [.361, .12]], open: [[.402, .388], [.763, .048]] }, "marini-drill-hor-drill-id-p2": { safe: [[.45, .25, .75, .5]] },
  "marini-drill-hor-drill-p1": { safe: [[.28, .7, .36, .78], [.55, .3, .75, .47]] }, "marini-slantstabilisering-mr-5-6": { keep: [[.64, .431]] },
  "marini-saw-gran-fil-super-electronic": { open: [[.487, .831]], keep: [[.204, .459]] }, "marini-saw-gran-fil-super-electronic-tile": { open: [[.489, .759]], keep: [[.22, .471]] },
  "haeny-ccp-unit": { keep: [[.645, .167], [.744, .474], [.75, .536]] }, 
  "haeny-finder-ccp": { keep: [[.329, .37]] }, "haeny-finder-zmp600": signs, "haeny-tile-dpv": screen,
  "haeny-tech-plunger": { safe: [[.08, .05, .2, .32], [.56, .05, .66, .32]] },
};
export const holesOf = (n) => { const r = RULES[n] || {}, p = POINTS[n]; if ((WHITE.test(n) || r.islands === 0) && !p) return null; return { auto: !WHITE.test(n) && r.islands !== 0, ...(RENDER.test(n) ? { few: 3, least: 0, mesh: true } : {}), ...(p || {}) }; };
/** Changes when the treatment of this picture changes (part of the cache key). */
export const rulesFor = (n) => [LOGO, BRIM, AS_IS, INK, NOT_INK].map((r) => +r.test(n)).join("") + JSON.stringify(RULES[n] || 0) + JSON.stringify(holesOf(n));
