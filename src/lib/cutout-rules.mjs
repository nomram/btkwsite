// Which pictures get which treatment for dark pages. Everything not named here is judged by the build itself:
// photo (left alone), cut (white background removed) or ink (drawing/chart: untouched file, inverted by the dark stylesheet).
export const LOGO = /^(logo-|kund-|haeny-150-years$|weber-logo$|flexo-tekniikka-logo-sq$|geobrugg(-1)?$|mapei(-1)?$|(ahlm|brutus|weber|ram-board|reed|terra-infrastructure|kraft-tool)(-1)?$|ecobeton(-[12]|-ercole|-brickcover|-evercrete-vetrofluid|-everwood)?$|tei(-[12])?$|marini(-[123])?$|haeny(-6|-automatiska-pumpar-1)?$|jean-lutz$)/;
export const AS_IS = /^kund-implenia$/; // cut out, colours untouched
export const BRIM = /^(logo-)?haeny(-6|-automatiska-pumpar-1)?$|reed|kraft-tool|ischebeck/; // solid signs: a thin brim instead of recolouring
const bottle = { floor: 246, islands: 0 }, white = { floor: 250, islands: 0, gap: 9, main: true }, mirror = { pale: .585 }, shade = { pale: .78 };
export const RULES = {
  "ecobeton-brickcover-2": bottle, "ecobeton-everwood-2": bottle, "mapei-montocryl-main": bottle, "mapei-montocryl-tile": bottle,
  "ecobeton-ercole-2": white, "ecobeton-microbond-2": white, "mapei-planitop-rasa-ripara-r4-main": white, "mapei-planitop-rasa-ripara-r4-tile": white,
  "haeny-ccp-tile": mirror, "haeny-tile-ccp": mirror, "haeny-ic325-ccp-combo": { floor: 226, pale: .78 }, "ahlm-st-1": { floor: 240 },
  "terra-infrastructure-vibrodrill-1": shade, "terra-infrastructure-vibrodrill-vibrodrill-vd50-2": shade, "tei-borriggar-td75-2": shade,
};
export const INK = /-(dim|chart|side|matt|plan)$|^(tei-borrmaster-mph-3|tei-borriggar-(td75-)?3|tei-borrmaster-hem-8|tei-topphammare-4|tei-rotationshammare-3|haeny-4|haeny-tech-plunger-xray)$/;
export const NOT_INK = /^(ahlm-|ram-board-seamer)/;
/** Changes when the treatment of this picture changes (part of the cache key). */
export const rulesFor = (n) => [LOGO, BRIM, AS_IS, INK, NOT_INK].map((r) => +r.test(n)).join("") + JSON.stringify(RULES[n] || 0);
