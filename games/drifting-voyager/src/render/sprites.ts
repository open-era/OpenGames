/**
 * Handcrafted 8-bit pixel-art sprite bakery for Drifting Voyager (`pixel-8bit` + `torchlit-colosseum`).
 * Pre-bakes crisp offscreen pixel canvases at native art resolution for zero-blur nearest-neighbor blitting.
 */

export interface SpriteAtlas {
  readonly archerIdle: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly archerDraw: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly buoy: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly skiff: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly vaneOpen: HTMLCanvasElement;
  readonly vaneClosed: HTMLCanvasElement;
  readonly vaneTelegraph: HTMLCanvasElement;
  readonly corsairIdle: HTMLCanvasElement;
  readonly corsairTelegraph: HTMLCanvasElement;
  readonly bell: readonly [HTMLCanvasElement, HTMLCanvasElement];
  readonly galleonHull: HTMLCanvasElement;
  readonly galleonLanternOn: HTMLCanvasElement;
  readonly galleonLanternOff: HTMLCanvasElement;
  readonly lighthouse: HTMLCanvasElement;
  readonly brazier: readonly [HTMLCanvasElement, HTMLCanvasElement, HTMLCanvasElement];
  readonly seaFlare: readonly [HTMLCanvasElement, HTMLCanvasElement];
}

const PALETTE: Readonly<Record<string, string>> = {
  '.': '',
  // Outlines & deep shadows
  k: '#0b0e1c',
  d: '#151c33',
  // Hero coat & sea-teal scarf
  n: '#1e3557',
  b: '#315d8f',
  c: '#38bdf8',
  l: '#7dd3fc',
  // Skin & parchment ivory (no pure #fff blowout)
  s: '#e8b994',
  h: '#c78c66',
  i: '#f4e4c1',
  // Wood & oak planks
  w: '#4a2b1c',
  o: '#7c4a2d',
  t: '#b37547',
  // Brass, gold, torchlight fire
  g: '#9a5f1f',
  y: '#e6a02e',
  a: '#ffd15c',
  f: '#ff7a29',
  e: '#ff4929',
  // Crimson targets & corsair banners
  r: '#a61c31',
  m: '#e63956',
  p: '#fb7185',
  // Iron, stone masonry & mortar
  u: '#3b4861',
  v: '#64748b',
  x: '#94a3b8',
  z: '#cbd5e1',
  // Ghost ship spectral teal & maroon sails
  q: '#2d1628',
  j: '#5c223c',
  T: '#14b8a6',
  C: '#5eead4',
};

function bakePixelGrid(rows: readonly string[], scale = 3): HTMLCanvasElement {
  const h = rows.length;
  const w = rows.reduce((acc, r) => Math.max(acc, r.length), 0);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, w * scale);
  canvas.height = Math.max(1, h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    const row = rows[y] ?? '';
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const color = PALETTE[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas;
}

// --- Hero: Coastal Lighthouse Voyager Archer (24x28 native -> 72x84 px) ---
const ARCHER_IDLE_0: readonly string[] = [
  '........kkkkkk..........',
  '.......kbbbbbck.........',
  '......kbbllbbcck........',
  '.....kbbbbbbbbbkk.......',
  '.....kkyyyyyyyyk........',
  '......kkssssshk.........',
  '......kssksishk.........',
  '.....kccsssshhk.........',
  '...kkccllccccckk........',
  '..kcccllccccccck........',
  '..kkcckbbbbbbyyk........',
  '....kkwobbbbbyyk........',
  '....kwtobbbbbbkk........',
  '...kwttobbnnbbnk........',
  '...kwttknnnnnbnk........',
  '....kwwknnnnyynk........',
  '.....kknnnnnyynk........',
  '.....knnnbnnnnbk........',
  '.....knnbknnnnbk........',
  '....knnnbknnnnbk........',
  '....knnnk.knnnbk........',
  '....kdddk.kdddbk........',
  '....kddk...kdddk........',
  '....kwok...kwook........',
  '...kwwok...kwwok........',
  '...kkkkk...kkkkk........',
];

const ARCHER_IDLE_1: readonly string[] = [
  '........kkkkkk..........',
  '.......kbbbbbck.........',
  '......kbbllbbcck........',
  '.....kbbbbbbbbbkk.......',
  '.....kkyyyyyyyyk........',
  '......kkssssshk.........',
  '......kssksishk.........',
  '....kkccsssshhk.........',
  '..kkccllcccccckk........',
  '.kccccllccccccck........',
  '.kkkcckbbbbbbyyk........',
  '....kkwobbbbbyyk........',
  '....kwtobbbbbbkk........',
  '...kwttobbnnbbnk........',
  '...kwttknnnnnbnk........',
  '....kwwknnnnyynk........',
  '.....kknnnnnyynk........',
  '.....knnnbnnnnbk........',
  '.....knnbknnnnbk........',
  '....knnnbknnnnbk........',
  '....knnnk.knnnbk........',
  '....kdddk.kdddbk........',
  '....kddk...kdddk........',
  '....kwok...kwook........',
  '...kwwok...kwwok........',
  '...kkkkk...kkkkk........',
];

const ARCHER_DRAW_0: readonly string[] = [
  '.........kkkkkk.........',
  '........kbbbbbck........',
  '.......kbbllbbcck.......',
  '......kbbbbbbbbbkk......',
  '......kkyyyyyyyyk.......',
  '.......kkssssshk........',
  '.......kssksishk........',
  '.....kkccsssshhk........',
  '..kkccllcccccckk........',
  '.kccccllccccccck........',
  '..kkcckbbbbbbyyk........',
  '....kkwobbbbbyykk.......',
  '....kwtobbbbbbbnk.......',
  '...kwttobbnnbbnnk.......',
  '...kwttknnnnnbnk........',
  '....kwwknnnnyynk........',
  '....kkknnnnnyynk........',
  '....knnnbbnnnnbk........',
  '...knnnbbknnnnbk........',
  '...knnnnk.knnnbk........',
  '...kdddk...kddbk........',
  '..kdddk....kdddk........',
  '..kwook....kwook........',
  '.kwwwok....kwwok........',
  '.kkkkkk....kkkkk........',
  '........................',
];

const ARCHER_DRAW_1: readonly string[] = [
  '.........kkkkkk.........',
  '........kbbbbbck........',
  '.......kbbllbbcck.......',
  '......kbbbbbbbbbkk......',
  '......kkyyyyyyyyk.......',
  '.......kkssssshk........',
  '.......kssksishk........',
  '....kkkccsssshhk........',
  '.kkcccllcccccckk........',
  'kcccccllccccccck........',
  '.kkkcckbbbbbbyyk........',
  '....kkwobbbbbyykk.......',
  '....kwtobbbbbbbnk.......',
  '...kwttobbnnbbnnk.......',
  '...kwttknnnnnbnk........',
  '....kwwknnnnyynk........',
  '....kkknnnnnyynk........',
  '....knnnbbnnnnbk........',
  '...knnnbbknnnnbk........',
  '...knnnnk.knnnbk........',
  '...kdddk...kddbk........',
  '..kdddk....kdddk........',
  '..kwook....kwook........',
  '.kwwwok....kwwok........',
  '.kkkkkk....kkkkk........',
  '........................',
];

// --- Target 1: Driftwood Bullseye Buoy (22x26 -> 66x78 px) ---
const BUOY_0: readonly string[] = [
  '..........ka..........',
  '.........kfak.........',
  '.........kffk.........',
  '.........kiik.........',
  '........kkwwkk........',
  '......kkmmmmmmkk......',
  '.....kmmmiiiimmmk.....',
  '....kmmiimmmmiimmk....',
  '....kmimmiiiimmimk....',
  '...kmimimyaaymimimk...',
  '...kmimimaaaamimimk...',
  '...kmimimyaaymimimk...',
  '....kmimmiiiimmimk....',
  '....kmmiimmmmiimmk....',
  '.....kmmmiiiimmmk.....',
  '......kkmmmmmmkk......',
  '........kwoowk........',
  '.....kkkkwoowkkkk.....',
  '...kkttttttttttttkk...',
  '..koottttttttttttook..',
  '..kkuuuuuuuuuuuuuukk..',
  '..kwoooooooooooooowk..',
  '..kkuuuuuuuuuuuuuukk..',
  '...kwwwwwwwwwwwwwwk...',
  '....kkkkkkkkkkkkkk....',
  '......................',
];

const BUOY_1: readonly string[] = [
  '.........ka...........',
  '.........kaf..........',
  '.........kffk.........',
  '.........kiik.........',
  '........kkwwkk........',
  '......kkmmmmmmkk......',
  '.....kmmmiiiimmmk.....',
  '....kmmiimmmmiimmk....',
  '....kmimmiiiimmimk....',
  '...kmimimyaaymimimk...',
  '...kmimimaaaamimimk...',
  '...kmimimyaaymimimk...',
  '....kmimmiiiimmimk....',
  '....kmmiimmmmiimmk....',
  '.....kmmmiiiimmmk.....',
  '......kkmmmmmmkk......',
  '........kwoowk........',
  '.....kkkkwoowkkkk.....',
  '...kkttttttttttttkk...',
  '..koottttttttttttook..',
  '..kkuuuuuuuuuuuuuukk..',
  '..kwoooooooooooooowk..',
  '..kkuuuuuuuuuuuuuukk..',
  '...kwwwwwwwwwwwwwwk...',
  '....kkkkkkkkkkkkkk....',
  '......................',
];

// --- Target 2: Lantern Skiff (30x24 -> 90x72 px) ---
const SKIFF_0: readonly string[] = [
  '.............kk...............',
  '............kcck..............',
  '...........kcllck.............',
  '..........kccllck.............',
  '...........kkwok..............',
  '.........kkiiwok....kkkk......',
  '.......kkiiiiwok...kgyygk.....',
  '......kiimmmmwok..kgaaaagk....',
  '.....kiimmiimwok..kgfaafgk....',
  '....kiimimaymwok..kgaaaagk....',
  '....kiimimaamwok...kgyygk.....',
  '.....kiimmiimwok....kkkk......',
  '......kiimmmmwok.....kk.......',
  '.......kkiiiiwok.....kk.......',
  '.........kkkkwok.....kk.......',
  '..kkkkkkkkkkkwokkkkkkkkkkkk...',
  '.ktttttttttttttttttttttttttk..',
  '.kootttttttttttttttttttttook..',
  '..kwoooooooooooooooooooooowk..',
  '..kkuuuuuuuuuuuuuuuuuuuuuukk..',
  '...kwwwwwoooooooooooowwwwwk...',
  '....kwwwwwwwwwwwwwwwwwwwwk....',
  '.....kkkkkkkkkkkkkkkkkkkk.....',
  '..............................',
];

const SKIFF_1: readonly string[] = [
  '.............kk...............',
  '............kllk..............',
  '...........kcllck.............',
  '............kcck..............',
  '...........kkwok..............',
  '.........kkiiwok....kkkk......',
  '.......kkiiiiwok...kgyygk.....',
  '......kiimmmmwok..kgfaafgk....',
  '.....kiimmiimwok..kgaaaagk....',
  '....kiimimaymwok..kgfaafgk....',
  '....kiimimaamwok...kgyygk.....',
  '.....kiimmiimwok....kkkk......',
  '......kiimmmmwok.....kk.......',
  '.......kkiiiiwok.....kk.......',
  '.........kkkkwok.....kk.......',
  '..kkkkkkkkkkkwokkkkkkkkkkkk...',
  '.ktttttttttttttttttttttttttk..',
  '.kootttttttttttttttttttttook..',
  '..kwoooooooooooooooooooooowk..',
  '..kkuuuuuuuuuuuuuuuuuuuuuukk..',
  '...kwwwwwoooooooooooowwwwwk...',
  '....kwwwwwwwwwwwwwwwwwwwwk....',
  '.....kkkkkkkkkkkkkkkkkkkk.....',
  '..............................',
];

// --- Target 3: Shuttered Gale-Vane (24x28 -> 72x84 px) ---
const VANE_OPEN: readonly string[] = [
  '..........kgyk..........',
  '........kgyyyygk........',
  '.......kgyyaayygk.......',
  '..........kggk..........',
  '....kkkkkkkuukkkkkkk....',
  '...kuvvvvvvvvvvvvvvuk...',
  '..kuvxxxxmmmmmmxxxxvuk..',
  '..kuvxmmmiiiimmmxxxvuk..',
  '..kuvxmimyaaymimxxxvuk..',
  '..kuvxmimaaaamimxxxvuk..',
  '..kuvxmimyaaymimxxxvuk..',
  '..kuvxmmmiiiimmmxxxvuk..',
  '..kuvxxxxmmmmmmxxxxvuk..',
  '...kuvvvvvvvvvvvvvvuk...',
  '....kkkkkkkuukkkkkkk....',
  '..........kuuk..........',
  '.........kuvvuk.........',
  '.........kuvvuk.........',
  '......kkkkuvvukkkk......',
  '....kkttttttttttttkk....',
  '...koottttttttttttook...',
  '...kkuuuuuuuuuuuuuukk...',
  '...kwoooooooooooooowk...',
  '....kwwwwwwwwwwwwwwk....',
  '.....kkkkkkkkkkkkkk.....',
  '........................',
];

const VANE_CLOSED: readonly string[] = [
  '..........kgyk..........',
  '........kgyyyygk........',
  '.......kgyyaayygk.......',
  '..........kggk..........',
  '....kkkkkkkuukkkkkkk....',
  '...kuvvvvvvvvvvvvvvuk...',
  '..kuvxxxxukkkuxxxxxvuk..',
  '..kuvxxvvukkkuxxvvxvuk..',
  '..kuvxvzzukkkuxvzzxvuk..',
  '..kuvxxvvukkkuxxvvxvuk..',
  '..kuvxvzzukkkuxvzzxvuk..',
  '..kuvxxvvukkkuxxvvxvuk..',
  '..kuvxxxxukkkuxxxxxvuk..',
  '...kuvvvvvvvvvvvvvvuk...',
  '....kkkkkkkuukkkkkkk....',
  '..........kuuk..........',
  '.........kuvvuk.........',
  '.........kuvvuk.........',
  '......kkkkuvvukkkk......',
  '....kkttttttttttttkk....',
  '...koottttttttttttook...',
  '...kkuuuuuuuuuuuuuukk...',
  '...kwoooooooooooooowk...',
  '....kwwwwwwwwwwwwwwk....',
  '.....kkkkkkkkkkkkkk.....',
  '........................',
];

const VANE_TELEGRAPH: readonly string[] = [
  '..........kaak..........',
  '........kaffffak........',
  '.......kafaaaaafk.......',
  '..........kggk..........',
  '....kkkkkkkaakkkkkkk....',
  '...kaffffffffffffffak...',
  '..kafxxxxukkkuxxxxxfak..',
  '..kafxxvvukkkuxxvvxfak..',
  '..kafxvyyukkkuxvyyxfak..',
  '..kafxxaaakkkuxxaaafak..',
  '..kafxvyyukkkuxvyyxfak..',
  '..kafxxvvukkkuxxvvxfak..',
  '..kafxxxxukkkuxxxxxfak..',
  '...kaffffffffffffffak...',
  '....kkkkkkkuukkkkkkk....',
  '..........kuuk..........',
  '.........kuvvuk.........',
  '.........kuvvuk.........',
  '......kkkkuvvukkkk......',
  '....kkttttttttttttkk....',
  '...koottttttttttttook...',
  '...kkuuuuuuuuuuuuuukk...',
  '...kwoooooooooooooowk...',
  '....kwwwwwwwwwwwwwwk....',
  '.....kkkkkkkkkkkkkk.....',
  '........................',
];

// --- Enemy 4: Storm-Flare Corsair Gunboat (34x26 -> 102x78 px) ---
const CORSAIR_IDLE: readonly string[] = [
  '.................kk...............',
  '................kmmk..............',
  '...............krmmmk.............',
  '..............krrrmmmk............',
  '...............kjjjjk.............',
  '...............kwowk..............',
  '..............kqqqqqk.............',
  '.............kqjmmjjqk............',
  '............kqjmiimjjqk...........',
  '...........kqjjmffmjjjqk..........',
  '...........kqqjmiimjjqqk..........',
  '....kkkk...kqqjjmmjjqqqk..........',
  '...kuvvuk...kqqqqqqqqqk...........',
  '..kuvvzzuk....kwowk...............',
  '..kuvvvvuk....kwowk...............',
  '...kuvvukkkkkkkwowkkkkkkkkkkk.....',
  '.kkqqqqqqqqqqqqqqqqqqqqqqqqqqkk...',
  'kqqjjjjjjjjjjjjjjjjjjjjjjjjjjqqk..',
  'kqqqquuqqqquuqqqquuqqqquuqqqqqqk..',
  '.kqqqgyqqqqgyqqqqgyqqqqgyqqqqqk...',
  '..kqqqqqqqqqqqqqqqqqqqqqqqqqqk....',
  '...kddddddddddddddddddddddddk.....',
  '....kkkkkkkkkkkkkkkkkkkkkkkk......',
  '..................................',
];

const CORSAIR_TELEGRAPH: readonly string[] = [
  '.................kk...............',
  '................kppk..............',
  '...............kmmmmk.............',
  '..............krmmmmmk............',
  '...............kjjjjk.............',
  '...............kwowk..............',
  '..............kqqqqqk.............',
  '.............kqjmmjjqk............',
  '....kaaa....kqjmiimjjqk...........',
  '...kafefa..kqjjmffmjjjqk..........',
  '..kaefafek.kqqjmiimjjqqk..........',
  '...kafefak.kqqjjmmjjqqqk..........',
  '...kuyyyuk..kqqqqqqqqqk...........',
  '..kuyyffyuk...kwowk...............',
  '..kuyyyyyuk...kwowk...............',
  '...kuvvukkkkkkkwowkkkkkkkkkkk.....',
  '.kkqqqqqqqqqqqqqqqqqqqqqqqqqqkk...',
  'kqqjjjjjjjjjjjjjjjjjjjjjjjjjjqqk..',
  'kqqqquuqqqquuqqqquuqqqquuqqqqqqk..',
  '.kqqqffqqqqffqqqqffqqqqffqqqqqk...',
  '..kqqqqqqqqqqqqqqqqqqqqqqqqqqk....',
  '...kddddddddddddddddddddddddk.....',
  '....kkkkkkkkkkkkkkkkkkkkkkkk......',
  '..................................',
];

// --- Objective Prop: Golden Harbor Extraction Bell (24x28 -> 72x84 px) ---
const BELL_0: readonly string[] = [
  '........kkkkkkkk........',
  '.......koottttook.......',
  '......kwoooooooowk......',
  '......kwo.kggk.owk......',
  '......kwo.kyyk.owk......',
  '......kwo.kaak.owk......',
  '......kwokgyygkowk......',
  '......kwokyaaykowk......',
  '......kwkyaaaaykwk......',
  '......kwkyaaaaykwk......',
  '......kwkyyaayykwk......',
  '......kwkgyyyygkwk......',
  '.....kkwkgyyyygkwkk.....',
  '.....kwo.kggggk.owk.....',
  '.....kwo..kaak..owk.....',
  '.....kwo...kk...owk.....',
  '.....kwo........owk.....',
  '....kkwokkkkkkkkowkk....',
  '..kkttttttttttttttttkk..',
  '.koottttttttttttttttook.',
  '.kkuuuuuuuuuuuuuuuuuukk.',
  '.kwoooooooooooooooooowk.',
  '..kwwwwwwwwwwwwwwwwwwk..',
  '...kkkkkkkkkkkkkkkkkk...',
  '........................',
];

const BELL_1: readonly string[] = [
  '........kkkkkkkk........',
  '.......koottttook.......',
  '......kwoooooooowk......',
  '......kwo.kggk.owk......',
  '......kwo..kyyk.wk......',
  '......kwo..kaak.wk......',
  '......kwo.kgyygkwk......',
  '......kwo.kyaaykwk......',
  '......kwo.yaaaaykk......',
  '......kwo.yaaaaykk......',
  '......kwo.yyaayykk......',
  '......kwo.gyyyygkk......',
  '.....kkwo.gyyyygkwk.....',
  '.....kwo..kggggkowk.....',
  '.....kwo...kaak.owk.....',
  '.....kwo....kk..owk.....',
  '.....kwo........owk.....',
  '....kkwokkkkkkkkowkk....',
  '..kkttttttttttttttttkk..',
  '.koottttttttttttttttook.',
  '.kkuuuuuuuuuuuuuuuuuukk.',
  '.kwoooooooooooooooooowk.',
  '..kwwwwwwwwwwwwwwwwwwk..',
  '...kkkkkkkkkkkkkkkkkk...',
  '........................',
];

// --- Boss: Torchlit Ghost Brigantine (52x38 -> 156x114 px) ---
const GALLEON_HULL: readonly string[] = [
  '.......................kk...........................',
  '......................kmmk..........................',
  '.....................krmmmk.........................',
  '....................krrrmmmk........................',
  '......................kwowk.........................',
  '.............kkkk.....kwowk.....kkkk................',
  '............kqqqqk....kwowk....kqqqqk...............',
  '...........kqjjjjqk...kwowk...kqjjjjqk..............',
  '..........kqjjmmjjqk..kwowk..kqjjmmjjqk.............',
  '.........kqjjmiimjjqk.kwowk.kqjjmiimjjqk............',
  '.........kqjjmTTmjjqk.kwowk.kqjjmTTmjjqk............',
  '........kqjjjmiimjjjqkkwowkkqjjjmiimjjjqk...........',
  '........kqjjjjmmjjjjqkkwowkkqjjjjmmjjjjqk...........',
  '........kqqjjjjjjjjqqkkwowkkqqjjjjjjjjqqk...........',
  '.........kqqqqqqqqqqk.kwowk.kqqqqqqqqqqk............',
  '..........kqqqqqqqqk..kwowk..kqqqqqqqqk.............',
  '.............kwowk....kwowk....kwowk................',
  '.............kwowk....kwowk....kwowk.....kkkk.......',
  '....kkkkkk...kwowk....kwowk....kwowk....kqqqqk......',
  '...kqqqqqqk..kwowk....kwowk....kwowk...kqjjjjqk.....',
  '..kqqjjjjqqkkkwowkkkkkkwowkkkkkkwowkkkkqjjjjjjqk....',
  '.kqqjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjqk...',
  'kqqqggggggggggggggggggggggggggggggggggggggggggqqqk..',
  'kqqqyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyyqqqk..',
  'kqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqk..',
  '.kqqquuvvqqqquuvvqqqquuvvqqqquuvvqqqquuvvqqqquuqqk..',
  '.kqqquvzzqqqquvzzqqqquvzzqqqquvzzqqqquvzzqqqquvqqk..',
  '..kqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqk...',
  '..kqqqqjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjjqqqqk...',
  '...kqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqk....',
  '....kdddddddddddddddddddddddddddddddddddddddddk.....',
  '.....kdddddddddddddddddddddddddddddddddddddddk......',
  '......kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk.......',
];

const GALLEON_LANTERN_ON: readonly string[] = [
  '...kkkk...',
  '..kgyygk..',
  '.kgyaaygk.',
  '.kgaCCagk.',
  '.kgaCCagk.',
  '.kgyaaygk.',
  '..kgyygk..',
  '...kkkk...',
];

const GALLEON_LANTERN_OFF: readonly string[] = [
  '...kkkk...',
  '..kduudk..',
  '.kduvvudk.',
  '.kduuuudk.',
  '.kduuuudk.',
  '.kduvvudk.',
  '..kduudk..',
  '...kkkk...',
];

// --- Landmark Backdrop: Stone Lighthouse Tower (24x52 -> 72x156 px) ---
const LIGHTHOUSE: readonly string[] = [
  '...........kk...........',
  '..........kggk..........',
  '.........kgyygk.........',
  '........kggyyggk........',
  '.......krrrrrrrrk.......',
  '......krmmmmmmmmrk......',
  '.....krrrrrrrrrrrrk.....',
  '.....kkuuuuuuuuuukk.....',
  '.....kuyaaaafaaayuk.....',
  '.....kuyaaaffaaayuk.....',
  '.....kuyaaaffaaayuk.....',
  '.....kuyaaaafaaayuk.....',
  '....kkkuuuuuuuuuukkk....',
  '...kuvvvvvvvvvvvvvvuk...',
  '...kkuuuuuuuuuuuuuukk...',
  '.....kzzzzzzzzzzzzk.....',
  '.....kzxxzzzzxxzzzk.....',
  '.....kzzzzzzzzzzzzk.....',
  '.....kmmmmmmmmmmmmk.....',
  '.....krmmmmmmmmmmrmk....',
  '.....krrrrrrrrrrrrk.....',
  '....kzzzzzzzzzzzzzzk....',
  '....kzxxzzzzzzzzxxzk....',
  '....kzzzzzzkkzzzzzzk....',
  '....kzzzzzkffkzzzzzk....',
  '....kzzzzzkffkzzzzzk....',
  '....kzzzzzzkkzzzzzzk....',
  '....kmmmmmmmmmmmmmmk....',
  '....krmmmmmmmmmmmmrk....',
  '...krrrrrrrrrrrrrrrrk...',
  '...kzzzzzzzzzzzzzzzzk...',
  '...kzxxzzzzzzzzzzxxzk...',
  '...kzzzzzzzzzzzzzzzzk...',
  '...kzzzzzzxzzxzzzzzzk...',
  '...kmmmmmmmmmmmmmmmmk...',
  '...krmmmmmmmmmmmmmmrk...',
  '..krrrrrrrrrrrrrrrrrrk..',
  '..kzzzzzzzzzzzzzzzzzzk..',
  '..kzzzzzzzzkkzzzzzzzzk..',
  '..kzxxzzzzkwwkzzzzxxzk..',
  '..kzzzzzzkwoowkzzzzzzk..',
  '..kzzzzzzkwoowkzzzzzzk..',
  '..kzzzzzzkwoowkzzzzzzk..',
  '..kuuuuuukwoowkuuuuuuk..',
  '.kuvvvvvvkkkkkkvvvvvvuk.',
  '.kuvvxxvvvvvvvvvvxxvvuk.',
  '.kuuuuuuuuuuuuuuuuuuuuk.',
  'kddddddddddddddddddddddk',
];

// --- Pier Torch Brazier (14x20 -> 42x60 px, 3 frames) ---
const BRAZIER_0: readonly string[] = [
  '......ka......',
  '.....kafk.....',
  '....kafafk....',
  '...kefaaefk...',
  '...kefaaefk...',
  '....keffek....',
  '..kkkuuuukkk..',
  '.kuvvggggvvuk.',
  '..kuvvvvvvuk..',
  '...kkuuuukk...',
  '.....kuuk.....',
  '.....kuuk.....',
  '....kuvvuk....',
  '....kuvvuk....',
  '...kkuvvukk...',
  '..kuvvvvvvuk..',
  '..kuuuuuuuuk..',
  '.kddddddddddk.',
];

const BRAZIER_1: readonly string[] = [
  '.......ka.....',
  '......kafk....',
  '....kaafefk...',
  '...keffaaek...',
  '...kefaaefk...',
  '....keffek....',
  '..kkkuuuukkk..',
  '.kuvvggggvvuk.',
  '..kuvvvvvvuk..',
  '...kkuuuukk...',
  '.....kuuk.....',
  '.....kuuk.....',
  '....kuvvuk....',
  '....kuvvuk....',
  '...kkuvvukk...',
  '..kuvvvvvvuk..',
  '..kuuuuuuuuk..',
  '.kddddddddddk.',
];

const BRAZIER_2: readonly string[] = [
  '.....ka.......',
  '....kafk......',
  '...kefaaak....',
  '...keffaaek...',
  '...kefaaefk...',
  '....keffek....',
  '..kkkuuuukkk..',
  '.kuvvggggvvuk.',
  '..kuvvvvvvuk..',
  '...kkuuuukk...',
  '.....kuuk.....',
  '.....kuuk.....',
  '....kuvvuk....',
  '....kuvvuk....',
  '...kkuvvukk...',
  '..kuvvvvvvuk..',
  '..kuuuuuuuuk..',
  '.kddddddddddk.',
];

// --- Hostile Projectile: Sea-Flare Mortar (12x12 -> 36x36 px) ---
const FLARE_0: readonly string[] = [
  '....kkkk....',
  '..kkppppkk..',
  '.kppmmmmppk.',
  '.kpmfeeempk.',
  'kpmfeaaefmpk',
  'kpmfeaaefmpk',
  'kpmfeaaefmpk',
  '.kpmfeeempk.',
  '.kppmmmmppk.',
  '..kkppppkk..',
  '....kkkk....',
];

const FLARE_1: readonly string[] = [
  '....kppk....',
  '..kpmmmmpk..',
  '.kpmfeeempk.',
  'kpmfeaaefmpk',
  'kpmeaaaaempk',
  'kpmeaaaaempk',
  'kpmeaaaaempk',
  'kpmfeaaefmpk',
  '.kpmfeeempk.',
  '..kpmmmmpk..',
  '....kppk....',
];

let cachedAtlas: SpriteAtlas | null = null;

export function getSpriteAtlas(): SpriteAtlas {
  if (cachedAtlas) return cachedAtlas;
  cachedAtlas = {
    archerIdle: [bakePixelGrid(ARCHER_IDLE_0, 3), bakePixelGrid(ARCHER_IDLE_1, 3)],
    archerDraw: [bakePixelGrid(ARCHER_DRAW_0, 3), bakePixelGrid(ARCHER_DRAW_1, 3)],
    buoy: [bakePixelGrid(BUOY_0, 3), bakePixelGrid(BUOY_1, 3)],
    skiff: [bakePixelGrid(SKIFF_0, 3), bakePixelGrid(SKIFF_1, 3)],
    vaneOpen: bakePixelGrid(VANE_OPEN, 3),
    vaneClosed: bakePixelGrid(VANE_CLOSED, 3),
    vaneTelegraph: bakePixelGrid(VANE_TELEGRAPH, 3),
    corsairIdle: bakePixelGrid(CORSAIR_IDLE, 3),
    corsairTelegraph: bakePixelGrid(CORSAIR_TELEGRAPH, 3),
    bell: [bakePixelGrid(BELL_0, 3), bakePixelGrid(BELL_1, 3)],
    galleonHull: bakePixelGrid(GALLEON_HULL, 3),
    galleonLanternOn: bakePixelGrid(GALLEON_LANTERN_ON, 3),
    galleonLanternOff: bakePixelGrid(GALLEON_LANTERN_OFF, 3),
    lighthouse: bakePixelGrid(LIGHTHOUSE, 3),
    brazier: [bakePixelGrid(BRAZIER_0, 3), bakePixelGrid(BRAZIER_1, 3), bakePixelGrid(BRAZIER_2, 3)],
    seaFlare: [bakePixelGrid(FLARE_0, 3), bakePixelGrid(FLARE_1, 3)],
  };
  return cachedAtlas;
}

/** Draw an articulated 8-bit recurve bow, bowstring, and nocked flaming arrow over the archer rig. */
export function drawArticulatedBow(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  aimAngle: number,
  drawCharge: number,
  isDrawing: boolean,
  focused: boolean,
): void {
  const px = 3;
  const pull = isDrawing ? 6 + drawCharge * 16 : 3;
  const flex = isDrawing ? drawCharge * 6 : 0;

  ctx.save();
  ctx.translate(Math.round(shoulderX), Math.round(shoulderY));
  ctx.rotate(aimAngle);

  // Back aiming arm (pixel-snapped)
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(0, -5, 24, 10);
  ctx.fillStyle = '#315d8f';
  ctx.fillRect(2, -3, 18, 6);
  ctx.fillStyle = '#e8b994';
  ctx.fillRect(19, -3, 5, 6);

  // Bow limbs (upper and lower curved oak + brass tips)
  const tipX = 24 - flex;
  const gripX = 28;
  ctx.strokeStyle = '#0b0e1c';
  ctx.lineWidth = 7;
  ctx.lineCap = 'square';
  ctx.beginPath();
  ctx.moveTo(tipX, -28);
  ctx.quadraticCurveTo(gripX + 7, -14, gripX, 0);
  ctx.quadraticCurveTo(gripX + 7, 14, tipX, 28);
  ctx.stroke();

  ctx.strokeStyle = '#b37547';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(tipX, -27);
  ctx.quadraticCurveTo(gripX + 6, -13, gripX, 0);
  ctx.quadraticCurveTo(gripX + 6, 13, tipX, 27);
  ctx.stroke();

  // Brass bow tips & grip wrap
  ctx.fillStyle = '#ffd15c';
  ctx.fillRect(Math.round(tipX - 2), -30, px * 2, px * 2);
  ctx.fillRect(Math.round(tipX - 2), 25, px * 2, px * 2);
  ctx.fillStyle = '#e6a02e';
  ctx.fillRect(gripX - 2, -4, 5, 8);

  // Bowstring pulled back to nock point
  const nockX = tipX - pull;
  ctx.strokeStyle = focused ? '#7dd3fc' : '#f4e4c1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tipX, -27);
  ctx.lineTo(nockX, 0);
  ctx.lineTo(tipX, 27);
  ctx.stroke();

  // Nocked ember arrow shaft + fletching + glowing arrowhead
  const arrowLen = 36;
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(Math.round(nockX - 1), -3, arrowLen + 2, 6);
  ctx.fillStyle = '#e6c28b';
  ctx.fillRect(Math.round(nockX), -1, arrowLen - 4, 3);
  // Teal/crimson fletching
  ctx.fillStyle = focused ? '#38bdf8' : '#e63956';
  ctx.fillRect(Math.round(nockX), -4, 7, 3);
  ctx.fillRect(Math.round(nockX), 2, 7, 3);
  // Glowing broadhead (brightens at full draw)
  ctx.fillStyle = drawCharge >= 0.85 ? '#ffd15c' : '#ff7a29';
  ctx.fillRect(Math.round(nockX + arrowLen - 7), -3, 7, 7);
  ctx.fillStyle = '#f4e4c1';
  ctx.fillRect(Math.round(nockX + arrowLen - 3), -1, 4, 3);

  ctx.restore();
}

/** Draw a flying crisp pixel-art ember arrow aligned with velocity. */
export function drawPixelArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  powered: boolean,
): void {
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  ctx.rotate(angle);
  // Outline
  ctx.fillStyle = '#0b0e1c';
  ctx.fillRect(-19, -3, 38, 6);
  // Shaft
  ctx.fillStyle = '#e6c28b';
  ctx.fillRect(-17, -1, 30, 3);
  // Fletching feathers
  ctx.fillStyle = powered ? '#38bdf8' : '#e63956';
  ctx.fillRect(-18, -4, 8, 3);
  ctx.fillRect(-18, 2, 8, 3);
  // Ember broadhead
  ctx.fillStyle = powered ? '#7dd3fc' : '#ff7a29';
  ctx.fillRect(10, -4, 8, 8);
  ctx.fillStyle = '#ffd15c';
  ctx.fillRect(14, -2, 5, 4);
  ctx.restore();
}
