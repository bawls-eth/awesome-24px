// The Realm: a small top-down bullet-hell arena, entered through the Realm Gate in the village.
//
// Fully local (nothing here syncs over the network) and drawn with a plain 2D canvas in an overlay,
// the same way the cave overlay works. Everything that moves lives in a fixed-size pool (player
// bolts, enemy bullets, enemies, particles, floating numbers), so a long fight allocates nothing
// per frame, and every sprite is baked to an offscreen canvas once.
//
// Controls (twin-stick): WASD / arrows move, the mouse aims and holds-to-fire (or Space fires toward
// the pointer). On a touch screen the left stick moves and the right stick aims and fires.
//
// Three enemy patterns: Whirlers fire a steady spiral, Snipers fire aimed three-bolt bursts and
// circle you, Bursters drift in and fire rings. Survive waves, bank shards; dying costs 20% of the
// banked shards and sends you back to the village.
//
// URL switches (each `=0` turns one additive layer off and restores the behaviour from before it):
//   ?unlocks=0   unlock-tree passives / Nova II / Dash II (S12)        ?weapons=0  styled `wpn_` weapon items (S12)
//   ?boltart=0   bolt art (code-drawn bolts)                           ?fxart=0    one-shot effect art
//   ?uiicons=0   ability icon art (emoji only)                         ?difficulty=off  wave / world difficulty curve (MMDifficulty)
//   ?focus=0     focus resource (FO2): abilities cost nothing, cooldowns only (as before); no focus bar
//   ?telegraph=0 enemy wind-ups (TG3): tier 3+ world enemies and world bosses fire with no ring/line/cone warning (as before)
// Focus only runs with an active Mad Maze hero (setHeroLevelSource); telegraphs only in the solo world (mode 'world', no dungeon).
// The town's classic arena, co-op (wire format) and duels are unchanged by both.
// Accessibility prefs (AC1, MMAccess.prefs on `pixeltown-access-v1`, re-read once a second): a colour-blind `palette` gives enemy bullets
// that palette's colours (plus a 2 px dark outline while `bulletOutline` is on; with the normal palette, `bulletOutline: false` drops the
// usual dark bullet rim); `flashes: false` drops the red hit vignette and the
// white enemy hit flash. Reduce motion (MMMotion) makes telegraphs static (no pulse or growth). Bullet counts and timings never change.

const RM_SHORT = 540; // logical arena short side; the long side follows the screen's shape
const RM_DV_MIN = 0.5, RM_DV_FILL = 0.6, RM_DV_ZOOM_MAX = 2; // dungeon view (PLAYTEST-REVIEW-3 #4): below RM_DV_MIN of the screen height, show the room at RM_DV_FILL of it (at most RM_DV_ZOOM_MAX x the fitted size)
const RM_PLAYER = { speed: 235, r: 11, hp: 100, fireRate: 7.5, bulletSpeed: 580, bulletLife: 0.85, dmg: 1, iframes: 0.5 };
// Cycle 27 fix B (B3-01, B3-02): bolt hit radius per art id, only for the 14 creatures and 12 bosses whose drawn body is far wider than the type's generic circle
// (generic = 1.3 x type radius + 2: spiral 25, aimed 19, ring 22, boss 47). Each value is the radius that leaves <= 13 % of the drawn opaque pixels outside the
// circle (game/tests/cyc27-hitbox-coverage.test.js measures it). Cycle 28: frost_dragon 72 -> 52, the r50 remake body is smaller (8.7k drawn px vs 14.1k; 52 leaves 10.9 % outside). Player bolts / AoE / lobs / bones only: the hero's hurt circle and every enemy-bullet rule are unchanged.
const RM_HIT_R = Object.assign(Object.create(null), {
  wind_sprite: 59, harpy: 47, wraith_knight: 48, water_elemental: 37, thorn_vine: 41, fire_elemental: 34, giant_spider_queen: 37,
  puffcap: 26, crab_giant: 40, ghoul: 39, ogre: 39, stone_golem: 29, minotaur: 45, golem_lava: 42,
  bone_colossus: 54, inferno_wyrm: 59, crystal_titan: 56, mire_queen: 50,
  lich_king: 73, hydra: 73, treant_elder: 74, sand_titan: 68, frost_dragon: 52, shadow_hydra: 77, clockwork_golem: 68, void_maw: 70
});
const RM_ENEMIES = {
  spiral: { name: 'Whirler', hp: 16, r: 17, shards: 3, color: '#b36bff', speed: 22 },
  aimed: { name: 'Sniper', hp: 8, r: 13, shards: 2, color: '#ff6b6b', speed: 80 },
  ring: { name: 'Burster', hp: 11, r: 15, shards: 2, color: '#ffb347', speed: 48 },
  boss: { name: 'Gloomheart', hp: 120, r: 34, shards: 40, color: '#ff5fa2', speed: 50 },
};
const RM_ENEMY_BULLET_DAMAGE = 8;
// ID-14 (cycle 3 S): draw-only hit pause. A hit of at least RM_HIT_PAUSE_FRAC of max HP holds the last drawn frame for RM_HIT_PAUSE_MS;
// the sim (_update: clock, bullets, timers) keeps running every frame. Off under reduce motion and with ?hitpause=0.
const RM_HERO_FX_T = 0.4; // cycle 29 A8: seconds the hero's roll (dash) / cast (ability) strip plays
const RM_HIT_PAUSE_MS = 50; const RM_HIT_PAUSE_FRAC = 0.12;
// ---- biomes, wanderers and the boss (B3) ----
const RM_BIOMES = [
  { id: 'hollow', name: 'Violet Hollow', border: 'rgba(179,107,255,0.55)', floor: [26, 18, 50], hazard: null, mix: ['aimed', 'ring', 'spiral'], drifter: 'wisp' },
  { id: 'ember', name: 'Ember Waste', border: 'rgba(255,120,60,0.6)', floor: [48, 22, 16], hazard: 'lava', mix: ['ring', 'ring', 'aimed', 'spiral'], drifter: 'cinder' },
  { id: 'frost', name: 'Frost Mire', border: 'rgba(130,200,255,0.6)', floor: [18, 32, 56], hazard: 'ice', mix: ['aimed', 'aimed', 'ring', 'spiral'], drifter: 'puff' },
];
function rmBiomeIndex(wave) { return Math.floor((Math.max(1, wave) - 1) / 3) % RM_BIOMES.length; }
const RM_BOSS_EVERY = 5; // every fifth wave is the boss
const RM_BOSS_HP = 120; const RM_BOSS_HP_TIER = 40;
const RM_HAZARD_R = 46;
const RM_LAVA_DAMAGE = 5; const RM_LAVA_TICK = 0.7; const RM_ICE_SLOW = 0.55;
const RM_DRIFTER_COLORS = { wisp: '#8fb8ff', cinder: '#ffa04a', puff: '#eaf6ff' };
const RM_SHOP_MULT = 8; // shop price = the item's sell value x this
const RM_SHOP_RARE_STACK = 96; // cycle 25 D: with gear stacking on a Rare costs this (was sell 15 x 8 = 120): Uncommon 56 + 2 Commons 48 = 104 already combines into a Rare, so 120 was never worth buying. ?stack=0 keeps 120.
const RM_GC_IDS = ['combine', 'forge', 'epic']; // cycle 25 D: the gear tip ids the save key `gc` may hold (mirrors MMGearCoach.IDS; checked by cyc25-coach-text)
const RM_COMBINE_COUNT = 3; // identical items (same gear, same rarity) fuse into one of the next rarity
const RM_SHOP_UNLOCK = [0, 2, 5]; // best wave needed before the shop stocks Common / Uncommon / Rare
const RM_SHOP_UNLOCK_LV = [1, 4, 8]; // world mode (no waves): the hero level that also unlocks them (either one unlocks; never fewer items than before)
const RM_ED_GHOSTS = 24; const RM_ED_REDUCED = 0.25; // enemy death-ghost pool size; reduced-motion fade seconds
// Shot readability: the player's bolt is a white core with a light outline (solid radius 5 + a soft glow); enemy bullets have a dark
// rim and their own hue per pattern and are never more than 1.3x the player's bolt. At most RM_EB_DRAW enemy bullets are drawn.
const RM_BOLT_R = { player: 5, enemy: 6 };
const RM_AF_RANGE = 380; // AR auto-fire reach (logical px): about the player's bolt range, so it never fires at what it cannot hit
const RM_EB_HUES = [['#ff4f6d', '#ffd0d8'], ['#b46bff', '#ecdcff'], ['#ffa62b', '#fff0c8']]; // aimed (red), spiral (violet), ring (orange)
// cyc7 G: the fast aimed shot moves from pink-red (hue ~350) to orange-red (hue ~13) so the three enemy hues (orange-red / violet / amber)
// separate from red ground decoration; the b17 `ebolt_orb_red` art gets the same shift at bake time (its saturated pixels rotate by
// RM_EB_AIM_ROT degrees, the dark rim stays). `?hitfx=0` keeps the old pink-red (A/B); colour-blind palettes are unchanged.
const RM_EB_AIM_WARM = ['#ff5a2e', '#ffd6c4']; const RM_EB_AIM_ROT = 24;
const RM_EB_DRAW = 320;
// Rotate the hue of the saturated pixels of a baked canvas (S x S) by deg degrees; dark / grey pixels (the rim) keep their colour.
function rmHueRotate(c, S, deg) {
  let im; try { im = c.getImageData(0, 0, S, S); } catch (e) { return false; }
  const d = im.data, sh = deg / 360;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, ch = mx - mn;
    if (ch < 0.25 || l < 0.18) continue; // the dark rim and greys stay
    const s = ch / (1 - Math.abs(2 * l - 1));
    let h = mx === r ? ((g - b) / ch) % 6 : mx === g ? (b - r) / ch + 2 : (r - g) / ch + 4; h = (h / 6 + sh + 1) % 1;
    const q = (1 - Math.abs(2 * l - 1)) * s, x = q * (1 - Math.abs((h * 6) % 2 - 1)), m = l - q / 2, k = Math.floor(h * 6);
    const rgb = k === 0 ? [q, x, 0] : k === 1 ? [x, q, 0] : k === 2 ? [0, q, x] : k === 3 ? [0, x, q] : k === 4 ? [x, 0, q] : [q, 0, x];
    d[i] = Math.round((rgb[0] + m) * 255); d[i + 1] = Math.round((rgb[1] + m) * 255); d[i + 2] = Math.round((rgb[2] + m) * 255);
  }
  c.putImageData(im, 0, 0); return true;
}
// cyc6 G hit feedback: the hit vignette is a warm palette red (#e8643c, about 0.4 alpha at the screen edge) in an ellipse that follows
// the view's aspect, so it reads over blue water and never tints the ground under the hero (the old radial magenta covered ~70% of a
// phone screen); slow enemy bullets (speed < RM_EB_SLOW) carry a 2-dot motion trail and every enemy bullet a larger white core, so a
// moving shot no longer reads as red litter on the ground. `?hitfx=0` restores the old look (A/B).
const RM_HIT_RGB = '232,100,60'; const RM_HIT_EDGE_A = 0.42; const RM_EB_SLOW = 190; const RM_EB_CORE_R = 2.0;
const RM_FIRE_RANGE = 0.95; // world mode: an enemy fires only on screen and within this x the view's half-diagonal of the player
const RM_POOL = { pBullets: 160, eBullets: 420, enemies: 24, particles: 180, texts: 28, bags: 14, drifters: 12, hazards: 5 };
// cyc8 L: ONE factory per pooled kind that is also grown later (setWorld grows the enemy and enemy-bolt pools): objects from two
// different literals never share a hidden shape, even with the same fields. Every field the object ever gets is declared here.
const RM_NEW_ENEMY = () => ({ active: false, type: 'aimed', x: 0, y: 0, hp: 0, maxHp: 0, t: 0, cd: 0, cd2: 0, angle: 0, flash: 0, ax: 0, ay: 0, dir: 1, phase: 0, invuln: 0,
      provT: 0, _hsc: 1, _hp0: 0, slowT: 0, slowF: 1, boneT: 0, status: null, _stm: null, _stNext: Infinity, _stAcc: 0, fireMul: 1, _pipAt: -9, _pipN: 0, _pipMore: 0, _tg: 0, _tgW: 0, _tgP: 0, _tgA: 0, dg: null, _at: undefined,
      spdMul: 1, dmgMul: 1, xpMul: 1, shardMul: 1, art: null, bossArt: null, zid: -1, evid: null, campId: null, bossName: null, bossTier: 0, diff: null, zone: undefined, rad: 0, cre: null, tame: null,
      _px: 0, _py: 0, _mvT: -9, _dir: 'down', _flip: false, _key: '', _ka: '', _t0: 0, _pcd: 0, _atSeen: -9, _lt: 0, // enemy art state: written by the `_at === undefined` guard before any read (_lt 0: `e.t < e._lt` is false, as with no value)
      _bk: undefined, _bn: undefined, _bt: -9, _ht: -9, _pcd2: 0, _pfl: 0, _hSeen: -9, _aSeen: -9, _bSeen: -9, _pipIds: undefined, // boss art state (same guard) + status pips
      tier: undefined, _sl: undefined, rushStep: undefined, elite: undefined, did: undefined, lx: undefined, ly: undefined }); // set by the world / dungeon on some enemies only (never reset by spawnEnemy: unchanged)
const RM_NEW_EBOLT = () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, kind: 0, ea: null, ok: null, oa: null, on: null, rl: 0, dm: 1 }); // ok/oa/on: the owner's type, art id and boss name; rl/dm: set by fireEnemyBullet on every shot

// ---- progression (B2) ----
const RM_MAX_LEVEL = 20;
const RM_HP_PER_LEVEL = 8;
const RM_BACKPACK_OLD = 24; // cycle 26 S: the classic pack size (?stack=0, the Town page, every tab before cycle 26); RM_BACKPACK is set below, after RM_STACK_ON
const RM_RARITIES = [
  { id: 'common', name: 'Common', mult: 1, color: '#c9d1d9', sell: 3 },
  { id: 'uncommon', name: 'Uncommon', mult: 1.6, color: '#7ee787', sell: 7 },
  { id: 'rare', name: 'Rare', mult: 2.4, color: '#79c0ff', sell: 15 },
  { id: 'epic', name: 'Epic', mult: 3.6, color: '#d2a8ff', sell: 30 }, // only made by combining 3 Rares (never dropped or sold in the shop)
];
// slot: weapon | charm | ring. Each item adds `stat` x rarity multiplier.
const RM_ITEMS = [
  { id: 'sparkwand', slot: 'weapon', name: 'Spark Wand', icon: '🪄', stat: 'dmg', amount: 0.5, text: 'damage' },
  { id: 'quickwand', slot: 'weapon', name: 'Quickfire Wand', icon: '⚡', stat: 'rate', amount: 1.5, text: 'shots/s' },
  { id: 'heartcharm', slot: 'charm', name: 'Hearty Charm', icon: '💖', stat: 'hp', amount: 12, text: 'max HP' },
  { id: 'swiftcharm', slot: 'charm', name: 'Swift Charm', icon: '👟', stat: 'speed', amount: 18, text: 'speed' },
  { id: 'luckring', slot: 'ring', name: 'Lucky Ring', icon: '💍', stat: 'shards', amount: 0.12, text: 'shard bonus', pct: true },
  { id: 'scholarring', slot: 'ring', name: 'Scholar Ring', icon: '📘', stat: 'xp', amount: 0.12, text: 'XP bonus', pct: true },
  { id: 'wardring', slot: 'ring', name: 'Warding Ring', icon: '🛡️', stat: 'iframes', amount: 0.1, text: 's safe time' },
];
const RM_ITEM_BY_ID = Object.create(null); // no inherited keys like __proto__ / constructor
RM_ITEMS.forEach((i) => { RM_ITEM_BY_ID[i.id] = i; });
const RM_SLOTS = ['weapon', 'charm', 'ring'];
const RM_BAG_CHANCE = 0.3;
const RM_XP = { spiral: 7, aimed: 4, ring: 5, boss: 100 };
const RM_ABILITIES = [
  { id: 'dash', key: 'q', icon: '💨', name: 'Dash', level: 1, cd: 3 },
  { id: 'nova', key: 'e', icon: '💥', name: 'Nova', level: 3, cd: 8 },
  { id: 'shield', key: 'r', icon: '🛡️', name: 'Shield', level: 5, cd: 14 },
  { id: 'overdrive', key: 'f', icon: '🔥', name: 'Overdrive', level: 7, cd: 20 },
];
// cycle 29 A3: the curve lives in shared/mm-xp-curve.js (one source with MMProfile.realmNeed); the inline line is only the fallback for a page without the module (Lv 1..9 identical)
function rmXpNeeded(level) { return typeof MMXpCurve !== 'undefined' && MMXpCurve && MMXpCurve.need ? MMXpCurve.need(level) : 30 + 20 * (level - 1); }
const RM_LV_FLOOR_S = 15; // ID-68: seconds of world play (arena clock) before the first-level floor applies
const RM_SIG_KINDS = ['dash-volley', 'drain-orb', 'oath-shield', 'rage-slam', 'thorn-bloom', 'bone-guard', 'volley']; // class signature kinds (setHeroSignature)
const RM_WAVE_PAUSE = 2.4; // seconds between waves (shows the banner)
// Weapon styles (setHeroWeapon, MMWeapons/MMProjectile/MMFxDraw). Saved `wpn_<style>` ids the build does not know yet are kept as inert items.
const RM_WPN_ID = /^wpn_[a-z_]{3,24}$/;
const RM_WPN_CAP = 40; // live styled bolts per hero
const RM_WPN_ST = ['slowed', 'weak', 'dazed', 'armorBroken', 'curse', 'bleed', 'rooted', 'marked']; // bolt `st` = index + 1 (0 = none); applied by the status wiring
const RM_BOLT_D = { player: 26, enemy: 24 }; // art bolt draw sizes in px (enemy never above 1.3x the player bolt)
const RM_SPARK_MAX = 24, RM_SPARK_LIFE = 0.25;
const RM_FX_MAX = 16; // live one-shot effect sprites (setFxArt)
// G11 player splash (GEAR-DROPS-BUILD-PLAN d): FX / text for at most 24 events a frame (extras still deal damage), one combined number per event at most
// 6 a second and only while <= 22 texts are live; code rings come from a fixed pool. Kill switches ?splash=0 and ?gear=0 (no splash at all).
const rmSame = (x, y) => x === y || (x !== x && y !== y); // P2: what a `${x}` string compare said for numbers, without building strings
const RM_VENOM_ST = Object.freeze({ sec: 3, src: 'wpn' });
const RM_LOW_DMG_GAP = 1 / 12, RM_LOW_TXT_MUL = 2; // P2: low graphics tier damage-text throttle (plain numbers at most 12/s; splash numbers half as often)
const RM_BS = { r: 0, frac: 0, inner: 0, edge: 0, max: 0 }; // cycle 27: one reused Blast spec (no per-stats allocation)
const RM_SPLASH_BOOM_R = 36; // cycle 27: the small explosion starts at r 36 (was 40), so a Blast build's burst shows from its first tier
const RM_SPLASH_FX = 24, RM_SPLASH_TXT_GAP = 1 / 6, RM_SPLASH_TXT_MAX = 22, RM_SPLASH_RINGS = 12, RM_SPLASH_COL = '#ffb36b';
const RM_SPARK_CLASS = { ranger: 'a', bruiser: 'a', berserker: 'a', punk: 'a', rogue: 'a', paladin: 'a', frostcaller: 'b', herald: 'b', druid: 'b', warlock: 'c', necromancer: 'c', trickster: 'c', gravetender: 'c', shadowpaw: 'c' };
const RM_EB_ROT = { ebolt_shard: 1, ebolt_arrow: 1, ebolt_fire: 1, ebolt_frost: 1, ebolt_laser_h: 1, ebolt_skull: 0 };
const RM_WPN_COLOR = { dot: '#ffe27a', arrow: '#f3d9a4', shard: '#9fe3ff', orb: '#c59bff', star: '#ffd24a', blade: '#e6edf3', page: '#fff3c4', axe: '#ff9a6a', hammer: '#ffcf5a', fist: '#ffb38a', ray: '#7ee7ff' };
// URL kill switches (S12): ?unlocks=0 turns off the unlock-tree passives / Nova II / Dash II, ?weapons=0 the styled weapon items.
// rmFlag(name) -> '0' when ANY ?name= value is 0 (a kill switch always wins, duplicates and %-encoding included), '1' when any is 1, else null.
// The one parser for these switches: realm.js, dungeon.js and realm-world.js all read ?gear= / ?forge= through it (review F15).
function rmFlag(name) {
  try {
    if (typeof location === 'undefined' || typeof URLSearchParams === 'undefined') return null;
    const vs = new URLSearchParams(location.search || '').getAll(name).map((v) => String(v).trim());
    return vs.indexOf('0') >= 0 ? '0' : vs.indexOf('1') >= 0 ? '1' : null;
  } catch (e) { return null; }
}
function rmFlagOff(name) { return rmFlag(name) === '0'; }
// ID-56 (cycle 12 S, spec U cycle 11 in design/IDEAS.md): the shop "saving for" pin. Device pref `mm-shop-pin` = {"v":1,"id":"<item>:<rarity>"}
// in localStorage, never in pixeltown-save-v1. Missing, unreadable or malformed = no pin. Shared by the Town Realm and the Mad Maze page.
const RM_PIN_KEY = 'mm-shop-pin';
function rmShopPinGet() {
  try {
    const o = JSON.parse(localStorage.getItem(RM_PIN_KEY) || 'null');
    return o && typeof o === 'object' && o.v === 1 && typeof o.id === 'string' && /^[A-Za-z0-9_-]{1,40}:\d{1,2}$/.test(o.id) ? o.id : null;
  } catch (e) { return null; }
}
function rmShopPinSet(id) {
  try { if (id) localStorage.setItem(RM_PIN_KEY, JSON.stringify({ v: 1, id })); else localStorage.removeItem(RM_PIN_KEY); } catch (e) { /* storage blocked: the pin lasts this visit only */ }
}
// This file's folder (for shared modules and UI art), from the <script> tag that loaded it; '' when unknown (no art, no loader).
const RM_DIR = (function () { try { const s = typeof document !== 'undefined' && document.currentScript && document.currentScript.src; return s ? String(s).replace(/[?#].*$/, '').replace(/[^/]*$/, '') : ''; } catch (e) { return ''; } })();
// Shared modules the arena layers need (FO2 mm-focus, TG3 mm-access + mm-telegraph; mm-telegraph reads MMAccess, so it loads last): a page that does not list one gets it here (ordered, async=false). Every use checks
// `typeof`, so the arena runs exactly as before until (or unless) they load. A page that already has the module loads nothing.
(function rmLoadShared() {
  try {
    if (typeof document === 'undefined' || !RM_DIR || !document.head || typeof window === 'undefined') return;
    [['MMAccess', 'mm-access.js'], ['MMFocus', 'mm-focus.js'], ['MMTelegraph', 'mm-telegraph.js']].forEach((m) => {
      if (typeof window[m[0]] !== 'undefined' || document.querySelector(`script[src*="${m[1]}"]`)) return;
      const s = document.createElement('script'); s.src = RM_DIR + 'shared/' + m[1]; s.async = false; document.head.appendChild(s);
    });
  } catch (e) { /* the arena never depends on these */ }
})();
const RM_UI_ART = RM_DIR ? RM_DIR + 'assets/arcane/b19-ui-icons/ui/' : ''; // b19 UI art (focus bar frame + icon)
// b29 gear-tier UI icons (provisional batch): 16 px tier badges, stat and affix icons beside text that always stays (code fallback: a failed image
// is removed). ?art=0 or ?uiicons=0 = text only.
const RM_GEAR_UI = RM_DIR && !rmFlagOff('art') && !rmFlagOff('uiicons') ? RM_DIR + 'assets/arcane/b29-gear-tiers/ui/' : '';
const RM_GEAR_UI_RE = /^ui_(tier_badge_([1-9]|1[0-2])|stat_(crit|splash|resist|leech|regen|range)|affix_(keen|blast|venom|swift|reach|leech|pierce|vital|ward|fleet|resist|mend))$/; // MMArt.GEAR_UI_RE
// Damage numbers (S14): crits gold, marked pink (MMStatus colours), armorBroken purple; everything else stays white.
const RM_DMG_COL = { plain: '#fff', crit: '#ffd24a', marked: '#ff8fa8', armorBroken: '#b77bff' };
const RM_PIP_MAX = 3, RM_PIP_PX = 8; // at most 3 status pips over an enemy; more collapse into "+n"
// Telegraphs (TG3): MMTelegraph shape -> code on the pooled enemy (0 = none). Sprites are baked once per colour (no per-frame paths).
const RM_TG_CODE = { ring: 1, line: 2, cone: 3 };
const RM_TG_LINE = 220, RM_TG_CONE = 0.42; // aimed line length (px) and cone half-angle (rad; the boss fan is 0.72 wide)
const RM_ST_ICON_PX = 24; // HUD status icon size in css px (was 20; PLAYTEST-REVIEW-2 #11: readable at a glance)
// Focus (FO2): ability id -> MMFocus cost id (Dash 0, Nova 25, Shield 30, Overdrive 40, Signature 40). Cooldowns are kept on top.
const RM_FOCUS_ID = { dash: 'dash', nova: 'nova', shield: 'shield', overdrive: 'overdrive', sig: 'signature' };
function rmInertDef(id) {
  if (RM_ITEM_BY_ID[id]) return RM_ITEM_BY_ID[id];
  const arm = id.slice(0, 4) === 'arm_'; // an `arm_` armor id kept by a page without MMGear or under ?gear=0
  const name = id.slice(4).split('_').filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ').slice(0, 24) || (arm ? 'Armour' : 'Weapon');
  const def = { id, slot: 'none', name, icon: arm ? '🛡️' : '🗡️', stat: 'none', amount: 0, text: 'not usable yet', inert: true };
  RM_ITEM_BY_ID[id] = def; // lookup only: never in RM_ITEMS, so never dropped or sold in the shop
  return def;
}
// Styled weapon items (S12): the 26 MMWeaponItems `wpn_<style>` defs become real weapon-slot items (dmg +0.45 x rarity, a sidegrade of the
// Spark Wand) whose style drives setHeroWeapon. Only when mm-weapon-items.js is on the page and not ?weapons=0; otherwise saved wpn_ ids stay
// the inert items above. RM_BASE_ITEMS keeps the 7 classic items for every classic pool (death cache, wave bags, the classic shop).
const RM_BASE_ITEMS = RM_ITEMS.slice();
const RM_WPN_ITEMS = [];
(function rmRegisterWeapons() {
  if (rmFlagOff('weapons') || typeof MMWeaponItems === 'undefined' || typeof MMWeapons === 'undefined' || !MMWeaponItems || !Array.isArray(MMWeaponItems.ITEMS)) return;
  MMWeaponItems.ITEMS.forEach((it) => {
    if (!it || typeof it.id !== 'string' || !RM_WPN_ID.test(it.id) || RM_ITEM_BY_ID[it.id] || typeof it.style !== 'string' || typeof it.family !== 'string') return;
    const def = { id: it.id, slot: 'weapon', name: String(it.name || it.style).slice(0, 24), icon: typeof it.icon === 'string' && it.icon ? it.icon : '🗡️', art: typeof it.art === 'string' && it.art ? it.art : null,
      stat: 'dmg', amount: 0.45, text: 'damage', style: it.style, family: it.family, wpn: true };
    RM_ITEMS.push(def); RM_ITEM_BY_ID[def.id] = def; RM_WPN_ITEMS.push(def);
  });
})();
// Tiered gear (GEAR-DROPS-BUILD-PLAN G7/G8). Item entries gain the additive fields `t` (tier 1-12) and `a` (uint32 affix seed, T7+ only); the save gains
// `eq.armor`, `gv` (1 = this save has seen tiered gear) and `gp` ({b, d} pity counters). rmCleanSave KEEPS all of them on every page, with or without
// MMGear and under ?gear=0, so a tab of this build (or later) never erases them; only their effect is switched: RM_GEAR_ON = MMGear on the page and not
// ?gear=0 (the kill switch). Off: no armor slot, `arm_` ids are inert items, `t`/`a` are ignored (classic T0 formulas), no affixes / resist / leech / regen.
// (A build older than G7 does not know these fields and its cleaner strips them: that is why G7 ships one deploy before any drop creates them.)
// Armor `arm_<family>_<band>` defs are lookup-only (never in RM_ITEMS / RM_BASE_ITEMS: never dropped by the classic pools or stocked by the shop).
const RM_ARM_ID = /^arm_[a-z]{3,8}_[a-z]{3,10}$/; // MMGear.GEAR_ID_RE
const RM_GEAR_ON = !rmFlagOff('gear') && typeof MMGear !== 'undefined' && !!MMGear && typeof MMGear.clean === 'function';
// GW one-deploy gate (review F3, the G7 pattern): builds older than GW strip `dust`, `f` and `sig`, so the gear-fixsave deploy only KEPT them (rmCleanSave /
// rmMergeSave) while nothing created them. That deploy is on master now (every live tab keeps them), so P2 flips the default ON: the Forge
// (salvage -> dust, reforge -> f), T12 boss signatures (`sig`) on new drops (realm-world.js / dungeon.js SIG_ON) and the sig-only "Dread pair" set all
// follow RM_FORGE_ON. ?forge=0 is the kill switch (always wins), ?forge=1 still forces it on; ?gear=0 wins over both.
const RM_FORGE_DEFAULT_ON = true;
const RM_FORGE_ON = !rmFlagOff('gear') && (rmFlag('forge') === '1' || (RM_FORGE_DEFAULT_ON && rmFlag('forge') !== '0'));
// Cycle 17 gear stacking (owner: "Realm should stack armour and weapon upgrades"): every gear source (armor piece, rolled + forged affixes, set bonuses)
// is summed by MMGearStack.stack and the weapon power affixes are soft-capped over the WHOLE build (knee = the old per-item caps), so a forged affix or
// the Dread pair boost is no longer trimmed to 0. ?stack=0 (or ?gear=0, or no mm-gear-stack.js) = the old path exactly. No save field is involved.
const RM_STACK_ON = RM_GEAR_ON && !rmFlagOff('stack') && typeof MMGearStack !== 'undefined' && !!MMGearStack && typeof MMGearStack.stack === 'function';
// cycle 27 (owner: "dust is the real wall"): the dust faucet (MMGearForge.faucetDust: boss / chest / dungeon / Trial / quest / mob-mote dust, see
// beta/cycle27-dust.md). ?dust=0 turns it all off = today's behaviour exactly (dust only from salvage). It needs the forge (forgeOn) anyway, so the
// Town page (no forge module) and ?forge=0 / ?gear=0 never pay it.
const RM_DUST_ON = !rmFlagOff('dust');
// the UTC day of the faucet's daily soft caps; ?qdate=YYYY-MM-DD only under ?test=1 (the same pin the daily quests use)
function rmDustDay() {
  try { const m = /[?&]qdate=(\d{4}-\d{2}-\d{2})(&|$)/.exec(location.search); if (m && /[?&]test=1(&|$)/.test(location.search)) return m[1]; } catch (e) { /* no location: today */ }
  return new Date().toISOString().slice(0, 10);
}
// cycle 26 S (owner: 'En large bag size'): items you can carry (extras are sold for shards on pickup). 60 with stacking on (the Mad Maze Realm);
// ?stack=0 and the Town page (no mm-gear-stack.js) keep 24 exactly. Overflow past 24 is mirrored in `realmBag` (rmBagKeepOf) so an older 24-slot tab cannot lose it.
const RM_BACKPACK = RM_STACK_ON ? 60 : RM_BACKPACK_OLD;
// Cycle 24 (owner: "3 cursed robes should combine and add more stats from rare to epic" + "Also add rings and charms that do the same"): with gear
// stacking on, Epic armour gets MMGear.armorStats' epic extras (guard +2 instead of +1, family resist x1.10) and an Epic charm / ring gets one extra stat
// on top of its rarity-scaled value (RM_EPIC_EXTRA). ?stack=0 (RM_STACK_ON false) = the old numbers exactly; no save field (rarity is stored).
// cycle 24: compact numbers for very large values (no DPS cap): below 10 000 the old text exactly, then 12.5K / 3.2M / 4.1B.
function rmCompact(v) {
  const n = Number(v); if (!Number.isFinite(n)) return '0';
  const a = Math.abs(n); if (a < 1e4) return String(n);
  const [d, u] = a >= 1e9 ? [1e9, 'B'] : a >= 1e6 ? [1e6, 'M'] : [1e3, 'K'];
  return `${n < 0 ? '-' : ''}${Math.round(a / d * 10) / 10}${u}`;
}
function rmShopPrice(r) { const rar = RM_RARITIES[r]; return RM_STACK_ON && r === 2 ? RM_SHOP_RARE_STACK : rar.sell * RM_SHOP_MULT; } // cycle 25 D: the one shop price rule (stack on: Rare 96)
function rmArmorStats(id, t, r) { return MMGear.armorStats(id, t, r, RM_STACK_ON ? { epic: true } : undefined); }
const RM_EPIC_EXTRA = Object.freeze({
  heartcharm: Object.freeze({ key: 'mend', v: 0.3, text: '+0.3 HP/s regen' }), // through the MMGearStack mend curve (knee 1.2, ceiling 1.38)
  swiftcharm: Object.freeze({ key: 'iframes', v: 0.05, text: '+0.05 s safe time' }),
  luckring: Object.freeze({ key: 'xp', v: 0.05, text: '+5% XP bonus' }),
  scholarring: Object.freeze({ key: 'shards', v: 0.05, text: '+5% shard bonus' }),
  wardring: Object.freeze({ key: 'guard', v: 1, text: '+1 guard' }), // through the MMGearStack guard curve (knee 11, ceiling 12.65)
});
const RM_EPIC_R = 3;
function rmEpicExtra(it) { return RM_STACK_ON && it && it.r === RM_EPIC_R && !it.t && Object.prototype.hasOwnProperty.call(RM_EPIC_EXTRA, it.id) ? RM_EPIC_EXTRA[it.id] : null; }
// cycle 25 (cycle 24 unresolved): the promised cooldown extras, ON TOP of the cycle 24 extra. Swift Charm Epic: dash cooldown x0.95; Scholar Ring Epic: every
// other skill's cooldown (Nova, Shield, Overdrive, the class signature) x0.95. Small, and _abCd clamps the result to hard floors (the Dash's 1 s and the
// guest's 2.4 s; a skill never below RM_SKILL_CD_FLOOR nor, for a co-op guest, the cooldown the host enforces). Stacking on, Epic, untiered only.
const RM_EPIC_CD = Object.freeze({
  swiftcharm: Object.freeze({ cd: 'dash', mul: 0.95, text: '-5% dash cooldown' }),
  scholarring: Object.freeze({ cd: 'skill', mul: 0.95, text: '-5% skill cooldown' }),
});
const RM_SKILL_CD_FLOOR = 1, RM_GUEST_SKILL_CD = Object.freeze({ nova: 6.4, shield: 11, overdrive: 16 }); // = realm-team.js host-side guest cooldowns
function rmEpicCd(it) { return rmEpicExtra(it) && Object.prototype.hasOwnProperty.call(RM_EPIC_CD, it.id) ? RM_EPIC_CD[it.id] : null; }
function rmEpicText(it) { const ex = rmEpicExtra(it); if (!ex) return ''; const c = rmEpicCd(it); return ex.text + (c ? ', ' + c.text : ''); } // the row / total text
const RM_SPLASH_ON = RM_GEAR_ON && !rmFlagOff('splash') && typeof MMSplash !== 'undefined' && !!MMSplash && typeof MMSplash.pick === 'function'; // G11 player splash
const RM_ARMOR_ICON = { light: '🦺', robe: '👘', heavy: '🛡️' };
(function rmRegisterArmor() {
  if (!RM_GEAR_ON || !MMGear.ARMOR_IDS) return;
  MMGear.FAMILY_KEYS.forEach((fam) => (MMGear.ARMOR_IDS[fam] || []).concat((MMGear.SIG_BY_FAMILY || {})[fam] || []).forEach((id) => {
    if (!RM_ARM_ID.test(id) || RM_ITEM_BY_ID[id]) return;
    RM_ITEM_BY_ID[id] = { id, slot: 'armor', name: String(MMGear.ARMOR_NAMES[id] || id).slice(0, 24), icon: RM_ARMOR_ICON[fam] || '🛡️', art: MMGear.ARMOR_ART[id] || null, stat: 'armor', amount: 0, text: 'armor', family: fam, arm: true };
  }));
  RM_SLOTS.push('armor'); // the 4th slot exists only with MMGear (and not ?gear=0)
})();
const RM_EQ_KEYS = ['weapon', 'charm', 'ring', 'armor']; // every eq key the cleaner keeps (eq.armor survives ?gear=0 / pages without MMGear)
// Item tier `t` and affix seed `a` as stored: t an integer 1-12 on sparkwand / wpn_ / arm_ ids only (never quickwand: fire-rate stacking); a uint32 >= 1 on T7+.
// MMGear.clean does it when present (it also clamps arm_ tiers into their band); the fallback keeps the same rules without the band table.
function rmCleanGear(id, r, raw, aliasT) {
  if (typeof MMGear !== 'undefined' && MMGear && typeof MMGear.clean === 'function') {
    const c = MMGear.clean({ n: 1, id, r, t: Number.isInteger(raw.t) ? raw.t : aliasT, a: raw.a });
    return c && c.id === id ? { t: c.t || 0, a: c.a || 0 } : { t: 0, a: 0 };
  }
  const tv = Number.isInteger(raw.t) ? raw.t : aliasT;
  const t = Number.isInteger(tv) && tv >= 1 && tv <= 12 && (id === 'sparkwand' || RM_WPN_ID.test(id) || RM_ARM_ID.test(id)) ? tv : 0;
  const a = t >= 7 && Number.isInteger(raw.a) && raw.a >= 1 && raw.a <= 4294967295 ? raw.a : 0;
  return { t, a };
}
// GW (additive): `sig` (a T12 weapon's boss signature affix id, GB) and `f` ({ id, v }: the one forged affix, MMGearForge, t >= 7 only) on an item, and
// `dust` (forge currency) on the save. Kept by every page (with or without the gear modules, and under ?gear=0) so no tab ever erases them; only
// their effect is switched. The fallbacks mirror MMGear.SIG_AFFIX_IDS / MMGearAffix.IDS for pages without those modules (the Town page).
const RM_SIG_IDS = ['ward', 'blast', 'venom', 'leech', 'pierce'];
const RM_AFFIX_IDS = ['keen', 'blast', 'venom', 'swift', 'reach', 'leech', 'pierce', 'vital', 'ward', 'fleet', 'resist', 'mend'];
function rmCleanSig(id, t, a, sig) {
  if (t !== 12 || !a || typeof sig !== 'string') return '';
  if (typeof MMGear !== 'undefined' && MMGear && typeof MMGear.clean === 'function') { const c = MMGear.clean({ n: 1, id, r: 0, t, a, sig }); return c && c.sig ? c.sig : ''; }
  return (id === 'sparkwand' || RM_WPN_ID.test(id)) && RM_SIG_IDS.indexOf(sig) >= 0 ? sig : '';
}
// cycle 24 (forge levels): `l` = the perk level, kept on a weapon item (cycle 25: and on an armour item; id given) as an integer 2..RM_PERK_LV_MAX (= MMGearForge.MAX_LEVEL);
// absent / 1 / hostile -> no `l` (level 1), so an old item stays byte-identical. The stored v stays the level-1 value.
const RM_RATE_CAP = 20, RM_SAFE_MAX = 1e9; // cycle 24: shots/s ceiling of the gear swift (surplus -> damage) and the numeric safety bound
// cycle 25 L (late-game difficulty for uncapped DPS): enemy / boss HP x MMGearStack.hpScale(threat ratio), the ratio of the build's power to the same
// build without forge LEVELS (1 with no levels: today's numbers exactly). The player's stats are never touched; rewards (shards / XP / loot) are paid from
// the enemy type and zone, never from HP, so they stay tied to the unscaled enemy. Off with ?scale=0, ?stack=0 (RM_STACK_ON false) and in duels.
const RM_SCALE_ON = RM_STACK_ON && !rmFlagOff('scale') && typeof MMGearStack.hpScale === 'function' && typeof MMGearStack.threat === 'function';
const RM_PERK_LV_MAX = 50; // = MMGearForge.MAX_LEVEL (a save-format bound; the DPS has no cap, the cost is the limiter)
// cycle 25 (owner: "Fix armour upgrade levels"): with gear stacking on, ARMOUR forged perks level too (MMGearForge's optional { armor: true }); ?stack=0 = none.
const RM_FOPT = RM_STACK_ON ? Object.freeze({ armor: true }) : undefined;
// cycle 29 A1: soft ceiling on the armour-LEVEL excess of Vital (+75% knee, +125% ceiling) and Ward (guard 12 knee, 18 ceiling): identity up to the knee, strictly rising, never above the ceiling (cycle28-lategame A)
function rmLvKnee(x, k, c) { x = Number.isFinite(x) ? Math.max(0, x) : 0; return x <= k ? x : k + (c - k) * Math.min(1 - 1e-9, 1 - Math.exp(-(x - k) / (c - k))); }
const RM_ARM_LV_KEYS = Object.freeze(['vital', 'ward', 'fleet', 'resist', 'mend']); // the armour perks; their level excess is added after MMGearStack (see _calcStatsNow) // = MMGearForge.MAX_LEVEL (a save-format bound; the DPS has no cap, the cost is the limiter)
const rmLvOf = (p) => (p && typeof p === 'object' && Number.isInteger(p.l) && p.l >= 2 && p.l <= RM_PERK_LV_MAX ? p.l : 1);
function rmCleanForged(t, f, id) {
  if (!(t >= 7) || !f || typeof f !== 'object' || Array.isArray(f) || typeof f.id !== 'string') return null;
  const ok = typeof MMGearAffix !== 'undefined' && MMGearAffix && MMGearAffix.AFFIXES ? Object.prototype.hasOwnProperty.call(MMGearAffix.AFFIXES, f.id) : RM_AFFIX_IDS.indexOf(f.id) >= 0;
  const v = Number(f.v);
  if (!ok || !(typeof f.v === 'number' && Number.isFinite(v) && v > 0 && v <= 100)) return null;
  const o = { id: f.id, v: Math.round(v * 1000) / 1000 };
  if (typeof id === 'string' && Number.isInteger(f.l) && f.l >= 2 && f.l <= RM_PERK_LV_MAX) o.l = f.l;
  return o;
}
// cycle 19: `fx` = up to 2 more forged perks (MMGearForge.MAX_PERKS - 1), kept only next to a valid `f`; each entry passes rmCleanForged, ids are distinct
// and differ from f.id. Anything else (not an array, junk entries, duplicates, a third entry) is dropped; an item without fx stays byte-identical.
const RM_FORGED_X_MAX = 2;
function rmCleanForgedX(t, fx, f, id) {
  if (!f || !Array.isArray(fx)) return null;
  const out = [], seen = [f.id];
  for (let i = 0; i < fx.length && i < 8 && out.length < RM_FORGED_X_MAX; i++) {
    const c = rmCleanForged(t, fx[i], id);
    if (c && seen.indexOf(c.id) < 0) { seen.push(c.id); out.push(c); }
  }
  return out.length ? out : null;
}
// cycle 19 (owner: "combine should be per type of item") + cycle 24 (owner: "Rarity shouldn't matter on combine and should always combine into highest
// stat even if combined on lower stat item"): the pure Combine plan. With perType on (gear stacking) ANY RM_COMBINE_COUNT items of the same slot type
// (weapon / armor / charm / ring) combine, whatever their rarity and tier: the tapped item plus the two weakest other items of that type (unequipped
// first). The SURVIVOR is the best of those three (rmCombineRank: rarity, then tier, then its own stat total, then one the hero can wear (opts.canWear),
// then the lowest uid), whichever row was tapped; it keeps everything of its own and moves one rarity up. A trio whose best is already the top rarity
// does not run (blocked: 'epic', so nothing is consumed for nothing). Inert items never combine. perType false (?stack=0): the old rule exactly (identical
// id, rarity and tier; the survivor is the equipped copy, else the tapped one). -> { keep, spend, group, to, blocked? } or null.
const RM_TOP_R = 3;
const RM_COMBINE_WEAR_STEP = 1; // cycle 25: a wearable piece survives over an unwearable best when it is at most this many rarity steps below it
function rmCombineStat(x) { // the item's own stat total for the survivor rank: its sell value plus every forged perk level (cycle 24)
  let s = 0; try { s = rmSellValue(x) || 0; } catch (e) { s = 0; }
  [x.f].concat(Array.isArray(x.fx) ? x.fx : []).forEach((p) => { if (p && typeof p === 'object') s += rmLvOf(p); });
  return s;
}
function rmCombineRank(a, b, canWear) { // > 0 when a is better than b
  const w = (x) => { try { return canWear && canWear(x) ? 1 : 0; } catch (e) { return 0; } };
  // cycle 25 (D econ study, owner: "always combine into highest stat"): the STAT total ranks first (a T12 Common beats a T3 Rare), then rarity, tier,
  // wearability, the lowest uid. The result is still the survivor one rarity up (capped: Epic).
  return (rmCombineStat(a) - rmCombineStat(b)) || (a.r - b.r) || ((a.t || 0) - (b.t || 0)) || (w(a) - w(b)) || (b.n - a.n);
}
// cycle 25: a forged / levelled piece (f / fx / l) is kept out of the fodder while a plain piece of the type can be spent instead
function rmCombineForged(x) { return !!(x && (x.f || (Array.isArray(x.fx) && x.fx.length))); }
function rmCombinePlan(items, uid, eqUids, perType, opts) {
  if (!Array.isArray(items)) return null;
  const it = items.find((x) => x && x.n === uid);
  const def = it ? RM_ITEM_BY_ID[it.id] : null;
  if (!it || !def || def.inert || !(Number.isInteger(it.r) && it.r >= 0 && it.r < RM_RARITIES.length)) return null;
  const eqs = eqUids && typeof eqUids.has === 'function' ? eqUids : new Set(Array.isArray(eqUids) ? eqUids : []);
  if (!perType) { // ?stack=0: the old identical-item rule, exactly
    if (it.r >= RM_RARITIES.length - 1) return null;
    const group = items.filter((x) => { const d = x ? RM_ITEM_BY_ID[x.id] : null; return !!d && !d.inert && x.r === it.r && (x.t || 0) === (it.t || 0) && x.id === it.id; });
    if (group.length < RM_COMBINE_COUNT) return null;
    const keep = group.find((x) => eqs.has(x.n)) || it;
    const rest = group.filter((x) => x !== keep).map((x, i) => ({ x, i }));
    rest.sort((a, b) => ((eqs.has(a.x.n) ? 1 : 0) - (eqs.has(b.x.n) ? 1 : 0)) || a.i - b.i);
    return { keep, spend: rest.slice(0, RM_COMBINE_COUNT - 1).map((e) => e.x), group, to: keep.r + 1 };
  }
  const canWear = opts && typeof opts.canWear === 'function' ? opts.canWear : null;
  const group = items.filter((x) => { const d = x && typeof x === 'object' ? RM_ITEM_BY_ID[x.id] : null; return !!d && !d.inert && d.slot === def.slot && Number.isInteger(x.r) && x.r >= 0 && x.r < RM_RARITIES.length; });
  if (group.length < RM_COMBINE_COUNT) return null;
  const ok = (x) => { if (!canWear) return true; try { return !!canWear(x); } catch (e) { return false; } };
  // cycle 26 (beta M3: a Lv 12 hero lost an Epic T12 jerkin wearable at Lv 20 for an Uncommon T1): a piece locked only by the hero LEVEL (opts.canWearLater)
  // is a valuable survivor like a wearable one; it waits in the bag (Equip shows once the level is reached). It is never spent to keep a worn slot filled:
  // with no unworn third piece the combine is blocked ('wear', later: 1), nothing is used.
  const canLater = opts && typeof opts.canWearLater === 'function' ? opts.canWearLater : null;
  const later = (x) => { if (!canLater || ok(x)) return false; try { return !!canLater(x); } catch (e) { return false; } };
  const okL = (x) => ok(x) || later(x);
  const best = (list) => list.reduce((m, x) => (rmCombineRank(x, m, canWear) > 0 ? x : m), list[0]);
  // cycle 25 (cycle 24 unresolved: a robe wearer ended with a heavy cuirass): wearability is a stronger tie-break. When the best of three cannot be worn,
  // the best piece the hero CAN wear survives instead if its rarity is within RM_COMBINE_WEAR_STEP of the best; otherwise the best still survives
  // ("best survives" stays the rule). wear: 'pref' = a wearable piece was preferred, 'none' = none of the three can be worn.
  const pick = (trio) => {
    let keep = best(trio), wear = '';
    if (later(keep)) return { keep, wear: 'later' };
    if (canWear && !ok(keep)) {
      const wl = trio.filter(okL); const bw = wl.length ? best(wl) : null;
      if (bw && later(bw) && keep.r - bw.r <= RM_COMBINE_WEAR_STEP) return { keep: bw, wear: 'later' };
      if (bw && keep.r - bw.r <= RM_COMBINE_WEAR_STEP) { keep = bw; wear = 'pref'; } else if (!wl.length) wear = 'none';
    }
    return { keep, wear };
  };
  const others = group.filter((x) => x !== it).map((x, i) => ({ x, i }));
  others.sort((a, b) => ((eqs.has(a.x.n) ? 1 : 0) - (eqs.has(b.x.n) ? 1 : 0)) || ((rmCombineForged(a.x) ? 1 : 0) - (rmCombineForged(b.x) ? 1 : 0)) || rmCombineRank(a.x, b.x, canWear) || a.i - b.i); // unequipped, then plain (cycle 25), then weakest first
  let trio = [it].concat(others.slice(0, RM_COMBINE_COUNT - 1).map((e) => e.x));
  let { keep, wear } = pick(trio);
  // cycle 25 (owner: "I had weapon disappear upon combine and stats were lost"): a combine never leaves a worn slot empty. A slot type has at most one worn
  // item. If it would be spent: a wearable survivor takes its slot (eqTake = the spent worn uid); an unwearable survivor first tries a trio of only
  // unworn items (the worn one stays, eqKept), else the best WEARABLE piece of the three survives and takes the slot (wear 'equip'), else blocked 'wear'.
  let eqTake = 0, eqKept = 0;
  const worn = () => trio.find((x) => x !== keep && eqs.has(x.n));
  let w = worn();
  if (w && !ok(keep)) {
    const free = group.filter((x) => x !== keep && !eqs.has(x.n)).map((x, i) => ({ x, i }));
    free.sort((a, b) => ((rmCombineForged(a.x) ? 1 : 0) - (rmCombineForged(b.x) ? 1 : 0)) || rmCombineRank(a.x, b.x, canWear) || a.i - b.i);
    if (free.length >= RM_COMBINE_COUNT - 1) { trio = [keep].concat(free.slice(0, RM_COMBINE_COUNT - 1).map((e) => e.x)); ({ keep, wear } = pick(trio)); eqKept = w.n; }
    else if (later(keep)) return { keep, spend: trio.filter((x) => x !== keep), group, to: null, blocked: keep.r >= Math.min(RM_TOP_R, RM_RARITIES.length - 1) ? 'epic' : 'wear', later: 1, worn: w.n }; // cycle 26 (M3)
    else { const wl = trio.filter(ok); if (wl.length) { keep = best(wl); wear = 'equip'; } else return { keep, spend: trio.filter((x) => x !== keep), group, to: null, blocked: 'wear', worn: w.n }; }
    w = worn();
  }
  if (w) eqTake = w.n;
  const spend = trio.filter((x) => x !== keep);
  const out = { keep, spend, group, to: keep.r + 1 };
  if (keep.r >= Math.min(RM_TOP_R, RM_RARITIES.length - 1)) { out.to = null; out.blocked = 'epic'; }
  if (wear) out.wear = wear;
  if (eqTake) out.eqTake = eqTake;
  if (eqKept) out.eqKept = eqKept;
  return out;
}
// Sell value: the rarity's value, plus 2 x tier for tiered gear (MMGear.sellValue) while gear is on.
const RM_CACHE_KILLS = 3, RM_CACHE_ALIVE_S = 60; // G-09: a Survivor's cache needs this many kills or seconds alive since the last one
const RM_PROVOKE_S = 4; // G-08: seconds a world shooter hit from off screen ignores hold-fire
const RM_IDLE_REST_S = 5; // (8 until cycle 9: 5 lets the hero who is hit in its first seconds live, D cyc8 data) ID-51 idle-hero rest: game seconds with no play input before a world hero rests (where the world's restOk hook allows it)
const RM_ARM_MS = 300, RM_SELL_ASK_MS = 3000, RM_FORGE_ARM_MS = 400; // b02-12: Forge confirm / Salvage buttons wake later (a phone double-tap can be ~350 ms)
// cyc5 (b02-r3-01): a slow tap rhythm (~450 ms) on "Confirm reforge" reached Salvage on tap 2 and Confirm salvage on tap 3. Now taps that follow
// "Confirm reforge" less than RM_FORGE_RHYTHM_MS apart form one tap chain, and a Salvage / Confirm salvage tap inside it is ignored; "Confirm
// salvage" also sleeps RM_FORGE_SAL_YES_MS after its ask opens. A deliberate tap after a pause works as before.
const RM_FORGE_RHYTHM_MS = 600, RM_FORGE_SAL_YES_MS = 900;
// G-03: backpack buttons wake 300 ms after a re-render; a protected Sell's "Sure?" lasts 3 s
function rmNowMs() { return typeof performance !== 'undefined' && performance.now ? performance.now() : 0; } // b02-12 arm clock (UI only)
function rmSellValue(it) { return RM_GEAR_ON && it && it.t ? MMGear.sellValue(it.r, it.t) : RM_RARITIES[it.r].sell; }
// A resolved MMWeapons spec, re-clamped into a plain frozen object the engine trusts. Only the 26 alternate styles count (bases keep today's fire).
function rmWpnSpec(s) {
  const n = (v, lo, hi, d) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
  const o = (v) => (v && typeof v === 'object' ? v : {});
  const id = typeof s.id === 'string' ? s.id : '';
  const sidx = MMWeapons.altIds().indexOf(id);
  if (sidx < 0) return null;
  const wv = o(s.wave), ch = o(s.chain), ob = o(s.orbit), bu = o(s.burst), lo = o(s.lob), oh = o(s.onHit), sp = o(s.splash);
  const spR = n(lo.radius, 0, 100, 0) > 0 ? 0 : n(sp.r, 0, 80, 0); // splash never with lob (MMWeapons.validate)
  return Object.freeze({
    id, sidx, rarity: Math.floor(n(s.rarity, 0, 3, 0)), shape: MMWeapons.SHAPES.indexOf(s.shape) >= 0 ? s.shape : 'dot',
    count: Math.floor(n(s.count, 1, 5, 1)), spread: n(s.spread, 0, 1, 0), spd: n(s.spd, 0.3, 2, 1), life: n(s.life, 0.1, 2, 0.85), size: n(s.size, 0.5, 3, 1), rate: n(s.rate, 0.3, 1.5, 1),
    dmg: n(s.dmg, 0.02, 3, 1), crit: n(s.crit, 0, 0.5, 0), pierce: Math.floor(n(s.pierce, 0, 3, 0)), bounce: Math.floor(n(s.bounce, 0, 3, 0)), homing: n(s.homing, 0, 8, 0),
    wave: Object.freeze({ amp: n(wv.amp, 0, 40, 0), cycles: n(wv.cycles, 0.5, 8, 2.75), alt: wv.alt === true }), boomerang: s.boomerang === true,
    chain: Object.freeze({ n: Math.floor(n(ch.n, 0, 3, 0)), range: n(ch.range, 0, 400, 120), falloff: n(ch.falloff, 0, 1, 0.7) }),
    orbit: Object.freeze({ n: Math.floor(n(ob.n, 0, 3, 0)), radius: n(ob.radius, 8, 120, 34), period: n(ob.period, 0.2, 5, 0.9), dmg: n(ob.dmg, 0, 3, 0), rehit: n(ob.rehit, 0.1, 2, 0.3) }),
    burst: Object.freeze({ n: Math.floor(n(bu.n, 1, 5, 1)), gap: n(bu.gap, 0, 0.5, 0) }),
    lob: Object.freeze({ radius: n(lo.radius, 0, 100, 0), maxRange: n(lo.maxRange, 40, 600, 260) }),
    knock: n(s.knock, 0, 40, 0), onHit: Object.freeze({ status: RM_WPN_ST.indexOf(oh.status) >= 0 ? oh.status : null, chance: n(oh.chance, 0, 1, 0), sec: n(oh.sec, 0, 10, 0) }),
    splash: Object.freeze({ r: spR, frac: spR > 0 ? n(sp.frac, 0, 0.8, 0) : 0, inner: n(sp.inner, 0, 1, 0.35), edge: n(sp.edge, 0, 1, 0.5), max: spR > 0 ? Math.floor(n(sp.max, 0, 6, 0)) : 0 }), // G11 (the 4 splash styles)
  });
}
// Wire code: the optional 5th `fp` element. low 10 bits = ((alt style index * 4 + rarity) * 2 + helix phase); the rest = lob distance in px.
function rmWpnWire(w, ph, lobD) { return ((w.sidx * 4 + w.rarity) * 2 + (ph ? 1 : 0)) + 1024 * Math.max(0, Math.min(600, Math.round(lobD || 0))); }
const RM_WPN_REMOTE = Object.create(null); // guest: wire key -> spec (at most 26 x 4)
function rmWpnUnwire(code) {
  if (typeof MMWeapons === 'undefined' || typeof MMProjectile === 'undefined' || typeof code !== 'number') return null;
  const c = Math.floor(code);
  if (!Number.isFinite(c) || c < 0 || c >= 1024 * 601) return null;
  const sc = c % 1024, key = sc >> 1, id = MMWeapons.altIds()[key >> 2];
  if (!id) return null;
  if (RM_WPN_REMOTE[key] === undefined) {
    const st = MMWeapons.get(id), fam = MMWeapons.CLASS_FAMILY;
    const cls = st ? Object.keys(fam).find((k) => fam[k] === st.family) : null;
    RM_WPN_REMOTE[key] = cls ? rmWpnSpec(MMWeapons.resolve(cls, id, key & 3)) : null;
  }
  const w = RM_WPN_REMOTE[key];
  if (!w) return null;
  const lobD = Math.floor(c / 1024);
  return { w, ph: sc & 1, lobD: w.lob.radius > 0 ? Math.max(24, lobD || w.lob.maxRange) : 0 };
}

// Tiny seeded PRNG so a run can be reproduced in tests.
function rmRng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6D2B79F5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function rmGpOf(g) { g = g && typeof g === 'object' && !Array.isArray(g) ? g : {}; return { b: rmCleanCount(g.b), d: rmCleanCount(g.d) }; } // cleaned pity counters (defaults when absent / corrupt)
const RM_WALLET_MAX = 9999999; // the save cleaner's wallet cap (shards / dust); cycle 26 (beta m8): a clipped gain now says so (_walletClip)
function rmCleanCount(v) {
  v = Math.floor(Number(v));
  return Number.isFinite(v) && v > 0 ? Math.min(v, RM_WALLET_MAX) : 0;
}
// UR (item tag): every item CREATED from now on carries `u`, a random 31-bit tag, next to its integer uid `n`. Uids still come from the shared
// `nextUid` counter (so every uid sequence stays as it was, and every build, old ones included, loads the item: they cap uids at 9,999,999, which
// rules out salting the uid itself), but two tabs that picked under the same uid before either synced now hold two different `u`s, so the merge
// can always tell the items apart: identity is (n, u) when both copies have a tag, and (n, id, r, t, a) as before when either lacks one (an item
// from before UR, or one an old build rewrote: old cleaners drop unknown keys, which is harmless). Additive key: absent or corrupt = no tag.
const RM_TAG_MAX = 2147483647;
// The tag is an identity nonce, never a gameplay roll: it comes from crypto.getRandomValues (Math.random stays untouched, so the forge and vendor stay
// free of randomness as their tests assert); Math.random only where crypto is missing.
function rmItemTag() {
  try { if (typeof crypto !== 'undefined' && crypto && typeof crypto.getRandomValues === 'function') { const b = new Uint32Array(1); crypto.getRandomValues(b); return 1 + (b[0] % (RM_TAG_MAX - 1)); } } catch (e) { /* fall back below */ }
  return 1 + Math.floor(Math.random() * (RM_TAG_MAX - 1));
}
function rmCleanTag(u) { return Number.isInteger(u) && u > 0 && u <= RM_TAG_MAX ? u : 0; }
// The `known` set a tab keeps for the merge: every uid storage held at its last sync, plus for each TAGGED item `n:`, `n:u` and `n#id/r/t/a` (which
// item that uid named). Plain number lookups (known.has(n)) work as before; rmKnownSame asks whether `it` is the very item this tab saw under its uid:
// by tag, or (a copy an old build rewrote without its tag) by id / r / t / a. Knowledge of an untagged item keeps the old uid-only rule.
const rmItemFp = (it) => it.id + '/' + it.r + '/' + (it.t || 0) + '/' + (it.a || 0);
function rmKnownOf(items) {
  const k = new Set();
  (items || []).forEach((it) => { k.add(it.n); if (it.u) { k.add(it.n + ':'); k.add(it.n + ':' + it.u); k.add(it.n + '#' + rmItemFp(it)); } });
  return k;
}
function rmKnownSame(known, it) {
  if (!known.has(it.n)) return false;
  if (!known.has(it.n + ':')) return true;
  return it.u ? known.has(it.n + ':' + it.u) : known.has(it.n + '#' + rmItemFp(it));
}
function rmTagged(it) { if (it && typeof it === 'object') it.u = rmItemTag(); return it; } // stamp a NEW item entry (returns it)

// ID-64 (cycle 15 D spec, cycle 21 S): the class ability 1 (Dash) build choice, account-level in `realm.build1`. Only build B ships: "b" = quick dash,
// cooldown x0.90 (3.00 -> 2.70 s, Dash II 2.50 -> 2.25 s), distance unchanged, everywhere except duels. "a" (long dash, solo only) is KEPT by the cleaner
// (the spec's save rule) but has no effect yet. Missing = the default Dash. `realm.build1Ask` (0..2) = how often the choice card was put off.
// ?build1=0 is the kill switch (the default Dash; the keys stay in the save).
const RM_BUILD1 = { b: { cd: 0.9, dist: 1 } };
// cycle 22 S: "n" = Normal chosen on purpose (the default Dash, but a stored value, so a merge with another tab's "b" cannot bring "b" back), and
// `realm.build1T` (additive, only with build1) = when that choice was made (ms, or a counter one above the last): the merge keeps the NEWEST choice.
// No build1 (every old save) = Normal, exactly as before.
function rmCleanBuild1(v) { return v === 'a' || v === 'b' || v === 'n' ? v : ''; }
function rmCleanBuild1T(v) { return typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.min(Math.floor(v), 9e15) : 0; }
function rmCleanBuild1Ask(v) { const k = Math.floor(Number(v)); return typeof v === 'number' && Number.isFinite(k) ? Math.max(0, Math.min(2, k)) : 0; }
// Everything read back from localStorage goes through here (additive fields: old saves load as level 1).
// cycle 27 fixC: `eqByHero` = { heroId: { weapon?, charm?, ring?, armor?: uid } } (at most 12 heroes, only uids that still exist); null when empty.
function rmCleanEqByHero(m, items) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const out = {}; let n = 0;
  Object.keys(m).forEach((id) => {
    if (n >= 12 || id === '__proto__' || !/^[\w-]{1,40}$/.test(id) || !m[id] || typeof m[id] !== 'object' || Array.isArray(m[id])) return;
    const e = {}; RM_EQ_KEYS.forEach((k) => { const u = rmCleanCount(m[id][k]); if (u > 0 && items.some((x) => x.n === u)) e[k] = u; });
    if (Object.keys(e).length) { out[id] = e; n++; }
  });
  return n ? out : null;
}
function rmCleanSave(s) {
  s = s && typeof s === 'object' ? s : {};
  const out = { shards: rmCleanCount(s.shards), bestWave: rmCleanCount(s.bestWave), kills: rmCleanCount(s.kills), deaths: rmCleanCount(s.deaths) };
  const kb = s.kb && typeof s.kb === 'object' ? s.kb : {};
  out.kb = { spiral: rmCleanCount(kb.spiral), aimed: rmCleanCount(kb.aimed), ring: rmCleanCount(kb.ring), drifter: rmCleanCount(kb.drifter), boss: rmCleanCount(kb.boss) };
  out.bossBestT = Math.min(rmCleanCount(s.bossBestT), 999999); // fastest boss kill in tenths of a second (0 = none yet)
  // ID-06 (additive, only written when set): 1 = that best was set by an Assisted run (damage taken below 100 percent). Still a best.
  if (s.bestWaveA === 1 && out.bestWave > 0) out.bestWaveA = 1;
  if (s.bossBestTA === 1 && out.bossBestT > 0) out.bossBestTA = 1;
  out.level = Math.max(1, Math.min(RM_MAX_LEVEL, rmCleanCount(s.level) || 1));
  out.xp = out.level >= RM_MAX_LEVEL ? 0 : Math.min(rmCleanCount(s.xp), rmXpNeeded(out.level) - 1);
  out.items = [];
  const seen = new Set();
  (Array.isArray(s.items) ? s.items.slice(0, 200) : []).forEach((it) => {
    if (out.items.length >= RM_BACKPACK || !it || typeof it !== 'object') return;
    const uid = rmCleanCount(it.n);
    let id = typeof it.id === 'string' ? it.id : null, aliasT;
    const al = id && typeof MMGear !== 'undefined' && MMGear && typeof MMGear.alias === 'function' ? MMGear.alias(id) : null; // legacy armor_<fam>_t<n> (MMItems / MMQuests.rewardBag)
    if (al && al.id) { id = al.id; aliasT = al.t; }
    const def = id ? (RM_ITEM_BY_ID[id] || (RM_WPN_ID.test(id) || RM_ARM_ID.test(id) ? rmInertDef(id) : null)) : null;
    const rar = Math.floor(Number(it.r));
    if (!uid || seen.has(uid) || !def || !(rar >= 0 && rar < RM_RARITIES.length)) return;
    seen.add(uid);
    const o = { n: uid, id, r: rar }; // an item without `t` (every item before G7) stays exactly {n, id, r}
    const tg = rmCleanTag(it.u); if (tg) o.u = tg; // UR: only when present and valid (an untagged item stays byte-identical)
    const g = rmCleanGear(id, rar, it, aliasT);
    if (g.t) {
      o.t = g.t; if (g.a) o.a = g.a;
      const sg = rmCleanSig(id, g.t, g.a, it.sig); if (sg) o.sig = sg; // GB / GW: additive, only when valid
      const fg = rmCleanForged(g.t, it.f, id); if (fg) o.f = fg; // cycle 24: + the weapon perk level `l`
      const fx = rmCleanForgedX(g.t, it.fx, fg, id); if (fx) o.fx = fx; // cycle 19: stacked forged perks (additive)
    }
    out.items.push(o);
  });
  out.nextUid = Math.max(rmCleanCount(s.nextUid), 1 + out.items.reduce((m, it) => Math.max(m, it.n), 0));
  out.eq = {};
  const eq = s.eq && typeof s.eq === 'object' ? s.eq : {};
  RM_EQ_KEYS.forEach((slot) => {
    const it = out.items.find((x) => x.n === rmCleanCount(eq[slot]));
    if (!it) return;
    const sl = RM_ITEM_BY_ID[it.id].slot;
    if (sl === slot || (slot === 'armor' && sl === 'none' && RM_ARM_ID.test(it.id))) out.eq[slot] = it.n; // eq.armor is kept (inert) where there is no armor slot
  });
  // gv / gp only when present (a save without them stays byte-identical); garbage becomes the defaults. gv is also set once any tiered item exists.
  if (s.gv === 1 || out.items.some((x) => x.t)) out.gv = 1;
  if (s.dust !== undefined) out.dust = rmCleanCount(s.dust); // GW forge dust: only when present (old saves stay byte-identical); corrupt -> 0
  if (s.dd && typeof s.dd === 'object' && !Array.isArray(s.dd) && typeof s.dd.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.dd.d)) { const t = Math.min(rmCleanCount(s.dd.t), 999), g = Math.min(rmCleanCount(s.dd.g), 999), b = Math.min(rmCleanCount(s.dd.b), 999); out.dd = { d: s.dd.d, t, g }; if (b) out.dd.b = b; /* cycle 29 A6: b = altar bosses paid today (additive, only when set) */ } // cycle 27: dust faucet daily counters (Trial runs / dungeon bosses paid today), additive, only when set
  if (s.gp !== undefined) { const gp = s.gp && typeof s.gp === 'object' && !Array.isArray(s.gp) ? s.gp : {}; out.gp = { b: Math.min(rmCleanCount(gp.b), 9999), d: Math.min(rmCleanCount(gp.d), 9999) }; }
  if (Array.isArray(s.gc)) { const g = RM_GC_IDS.filter((id) => s.gc.indexOf(id) >= 0); if (g.length) out.gc = g; } // cycle 25 D: the gear tips already shown (additive, only when set; unknown ids dropped)
  if (s.firstEndSeen === 1) out.firstEndSeen = 1; // cycle 10 S (ID-55): the first-session ending card was shown (additive, only when set; anything else = absent)
  { const hm = rmCleanEqByHero(s.eqByHero, out.items); if (hm) out.eqByHero = hm; if (typeof s.eqHero === 'string' && /^[\w-]{1,40}$/.test(s.eqHero)) out.eqHero = s.eqHero; } // cycle 27 fixC: per-hero worn gear (additive, only when set)
  { const b1 = rmCleanBuild1(s.build1); if (b1) { out.build1 = b1; const bt = rmCleanBuild1T(s.build1T); if (bt) out.build1T = bt; } const k = rmCleanBuild1Ask(s.build1Ask); if (k) out.build1Ask = k; } // ID-64 (additive, only when set)
  return out;
}

// ---------- cross-tab save merge ----------
// The arena keeps `realm` in memory and used to write it back whole, so two tabs clobbered each other.
// Now every save re-reads pixeltown-save-v1, merges (never loses progress) and writes the merge.
const RM_SAVE_KEY = 'pixeltown-save-v1';
const RM_SAVE_SOON_MS = 250; // review F16: coalesced persist delay for kill-path saves (saveSoon)
const RM_TILE = 40; // wall-grid tile size in logical px
// GH downgrade hint record (pixeltown-gearhint-v1, owned by realm-world.js: { n, shown, d?, f? }). A deliberate removal in THIS tab (salvage, sell,
// combine) rewrites the remembered counts so the hint never reads a normal salvage as an old-tab reset (review F10). Only an existing record is updated.
const RM_GEAR_HINT_KEY = 'pixeltown-gearhint-v1';
function rmGearHintOf(sv) { const items = sv && Array.isArray(sv.items) ? sv.items : []; return { n: items.length, d: sv && sv.dust !== undefined ? 1 : 0, f: items.filter((x) => x && x.f).length }; }
function rmGearHintOwn(sv) {
  try {
    if (typeof localStorage === 'undefined') return;
    const raw = localStorage.getItem(RM_GEAR_HINT_KEY); if (!raw) return;
    const o = JSON.parse(raw); if (!o || typeof o !== 'object' || Array.isArray(o)) return;
    const h = rmGearHintOf(sv); const n0 = Number.isInteger(o.n) ? o.n : 0, f0 = Number.isInteger(o.f) ? o.f : 0;
    const next = { n: Math.min(n0, h.n), shown: o.shown === 1 ? 1 : 0, d: o.d === 1 && h.d ? 1 : 0, f: Math.min(f0, h.f) }; // only ever lowered here (a pickup never needs it)
    if (next.n !== n0 || next.f !== f0 || next.d !== (o.d === 1 ? 1 : 0)) localStorage.setItem(RM_GEAR_HINT_KEY, JSON.stringify(next));
  } catch (e) { /* storage full or blocked: the hint is only advice */ }
}

// cycle 21 S (stale-tab fx): a tab still running pre-cycle-19 code cleans `realm` with a cleaner that does not know `fx` and writes `realm` back whole, so
// forged perks 2 and 3 vanish from storage (the `f` / GW problem again, but fx already shipped, so a one-deploy gate cannot help any more). Every page
// writes the Town save with `{ ...stored, realm }` (main.js townLayerSave, mad-maze.js writeSave): the other TOP-LEVEL keys survive any old writer. So a
// modern tab mirrors fx into the top-level additive key `realmFx` = { v: 1, m: { "<n>|<id>|<r>|<t>|<a>|<f.id>": { fx, u? } } } (only while some item has
// fx; absent otherwise, so a save without fx stays byte-identical), and every read puts a lost fx back onto THE SAME item: same uid, id, rarity, tier, seed
// and first perk, and the same UR tag when both carry one. A deliberate change (forge add / replace, combine) always gives the item a fresh uid + tag, so a
// stale mirror entry never matches a changed item; the mirror is rebuilt from the live save on every write, so sold / salvaged items drop out.
const RM_FX_KEEP_KEY = 'realmFx';
function rmFxKey(it) { return it && it.f ? [it.n, it.id, it.r, it.t || 0, it.a || 0, it.f.id].join('|') : ''; }
// realm save (any shape) -> the mirror record, or null when no item has fx.
function rmFxKeepOf(sv) {
  const c = rmCleanSave(sv); const m = {}; let any = false;
  c.items.forEach((it) => { if (it.fx && it.f) { const e = { fx: it.fx.map((p) => ({ id: p.id, v: p.v })) }; if (it.u) e.u = it.u; m[rmFxKey(it)] = e; any = true; } });
  return any ? { v: 1, m } : null;
}
// Put mirrored fx back onto items that lost it. Returns `sv` itself when nothing was restored (so callers can compare by identity), else a cleaned copy.
function rmFxRestore(sv, keep) {
  const m = keep && typeof keep === 'object' && !Array.isArray(keep) && keep.v === 1 && keep.m && typeof keep.m === 'object' && !Array.isArray(keep.m) ? keep.m : null;
  if (!m || !sv || typeof sv !== 'object' || !Array.isArray(sv.items)) return sv;
  const c = rmCleanSave(sv); let hit = false;
  c.items.forEach((it) => {
    if (it.fx || !it.f || !it.t) return;
    const k = rmFxKey(it); if (!Object.prototype.hasOwnProperty.call(m, k)) return;
    const e = m[k]; if (!e || typeof e !== 'object' || Array.isArray(e)) return;
    if (it.u && rmCleanTag(e.u) && e.u !== it.u) return; // UR: a different item reused the uid
    const fx = rmCleanForgedX(it.t, e.fx, it.f, it.id); if (fx) { it.fx = fx; hit = true; }
  });
  return hit ? rmCleanSave(c) : sv;
}
function rmReadFxKeep(key) {
  try { const raw = localStorage.getItem(RM_SAVE_KEY); const p = raw ? JSON.parse(raw) : null; return p && typeof p === 'object' && !Array.isArray(p) ? p[key || RM_FX_KEEP_KEY] || null : null; } catch (e) { return null; }
}
// cycle 22 S (ID-64 chooser): the same top-level mirror idea for the Dash choice. A pre-cycle-21 tab strips build1 / build1Ask / build1T, a cycle-21 tab
// strips "n" and build1T. It is a SIBLING top-level key `realmB1` = { v: 1, b?, t?, k? } (b = build1, t = build1T, k = build1Ask), not a field inside
// `realmFx`: a cycle-21 tab rebuilds `realmFx` from its own fields on every write (and deletes it when no item has fx), so anything added there would be
// erased by exactly the tab it must survive. Absent until a choice or a "Decide later" exists, so an old save stays byte-identical.
const RM_B1_KEEP_KEY = 'realmB1';
function rmB1KeepOf(sv) {
  const c = rmCleanSave(sv); if (!c.build1 && !c.build1Ask) return null;
  const o = { v: 1 }; if (c.build1) { o.b = c.build1; if (c.build1T) o.t = c.build1T; } if (c.build1Ask) o.k = c.build1Ask; return o;
}
// Put a stripped / older Dash choice back. The mirror wins only over a missing choice or an OLDER stamp; build1Ask takes the max. Returns `sv` itself when nothing changed.
function rmB1Restore(sv, keep) {
  if (!keep || typeof keep !== 'object' || Array.isArray(keep) || keep.v !== 1 || !sv || typeof sv !== 'object' || Array.isArray(sv)) return sv;
  const kb = rmCleanBuild1(keep.b), kt = kb ? rmCleanBuild1T(keep.t) : 0, kk = rmCleanBuild1Ask(keep.k);
  const c = rmCleanSave(sv); let hit = false;
  if (kb && (!c.build1 || kt > (c.build1T || 0))) { c.build1 = kb; if (kt) c.build1T = kt; else delete c.build1T; hit = true; }
  if (kk > (c.build1Ask || 0)) { c.build1Ask = kk; hit = true; }
  return hit ? rmCleanSave(c) : sv;
}
// cycle 24 S (forge levels): every tab before cycle 24 cleans `l` off f / fx entries, and a cycle 21-23 tab rebuilds `realmFx` from its own (level-less)
// fields on every write, so the level cannot live inside `realmFx` (the cycle 22 build1 reasoning). It is a SIBLING top-level key
// `realmLv` = { v: 1, m: { "<rmFxKey>": { p: { perkId: level }, u? } } } (only while some item has a level >= 2; absent otherwise, so an old save stays
// byte-identical). Restore puts the level back on THE SAME item (same uid, id, rarity, tier, seed, first perk, UR tag) and never lowers one: a level-up
// always gives the item a fresh uid + tag, so a mirror entry only ever matches the exact item it was written for.
const RM_LV_KEEP_KEY = 'realmLv';
const rmPerksOf = (it) => [it.f].concat(Array.isArray(it.fx) ? it.fx : []).filter((p) => p && typeof p === 'object');
function rmLvKeepOf(sv) {
  const c = rmCleanSave(sv); const m = {}; let any = false;
  c.items.forEach((it) => {
    if (!it.f) return; const p = {}; let lv = false;
    rmPerksOf(it).forEach((q) => { if (q.l >= 2) { p[q.id] = q.l; lv = true; } });
    if (!lv) return; const e = { p }; if (it.u) e.u = it.u; m[rmFxKey(it)] = e; any = true;
  });
  return any ? { v: 1, m } : null;
}
function rmLvRestore(sv, keep) {
  const m = keep && typeof keep === 'object' && !Array.isArray(keep) && keep.v === 1 && keep.m && typeof keep.m === 'object' && !Array.isArray(keep.m) ? keep.m : null;
  if (!m || !sv || typeof sv !== 'object' || !Array.isArray(sv.items)) return sv;
  const c = rmCleanSave(sv); let hit = false;
  c.items.forEach((it) => {
    if (!it.f || !it.t) return; // cycle 25: armour perk levels are restored too
    const k = rmFxKey(it); if (!Object.prototype.hasOwnProperty.call(m, k)) return;
    const e = m[k]; if (!e || typeof e !== 'object' || Array.isArray(e) || !e.p || typeof e.p !== 'object' || Array.isArray(e.p)) return;
    if (it.u && rmCleanTag(e.u) && e.u !== it.u) return; // UR: a different item reused the uid
    rmPerksOf(it).forEach((q) => {
      if (!Object.prototype.hasOwnProperty.call(e.p, q.id)) return; const l = e.p[q.id];
      if (Number.isInteger(l) && l >= 2 && l <= RM_PERK_LV_MAX && l > (q.l || 1)) { q.l = l; hit = true; }
    });
  });
  return hit ? rmCleanSave(c) : sv;
}
// cycle 26 S (60-slot pack): every tab before cycle 26 (and the Town page, which keeps 24) cleans `realm` with a 24-slot cleaner, so its write cuts a
// 60-item pack to 24. Same answer as realmFx / realmLv / realmB1: a SIBLING top-level key `realmBag` = { v: 1, m: [items 25..60, cleaned], e?: {slot: uid} }
// that every page keeps ({ ...stored, realm }). Only a 60-slot tab writes it (the Town / ?stack=0 never touch it), only while the pack holds more than 24
// (absent otherwise: an old save stays byte-identical), rebuilt from the live save after every write (a sold / combined item drops out at once). An old
// tab only ever sees the FIRST 24 items (its cleaner keeps those), so it can never sell or combine an overflow item: restore runs only on a stored pack
// of <= 24 (what an old writer leaves), puts back only the SAME items (a uid that is absent, below nextUid, whose UR tag no kept item carries), and an
// overflow item's equip only into an empty slot.
const RM_BAG_KEEP_KEY = 'realmBag';
// realm save -> the mirror (null = remove it), or undefined on a 24-slot page (leave the key alone).
function rmBagKeepOf(sv) {
  if (RM_BACKPACK <= RM_BACKPACK_OLD) return undefined;
  const c = rmCleanSave(sv); if (c.items.length <= RM_BACKPACK_OLD) return null;
  const m = c.items.slice(RM_BACKPACK_OLD).map((it) => JSON.parse(JSON.stringify(it))); const o = { v: 1, m };
  const ns = new Set(m.map((it) => it.n)); const e = {}; Object.keys(c.eq).forEach((k) => { if (ns.has(c.eq[k])) e[k] = c.eq[k]; }); if (Object.keys(e).length) o.e = e;
  return o;
}
function rmBagRestore(sv, keep) {
  if (RM_BACKPACK <= RM_BACKPACK_OLD || !keep || typeof keep !== 'object' || Array.isArray(keep) || keep.v !== 1 || !Array.isArray(keep.m)) return sv;
  if (!sv || typeof sv !== 'object' || Array.isArray(sv) || !Array.isArray(sv.items)) return sv;
  const c = rmCleanSave(sv); if (c.items.length > RM_BACKPACK_OLD) return sv; // written by a 60-slot tab: nothing was cut
  const add = rmCleanSave({ items: keep.m.slice(0, RM_BACKPACK - RM_BACKPACK_OLD) }).items; // hostile entries are dropped by the cleaner
  const uids = new Set(c.items.map((it) => it.n)), tags = new Set(c.items.filter((it) => it.u).map((it) => it.u)); const got = new Set();
  add.forEach((it) => {
    if (c.items.length >= RM_BACKPACK || uids.has(it.n) || it.n >= c.nextUid || (it.u && tags.has(it.u))) return;
    c.items.push(it); uids.add(it.n); if (it.u) tags.add(it.u); got.add(it.n);
  });
  if (!got.size) return sv;
  const e = keep.e && typeof keep.e === 'object' && !Array.isArray(keep.e) ? keep.e : {};
  RM_EQ_KEYS.forEach((k) => { if (c.eq[k] === undefined && Object.prototype.hasOwnProperty.call(e, k) && got.has(e[k])) c.eq[k] = e[k]; });
  return rmCleanSave(c);
}
// Every mirror on a stored realm (any shape): the cut pack first (cycle 26), then fx (an old tab may have stripped fx and its levels), the levels, the Dash choice.
function rmKeepRestore(sv, top, noBag) { return top && typeof top === 'object' ? rmB1Restore(rmLvRestore(rmFxRestore(noBag ? sv : rmBagRestore(sv, top[RM_BAG_KEEP_KEY]), top[RM_FX_KEEP_KEY]), top[RM_LV_KEEP_KEY]), top[RM_B1_KEEP_KEY]) : sv; }
// Rewrite the mirror from what storage holds now (after this tab's write). Only touches `realmFx`; never writes when nothing changes or no fx exists.
function rmWriteFxKeep() {
  try {
    const raw = localStorage.getItem(RM_SAVE_KEY); const p = raw ? JSON.parse(raw) : null;
    if (!p || typeof p !== 'object' || Array.isArray(p) || !p.realm || typeof p.realm !== 'object') return;
    const live = rmKeepRestore(p.realm, p, true); let dirty = false; // cycle 26: never the bag restore here (this tab just wrote its full pack; a stale mirror entry is a sold item)
    [[RM_FX_KEEP_KEY, rmFxKeepOf(live)], [RM_LV_KEEP_KEY, rmLvKeepOf(live)], [RM_B1_KEEP_KEY, rmB1KeepOf(live)], [RM_BAG_KEEP_KEY, rmBagKeepOf(p.realm)]].forEach(([key, keep]) => {
      if (keep === undefined && key === RM_BAG_KEEP_KEY) return; // cycle 26: a 24-slot page (Town, ?stack=0) leaves realmBag alone // cycle 22: the Dash-choice mirror rides the same write
      const was = p[key] === undefined ? undefined : JSON.stringify(p[key]);
      if (!keep) { if (was === undefined) return; delete p[key]; dirty = true; } else { if (was === JSON.stringify(keep)) return; p[key] = keep; dirty = true; }
    });
    if (!dirty) return;
    localStorage.setItem(RM_SAVE_KEY, JSON.stringify(p));
  } catch (e) { /* storage full or blocked: the mirror is only a safety net */ }
}

// cycle 26 (beta M2): true when the page's localStorage itself throws (blocked site storage: the getter or getItem raises SecurityError). A page with
// no localStorage at all (node tests, a host that saves elsewhere) is NOT blocked.
function rmStorageBlocked() {
  try { const w = typeof window !== 'undefined' && window ? window : null; const ls = w ? w.localStorage : localStorage; if (!ls) return false; ls.getItem(RM_SAVE_KEY); return false; } catch (e) { return !(e instanceof ReferenceError); } // no localStorage at all = not blocked
}
function rmReadStoredRealm() {
  try {
    const raw = localStorage.getItem(RM_SAVE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const r = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed.realm : null;
    if (!(r && typeof r === 'object' && !Array.isArray(r))) return null;
    return rmKeepRestore(r, parsed); // cycle 21: fx an old tab stripped comes back on the same item; cycle 22: so does the Dash choice
  } catch (e) { return null; }
}

// mine = this tab's save, stored = what is in localStorage now. opts.base = this tab's last-known shard total
// (so only THIS tab's delta is applied on top of the stored value), opts.known = uids this tab has already seen (a stored item it knew but no longer holds was sold here, so it stays gone).
function rmMergeSave(mine, stored, opts) {
  opts = opts || {};
  const a = rmCleanSave(mine); const b = rmCleanSave(stored);
  const out = {};
  out.bestWave = Math.max(a.bestWave, b.bestWave); out.kills = Math.max(a.kills, b.kills); out.deaths = Math.max(a.deaths, b.deaths);
  out.kb = {}; Object.keys(a.kb).forEach((k) => { out.kb[k] = Math.max(a.kb[k], b.kb[k]); });
  out.bossBestT = a.bossBestT && b.bossBestT ? Math.min(a.bossBestT, b.bossBestT) : (a.bossBestT || b.bossBestT);
  { // ID-06: the Assisted tag follows the best it belongs to; on a tie the unassisted one wins
    const wA = (a.bestWave === out.bestWave && a.bestWaveA) || 0, wB = (b.bestWave === out.bestWave && b.bestWaveA) || 0;
    const aw = a.bestWave === out.bestWave, bw = b.bestWave === out.bestWave;
    if (out.bestWave > 0 && (aw ? wA : 1) && (bw ? wB : 1)) out.bestWaveA = 1;
    const ab = a.bossBestT === out.bossBestT, bb = b.bossBestT === out.bossBestT;
    if (out.bossBestT > 0 && (ab ? a.bossBestTA : 1) && (bb ? b.bossBestTA : 1)) out.bossBestTA = 1;
  }
  const lead = (a.level > b.level || (a.level === b.level && a.xp >= b.xp)) ? a : b;
  out.level = lead.level; out.xp = lead.xp;
  const base = Number.isFinite(opts.base) ? opts.base : a.shards;
  out.shards = Math.max(0, b.shards + (a.shards - base));
  const known = opts.known || new Set(); // uids that were in storage when this tab last synced
  // Three-way merge by uid: an item only this tab holds is dropped if storage once had it (another tab sold it) and kept if it is new here;
  // an item only storage holds is skipped if this tab once had it (sold here) and taken if it is new there.
  let next = Math.max(a.nextUid, b.nextUid);
  const items = []; const remap = {};
  const byUid = new Map(b.items.map((it) => [it.n, it]));
  a.items.forEach((it) => {
    const other = byUid.get(it.n);
    if (!other) { if (rmKnownSame(known, it)) return; items.push({ ...it }); return; } // gone from storage because another tab sold it, or new here
    const tagged = !!(it.u && other.u); // UR: both copies carry a tag, so (n, u) is the identity
    // UR (FZ uid reuse): this tab knew THIS item under uid n, and storage now holds a DIFFERENT tagged item under n: the one this tab knew left storage
    // (sold / used in another tab) and a tab that had not seen it yet picked its own item under the same uid. Drop this stale copy; storage's is taken below.
    if (tagged && it.u !== other.u && rmKnownSame(known, it)) return;
    if ((!tagged || it.u === other.u) && other.id === it.id && other.r === it.r && (other.t || 0) === (it.t || 0) && (other.a || 0) === (it.a || 0)) { // same item: identity is (n, id, r, t, a) ...
      // ... unless this tab never saw that uid in storage (FZ issue A): then both tabs picked their own copy under the same uid before either synced,
      // so they are two items and this tab's gets a fresh uid below. Only when the caller tracks `known` (RealmArena always does). Equal tags are
      // always the same item (UR), so a twin is renumbered only when a copy has no tag.
      if (tagged || !(opts.known && !known.has(it.n))) {
        // FZ issue B: never drop `sig` / `f` (or the UR tag) that storage holds for the same item (this copy may come from an old tab's stripped write); this tab's wins when both have one
        const o = { ...it }; if (!o.sig && other.sig) o.sig = other.sig; if (!o.f && other.f) o.f = { ...other.f }; if (!o.fx && other.fx && o.f && other.f && o.f.id === other.f.id) o.fx = other.fx.map((p) => ({ ...p })); if (!o.u && other.u) o.u = other.u;
        if (o.f && other.f && o.f.id === other.f.id) { // cycle 24: never drop a forge level storage holds for the same item (an old tab strips `l`); the higher one wins
          const ol = {}; rmPerksOf(other).forEach((q) => { if (q.l >= 2) ol[q.id] = q.l; });
          if (Object.keys(ol).length) { o.f = { ...o.f }; if (o.fx) o.fx = o.fx.map((q) => ({ ...q })); rmPerksOf(o).forEach((q) => { if (ol[q.id] > (q.l || 1)) q.l = ol[q.id]; }); }
        }
        items.push(o); return;
      }
    }
    const fresh = next++; remap[it.n] = fresh; items.push({ ...it, n: fresh }); // a uid collision between two different items: this tab's gets a fresh uid (keeping t / a), storage's keeps the old one
  });
  const have = new Set(items.map((it) => it.n));
  b.items.forEach((it) => {
    if (have.has(it.n)) return;
    const mineHas = a.items.some((x) => x.n === it.n);
    if (!mineHas && rmKnownSame(known, it)) return; // sold here (UR: only the very item this tab saw; a new tagged item that reused the uid is taken)
    items.push({ ...it }); have.add(it.n);
  });
  const eq = { ...a.eq }; Object.keys(eq).forEach((slot) => { if (remap[eq[slot]] !== undefined) eq[slot] = remap[eq[slot]]; });
  if (items.length > RM_BACKPACK) { // review F8: the cleaner keeps the first RM_BACKPACK (24, or 60 with stacking on since cycle 26), so cut the LEAST valuable first (unequipped, then lowest tier, then lowest rarity), never a T12 before a T0
    const eqd = new Set(Object.keys(eq).map((k) => eq[k]));
    const rank = items.map((it, i) => ({ i, e: eqd.has(it.n) ? 1 : 0, t: it.t || 0, r: it.r }));
    rank.sort((x, y) => (y.e - x.e) || (y.t - x.t) || (y.r - x.r) || (x.i - y.i));
    const keepI = new Set(rank.slice(0, RM_BACKPACK).map((x) => x.i));
    for (let i = items.length - 1; i >= 0; i--) if (!keepI.has(i)) items.splice(i, 1); // the kept items stay in their order
  }
  out.items = items; out.nextUid = next; out.eq = eq; // equipment is per-tab
  if (a.eqHero || b.eqHero || a.eqByHero || b.eqByHero) { // cycle 27 fixC: per-hero gear memory follows this tab's eq (its hero tag), the other tab's heroes are kept
    const rm = (m) => { const o = {}; Object.keys(m || {}).forEach((id) => { o[id] = {}; Object.keys(m[id]).forEach((k) => { o[id][k] = remap[m[id][k]] !== undefined ? remap[m[id][k]] : m[id][k]; }); }); return o; };
    const mm = Object.assign({}, rm(a.eqByHero), Object.fromEntries(Object.entries(b.eqByHero || {}).filter(([id]) => !(a.eqByHero && Object.prototype.hasOwnProperty.call(a.eqByHero, id))))); if (Object.keys(mm).length) out.eqByHero = mm; // cyc29 A14: this tab's heroes FIRST, so the 12-hero cut in the cleaner never drops the worn hero's memory in favour of stored ones
    const th = a.eqHero || b.eqHero; if (th) out.eqHero = th;
  }
  if (a.gv || b.gv) out.gv = 1;
  { const gk = Array.isArray(opts.gcKnown) ? opts.gcKnown : []; const g = RM_GC_IDS.filter((id) => (a.gc || []).indexOf(id) >= 0 || ((b.gc || []).indexOf(id) >= 0 && !(gk.indexOf(id) >= 0 && (a.gc || []).indexOf(id) < 0))); if (g.length) out.gc = g; } // cycle 25 D: a gear tip shown in any tab stays shown (union), except one THIS tab knew and cleared ("show the tips again")
  if (a.firstEndSeen || b.firstEndSeen) out.firstEndSeen = 1; // ID-55: once seen in any tab, seen for good (union)
  if (a.build1 || b.build1) { // ID-64: the newest explicit choice wins (cycle 22: build1T); a tie or no stamps = this tab's (a deliberate latest choice)
    const w = !b.build1 || (a.build1 && (a.build1T || 0) >= (b.build1T || 0)) ? a : b;
    out.build1 = w.build1; if (w.build1T) out.build1T = w.build1T;
  }
  if (a.build1Ask || b.build1Ask) out.build1Ask = Math.max(a.build1Ask || 0, b.build1Ask || 0); // ID-64: the card's put-off count only grows
  if (a.dust !== undefined || b.dust !== undefined) { const ad = a.dust || 0; const bs = Number.isFinite(opts.baseDust) ? opts.baseDust : ad; const bd = b.dust !== undefined ? b.dust : (a.dust !== undefined ? bs : 0); out.dust = Math.max(0, bd + (ad - bs)); } // three-way like shards. SV1: a stored save WITHOUT the key was rewritten by a pre-535faf6 tab (a modern cleaner keeps `dust: 0`), so it says nothing about dust: read it as unchanged (the base), never as 0
  if (a.dd || b.dd) { const x = a.dd, y = b.dd; out.dd = !y ? x : !x ? y : x.d > y.d ? x : y.d > x.d ? y : (() => { const m = { d: x.d, t: Math.max(x.t, y.t), g: Math.max(x.g, y.g) }; const bb = Math.max(x.b || 0, y.b || 0); if (bb) m.b = bb; return m; })(); } // cycle 27: the newer day wins, the same day keeps the larger counters (a tab can only have paid MORE)
  if (a.gp || b.gp) { const ga = a.gp || { b: 0, d: 0 }, gb = b.gp || { b: 0, d: 0 }; const bs = opts.baseGp; // storage's gp at this tab's last sync: three-way like shards, so an in-tab reset / increment survives while another tab's change is added
    out.gp = bs ? { b: Math.max(0, gb.b + (ga.b - bs.b)), d: Math.max(0, gb.d + (ga.d - bs.d)) } : { b: Math.max(ga.b, gb.b), d: Math.max(ga.d, gb.d) }; }
  return rmCleanSave(out);
}

class RealmArena {
  constructor({ container, save, onSave, onExit, seed }) {
    this.container = container;
    const pageSave = onSave || (() => {});
    this._onSave = (s) => { const r = pageSave(s); if (r !== false) rmWriteFxKeep(); return r; }; // cycle 21: after the page's write, mirror fx into the top-level `realmFx` an old tab never strips
    this.onSave = (sv) => { this._saveDirty = false; if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = 0; } this.saveWrites = (this.saveWrites || 0) + 1; return this._persist(sv); }; // every save goes through the cross-tab merge first (and covers a pending saveSoon, review F16)
    this.onExit = onExit || (() => {});
    this.save = rmCleanSave(rmB1Restore(rmLvRestore(rmFxRestore(rmBagRestore(save, rmReadFxKeep(RM_BAG_KEEP_KEY)), rmReadFxKeep()), rmReadFxKeep(RM_LV_KEEP_KEY)), rmReadFxKeep(RM_B1_KEEP_KEY))); // cycle 26: + the 60-slot overflow (realmBag) // cycle 24: + the forge levels // cycle 22: + the Dash choice; cycle 21: fx an old tab stripped comes back (rmReadFxKeep never throws, even when storage access does)
    this._baseShards = this.save.shards; this._baseDust = this.save.dust || 0; this._baseGp = rmGpOf(this.save.gp); this._gcKnown = this.save.gc ? this.save.gc.slice() : []; this._known = rmKnownOf(this.save.items); this.saveOk = true; this.saveFails = 0; this.walls = null; this.extraGuard = 0;
    this._hitFxOff = rmFlagOff('hitfx'); this._ebTrails = 0; this.dungeon = null; this.fixedWorld = null; this._dv = null; this._dvOff = rmFlagOff('dview'); // optional run controller + fixed-size world (Mad Maze dungeons); null = classic waves
    this.world = null; this.mode = 'waves'; this.camera = { x: 0, y: 0, vw: 960, vh: RM_SHORT }; this._camF = { x: 0, y: 0 }; // setWorld / setMode: a scrolling world with a camera (null = the screen is the world, today's behaviour)
    this._solidAt = null; this._shotSolidAt = null; this._curDm = 1; this.onEnemyKilled = null; this.onEnemyHit = null; // world tile collision + additive kill / hit callbacks (default null)
    this.fireBudget = null; this._ebLive = 0; this._ebCapped = 0; // world fire budget {cap, travel} (PLAYTEST-REVIEW-2 #2), set by realm-world.js; null = today's bullets
    this.onHeroPanel = null; this._heroTab = 'pick'; this.onItem = null; this.onDeathCache = null; this.onMenuOpen = null; this.menuNote = null; // additive loot hooks (Lantern stash payout); null = off (classic arena, town gate)
    const sd = seed === undefined ? (Date.now() & 0xffffffff) : seed;
    this.rng = rmRng(sd);
    this._wpnRng = rmRng(((Number(sd) >>> 0) ^ 0x5bd1e995) >>> 0); // styled-weapon drop rolls (S12): their own seeded stream, so the main rng sequence is unchanged
    this._hurtR = RM_PLAYER.r + 4; // cyc25: enemy-bolt hurt radius (centre distance); a number the hitbox bot can set
    this._hitDbg = rmFlag('hitdbg') === '1'; this.hitDbgN = 0; // cyc25: ?hitdbg=1 draws every hit circle over the sprites (owner screenshots); off = one boolean test per frame
    this.active = false;
    this.state = 'idle'; // idle | banner | play | dead
    this.W = 960; this.H = RM_SHORT;
    this.keys = {};
    this.moveVec = { x: 0, y: 0 }; // touch stick
    this.aimVec = { x: 0, y: 0, on: false };
    this.mouse = { x: 0, y: 0, down: false, seen: false };
    this.shake = 0;
    this.flash = 0; // red hit vignette
    this.run = { wave: 0, kills: 0, shards: 0 };
    this.displayShards = this.save.shards;
    this._avatar = null;
    this._itemArt = null; this._enemyArt = null; this._enemyMap = null; this._driftMap = null; this._enemyDbgOn = false; this._bossArt = null; this._bossLoad = null; this._bossDbg = null; this._bossGhost = null; this._bossReq = null; this._biomeEnemyMap = null; this._edGhosts = null; // optional enemy animations (setEnemyArt)
    this._boltArt = null; this._boltCls = null; this._baCache = null; this._sparks = null; this._curE = null; this._baDraws = 0; this._baeDraws = 0; this._sparkSpawned = 0; this._sparkDraws = 0; // optional bolt art (setBoltArt)
    this._abIconRoot = null; // setAbilityIcons
    // cycle 9 (L): fields that used to be added to the arena later, one by one, during play (each addition gives the arena a new hidden
    // shape and throws away optimised code that read it: the pool-shape rule of cycle 8, applied to the arena itself). Each keeps the
    // value the old code saw before its first write (undefined where the code tests for "not set yet").
    this._enemyVis = 130; this._enemyDbg = null; this.lastDmgColor = undefined; this._dmgTxtT = undefined; this._numC = null; this._spS = null;
    this._noticeQ = null; this._noticeT = 0; this._dslOn = undefined; this.dissolveStats = undefined; this._dslKit = null;
    this._chaseBestT = undefined; this.lastChaseToast = undefined; this._chaseToastT = undefined; this._lootIco = null;
    this.hurtGuard = undefined; // set from outside by the first-run tutorial (realm-tutorial.js); read with typeof === 'function'
    // Cycle 10 L: the 60 fields the rarer paths used to add after the first frame of play (splash weapons _sp*, leech / regen, the forge,
    // backpack and shop panels, a fall, a resize, a gamepad, a full backpack ...), found by a scan of every `this.x =` in this class against
    // the arena's own keys at the first frame. Each is declared with the value every read saw before its first write (undefined), so no
    // read changes; the arena no longer changes shape the first time a player opens a panel, lands a splash hit or falls.
    this._saveWarnAt = undefined; this._padBk = undefined; this._setC = undefined; this._forC = undefined; this._affC = undefined; this.lastResist = undefined; this._apO = undefined; this._leechCap = undefined; this.leechHealed = undefined; this.regenHealed = undefined;
    this._pipCache = undefined; this._heroScale = undefined; this._wsO = undefined; this._heroAtkSeen = undefined; this._rzAt = undefined; this._rzRaf = undefined; this.lastDmgSrc = undefined; this._wReach = undefined; this.deadT = undefined; this.dmgTxtSkipped = undefined;
    this._spG = undefined; this._spX = undefined; this._spY = undefined; this._spR = undefined; this._spOk = undefined; this._spOut = undefined; this._spD = undefined; this._spF = undefined; this.splashN = undefined; this.lastSplash = undefined; this._spFxO = undefined;
    this.splashArtN = undefined; this._spTxtT = undefined; this._spRings = undefined; this.splashRingN = undefined; this._spCache = undefined; this._gHurtT = undefined; this._cacheKAt = undefined; this._shopDom = undefined; this._shopMsg = undefined; this.lastLoss = undefined;
    this._deathZone = undefined; this._fullToastAt = undefined; this.lastFullToast = undefined; this.lastFullSale = undefined; this.lastDust = undefined; this._fShortTimer = undefined; this._tgCodes = undefined; this.panel = undefined; this._forgeUid = undefined; this._msOn = undefined; this._msSel = undefined; this._msAsk = undefined; this._focusReturn = undefined; this._curHid = undefined; this._lastRestored = undefined; this._gcSig = undefined; this._gcCtx = undefined; this._gcLive = undefined; this._uiCalm = undefined; this._armTs = undefined; this._cwMemo = undefined; this._forgeArmUntil = undefined;
    this._forgeSalYesUntil = undefined; this._forgeAsk = undefined; this._forgeChainAt = undefined; this._bpTabName = undefined; this._bpHoverUid = undefined; this._bpDeltaUid = undefined; this._bpStatsOpen = undefined; this._relicOpen = undefined; this._cmpOnUid = undefined; this._floorPatterns = undefined;
    this._fx = null; this._fxPool = null; this._fxDraws = 0; // optional one-shot effect art (setFxArt)
    this.heroProfile = null; // setHeroProfile
    this._heroSrc = null; this._hu = null; // setHeroLevelSource: the active hero {cls, level} (null = classic: account level, no unlock nodes)
    this.weapon = null; this._wq = []; this._wOrbT = [0, 0, 0]; this._wOrbA = 0; this._wCache = null; this._kIn = {}; this._kHero = { x: 0, y: 0 }; this._kWall = 0; this._kW = null; // setHeroWeapon (null = today's fire)
    this.sig = null; this._sigAb = { id: 'sig', key: 'f', icon: '🔥', name: 'Signature', short: '', level: 7, cd: 15 }; // setHeroSignature: the class signature takes the F slot (null = Overdrive, today's behaviour)
    this._tgOff = rmFlagOff('telegraph'); this._tgSpr = null; this._tgDesc = null; this._tgDescKey = ''; this._tgSndAt = -9; this.tgStarted = 0; this.tgDrawn = 0; this._tgLk = { scale: 1, alpha: 0, len: 0 }; // TG3 telegraphs
    this.acc = null; this._accRaw = undefined; this._accT = 1; this._ebCB = null; this._ebCBKey = ''; // TG3 accessibility prefs (MMAccess.prefs; null = defaults)
    this.focus = null; this._focusOff = rmFlagOff('focus'); this._fDom = null; this._fHudT = 0; this._fShown = ''; this._fMask = -1; this._fPlaceT = -9; this.focusShorts = 0; // FO2 focus (MMFocus state; null = off)
    this.sg = { powT: 0, powMul: 1, fx: { t: 0, max: 0.5, x: 0, y: 0, r: 0, color: '#fff' }, bloom: { t: 0, x: 0, y: 0, r: 0, tick: 0 }, bones: { t: 0, a: 0, n: 0, heal: 0, frac: 0 } }; // signature runtime state (preallocated)
    this._heroArt = null; this._heroClass = null; this._heroSt = null; this._heroDbg = null; this._heroHurtAt = -9; this._heroAtkAt = -9; this._heroFxAt = -9; this._heroFxKind = ''; this._heroFxSeen = undefined; // optional hero animations (setHeroArt); cycle 29 A8: _heroFxAt / _heroFxKind = the roll (dash) / cast (ability) strip window
    this.team = null; this.role = 'solo'; this.down = false; this.reviveT = 0; this._firing = false;
    this._idleT = 0; this.resting = false; this.restN = 0; // ID-51: game seconds since the last play input; resting = enemies stand down (no aggro, no fire); restN = rests entered
    this._menuMode = false; this._deathShown = false; this._lastCache = ''; this._menuDom = null; this._deathDom = null; this._menuBtn = null; // in-game menu + death screen: opt-in via setMenuMode(true)
    this._pf = { ema: 16, slow: 0, fast: 0, q: 1, on: false }; this._cssK = 1; this._vpKey = ''; this._cvKey = ''; this._rzKey = ''; // perf guard (render-resolution scale) + resize caches
    try { this._pf.on = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || (typeof window !== 'undefined' && 'ontouchstart' in window); } catch (e) { this._pf.on = false; }

    this.canvas = document.createElement('canvas');
    this.canvas.id = 'realm-canvas';
    this.canvas.setAttribute('role', 'img'); this.canvas.setAttribute('aria-label', 'Realm play field');
    this.container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this._wireInit();
    this._makePools();
    this._calcStats();
    this._bakeSprites();
    this._bindInput();
    this._resize();
    this._onStorage = (e) => { if (!e.key || e.key === RM_SAVE_KEY) this.resyncSave(); }; // kept on the instance so destroy() can remove it (cycle0 L-11)
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('storage', this._onStorage);
    // Review F16: hot paths (a kill, a partner's kill reward) mark the save dirty (saveSoon) and ONE coalesced persist runs RM_SAVE_SOON_MS later; every
    // explicit onSave (pickup, death, wave, shop, exit ...) persists at once and clears the pending one. Flushed on stop (exit / death screen leave),
    // menu open, `visibilitychange: hidden` and `pagehide`, so closing or hiding the tab never loses a kill's shards.
    this._saveDirty = false; this._saveTimer = 0; this.saveWrites = 0; this.saveSoonCalls = 0; // test hooks: persists run / saveSoon requests
    this._onHide = () => { this.flushSave(); };
    this._onVis = () => { if (typeof document !== 'undefined' && document.visibilityState === 'hidden') this.flushSave(); };
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pagehide', this._onHide);
    if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', this._onVis);
  }

  // Review F16: request a persist soon (coalesced: at most one per RM_SAVE_SOON_MS however many kills land in a frame). Returns nothing; flushSave() forces it.
  saveSoon() {
    this.saveSoonCalls++;
    this._saveDirty = true;
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => { this._saveTimer = 0; this.flushSave(); }, RM_SAVE_SOON_MS);
  }
  // Persist now if a saveSoon is pending. Returns the persist result, or true when nothing was pending.
  flushSave() {
    if (this._saveTimer) { clearTimeout(this._saveTimer); this._saveTimer = 0; }
    if (!this._saveDirty) return true;
    return this.onSave(this.save);
  }

  // Replace the in-memory save with `m` in place (callers hold references to this.save) and refresh what depends on it.
  _adopt(m) {
    const sv = this.save; const before = JSON.stringify([sv.level, sv.items, sv.eq]);
    Object.keys(sv).forEach((k) => { delete sv[k]; }); Object.assign(sv, m);
    if (JSON.stringify([sv.level, sv.items, sv.eq]) !== before) { this.markStatsDirty(); this._calcStats(); if (this.active) this._syncHud(); }
  }

  // Merge with whatever is in storage now (another tab may have written) without writing.
  resyncSave() {
    const stored = rmReadStoredRealm();
    if (!stored) return false;
    this._adopt(rmMergeSave(this.save, stored, { base: this._baseShards, baseDust: this._baseDust, known: this._known, baseGp: this._baseGp, gcKnown: this._gcKnown }));
    this._syncBase(stored); // the bases are what storage held at this sync (review F7: not the merged value, or an unsaved in-memory delta is lost)
    return true;
  }

  // The three-way merge bookkeeping (_known uids, shard / dust / pity bases) = exactly what `stored` (the raw realm in storage) holds.
  _syncBase(stored) {
    const st = rmCleanSave(stored);
    this._known = rmKnownOf(st.items); this._baseShards = st.shards; this._baseDust = st.dust || 0; this._baseGp = rmGpOf(st.gp); this._gcKnown = st.gc ? st.gc.slice() : [];
    return st;
  }

  // Merge, write, then set the bookkeeping from what storage REALLY holds after the write (review F1): a write that failed (quota full, blocked storage)
  // leaves storage as it was, so a fresh pickup stays "new here" and is written next time instead of being read as "sold in another tab".
  // Returns true when storage now holds this save (also on this.saveOk); false = not saved (this.saveFails counts them, a calm note shows in play).
  // cycle 26 (beta m8): shards / dust above RM_WALLET_MAX were cut by the save cleaner without a word. Before a write the wallet is clipped here and a
  // short note says how much did not fit (once per 20 s). -> { shards, dust } clipped amounts (0 = nothing clipped).
  _walletClip() {
    const sv = this.save, out = { shards: 0, dust: 0 }; if (!sv) return out;
    if (Number(sv.shards) > RM_WALLET_MAX) { out.shards = Math.floor(sv.shards - RM_WALLET_MAX); sv.shards = RM_WALLET_MAX; }
    if (Number(sv.dust) > RM_WALLET_MAX) { out.dust = Math.floor(sv.dust - RM_WALLET_MAX); sv.dust = RM_WALLET_MAX; }
    if (out.shards || out.dust) {
      this.walletClips = (this.walletClips || 0) + 1;
      this.lastWalletClip = `Wallet full (${RM_WALLET_MAX.toLocaleString("en-US")} max): ${[out.shards ? `${rmCompact(out.shards)} 💎` : '', out.dust ? `${rmCompact(out.dust)} dust` : ''].filter(Boolean).join(' and ')} did not fit`;
      const now = Date.now();
      if (this.player && !(now - (this._walletNoteAt || 0) < 20000)) { this._walletNoteAt = now; try { this._notice(this.lastWalletClip, '#ffd27a'); } catch (e) { /* cosmetic */ } }
    }
    return out;
  }
  _persist(sv) {
    this._walletClip();
    this.resyncSave();
    let ret; try { ret = this._onSave(this.save); } catch (e) { ret = false; }
    const stored = rmReadStoredRealm();
    let ok = ret !== false;
    if (stored) {
      const st = this._syncBase(stored);
      ok = ok && st.shards === this.save.shards && (st.dust || 0) === (this.save.dust || 0) && st.items.length === this.save.items.length && st.items.every((it, i) => it.n === this.save.items[i].n && it.r === this.save.items[i].r && (it.t || 0) === (this.save.items[i].t || 0));
    } else { // nothing readable in storage (no storage, or a page that saves elsewhere): keep every item as new here, never drop one
      this._known = new Set();
      if (rmStorageBlocked()) ok = false; // cycle 26 (beta M2): blocked storage = not saved, whatever the page's onSave returned
      // FZ issue C: a FAILED write leaves the bases where they were (the unsaved shards / dust / pity are still this tab's delta for the next merge)
      if (ok) { this._baseShards = this.save.shards; this._baseDust = this.save.dust || 0; this._baseGp = rmGpOf(this.save.gp); }
    }
    this.saveOk = ok;
    this._syncSaveWarn(true); // ID-65 (cyc14 S): the persistent chip follows this flag
    if (!ok) {
      this.saveFails = (this.saveFails || 0) + 1;
      const now = Date.now();
      if (this.active && this.player && !(now - (this._saveWarnAt || 0) < 20000)) { this._saveWarnAt = now; try { this._notice(rmStorageBlocked() ? 'Storage blocked: progress is not saved' : 'Storage full: progress not saved yet', '#ff9a8a'); } catch (e) { /* cosmetic */ } }
    }
    return ok;
  }

  // ---------- team play ----------

  // role: 'host' | 'guest'; link: { send, onMessage, close }. Call before start(); clearTeam() after the run.
  setTeam(role, link, name, mode, slot) {
    this.clearTeam();
    this.role = role;
    this.team = new RealmTeam({ arena: this, role, link, name, mode, slot });
  }

  clearTeam() {
    if (this.team) this.team.close();
    this.team = null; this.role = 'solo'; this.down = false; this.reviveT = 0;
    const el = document.getElementById('realm-partner'); if (el) el.classList.add('hidden');
  }

  // The nearest living player to a point — enemies aim at whoever is closest.
  _nearest(x, y) {
    // cycle 3 (L hot path): solo (no ready partner) the answer is always this.player, so no distance is measured. Each Math.hypot
    // call returns a boxed number (12 bytes), once per enemy per frame.
    const t0 = this.team;
    if (!(t0 && t0.role === 'host' && t0.partner && t0.partner.ready && !t0.partner.down)) return this.player;
    let best = this.down ? null : this.player; let bd = best ? Math.hypot(best.x - x, best.y - y) : 1e9;
    const t = this.team;
    if (t && t.role === 'host' && t.partner && t.partner.ready && !t.partner.down) {
      const d = Math.hypot(t.partner.x - x, t.partner.y - y);
      if (d < bd) { best = t.partner; bd = d; }
    }
    return best || this.player;
  }

  _revive(frac) {
    this.down = false; this.reviveT = 0;
    this.player.hp = Math.max(1, Math.ceil(this.stats.maxHp * frac)); this.player.iframes = 1.5;
    this._floatText(this.player.x, this.player.y - 28, 'revived!', '#7ee787');
    this._syncHud();
  }

  _teamWipe() {
    if (this.state === 'dead') return;
    if (this.team) { this.team.ev('end', ['wipe']); this.team._sendSnap(); } // _die() stops the host tick, so push the news out now
    this.down = false; this.player.hp = 0;
    this._die();
  }

  // The partner (or the host) ended the run.
  _teamEnd(why) {
    if (!this.active) return;
    if (why === 'wipe') { // we fell with them: the same cache as dying alone
      this.save.deaths += 1; this._setBestWave(this.run.wave - 1);
      this._deathBonus();
      this.onSave(this.save);
      this.stop(); this.onExit('death'); return;
    }
    this.onSave(this.save);
    this.stop(); this.onExit(why === 'lost' ? 'lost' : 'leave');
  }

  // A kill / wave bonus the host told us about: pay it out with OUR multipliers.
  _teamReward(r) {
    const sv = this.save;
    if (r.t === 'wave') { const gain = Math.max(0, Math.round(r.sh)); sv.shards += gain; this._setBestWave(this.run.wave); this.run.shards += gain; this.onSave(sv); this._syncHud(); return; }
    const gain = Math.max(1, Math.round(r.sh * this.stats.shards));
    sv.shards += gain; this.run.shards += gain;
    if (r.t === 'drifter') sv.kb.drifter += 1;
    else if (r.boss) { sv.kb.boss += 1; sv.kills += 1; if (r.tenths && (!sv.bossBestT || r.tenths < sv.bossBestT)) this._setBossBest(r.tenths); } else if (Object.prototype.hasOwnProperty.call(sv.kb, r.t) && typeof sv.kb[r.t] === 'number') { sv.kb[r.t] += 1; sv.kills += 1; }
    this._floatText(this.player.x, this.player.y - 36, `+${gain} 💎`, '#8fe9ff');
    this._gainXp(Math.max(1, Math.round(r.xp * this.stats.xp)));
    this.saveSoon(); // review F16: one coalesced persist for a burst of partner kills
  }

  // ---------- pools ----------

  _makePools() {
    const make = (n, f) => Array.from({ length: n }, f);
    this.pBullets = make(RM_POOL.pBullets, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, ws: null, st: 0, age: 0, cx: 0, cy: 0, ph: 0, bc: 0, ch: 0, ux: 1, uy: 0, sp: 0, bk: false, tx: 0, ty: 0, lb: 0, ho: 0, sq: 0, cr: 0, dmg: 0, own: 0, pr: 0, hn: 0, h0: -1, h1: -1, h2: -1 })); // ws..ho: weapon-style bolt state (setHeroWeapon); sq: splashed (G11); cr..h2: set by firePlayerBulletFrom on every shot (cyc8 L: declared here, see the note on the enemy pool)
    this.eBullets = make(RM_POOL.eBullets, RM_NEW_EBOLT); // ok/oa/on: the owner's type, art id and boss name (cyc7 fall card); rl/dm: set by fireEnemyBullet on every shot
    // cyc8 L: every field a pooled object ever gets is declared in its pool literal. Before, an enemy left the pool with 16 fields and
    // was given about 45 more one by one (spawnEnemy, the world, the first draw, the first hit...), a bolt 8 more, a text 2 more.
    // Each of those additions gives the object a new hidden shape, and the browser throws away its optimised code for every function
    // that had assumed the old shape: _updateBullets, _updateEnemies, _buildHash, _draw... were sent back to the interpreter again
    // and again while new enemies and bolts came into use (V8 trace: 17 x "dependent code ... changed" on _updateBullets in 12 s),
    // and interpreted bullet maths allocates a number object per operation: that was the "13.5 KB per frame in _updateBullets while
    // the hero fires and walks". The values below are exactly what spawnEnemy / the first-draw guards write (undefined where the old
    // code relied on "not set yet"), so nothing reads differently; only the shape is fixed from the start.
    this.enemies = make(RM_POOL.enemies, RM_NEW_ENEMY);
    this.drifters = make(RM_POOL.drifters, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, turn: 0, kind: 'wisp' }));
    this.hazards = make(RM_POOL.hazards, () => ({ active: false, x: 0, y: 0, kind: 'lava', tick: 0 }));
    this.biome = 0; this.clock = 0; this.bossT0 = 0; this._speedMul = 1;
    this.particles = make(RM_POOL.particles, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '#fff', size: 3 }));
    this.texts = make(RM_POOL.texts, () => ({ active: false, x: 0, y: 0, vy: 0, life: 0, text: '', color: '#fff', ico: '', ir: 0, plain: '', outline: '', notice: false }));
    this.bags = make(RM_POOL.bags, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0, t: 0, id: '', r: 0, gear: null, tier: undefined, lifetime: Infinity, waitRoom: false, fb: undefined })); // cyc8 L: gear..fb declared here (were added on the first drop; fb by the world's first-bag rule)
    this.abilityCd = [0, 0, 0, 0];
    this.shield = { hits: 0, t: 0 };
    this.overdriveT = 0;
    this.player = { x: 0, y: 0, hp: RM_PLAYER.hp, dashT: 0, iframes: 0, fireCd: 0, aim: 0, facing: 1, moving: false, bob: 0, status: null, _stm: null, _stNext: Infinity, _stAcc: 0 }; // status..: MMStatus state + cached mods (applyStatus)
    this._stT = 0; this._stList = null; this._stListT = -1; this._stDrawn = []; this._stCache = null; this._stAnchor = null; this._stAnchorT = -1; // status clock (s), HUD icon row
  }

  _take(pool) {
    for (let i = 0; i < pool.length; i++) if (!pool[i].active) { if (pool === this.enemies) this._spawnN++; return pool[i]; }
    return null;
  }

  // ---------- shared-module wiring (hash, gamepad, aim assist, sfx, reduce-motion); every piece degrades to a no-op if its script is missing ----------

  _wireInit() {
    this._hash = typeof MMHash !== 'undefined' ? MMHash.create(64) : null;
    this._spawnN = 0; this._hashN = -1; this._hq = { x: 0, y: 0, best: -1 };
    this._hitCb = (id) => { // exact circle test; the lowest pool index wins, like the old linear scan
      const e = this.enemies[id]; if (!e.active || (this._hq.best >= 0 && id > this._hq.best)) return;
      const r = this._hitR(e); const dx = this._hq.x - e.x; const dy = this._hq.y - e.y;
      if (dx * dx + dy * dy < r * r) this._hq.best = id;
    };
    this._padPrev = [false, false, false, false]; this._aimTargets = [];
    this.sfx = null; this._gesture = false; this._actx = null;
    this._padPause = false; this._padWas = false; this._padNavPrev = -1; // cycle 29 A10: pad menu navigation edge mask (-1 = the next open panel takes the held pad state as already held)
    this._holdFire = rmFlag('holdfire') !== '0'; // world rule: off-screen shooters hold their fire; ?holdfire=0 (or setHoldFire(false)) lets them shoot
    this._padBack = false; // pad Back / Select (button 8): restart edge (fall screen or open menu only)
    this._padRes = { move: { x: 0, y: 0 }, aim: { x: 0, y: 0, on: false }, fire: false, ability: [false, false, false, false], pause: false }; // reused every frame (no per-frame allocation)
    this._aimAssist = true; this._reduced = false;
    let hpq = ''; try { hpq = location.search || ''; } catch (e) { hpq = ''; }
    this._shoreFadeOn = !/[?&]shorefade=0(&|$)/.test(hpq); this._shoreFadeToast = false; // ID-01 (?shorefade=0: off)
    this._lvFloorOn = !/[?&]lvfloor=0(&|$)/.test(hpq); this.lvFloorUsed = 0; // ID-68 (?lvfloor=0: off; lvFloorUsed is a test counter, never saved)
    this._hitPauseOn = !/[?&]hitpause=0(&|$)/.test(hpq); this._hitPauseAt = -1; this.hitPausedFrames = 0; // ID-14
    // AR (NEXT-SLICES-3 Wave 4): Realm one-thumb access, opt-in per page (enableAccess2(); the town classic arena never calls it, duels never use it).
    this._ax2 = false; this._autoFire = false; this._aimToggle = false; this._shapes = false; this._aimPressMax = 0; this.autoFireN = 0;
    this._asT = null; this._asX = 0; this._asY = 0; this._asVx = 0; this._asVy = 0; // aim-assist snap target + its smoothed velocity (lead, cycle 27 fix E)
    this._afT = null; this._afX = 0; this._afY = 0; this._afVx = 0; this._afVy = 0; // auto-fire target + its smoothed velocity (lead)
    this._txtFont = 'bold 14px system-ui, sans-serif'; this._txtScale = 1;
    this._wireRefresh();
    this._mountAimToggle();
  }

  // Small HUD toggle for touch aim assist (stored in 'mm-aim-assist'; the realm save is untouched). Idempotent.
  _mountAimToggle() {
    if (typeof document === 'undefined') return;
    const hud = document.getElementById('realm-hud'); if (!hud) return;
    let b = document.getElementById('realm-aim-btn');
    if (!b) {
      b = document.createElement('button'); b.id = 'realm-aim-btn'; b.type = 'button'; b.textContent = '🎯';
      b.style.cssText = 'position:absolute;right:0;top:calc(100% + 4px);pointer-events:auto;width:44px;height:44px;border-radius:50%;border:2px solid rgba(255,255,255,0.6);background:rgba(0,0,0,0.55);font-size:18px;padding:0;'; // out of the flex row so the phone HUD keeps its width
      hud.appendChild(b);
      b.addEventListener('click', () => this.setAimAssist(!this._aimAssist));
    }
    this._aimBtn = b; this._syncAimBtn();
  }

  _syncAimBtn() {
    const b = this._aimBtn; if (!b) return;
    b.setAttribute('aria-label', 'Aim assist: ' + (this._aimAssist ? 'on' : 'off') + ' (toggle)');
    b.setAttribute('aria-pressed', this._aimAssist ? 'true' : 'false');
    b.style.opacity = this._aimAssist ? '1' : '0.5';
    b.title = 'Aim assist ' + (this._aimAssist ? 'on' : 'off');
  }

  // Re-read the two preferences (aim-assist toggle, reduce-motion); called on construction and at every start().
  _wireRefresh() {
    try { this._aimAssist = localStorage.getItem('mm-aim-assist') !== '0'; } catch (e) { this._aimAssist = true; }
    this._aimCone = this._assistOn() ? MMAssist.aimCone(this._assistPref()) : 14; // ID-06 aim help: 14 (Off, the old cone) / 20 / 26 / 32 degrees
    this._syncAimBtn();
    this._readReduced();
  }

  // Reduce-motion, full read: the stored override ('1' / '0', MMMotion.KEY) wins, else the OS setting. Same rule as MMMotion.reduced,
  // but the MediaQueryList is built once and kept (its .matches is live), so the frame loop allocates nothing (cycle1 L-18).
  _readReduced() {
    try {
      if (typeof MMMotion === 'undefined') { this._reduced = false; return; }
      let v = null; try { v = localStorage.getItem(MMMotion.KEY); } catch (e) { v = null; }
      this._rmOv = v === '1' ? true : (v === '0' ? false : null);
      this._rmAt = performance.now();
      this._reduced = this._rmOv !== null ? this._rmOv : this._rmOs();
      if (this._uiCalm !== this._reduced && typeof MMUiIcons !== 'undefined') { this._uiCalm = this._reduced; MMUiIcons.install(); MMUiIcons.setCalm(this._reduced); } // cycle 25 G: Epic glint CSS + the calm switch
    } catch (e) { this._reduced = false; }
  }
  _rmOs() {
    try {
      if (this._rmQ === undefined) this._rmQ = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      return !!(this._rmQ && this._rmQ.matches);
    } catch (e) { return false; }
  }
  // Per frame: the OS setting is still followed on the very next frame (one property read); the stored override is re-read at most
  // every 50 ms (it used to be a localStorage read and a new matchMedia object on every frame). A clock that does not move
  // (tests that freeze time) reads the store each frame, as before.
  _readReducedFrame() {
    const t = performance.now(); const still = t === this._rmT; this._rmT = t; // still: no time passed since the last frame
    if (still || this._rmAt === undefined || t - this._rmAt >= 50 || t < this._rmAt) { this._readReduced(); return; }
    this._reduced = this._rmOv !== null ? this._rmOv : this._rmOs();
  }

  setAimAssist(on) {
    this._aimAssist = !!on; this._syncAimBtn();
    try { localStorage.setItem('mm-aim-assist', on ? '1' : '0'); } catch (e) { /* ignore */ }
  }

  // Sound: created lazily and only after a real user gesture (so no autoplay), music stays off. Tests may assign arena.sfx.
  // The AudioContext is created / resumed INSIDE the user-gesture handler (iOS Safari only unlocks audio there).
  _unlockAudio() {
    this._gesture = true;
    try {
      if (!this._actx) { const C = typeof AudioContext !== 'undefined' ? AudioContext : (typeof webkitAudioContext !== 'undefined' ? webkitAudioContext : null); if (C) this._actx = new C(); }
      if (this._actx && this._actx.state === 'suspended' && this._actx.resume) { const r = this._actx.resume(); if (r && r.catch) r.catch(() => {}); }
    } catch (e) { /* audio must never break the game */ }
    if (!this.sfx && typeof MMSfx !== 'undefined') {
      try { const f = MMSfx.create({ storage: localStorage, ctxFactory: () => this._actx }); f.setMusic(false); this.sfx = f; } catch (e) { /* ignore */ }
    }
  }

  _snd(name) {
    let f = this.sfx;
    if (!f) {
      if (!this._gesture || typeof MMSfx === 'undefined') return;
      try { f = this.sfx = MMSfx.create({ storage: localStorage, ctxFactory: () => this._actx }); f.setMusic(false); } catch (e) { return; }
    }
    try { if (f.isMuted && f.isMuted()) return; f.play(name); } catch (e) { /* audio must never break the game */ } // the Sound (mute) setting wins
  }

  // Effective screen shake in px (0 under reduced motion).
  shakeAmt() { return typeof MMMotion !== 'undefined' ? MMMotion.shake(this.shake, this._reduced) : (this._reduced ? 0 : this.shake); }

  // Index of the first active enemy whose hit circle contains (x, y), via the spatial hash; -1 if none.
  _boltHitIndex(x, y) {
    const h = this._hash;
    if (!h) { // fallback without the module
      for (let j = 0; j < this.enemies.length; j++) { const e = this.enemies[j]; if (!e.active) continue; const r = this._hitR(e); if ((x - e.x) * (x - e.x) + (y - e.y) * (y - e.y) < r * r) return j; }
      return -1;
    }
    if (this._hashN !== this._spawnN) this._buildHash();
    this._hq.x = x; this._hq.y = y; this._hq.best = -1;
    h.query(x, y, 0, this._hitCb);
    return this._hq.best;
  }

  _buildHash() {
    const h = this._hash; h.clear();
    for (let j = 0; j < this.enemies.length; j++) { const e = this.enemies[j]; if (e.active) h.insert(j, e.x, e.y, this._hitR(e)); }
    this._hashN = this._spawnN;
  }

  // Gamepad: first connected pad feeds the same move/aim/fire/ability inputs as keyboard and touch.
  // Same mapping as MMPad.read, but written into one reused result object (MMPad.read allocates ~6 objects per call).
  _readPad() {
    this._pad = null;
    if (typeof MMPad === 'undefined' || typeof navigator === 'undefined' || !navigator.getGamepads) return this._padGone();
    let pads; try { pads = navigator.getGamepads(); } catch (e) { return this._padGone(); }
    if (!pads) return this._padGone();
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i]; if (!gp || gp.connected === false) continue;
      const b = gp.buttons || [];
      for (let k = 0; k < b.length; k++) if (b[k] && (b[k].pressed === true || b[k].value > 0.5)) { if (!this._actx || !this.sfx) this._unlockAudio(); break; } // a pad press counts as a gesture
      this._padWas = true;
      return (this._pad = MMPad.DEAD !== undefined ? this._padFill(gp) : MMPad.read(gp));
    }
    return this._padGone();
  }

  // The pad went away: forget its held buttons so a reconnect cannot fire a stale edge.
  _padGone() {
    if (this._padWas) { this._padPrev.fill(false); this._padPause = false; this._padBack = false; this._padBk = false; this._padWas = false; }
    return null;
  }

  _padFill(gp) {
    const r = this._padRes, a = gp.axes || [], b = gp.buttons || [], D = MMPad.DEAD;
    const dn = (x) => !!x && (x.pressed === true || (+x.value || 0) > 0.5);
    let x = +a[0] || 0, y = +a[1] || 0, m = Math.hypot(x, y);
    if (m <= D) { r.move.x = 0; r.move.y = 0; } else { const o = Math.min(1, (m - D) / (1 - D)); r.move.x = (x / m) * o; r.move.y = (y / m) * o; }
    // cycle 29 A10: the d-pad (12-15) moves like the left stick when the stick is inside its dead zone (same as MMPad.read)
    if (m <= D) { const px = (dn(b[15]) ? 1 : 0) - (dn(b[14]) ? 1 : 0), py = (dn(b[13]) ? 1 : 0) - (dn(b[12]) ? 1 : 0); if (px || py) { const pn = Math.hypot(px, py); r.move.x = px / pn; r.move.y = py / pn; } }
    x = +a[2] || 0; y = +a[3] || 0; m = Math.hypot(x, y);
    r.fire = m > MMPad.FIRE_AT || dn(b[7]);
    if (m <= D) { r.aim.x = 0; r.aim.y = 0; r.aim.on = false; } else { const o = Math.min(1, (m - D) / (1 - D)); r.aim.x = (x / m) * o; r.aim.y = (y / m) * o; r.aim.on = o > 0; }
    r.ability[0] = dn(b[0]) || dn(b[5]); r.ability[1] = dn(b[1]) || dn(b[4]); r.ability[2] = dn(b[2]); r.ability[3] = dn(b[3]);
    r.pause = dn(b[9]);
    this._padBk = dn(b[8]); // Back / Select (restart edge): kept beside the result so it stays the same shape as MMPad.read
    return r;
  }

  // Start (button 9) opens / closes the pause + backpack panel, like B / Esc: one toggle per press.
  _padPauseEdge() {
    const on = !!(this._pad && this._pad.pause);
    if (on && !this._padPause && !this._deathShown) { if (this.panel || this.paused) this.setPaused(false); else this._panel('bp'); }
    this._padPause = on;
    this._padNavTick();
    // Universal Restart (CONTROLS.md): pad Back / Select restarts only where R does (the fall screen, or the open menu's confirm).
    const bk = !!(this._pad && this._padBk);
    if (bk && !this._padBack) {
      if (this._deathShown) { const b = this._deathDom && this._deathDom.querySelector('button[data-d="again"]'); if (b) b.click(); }
      else if (this.panel === 'menu' && this.canRestart && this.canRestart()) this._menuConfirm(true);
    }
    this._padBack = bk;
  }

  // cycle 29 A10: gamepad navigation of the open Realm dialogs (menu, bag, board, shop, hero picker, fall card). Before, a pad could only press Start:
  // d-pad / left stick walk the focus through the dialog's buttons, A presses the focused one, B closes the dialog (like Esc). Edge-triggered; the pad
  // state seen on the first frame of an open dialog counts as already held, so the press that opened it never also activates something.
  _padNavTick() {
    const dlg = this.panel || this._deathShown ? this._dialogEl() : null;
    if (!dlg || !dlg.getClientRects().length) { this._padNavPrev = -1; return; }
    let gp = null; try { const l = navigator.getGamepads(); for (let i = 0; l && i < l.length; i++) if (l[i] && l[i].connected !== false) { gp = l[i]; break; } } catch (e) { gp = null; }
    if (!gp) return;
    const bt = (i) => { const x = gp.buttons && gp.buttons[i]; return !!x && (x.pressed === true || (+x.value || 0) > 0.5); };
    const ax = (i) => (gp.axes && Number.isFinite(gp.axes[i]) ? gp.axes[i] : 0);
    const m = (bt(12) || ax(1) < -0.6 ? 1 : 0) | (bt(13) || ax(1) > 0.6 ? 2 : 0) | (bt(14) || ax(0) < -0.6 ? 4 : 0) | (bt(15) || ax(0) > 0.6 ? 8 : 0) | (bt(0) ? 16 : 0) | (bt(1) ? 32 : 0);
    const prev = this._padNavPrev; this._padNavPrev = m;
    if (prev < 0) return;
    const hit = m & ~prev; if (!hit) return;
    if (hit & 32) { if (!this._deathShown) this.setPaused(false); return; } // B: close like Esc (the fall card has its own buttons)
    const step = hit & (2 | 8) ? 1 : hit & (1 | 4) ? -1 : 0;
    const f = Array.prototype.filter.call(dlg.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]'), (x) => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
    if (step && f.length) { const i = f.indexOf(document.activeElement); const t = f[i < 0 ? (step > 0 ? 0 : f.length - 1) : (i + step + f.length) % f.length]; try { t.focus({ preventScroll: true }); } catch (er) { t.focus(); } }
    else if ((hit & 16) && document.activeElement && dlg.contains(document.activeElement) && document.activeElement.click) document.activeElement.click();
  }

  countActive(name) {
    let n = 0;
    const pool = this[name];
    for (let i = 0; i < pool.length; i++) if (pool[i].active) n++;
    return n;
  }

  // Stats = base + level + equipped items (recomputed when level / equipment changes, read every frame).
  // opts (G8, optional): { noGear: true } = the same stats with nothing equipped (the "Base" column); { eqOverride: { slot: uid | 0 } } = the stats as if that
  // slot held that item (the compare UI; level / class gates are skipped for the overridden slots so locked items compare too). With opts the call is
  // pure: it returns a fresh object and never touches this.stats or the save.
  // P2 (phone perf): the non-pure call is cached behind a dirty flag (markStatsDirty) plus an input signature (_stSig: level, the equipped items
  // and their t/r/a/sig/f, the hero / class / passives, buffs, status mods, world / mode / team), so a call with nothing changed does no work.
  // A hit returns exactly what a recompute would (gear-stats-cache.test.js checks cached == _calcStatsNow over random sequences); a caller that
  // edited this.stats in place gets a fresh copy, like before. Pure calls and duels always recompute.
  _calcStats(opts) {
    const o = opts && typeof opts === 'object' ? opts : null;
    if (o && (o.noGear || o.eqOverride)) return this._calcStatsNow(o); // pure: this.stats and the cache are untouched
    if (!this.save || (this.team && this.team.isPvp)) { this._stDirty = true; return this._calcStatsNow(null); } // a duel sets its own fixed stats: recompute after it
    const A = this._stSigA || (this._stSigA = []), B = this._stSigB || (this._stSigB = []);
    const n = this._stSig(B); let same = !this._stDirty && !!this._stC && n === A.length;
    for (let i = 0; same && i < n; i++) { const x = A[i], y = B[i]; if (x !== y && !(x !== x && y !== y)) same = false; }
    if (same) {
      const c = this._stC, cur = this.stats; let ok = cur === c.obj;
      if (ok) { const ks = c.keys; for (let i = 0; i < ks.length; i++) { const k = ks[i], x = cur[k], y = c.vals[k]; if (x !== y && !(x !== x && y !== y)) { ok = false; break; } } }
      if (!ok) { const st = Object.assign({}, c.vals); Object.defineProperty(st, 'sets', { value: c.sets, enumerable: false }); if (c.resMap) Object.defineProperty(st, 'resMap', { value: c.resMap, enumerable: false }); c.obj = st; this.stats = st; }
      this.statsHits = (this.statsHits || 0) + 1; // test hook
      return this.stats;
    }
    const st = this._calcStatsNow(null);
    this._stSigA = B; this._stSigB = A; B.length = n; this._stDirty = false;
    this._stC = { obj: st, vals: Object.assign({}, st), keys: Object.keys(st), sets: st.sets, resMap: st.resMap };
    this.statsRuns = (this.statsRuns || 0) + 1; // test hook
    return st;
  }
  // Equipment, level, buffs or passives changed: the next _calcStats() recomputes (the signature also catches it; this is the explicit flag).
  markStatsDirty() { this._stDirty = true; }
  // Writes every input of the non-pure _calcStats into `b` (no strings built); returns the count.
  _stSig(b) {
    let i = 0; const s = this.save, p = this.player, hp = this.heroProfile, sm = p ? p._stm : null, u = this._hu, eq = s.eq || {}, items = s.items;
    b[i++] = s; b[i++] = s.level; b[i++] = eq; b[i++] = items; b[i++] = items ? items.length : -1;
    for (let k = 0; k < RM_SLOTS.length; k++) {
      const uid = eq[RM_SLOTS[k]]; const it = uid && items ? items.find((x) => x.n === uid) : null;
      b[i++] = uid; b[i++] = it || null; b[i++] = it ? RM_ITEM_BY_ID[it.id] : null;
      if (it) { b[i++] = it.id; b[i++] = it.t; b[i++] = it.r; b[i++] = it.a; b[i++] = it.sig; const f = it.f; b[i++] = f; b[i++] = f && typeof f === 'object' ? f.id : null; b[i++] = f && typeof f === 'object' ? f.v : null; b[i++] = f && typeof f === 'object' ? f.l : null; const fx = it.fx; b[i++] = fx; if (Array.isArray(fx)) for (let j = 0; j < fx.length && j < 4; j++) { const q = fx[j]; b[i++] = q && typeof q === 'object' ? q.id : null; b[i++] = q && typeof q === 'object' ? q.v : null; b[i++] = q && typeof q === 'object' ? q.l : null; } }
    }
    b[i++] = hp; if (hp) { b[i++] = hp.hp; b[i++] = hp.dmg; b[i++] = hp.rate; b[i++] = hp.speed; b[i++] = hp.iframes; }
    b[i++] = u; if (u) { b[i++] = u.cls; b[i++] = u.level; }
    b[i++] = this._unl();
    b[i++] = this.mode; b[i++] = this.world; b[i++] = this.dungeon; b[i++] = this.team;
    const hs = this._heroWorldScale(); b[i++] = hs ? hs.dmg : null; b[i++] = hs ? hs.rate : null;
    b[i++] = this.buffDmg; b[i++] = p; b[i++] = sm; if (sm) { b[i++] = sm.dmg; b[i++] = sm.rate; b[i++] = sm.speed; }
    b[i++] = this.extraGuard;
    b[i++] = typeof MMGear !== 'undefined'; b[i++] = typeof MMGearAffix !== 'undefined'; b[i++] = typeof MMGearSets !== 'undefined'; b[i++] = typeof MMGearForge !== 'undefined';
    b[i++] = typeof MMUnlocks !== 'undefined'; b[i++] = typeof MMStats !== 'undefined'; b[i++] = typeof MMDifficulty !== 'undefined';
    return i;
  }
  // The full computation (what _calcStats did before P2). With opts it is pure; without, it sets this.stats.
  _calcStatsNow(opts) {
    const o = opts && typeof opts === 'object' ? opts : null;
    const pure = !!(o && (o.noGear || o.eqOverride));
    if (this.team && this.team.isPvp) { const ds = { maxHp: RT_DUEL_HP, dmg: 1, rate: RT_DUEL_RATE, speed: RM_PLAYER.speed, shards: 1, xp: 1, iframes: 0.12 }; if (!pure) this.stats = ds; return ds; } // a duel is fought with identical stats: no gear, no level, no tiers / armor / affixes
    const st = { maxHp: RM_PLAYER.hp + RM_HP_PER_LEVEL * (this.save.level - 1), dmg: RM_PLAYER.dmg, rate: RM_PLAYER.fireRate, speed: RM_PLAYER.speed, shards: 1, xp: 1, iframes: RM_PLAYER.iframes };
    const eq = this._eqFor(o); const free = o && o.eqOverride && typeof o.eqOverride === 'object' ? o.eqOverride : null;
    const gr = { guard: 0, famRes: 0, allRes: 0, resIds: null, status: 0, speed: 0, crit: 0, leech: 0, regen: 0, vital: 0, swift: 0, reach: 0, pierce: 0, blast: 0, venom: 0 }; // tiered gear extras (all 0 without such items)
    const eqItems = { weapon: null, armor: null }; // GB / GW: the equipped, tiered, un-gated weapon + armor the set bonuses read
    const src = RM_STACK_ON ? [] : null; // cycle 17: the gear sources MMGearStack.stack sums (null = the old in-place sums, ?stack=0)
    RM_SLOTS.forEach((slot) => {
      const uid = eq[slot];
      const it = uid && this.save.items.find((x) => x.n === uid);
      if (!it) return;
      const def = RM_ITEM_BY_ID[it.id];
      if (!def || def.slot !== slot) return;
      const gated = RM_GEAR_ON && it.t && !(free && Object.prototype.hasOwnProperty.call(free, slot)) ? !this._gearOk(it) : false;
      if (def.arm) { if (RM_GEAR_ON && !gated) { this._armorInto(st, gr, it, src); if (it.t) eqItems.armor = it; } return; } // armor: HP / guard / speed / resists (MMGear.armorStats)
      const tb = RM_GEAR_ON && it.t && !gated && def.stat === 'dmg' ? MMGear.weaponBonus(def.amount, it.t, it.r) : null; // tier bonus: amount/0.5 x WD[t] x Q[r]
      const v = tb !== null ? tb : def.amount * RM_RARITIES[it.r].mult; // T0 (and a gated / ?gear=0 tiered item): the classic amount x rarity
      if (tb !== null) { this._affixInto(gr, it, 'weapon', src); eqItems.weapon = it; }
      const ex = rmEpicExtra(it); // cycle 24: an Epic charm / ring's extra stat (stacking on only; guard / mend go through the MMGearStack curves)
      if (ex) { if (ex.key === 'guard' || ex.key === 'mend') { if (src) src.push({ [ex.key]: ex.v }); } else st[ex.key] += ex.v; }
      if (def.stat === 'hp') st.maxHp += Math.round(v);
      else if (def.stat === 'dmg') st.dmg += v;
      else if (def.stat === 'rate') st.rate += v;
      else if (def.stat === 'speed') st.speed += v;
      else if (def.stat === 'shards') st.shards += v;
      else if (def.stat === 'xp') st.xp += v;
      else if (def.stat === 'iframes') st.iframes += v;
    });
    const sets = this._setsOf(eqItems); // GB set bonuses (Banded, Dread pair): [] without MMGearSets, under ?gear=0 and in duels (returned above)
    if (sets.length) {
      let sx = null; try { sx = MMGearSets.extras(sets); } catch (e) { sx = null; }
      const n = (k) => (sx && typeof sx[k] === 'number' && Number.isFinite(sx[k]) ? sx[k] : 0);
      if (src) { if (sx) src.push(sx); } else {
      gr.vital += n('vital'); gr.guard += n('ward'); gr.crit += n('keen'); gr.blast += n('blast'); gr.status += n('venom'); gr.venom += n('venom');
      gr.swift += n('swift'); gr.reach += n('reach'); gr.leech += n('leech'); gr.pierce += n('pierce');
      }
    }
    let stk = null;
    if (src) { // cycle 17: one additive, order-independent sum of every source, power affixes soft-capped over the build (MMGearStack)
      const tiers = []; if (eqItems.weapon && eqItems.weapon.t >= 7) tiers.push(eqItems.weapon.t); if (eqItems.armor && MMGear.isSig && MMGear.isSig(eqItems.armor.id)) tiers.push(12);
      try { stk = MMGearStack.stack(src, { knee: MMGearStack.knee(tiers), uncapped: true }); } catch (e) { stk = null; } // cycle 24 owner: "There shouldn't be a cap on dps" (only mechanic limits stay)
      if (!pure) { // cycle 25 L; cycle 26 fix3: the full and the no-level totals, so the ratio is the REAL damage/s gain (_threatNow, MMGearStack.dpsFactor)
        let tr = null; if (RM_SCALE_ON && stk && typeof MMGearStack.levelFree === 'function') { try { const ref = MMGearStack.levelFree(src, { knee: MMGearStack.knee(tiers) }); tr = ref ? { full: stk.totals, ref } : null; } catch (e) { tr = null; } }
        this._thrT = tr; this._threatR = this._threatNow();
      }
      const T = stk ? stk.totals : {}; const v = (k) => (typeof T[k] === 'number' && Number.isFinite(T[k]) ? T[k] : 0);
      st.maxHp += Math.round(v('hp')); st.speed += v('speed'); gr.guard += v('guard') + v('ward'); gr.status += v('status') + v('venom'); gr.venom += v('venom');
      gr.crit += v('keen'); gr.blast += v('blast'); gr.swift += v('swift'); gr.reach += v('reach'); gr.leech += v('leech'); gr.pierce += v('pierce');
      gr.vital += v('vital'); gr.regen += v('mend'); gr.allRes += v('resist'); gr.speed += v('fleet');
      if (gr.lvA) { // cycle 25: armour perk levels, after the curves. Limits that stay: resist <= 40% (st.resist below), regen within the mend ceiling, safety +-1e9
        const L = gr.lvA, sf = (x) => Math.max(0, Math.min(RM_SAFE_MAX, Number.isFinite(x) ? x : 0));
        gr.vital = sf(gr.vital + rmLvKnee(L.vital || 0, 0.75, 1.25)); gr.guard = sf(gr.guard + rmLvKnee(L.ward || 0, 12, 18)); gr.speed = Math.min(RM_SAFE_MAX, gr.speed + sf(L.fleet || 0)); gr.allRes += sf(L.resist || 0);
        const mc = MMGearStack.CURVES && MMGearStack.CURVES.mend ? MMGearStack.CURVES.mend.C : 1.38; if (L.mend) gr.regen = Math.min(Math.max(gr.regen, mc), gr.regen + sf(L.mend));
      }
    }
    if (gr.speed) st.speed += gr.speed; // `fleet` px/s, like armor speed: before the class multipliers
    const hp = this.heroProfile; // additive class profile (setHeroProfile), applied after gear and level; never in duels (returned above)
    if (hp) { st.maxHp = Math.max(1, Math.round(st.maxHp * hp.hp)); st.dmg *= hp.dmg; st.rate *= hp.rate; st.speed *= hp.speed; st.iframes *= hp.iframes; }
    const um = this._unl(); // unlocked passive nodes (MMUnlocks, S12) at the active hero's level; null = classic / ?unlocks=0 / no hero
    if (um) { const m = um.mul; if (m.hp) st.maxHp = Math.max(1, Math.round(st.maxHp * m.hp)); if (m.dmg) st.dmg *= m.dmg; if (m.rate) st.rate *= m.rate; if (m.speed) st.speed *= m.speed; if (m.iframes) st.iframes *= m.iframes; }
    const hs = this._heroWorldScale(); // world mode only: MMDifficulty.heroScale (easy start); 1x in the classic arena, dungeons, ?difficulty=off
    if (hs) { st.dmg *= hs.dmg; st.rate *= hs.rate; }
    let dm = this.buffDmg > 1 && this.buffDmg <= 1.5 ? this.buffDmg : 1; // additive timed buff (world shrine of Fury), set by realm-world.js
    const sm = this.player && this.player._stm; // status mods (applyStatus): the damage multiplier incl. buffDmg is capped to 0.5..1.6
    if (sm) { dm = Math.max(0.5, Math.min(1.6, dm * sm.dmg)); st.rate *= sm.rate; st.speed *= sm.speed; }
    st.dmg *= dm;
    // G8 gear extras: affix HP / rate after the class + unlock multipliers; new keys are always present (0 = nothing), so readers never branch on undefined.
    if (gr.vital > 0) st.maxHp = Math.max(1, Math.round(st.maxHp * (1 + gr.vital)));
    if (gr.swift > 0) { // cycle 24: with no DPS cap a big swift would mean unbounded shots per frame, so fire rate above RM_RATE_CAP turns into damage (same DPS)
      const mul = 1 + gr.swift, room = RM_STACK_ON ? Math.max(1, RM_RATE_CAP / Math.max(1e-9, st.rate)) : Infinity;
      if (mul <= room) st.rate *= mul; else { st.rate *= room; st.dmg *= Math.min(RM_SAFE_MAX, mul / room); }
    }
    st.crit = Math.min(RM_STACK_ON ? 1 : 0.5, gr.crit); st.status = RM_STACK_ON ? Math.min(1, gr.status) : gr.status; /* cycle 24: crit / status are chances (<= 100%) */ st.leech = gr.leech; st.regen = gr.regen; st.reach = gr.reach; st.pierce = Math.min(3, gr.pierce); st.venom = gr.venom; // venom: also its fallback bleed chance (G11)
    { const bs = gr.blast > 0 && typeof MMSplash !== 'undefined' && MMSplash && MMSplash.blastSpec ? MMSplash.blastSpec(gr.blast, RM_BS) : null; // cycle 27: the Blast explosion {r 30 + px, frac .45..0.8, max 4-5} (MMSplash.blastSpec; was r 24 + px, frac .30, max 3)
      st.splashR = gr.blast > 0 ? (bs ? bs.r : 24 + gr.blast) : 0; st.splashFrac = gr.blast > 0 ? (bs ? bs.frac : 0.3) : 0; st.splashMax = gr.blast > 0 ? (bs ? bs.max : 3) : 0; } // used by the splash slice (G11)
    st.resFam = gr.famRes; st.resAll = gr.allRes; st.resIds = gr.resIds; st.resist = Math.min(0.4, gr.famRes + gr.allRes); // armor family resist (statuses in resIds) + the `resist` affix (every status); _resistFor caps at 40%
    st.guard = this._calcGuard(gr.guard);
    if (stk) Object.defineProperty(st, 'resMap', { value: stk.resMap, enumerable: false }); // cycle 17: the additive per-status family resist (stacking on)
    Object.defineProperty(st, 'sets', { value: sets, enumerable: false }); // the active set list (non-enumerable: the stats shape stays as it was)
    if (pure) Object.defineProperty(st, 'stack', { value: stk, enumerable: false }); // cycle 17: the MMGearStack result (null with ?stack=0) for the gear total lines
    if (!pure) this.stats = st;
    return st;
  }
  // The active gear sets for { weapon, armor } (MMGearSets.active), [] when gear is off, the module is missing or either piece is absent.
  _setsOf(eqItems) {
    if (!RM_GEAR_ON || !eqItems || !eqItems.weapon || !eqItems.armor || typeof MMGearSets === 'undefined' || !MMGearSets || typeof MMGearSets.active !== 'function') return [];
    if (!RM_FORGE_ON && eqItems.weapon.sig) { const w = Object.assign({}, eqItems.weapon); delete w.sig; eqItems = { weapon: w, armor: eqItems.armor }; } // F3 gate: the sig-only Dread pair is off with the GW gate (Banded stays)
    const key = ['weapon', 'armor'].map((k) => { const x = eqItems[k]; return `${x.id}:${x.t}:${x.r}:${x.a || 0}:${x.sig || ''}`; }).join('|');
    const c = this._setC || (this._setC = new Map());
    let v = c.get(key);
    if (!v) { try { v = MMGearSets.active({ weapon: eqItems.weapon, armor: eqItems.armor }, RM_STACK_ON ? { uncapped: true } : undefined); } catch (e) { v = []; } if (!Array.isArray(v)) v = []; if (c.size > 32) c.clear(); c.set(key, v); }
    return v;
  }
  // GW: the canonical value of an item's forged affix `f` (MMGearForge.reforgeOptions; the stored v is never trusted), or null when it is not legal
  // there (unknown id, below T7, an affix the item already rolled, or its signature). Without the forge module: the stored value clamped to the tier range.
  // Cycle 17: `raw` (gear stacking only) skips the F6 per-item trim below: the stats pipeline then caps the SUMMED affix list once (MMGearStack).
  _forgedOf(it, raw) {
    if (!it || !it.f || !(it.t >= 7) || typeof it.f.id !== 'string') return null;
    const key = `${it.id}:${it.t}:${it.r}:${it.a || 0}:${it.sig || ''}:${it.f.id}${raw ? ':raw' : ''}`;
    const c = this._forC || (this._forC = new Map());
    if (c.has(key)) return c.get(key);
    let out = null;
    try {
      if (it.sig && it.f.id === it.sig) out = null;
      else if (typeof MMGearForge !== 'undefined' && MMGearForge && typeof MMGearForge.reforgeOptions === 'function') {
        const fv = { n: 1, id: it.id, r: it.r, t: it.t, a: it.a }; if (it.sig) fv.sig = it.sig; // review F5: the signature changes which affixes the item rolled
        const opts = MMGearForge.reforgeOptions(fv);
        const o = opts ? opts.find((x) => x.id === it.f.id) : null;
        out = o ? { id: o.id, v: o.v } : null;
      } else if (typeof MMGearAffix !== 'undefined' && MMGearAffix) {
        const rg = MMGearAffix.rangeOf(it.f.id, it.t); const v = Number(it.f.v);
        const rolled = it.a ? MMGearAffix.roll(it.id, it.id.indexOf('arm_') === 0 ? 'armor' : 'weapon', it.t, it.r, it.a, it.sig).map((e) => e.id) : [];
        out = rg && Number.isFinite(v) && v > 0 && rolled.indexOf(it.f.id) < 0 ? { id: it.f.id, v: Math.min(rg[1], v) } : null;
      }
      if (out && !raw && it.id.indexOf('arm_') !== 0 && typeof MMGearAffix !== 'undefined' && MMGearAffix && typeof MMGearAffix.value === 'function' && typeof MMGearAffix.cap === 'function') {
        // review F6: the forged affix sits inside the weapon power cap (MMGearAffix.cap) like every rolled one: trim it on its unit grid until the product fits
        const rolled = it.a ? MMGearAffix.roll(it.id, 'weapon', it.t, it.r, it.a, it.sig) : [];
        const cp = MMGearAffix.cap(it.t) + 1e-9; const d = MMGearAffix.get(out.id);
        const step = d && d.unit === 'int' ? 1 : d && d.unit === 'pct' ? 0.001 : 0.1;
        let v = out.v; let guard = 0;
        while (v > 0 && MMGearAffix.value(rolled.concat([{ id: out.id, v }])) > cp && guard++ < 2000) v = Math.round((v - step) * 1000) / 1000;
        out = v > 0 ? { id: out.id, v } : null;
      }
    } catch (e) { out = null; }
    if (c.size > 64) c.clear();
    c.set(key, out);
    return out;
  }

  // cycle 19: every forged perk of an item, canonical: [_forgedOf(it, raw)] plus, with gear stacking on, the extra perks `fx` (MMGearForge.perks:
  // distinct ids, never rolled / the signature, fixed per-affix values). ?stack=0 (or no forge module): only `f`, exactly as before.
  _forgedListOf(it, raw, f0) {
    const first = f0 !== undefined ? f0 : this._forgedOf(it, raw);
    // cycle 24: an item with only `f` also takes this path when `f` carries a forge level (MMGearForge.perks gives every perk { id, v, l?, base? }:
    // v = the levelled value, base = the level-1 value). ?stack=0: no levels, exactly as before.
    const fxs = it && Array.isArray(it.fx) ? it.fx : [];
    const lvd = !!(it && (rmLvOf(it.f) > 1 || fxs.some((p) => rmLvOf(p) > 1)));
    if (!RM_STACK_ON || !it || (!fxs.length && !lvd) || !first || typeof MMGearForge === 'undefined' || !MMGearForge || typeof MMGearForge.perks !== 'function') return first ? [first] : [];
    const key = `${it.id}:${it.t}:${it.r}:${it.a || 0}:${it.sig || ''}:${first.id}=${first.v}:${rmLvOf(it.f)}:${fxs.map((p) => ((p && p.id) || '') + '@' + rmLvOf(p)).join(',')}${raw ? ':raw' : ''}`;
    const c = this._forXC || (this._forXC = new Map());
    if (c.has(key)) return c.get(key);
    let out = [first];
    try {
      const v = { n: 1, id: it.id, r: it.r, t: it.t, f: it.f }; if (fxs.length) v.fx = fxs; if (it.a) v.a = it.a; if (it.sig) v.sig = it.sig;
      const ps = MMGearForge.perks(v, RM_FOPT) || [];
      ps.forEach((p) => {
        const e = p.l > 1 ? { id: p.id, v: p.v, l: p.l, base: p.base } : { id: p.id, v: p.v };
        if (p.id === first.id) { if (p.l > 1) out[0] = e; } else if (out.length < 3) out.push(e);
      });
    } catch (e) { out = [first]; }
    if (c.size > 64) c.clear();
    c.set(key, out);
    return out;
  }

  // The eq map _calcStats reads: the save's, nothing (noGear) or the save's with eqOverride slots replaced (only uids whose item fits that slot).
  _eqFor(o) {
    if (o && o.noGear) return {};
    const eq = this.save.eq;
    if (!o || !o.eqOverride || typeof o.eqOverride !== 'object') return eq;
    const out = Object.assign({}, eq);
    RM_SLOTS.forEach((slot) => {
      if (!Object.prototype.hasOwnProperty.call(o.eqOverride, slot)) return;
      const uid = o.eqOverride[slot]; const it = Number.isInteger(uid) && uid > 0 ? this.save.items.find((x) => x.n === uid) : null;
      if (it && RM_ITEM_BY_ID[it.id] && RM_ITEM_BY_ID[it.id].slot === slot) out[slot] = uid; else delete out[slot];
    });
    return out;
  }
  // The level the tier equip gate reads (owner decision): the active hero's level when a hero is set, else the account level. Heroes do not level
  // up yet (most are level 1), so a hero never gates below the account level: max(hero level, account level). Revisit when hero levelling exists.
  heroGateLevel() {
    const acct = this.save ? this.save.level : 1;
    return this._hu && this._hu.level ? Math.max(this._hu.level, acct) : acct;
  }
  // Can this tiered item be worn now? Armor: the hero's armor family (MMGear.CLASS_ARMOR) + the tier level gate; a tiered weapon: the level gate
  // (its style family is checked by _wpnCanEquip). true for T0 items and whenever gear is off (?gear=0 / no MMGear: tiers are ignored).
  _gearOk(it) { return this._gearWhy(it) === ''; }
  _gearWhy(it) {
    if (!RM_GEAR_ON || !it) return '';
    const def = RM_ITEM_BY_ID[it.id];
    if (def && def.arm) { let r = null; try { r = MMGear.canEquip(it.id, it.t, this.heroClass(), this.heroGateLevel()); } catch (e) { r = null; } return r && r.ok ? '' : (r && r.reason) || 'class'; }
    if (it.t && MMGear.gate(it.t) > this.heroGateLevel()) return 'level';
    return '';
  }
  _armorInto(st, gr, it, src) {
    let s = null; try { s = rmArmorStats(it.id, it.t, it.r); } catch (e) { s = null; } // cycle 24: Epic armour extras with stacking on
    if (!s) return;
    if (src) { // cycle 17 stacking: the piece is one more source; family resist stays as it was (one body piece)
      const res = {}; if (s.res > 0) MMGear.FAMILIES[s.family].resists.forEach((id) => { res[id] = s.res; }); // per-status, summed by MMGearStack (D audit 2.3)
      src.push({ hp: s.hp, speed: s.speed, guard: s.guard, status: s.statusChance, res });
      if (s.res > 0) { gr.resIds = MMGear.FAMILIES[s.family].resists; gr.famRes = s.res; } // kept for the Stats row (one body piece: same value)
      this._affixInto(gr, it, 'armor', src);
      return;
    }
    st.maxHp += s.hp; st.speed += s.speed; gr.guard += s.guard; gr.status += s.statusChance;
    if (s.res > 0) { gr.resIds = MMGear.FAMILIES[s.family].resists; gr.famRes = s.res; }
    this._affixInto(gr, it, 'armor');
  }
  // T7+ affixes (MMGearAffix.roll: seeded by id + t + a, power cap applied there) summed into the gear extras. Cached per item identity.
  // GW: `sig` (T12 weapon boss signature) is passed through, and the one forged affix `f` is added on top (never replacing a rolled one).
  _affixInto(gr, it, slot, src) {
    if (!(it.t >= 7) || typeof MMGearAffix === 'undefined') return;
    const fgs = this._forgedListOf(it, !!src, this._forgedOf(it, !!src)); // cycle 19: every forged perk (only f with ?stack=0)
    if (!it.a && !fgs.length) return;
    const key = `${it.id}:${it.t}:${it.r}:${it.a || 0}:${it.sig || ''}:${fgs.map((fg) => fg.id + '=' + fg.v + (fg.l > 1 ? '@' + fg.l : '')).join(',')}`; const c = this._affC || (this._affC = new Map());
    let sm = c.get(key);
    if (!sm) {
      try {
        const list = it.a ? MMGearAffix.roll(it.id, slot, it.t, it.r, it.a, it.sig).slice() : [];
        const lv = {}; let lvAny = false; // cycle 24: a levelled perk counts its level-1 value here (today's caps) and its level excess in `lv` (added in full: realm passes MMGearStack uncapped)
        fgs.forEach((fg) => { if (fg.l > 1 && Number.isFinite(fg.base)) { list.push({ id: fg.id, v: fg.base }); const x = fg.v - fg.base; if (x > 0) { lv[fg.id] = (lv[fg.id] || 0) + x; lvAny = true; } } else list.push(fg); });
        sm = MMGearAffix.sum(list);
        if (lvAny) { sm = Object.assign({}, sm); Object.defineProperty(sm, '_lv', { value: Object.freeze(lv), enumerable: false }); }
      } catch (e) { sm = {}; }
      if (c.size > 64) c.clear(); c.set(key, sm);
    }
    if (src) { // cycle 25: an ARMOUR perk's level excess skips the MMGearStack curves (owner: armour levels; HP / guard / speed only bounded by numeric safety)
      src.push(sm);
      if (sm._lv) { const w = {}, a = {}; let wa = false; Object.keys(sm._lv).forEach((k) => { if (slot === 'armor' && RM_ARM_LV_KEYS.indexOf(k) >= 0) { a[k] = sm._lv[k]; gr.lvA = gr.lvA || {}; gr.lvA[k] = (gr.lvA[k] || 0) + sm._lv[k]; } else { w[k] = sm._lv[k]; wa = true; } }); if (wa) src.push({ lv: w }); }
      return;
    } // cycle 17: summed (and soft-capped) by MMGearStack in _calcStatsNow
    const v = (k) => (typeof sm[k] === 'number' && Number.isFinite(sm[k]) ? sm[k] : 0);
    gr.crit += v('keen'); gr.blast += v('blast'); gr.status += v('venom'); gr.venom += v('venom'); gr.swift += v('swift'); gr.reach += v('reach'); gr.leech += v('leech'); gr.pierce += v('pierce');
    gr.vital += v('vital'); gr.guard += v('ward'); gr.regen += v('mend'); gr.allRes += v('resist'); gr.speed += v('fleet');
  }

  _heroWorldScale() {
    if (this.mode !== 'world' || !this.world || this.dungeon || this.team || typeof MMDifficulty === 'undefined' || typeof MMDifficulty.heroScale !== 'function') return null;
    let off = false; try { off = MMDifficulty.isOff(typeof location !== 'undefined' ? location.search : ''); } catch (e) { off = false; }
    return off ? null : MMDifficulty.heroScale();
  }

  // Guard comes from the equipped items via MMStats (0 for every legacy item today); extraGuard is a test/future hook.
  // G8: `gearGuard` = armor GRD (MMGear.armorStats) + the `ward` affix, summed by _calcStats (0 without armor / with ?gear=0). The 25% floor and
  // armorBroken (guard 0) still apply in _guarded.
  _calcGuard(gearGuard) {
    let g = Number(this.extraGuard) || 0;
    if (typeof MMStats !== 'undefined') g += MMStats.fromLegacy(this.save).GRD;
    if (Number.isFinite(gearGuard) && gearGuard > 0) g += gearGuard;
    return g;
  }
  // The share of a hostile status the player shrugs off (G8): family resist for its listed statuses + the `resist` affix, capped at 40%. 0 in duels.
  _resistFor(id) {
    const st = this.stats;
    if (!RM_GEAR_ON || !st || (this.team && this.team.isPvp)) return 0;
    const fam = st.resMap ? (Object.prototype.hasOwnProperty.call(st.resMap, id) ? st.resMap[id] || 0 : 0) : st.resIds && st.resIds.indexOf(id) >= 0 ? st.resFam || 0 : 0;
    return Math.max(0, Math.min(0.4, fam + (st.resAll || 0)));
  }

  // Enemy bolt damage after guard: max(dmg - guard, 33% of dmg). Guard 0 leaves damage unchanged.
  _guarded(dmg) {
    const g = (this.stats && this.stats.guard) || 0;
    if (g <= 0 || (this.player._stm && this.player._stm.guard0)) return dmg; // armorBroken: guard 0
    if (typeof MMStats !== 'undefined') return MMStats.damageTaken(dmg, g);
    return Math.max(Math.ceil(dmg * 0.33 - 1e-9), dmg - g); // cycle 29 A1: floor 33% (MMStats.GUARD_FLOOR)
  }

  // ---------- status effects (MMStatus, CLASS-WEAPON-BUILD-PLAN S9). Every piece is a no-op when mm-status.js is not loaded; duels stay plain. ----------

  _stOn() { return typeof MMStatus !== 'undefined' && !(this.team && this.team.isPvp); }
  _stKind(t) { return t === this.player ? 'player' : t.type === 'boss' || t.dg === 'boss' ? 'boss' : 'enemy'; }

  // applyStatus(target, id, opts): target 'player' (or this.player) or a live enemy from the pool. opts {sec, stacks, pot, src, fromBolt, picnic, safe}
  // as in MMStatus.apply. Returns true when the status took (or refreshed). The player's stats are recomputed at once.
  applyStatus(target, id, opts) {
    if (!this._stOn() || typeof id !== 'string') return false;
    const t = target === 'player' || target === undefined || target === null ? this.player : target;
    if (!t || typeof t !== 'object' || (t !== this.player && (!t.active || this.enemies.indexOf(t) < 0))) return false;
    if (t === this.player && (this.state === 'dead' || this.down)) return false;
    const o = opts && typeof opts === 'object' ? opts : {};
    const now = this._stT * 1000; const kind = this._stKind(t);
    const before = t.status && t.status.fx ? t.status.fx[id] : null; const wu = before ? before.until : NaN, ws = before ? before.stacks : NaN, wp = before ? before.pot : NaN; // P2: compared as numbers (no string per hit)
    let sec = o.sec;
    if (t === this.player) { // G8 player resist (armor family + `resist` affix): a hostile status lasts x (1 - resist); never in duels (_stOn), 0 without such gear
      const rs = this._resistFor(id), d = MMStatus.DEFS && Object.prototype.hasOwnProperty.call(MMStatus.DEFS, id) ? MMStatus.DEFS[id] : null;
      if (rs > 0 && d && d.sign < 0) { const base = Number.isFinite(Number(sec)) && sec !== null && sec !== '' ? Number(sec) : d.sec; sec = base * (1 - rs); this.lastResist = { id, rs, sec }; }
    }
    const ao = this._apO || (this._apO = { sec: 0, stacks: 0, pot: 0, src: '', kind: '', fromBolt: false, picnic: false, safe: false }); // P2: reused (MMStatus.apply only reads it)
    ao.sec = sec; ao.stacks = o.stacks; ao.pot = o.pot; ao.src = typeof o.src === 'string' ? o.src : ''; ao.kind = kind; ao.fromBolt = !!o.fromBolt; ao.picnic = !!o.picnic; ao.safe = !!o.safe;
    const next = MMStatus.apply(t.status, id, ao, now);
    const f = Object.prototype.hasOwnProperty.call(next.fx, id) ? next.fx[id] : null;
    const ok = !!f && f.until > now && !(before && rmSame(f.until, wu) && rmSame(f.stacks, ws) && rmSame(f.pot, wp));
    t.status = next;
    this._stRefresh(t);
    if (t === this.player) {
      if (ok && id === 'shielded') { this.shield.hits = Math.max(this.shield.hits, f.stacks); this.shield.t = Math.max(this.shield.t, (f.until - now) / 1000); } // the existing shield soaks the hits
      this._calcStats(); this._stList = null;
    }
    return ok;
  }

  // Drop expired effects and cache the mods + the next expiry, so the frame loop reads plain numbers and never allocates.
  _stRefresh(t) {
    const now = this._stT * 1000;
    const s = MMStatus.tick(t.status, now); let next = Infinity;
    for (const id in s.fx) if (s.fx[id].until < next) next = s.fx[id].until;
    t.status = next === Infinity ? null : s; t._stNext = next; t._stAcc = next === Infinity ? 0 : t._stAcc || 0;
    t._stm = next === Infinity ? null : MMStatus.mods(s, now, this._stKind(t));
  }

  // The statuses on `target` ('player' or an enemy) for tests and panels: [{id, left (s), stacks}], negatives first.
  statusOf(target) {
    const t = target === 'player' || !target ? this.player : target;
    if (typeof MMStatus === 'undefined' || !t || !t.status) return [];
    return MMStatus.iconList(t.status, this._stT * 1000, 6).map((i) => ({ id: i.id, left: Math.round(i.left * 100) / 100, stacks: i.stacks }));
  }

  // Player side, once per frame: expiry, healing regen and bleed (bleed never drops you below 1 hp).
  _stTick(dt) {
    const p = this.player;
    if (!p.status) return;
    if (typeof MMStatus === 'undefined') { p.status = null; p._stm = null; p._stNext = Infinity; return; }
    if (p._stNext <= this._stT * 1000) { this._stRefresh(p); this._calcStats(); this._stList = null; }
    const m = p._stm; if (!m || this.state === 'dead' || this.down || (this.role === 'guest' && this.team)) return;
    const rate = (m.noHeal ? 0 : m.regen) - m.dot; if (!rate) return;
    p._stAcc += rate * dt;
    if (p._stAcc >= 1) { const n = Math.floor(p._stAcc); p._stAcc -= n; this._sigHeal(n); } else if (p._stAcc <= -1) {
      const n = Math.floor(-p._stAcc); p._stAcc += n; const hp = Math.max(1, p.hp - n);
      if (hp < p.hp) { p.hp = hp; this._floatText(p.x, p.y - 22, `-${n}`, '#ff5f6b'); this._syncHud(); }
    }
  }

  // G8 leech + regen (host / solo only; never in duels, never on a co-op guest, never while down or dead). Both are 0 without T7+ affixes.
  //  leech: a share of the damage your own bolts deal (_leechAdd), paid out as whole HP from a budget that refills at 3 HP/s (cap 3 HP/s).
  //  regen (`mend`): HP/s once 3 s of game time have passed since you were last hit. "sick" (noHeal) blocks both, like every heal.
  _gearTick(dt) {
    const st = this.stats, p = this.player;
    if (!st || !(st.leech > 0 || st.regen > 0) || this.state === 'dead' || this.down || (this.team && (this.team.isPvp || this.role === 'guest'))) { this._leechAcc = 0; this._regenAcc = 0; return; }
    if (st.leech > 0) {
      this._leechCap = Math.min(3, (this._leechCap || 0) + 3 * dt);
      const n = Math.floor(Math.min(this._leechAcc || 0, this._leechCap));
      const lock = this._stT - (Number.isFinite(this._gHurtT) ? this._gHurtT : -1e9) < 1; // cycle 29 A1: leech lock, no payout for 1 s after the player is hit (the bank is kept)
      if (n >= 1 && !lock) { this._leechAcc -= n; this._leechCap -= n; this.leechHealed = (this.leechHealed || 0) + this._gearHeal(n); }
    }
    if (st.regen > 0 && this._stT - (Number.isFinite(this._gHurtT) ? this._gHurtT : -1e9) >= 3 && p.hp < st.maxHp) {
      this._regenAcc = (this._regenAcc || 0) + st.regen * dt;
      if (this._regenAcc >= 1) { const n = Math.floor(this._regenAcc); this._regenAcc -= n; this.regenHealed = (this.regenHealed || 0) + this._gearHeal(n); }
    } else this._regenAcc = 0;
  }
  _leechAdd(dmg) {
    const st = this.stats;
    if (!st || !(st.leech > 0) || !(dmg > 0) || (this.team && (this.team.isPvp || this.role === 'guest'))) return;
    this._leechAcc = Math.min(3, (this._leechAcc || 0) + dmg * st.leech); // at most 3 HP banked: no burst heal after a big hit
  }
  _gearHeal(n) {
    const p = this.player; if (this.down || n <= 0 || p.hp >= this.stats.maxHp || (p._stm && p._stm.noHeal)) { this._leechAcc = 0; return 0; }
    const got = Math.min(Math.round(n), this.stats.maxHp - p.hp); if (got <= 0) return 0;
    p.hp += got; this._floatText(p.x, p.y - 40, `+${got}`, '#7ee787'); this._syncHud(); return got;
  }

  // Enemy bleed: 0.5 x hero damage per second per stack, dealt every 0.5 s.
  _stEnemyDot(e, m, dt) {
    e._stAcc += dt;
    if (e._stAcc < 0.5) return;
    e._stAcc -= 0.5;
    this._hitEnemy(e, m.dot * (this.stats.dmg || 1) * 0.5);
  }

  // Where the HUD icon row goes (logical arena units): just under the XP bar on the left, and under the boss bar if they would overlap.
  // Also the HUD-safe band of the top-right buttons (bL..right edge, down to bB), kept clear of floating numbers.
  // DOM rects are read at most twice a second (never every frame) and again after a resize.
  _stAnchorAt() {
    if (this._stAnchor && this._stT - this._stAnchorT < 0.5 && this._stAnchorT <= this._stT) return this._stAnchor;
    this._stAnchorT = this._stT;
    const k = this._cssK || 1; const a = this._stAnchor || (this._stAnchor = { x: 8, y: 64, px: RM_ST_ICON_PX, k: 1, cl: 0, ct: 0, bL: 1e9, bB: -1 });
    a.k = k;
    try {
      const cr = this.canvas.getBoundingClientRect(); a.cl = cr.left; a.ct = cr.top;
      const vis = (el) => (el && !el.classList.contains('hidden') && el.getClientRects().length ? el.getBoundingClientRect() : null);
      const xp = vis(document.getElementById('realm-xp')) || vis(document.getElementById('realm-focus')) || vis(document.getElementById('realm-hp'));
      const left = xp ? xp.left : cr.left + 8; let top = (xp ? xp.bottom : cr.top + 56) + 4;
      const rowR = left + 6 * (a.px + 3);
      const boss = vis(document.getElementById('realm-boss'));
      if (boss && boss.left < rowR && boss.right > left && boss.bottom > top - 2 && boss.top < top + a.px) top = boss.bottom + 4;
      const zoneEl = vis(document.getElementById('rw-zone')); // the phone's one-line zone/raid text sits under the XP bar: the icon row steps below it, like it does for the boss bar
      if (zoneEl && zoneEl.left < rowR && zoneEl.right > left && zoneEl.bottom > top - 2 && zoneEl.top < top + a.px) top = zoneEl.bottom + 4;
      a.x = Math.max(0, (left - cr.left) / k); a.y = Math.max(0, (top - cr.top) / k);
      let bl = 1e9; let bb = -1;
      ['realm-bp-btn', 'realm-board-btn', 'realm-menu-btn', 'realm-leave-btn'].forEach((id) => { const r = vis(document.getElementById(id)); if (r && r.width > 0 && r.left > cr.left + cr.width * 0.4) { bl = Math.min(bl, r.left); bb = Math.max(bb, r.bottom); } });
      a.bL = bl < 1e9 ? (bl - cr.left) / k - 4 : 1e9; a.bB = bb >= 0 ? (bb - cr.top) / k + 4 : -1;
    } catch (e) { a.x = 8; a.y = 64; a.bL = 1e9; a.bB = -1; }
    return a;
  }

  // HUD: up to 6 player status icons (RM_ST_ICON_PX = 24 css px, PLAYTEST-REVIEW-2 #11, with the stack digit from MMFxDraw.drawIcon), negatives first; each is a cached MMFxDraw.drawIcon canvas (the clock pie in 12 steps).
  _drawStatusIcons(g) {
    const out = this._stDrawn; out.length = 0; const pool = this._stPool || (this._stPool = Array.from({ length: 6 }, () => ({ id: '', x: 0, y: 0, size: 0, neg: false }))); // reused: no per-frame objects
    const p = this.player;
    if (!p.status || !p._stm || typeof MMFxDraw === 'undefined' || typeof MMStatus === 'undefined' || this.state === 'dead') return;
    if (!this._stList || this._stT - this._stListT >= 0.1 || this._stListT > this._stT) { this._stList = MMStatus.iconList(p.status, this._stT * 1000, 6); this._stListT = this._stT; }
    const list = this._stList; if (!list.length) return;
    const a = this._stAnchorAt(); const L = a.px / a.k; const px = Math.max(8, Math.round(L * (this.scale || 1)));
    if (!this._stCache) this._stCache = MMFxDraw.makeCache(MMFxDraw.defaultCreate, 96);
    for (let i = 0; i < list.length && i < 6; i++) {
      const it = list[i]; const left = it.left - (this._stT - this._stListT);
      const fr = Math.max(0, Math.min(12, Math.round(it.frac * 12)));
      const cv = this._stCache.get(`${it.id}|${it.stacks}|${fr}|${px}`, px, px, (c, W) => MMFxDraw.drawIcon(c, it.id, W / 2, W / 2, W - 1, { frac: fr / 12, stacks: it.stacks, positive: !it.neg }));
      if (!cv) continue;
      const x = a.x + i * (L + 3 / a.k); const y = a.y;
      const blink = !this._reduced && left <= 1 && Math.floor(this._stT * 6.67) % 2 === 1; // blink in the last second (not with reduced motion)
      if (blink) g.globalAlpha = 0.45;
      g.drawImage(cv, x, y, L, L);
      if (blink) g.globalAlpha = 1;
      const o = pool[out.length]; o.id = it.id; o.x = a.cl + x * a.k; o.y = a.ct + y * a.k; o.size = a.px; o.neg = it.neg; out.push(o);
    }
  }
  // Enemy status pips (S14): at most RM_PIP_MAX cached MMFxDraw.drawPip discs over the enemy, extra statuses collapse into "+n" (text, not
  // colour only). The list is re-read at most 4x a second per enemy into fields preallocated on the pooled enemy (no per-frame arrays).
  _pipsOf(e) {
    if (!e.status || typeof MMStatus === 'undefined') { e._pipN = 0; e._pipMore = 0; return e; }
    if (!(this._stT - e._pipAt < 0.25) || e._pipAt > this._stT) { // undefined / NaN (an enemy made outside spawnEnemy) refreshes too
      e._pipAt = this._stT;
      const list = MMStatus.iconList(e.status, this._stT * 1000, 6);
      const ids = e._pipIds || (e._pipIds = ['', '', '']);
      e._pipN = Math.min(RM_PIP_MAX, list.length); e._pipMore = Math.max(0, list.length - RM_PIP_MAX);
      for (let i = 0; i < e._pipN; i++) ids[i] = list[i].id;
    }
    return e;
  }
  _drawEnemyPips(g, e, y) {
    if (typeof MMFxDraw === 'undefined' || !this._stOn()) return;
    this._pipsOf(e); const n = e._pipN; if (!n) return;
    if (!this._pipCache) this._pipCache = MMFxDraw.makeCache(MMFxDraw.defaultCreate, 32);
    const step = RM_PIP_PX + 2; const more = e._pipMore > 0;
    const w = n * step - 2 + (more ? 14 : 0); let x = e.x - w / 2;
    for (let i = 0; i < n; i++) {
      const id = e._pipIds[i];
      const cv = this._pipCache.get(id, RM_PIP_PX + 2, RM_PIP_PX + 2, (c, W) => MMFxDraw.drawPip(c, id, W / 2, W / 2, RM_PIP_PX));
      if (cv) g.drawImage(cv, x - 1, y - 1);
      x += step;
    }
    if (more) {
      g.font = 'bold 9px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'left';
      const t = `+${e._pipMore}`; g.fillStyle = '#000'; g.fillText(t, x + 1, y + RM_PIP_PX + 1); g.fillStyle = '#fff'; g.fillText(t, x, y + RM_PIP_PX);
    }
  }
  // Test / debug hook (S14): the pips an enemy shows now: {ids, more}.
  enemyPips(e) { if (!e) return null; e._pipAt = -9; this._pipsOf(e); return { ids: (e._pipIds || []).slice(0, e._pipN), more: e._pipMore }; }

  // Test / debug hook: the icons drawn on the last frame, in css px from the page's top-left.
  statusIcons() { return this._stDrawn.map((o) => Object.assign({}, o)); }

  // ---------- baked sprites ----------

  _bakeSprites() {
    const mk = (w, h, draw) => {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      return c;
    };
    this.sprites = {};
    // Hit-box dot: the tiny marker at the player's centre that shows what actually gets hit (baked once).
    this.sprites.hitDot = mk(8, 8, (g) => {
      g.fillStyle = '#fff'; g.beginPath(); g.arc(4, 4, 3.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ff3b6b'; g.beginPath(); g.arc(4, 4, 2.2, 0, Math.PI * 2); g.fill();
    });
    // Arena floor: a dark chunky tiled pattern, drawn once and repeated.
    this.sprites.floor = mk(64, 64, (g) => {
      const rnd = rmRng(77);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const v = 26 + Math.floor(rnd() * 10);
        g.fillStyle = `rgb(${v},${v - 8},${v + 24})`;
        g.fillRect(x * 16, y * 16, 16, 16);
        g.fillStyle = 'rgba(255,255,255,0.04)';
        g.fillRect(x * 16, y * 16, 16, 1);
        g.fillRect(x * 16, y * 16, 1, 16);
      }
    });
    this.sprites.floors = RM_BIOMES.map((b, bi) => mk(64, 64, (g) => {
      const rnd = rmRng(77 + bi * 13);
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const v = Math.floor(rnd() * 10);
        g.fillStyle = `rgb(${b.floor[0] + v},${b.floor[1] + v - 4},${b.floor[2] + v})`;
        g.fillRect(x * 16, y * 16, 16, 16);
        g.fillStyle = 'rgba(255,255,255,0.045)';
        g.fillRect(x * 16, y * 16, 16, 1); g.fillRect(x * 16, y * 16, 1, 16);
      }
    }));
    this.sprites.hazard = { lava: mk(96, 96, (g) => {
      const gr = g.createRadialGradient(48, 48, 6, 48, 48, 46);
      gr.addColorStop(0, '#ffe27a'); gr.addColorStop(0.45, '#ff7a2a'); gr.addColorStop(0.85, '#a02a10'); gr.addColorStop(1, 'rgba(120,20,10,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
    }), ice: mk(96, 96, (g) => {
      const gr = g.createRadialGradient(48, 48, 6, 48, 48, 46);
      gr.addColorStop(0, 'rgba(230,248,255,0.9)'); gr.addColorStop(0.7, 'rgba(150,210,255,0.55)'); gr.addColorStop(1, 'rgba(120,180,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 2;
      [[30, 30, 66, 60], [60, 28, 40, 66], [28, 56, 70, 40]].forEach(([a, b, c, d]) => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); });
    }) };
    this.sprites.drifter = { wisp: mk(24, 24, (g) => { const gr = g.createRadialGradient(12, 12, 1, 12, 12, 11); gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, RM_DRIFTER_COLORS.wisp); gr.addColorStop(1, 'rgba(100,120,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 24, 24); g.fillStyle = '#1a1a40'; g.fillRect(8, 10, 2, 3); g.fillRect(14, 10, 2, 3); }),
      cinder: mk(24, 24, (g) => { const gr = g.createRadialGradient(12, 12, 1, 12, 12, 11); gr.addColorStop(0, '#fff3b0'); gr.addColorStop(0.45, RM_DRIFTER_COLORS.cinder); gr.addColorStop(1, 'rgba(255,80,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 24, 24); g.fillStyle = '#3a1000'; g.fillRect(8, 10, 2, 3); g.fillRect(14, 10, 2, 3); }),
      puff: mk(24, 24, (g) => { g.fillStyle = 'rgba(180,220,255,0.35)'; g.beginPath(); g.arc(12, 12, 11, 0, Math.PI * 2); g.fill(); g.fillStyle = RM_DRIFTER_COLORS.puff; g.beginPath(); g.arc(12, 13, 8, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1a2a40'; g.fillRect(8, 11, 2, 3); g.fillRect(14, 11, 2, 3); }) };
    this.sprites.boss = mk(100, 100, (g) => {
      const gr = g.createRadialGradient(50, 50, 20, 50, 50, 50); gr.addColorStop(0, 'rgba(255,95,162,0.5)'); gr.addColorStop(1, 'rgba(255,95,162,0)'); g.fillStyle = gr; g.fillRect(0, 0, 100, 100);
      g.fillStyle = '#1a0f2a'; g.beginPath(); g.arc(50, 52, 36, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.moveTo(22, 38); g.lineTo(14, 10); g.lineTo(38, 26); g.closePath(); g.fill(); g.beginPath(); g.moveTo(78, 38); g.lineTo(86, 10); g.lineTo(62, 26); g.closePath(); g.fill();
      g.fillStyle = '#ff5fa2'; g.beginPath(); g.arc(50, 52, 33, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ff5fa2'; g.beginPath(); g.moveTo(25, 36); g.lineTo(18, 14); g.lineTo(37, 28); g.closePath(); g.fill(); g.beginPath(); g.moveTo(75, 36); g.lineTo(82, 14); g.lineTo(63, 28); g.closePath(); g.fill();
      g.fillStyle = '#7a1a4a'; g.beginPath(); g.arc(50, 60, 18, 0, Math.PI); g.fill();
      g.fillStyle = '#fff'; g.fillRect(31, 40, 14, 10); g.fillRect(55, 40, 14, 10); g.fillStyle = '#2a0a1a'; g.fillRect(37, 43, 6, 6); g.fillRect(57, 43, 6, 6);
      g.fillStyle = '#1a0f2a'; g.fillRect(28, 36, 20, 4); g.fillRect(52, 36, 20, 4);
    });
    this.sprites.pBullet = mk(20, 20, (g) => { // your bolt: soft cyan glow, a cyan body with a 1.5 px white outline and a white core
      const gr = g.createRadialGradient(10, 10, 3, 10, 10, 10);
      gr.addColorStop(0, 'rgba(143,233,255,0.55)'); gr.addColorStop(1, 'rgba(60,160,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 20, 20);
      const R = RM_BOLT_R.player;
      g.fillStyle = '#5fd8ff'; g.beginPath(); g.arc(10, 10, R - 0.75, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#f4feff'; g.lineWidth = 1.5; g.beginPath(); g.arc(10, 10, R - 0.75, 0, Math.PI * 2); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(10, 10, 2.4, 0, Math.PI * 2); g.fill();
    });
    this.sprites.eBullet = this._ebHues().map(([hue, tint]) => mk(16, 16, (g) => { // enemy bullet: dark rim, saturated body, a small light centre
      const R = RM_BOLT_R.enemy;
      g.fillStyle = '#1a0812'; g.beginPath(); g.arc(8, 8, R, 0, Math.PI * 2); g.fill();
      g.fillStyle = hue; g.beginPath(); g.arc(8, 8, R - 1.6, 0, Math.PI * 2); g.fill();
      if (this._hitFxOff) { g.fillStyle = tint; g.beginPath(); g.arc(8, 8, 1.6, 0, Math.PI * 2); g.fill(); return; }
      g.fillStyle = tint; g.beginPath(); g.arc(8, 8, RM_EB_CORE_R + 0.2, 0, Math.PI * 2); g.fill(); // cyc6: a tint ring round a bright white core
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(8, 8, RM_EB_CORE_R, 0, Math.PI * 2); g.fill();
    }));
    this.sprites.ebCore = mk(8, 8, (g) => { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(4, 4, RM_EB_CORE_R, 0, Math.PI * 2); g.fill(); }); // cyc6: the bright core laid over slow enemy bolt art
    // Enemies: chunky pixel creatures with a bold dark outline, ~36px.
    const body = (g, color, shape) => {
      g.fillStyle = '#1a0f2a';
      shape(g, 2);
      g.fillStyle = color;
      shape(g, 0);
    };
    this.sprites.spiral = mk(44, 44, (g) => body(g, RM_ENEMIES.spiral.color, (c, pad) => {
      c.beginPath(); c.arc(22, 22, 16 + pad, 0, Math.PI * 2); c.fill();
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; c.beginPath(); c.arc(22 + Math.cos(a) * 17, 22 + Math.sin(a) * 17, 4 + pad, 0, Math.PI * 2); c.fill(); }
    }) || (g.fillStyle = '#fff', g.fillRect(16, 18, 4, 5), g.fillRect(25, 18, 4, 5), g.fillStyle = '#2a1245', g.fillRect(18, 20, 2, 3), g.fillRect(27, 20, 2, 3), g.fillRect(19, 28, 7, 2)));
    this.sprites.aimed = mk(36, 36, (g) => body(g, RM_ENEMIES.aimed.color, (c, pad) => {
      c.beginPath(); c.moveTo(18, 3 - pad); c.lineTo(33 + pad, 30 + pad); c.lineTo(3 - pad, 30 + pad); c.closePath(); c.fill();
    }) || (g.fillStyle = '#fff', g.fillRect(12, 18, 4, 5), g.fillRect(21, 18, 4, 5), g.fillStyle = '#3a0f0f', g.fillRect(14, 20, 2, 3), g.fillRect(23, 20, 2, 3)));
    this.sprites.ring = mk(40, 40, (g) => body(g, RM_ENEMIES.ring.color, (c, pad) => {
      c.beginPath(); c.arc(20, 20, 15 + pad, 0, Math.PI * 2); c.fill();
      c.fillRect(4 - pad, 18 - pad, 32 + pad * 2, 5 + pad * 2);
    }) || (g.fillStyle = '#fff', g.fillRect(13, 14, 5, 5), g.fillRect(22, 14, 5, 5), g.fillStyle = '#3a2a0f', g.fillRect(15, 16, 2, 3), g.fillRect(24, 16, 2, 3)));
    const makeBag = (color) => mk(26, 26, (g) => {
      const gr = g.createRadialGradient(13, 13, 2, 13, 13, 13);
      gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = 0.55; g.fillStyle = gr; g.fillRect(0, 0, 26, 26); g.globalAlpha = 1;
      g.fillStyle = '#1a0f2a'; g.fillRect(6, 9, 14, 12); g.fillRect(9, 6, 8, 4);
      g.fillStyle = color; g.fillRect(7, 10, 12, 10); g.fillRect(10, 7, 6, 3);
      g.fillStyle = '#fff'; g.fillRect(11, 13, 4, 4);
    });
    this.sprites.bag = RM_RARITIES.map((rarity) => makeBag(rarity.color));
    this.sprites.worldBag = ['#ad7950', '#ff91b8', '#ad87ec', '#64dfe4', '#f0f0fc', '#ffcf62'].map(makeBag);
    this.sprites.playerFallback = mk(32, 32, (g) => {
      g.fillStyle = '#1a2a1a'; g.beginPath(); g.arc(16, 16, 13, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#6fbf73'; g.beginPath(); g.arc(16, 16, 11, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.fillRect(11, 13, 4, 5); g.fillRect(18, 13, 4, 5);
    });
  }

  // Draws one frame of the villager's sprite strip (same art as the 2D town and the cave avatar).
  setAvatar(url, frame, frameSize) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = frameSize; c.height = frameSize;
      c.getContext('2d').drawImage(img, frame * frameSize, 0, frameSize, frameSize, 0, 0, frameSize, frameSize);
      this._avatar = c;
    };
    img.src = url;
  }

  // Additive hook: bolt art (MMArt.loadBolts BoltSet, batches b16/b17) for the class bolt (`cls` = Mad Maze class id), enemy bullets and hit sparks.
  // null / ?boltart=0 = today's code-drawn bolts. Missing ids fall back silently per bolt. Frames are baked lazily into small cached canvases (id x 16 headings x frame).
  setBoltArt(set, cls) {
    let off = false;
    try { off = typeof location !== 'undefined' && /[?&]boltart=0(&|$)/.test(location.search || ''); } catch (e) { off = false; }
    const ok = !off && set && typeof set.anim === 'function' && typeof set.has === 'function';
    this._boltArt = ok ? set : null; this._boltCls = ok && typeof cls === 'string' ? cls : null;
    this._baCache = ok ? Object.create(null) : null;
    this._sparks = ok ? this._sparks || Array.from({ length: RM_SPARK_MAX }, () => ({ active: false, x: 0, y: 0, t: 0, id: '' })) : null;
    if (!ok && this._sparks) this._sparks.forEach((q) => { q.active = false; });
    return ok;
  }
  setBoltClass(cls) { this._boltCls = typeof cls === 'string' ? cls : null; } // hero switch: the class bolt follows the active hero
  boltArtDraws() { return this._baDraws; }
  boltArtStats() { return { player: this._baDraws, enemy: this._baeDraws, sparkSpawned: this._sparkSpawned, sparkDraws: this._sparkDraws, sparksLive: this._sparks ? this._sparks.filter((q) => q.active).length : 0 }; }
  _boltPlayerId() { const c = this._boltCls; return c && this._boltArt && this._boltArt.has('bolt_' + c) ? 'bolt_' + c : null; }
  // Enemy bullet art id for a pattern kind (0 aimed, 1 spiral, 2 ring) and the enemy firing it (this._curE): creature element / kind first, then the pattern.
  _ebSelect(kind) {
    const A = this._boltArt; if (!A) return null;
    const e = this._curE;
    let id = null;
    const nm = e && e.type !== 'boss' ? String(e.art || this._enemyNameFor(e.type) || '') : '';
    if (nm) {
      if (/ice|frost|wraith|snow|yeti/.test(nm)) id = 'ebolt_frost';
      else if (/fire|ember|cinder|flame|inferno|lava|magma/.test(nm)) id = 'ebolt_fire';
      else if (/spider|slime|poison|toad|mire|bog|ooze/.test(nm)) id = 'ebolt_poison';
      else if (/skelet|skull|bone|undead|ghoul|lich/.test(nm)) id = 'ebolt_skull';
      else if (kind === 0 && /archer|arrow|bow|hunter/.test(nm)) id = 'ebolt_arrow';
    }
    if (!id) id = e && e.type === 'boss' && kind === 0 ? 'ebolt_shard' : kind === 1 ? 'ebolt_orb_purple' : kind === 2 ? 'ebolt_ring_pulse' : 'ebolt_orb_red';
    return A.has(id) ? id : (A.has('ebolt_orb_red') && kind === 0 ? 'ebolt_orb_red' : null);
  }
  // Cached baked frame (id, heading 0..15, frame 0..3) at draw size d; created once, then blitted. null when the art is missing.
  _boltCv(id, rot, f, d) {
    let arr = this._baCache[id];
    if (!arr) arr = this._baCache[id] = new Array(64).fill(null);
    const i = rot * 4 + f; let cv = arr[i];
    if (cv) return cv; if (cv === 0) return null;
    const an = this._boltArt.anim(id);
    if (!an || typeof document === 'undefined') { arr[i] = 0; return null; }
    try {
      const S = Math.ceil(d * 1.5) + 2;
      cv = document.createElement('canvas'); cv.width = cv.height = S;
      const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
      c.translate(S / 2, S / 2); c.rotate(rot * Math.PI / 8);
      c.drawImage(an.img, (f % an.frames) * an.fw, 0, an.fw, an.fh, -d / 2, -d / 2, d, d);
      if (id === 'ebolt_orb_red' && !this._hitFxOff) rmHueRotate(c, S, RM_EB_AIM_ROT); // cyc7: the aimed orb toward orange-red (once per cached frame)
      arr[i] = cv; return cv;
    } catch (e) { arr[i] = 0; return null; }
  }
  _boltFrame() { return this._reduced ? 0 : Math.floor(this.clock * 12) & 3; }
  _ebHues() { return this._hitFxOff ? RM_EB_HUES : [RM_EB_AIM_WARM].concat(RM_EB_HUES.slice(1)); } // cyc7: aimed (kind 0) orange-red
  _drawBoltArt(g, b) { // a class bolt (not weapon style) from art; returns true when drawn
    const id = this._boltPlayerId(); if (!id) return false;
    const rot = (Math.round(Math.atan2(b.vy, b.vx) / (Math.PI / 8)) + 16) & 15;
    const cv = this._boltCv(id, rot, this._boltFrame(), RM_BOLT_D.player); if (!cv) return false;
    g.drawImage(cv, b.x - cv.width / 2, b.y - cv.height / 2); this._baDraws++; return true;
  }
  _drawEBTrail(g, b, spr) { // cyc6: two shrinking, fading copies 6 and 11 px behind a slow enemy bullet (no allocation)
    const v2 = b.vx * b.vx + b.vy * b.vy; if (v2 >= RM_EB_SLOW * RM_EB_SLOW || v2 < 1) return false;
    const inv = 1 / Math.sqrt(v2), ux = b.vx * inv, uy = b.vy * inv; this._ebTrails++;
    g.globalAlpha = 0.55; g.drawImage(spr, b.x - ux * 6 - 5.5, b.y - uy * 6 - 5.5, 11, 11);
    g.globalAlpha = 0.3; g.drawImage(spr, b.x - ux * 11 - 4, b.y - uy * 11 - 4, 8, 8);
    g.globalAlpha = 1; return true;
  }
  _drawHitFlash(g) { // cyc6: warm elliptical edge vignette, baked once in unit space and stretched to the view (no per-frame allocation)
    const VW = this._dv ? this._dv.vw : this.W;
    if (this._hitFxOff) {
      if (!this._vignette) { const gr = g.createRadialGradient(VW / 2, this.H / 2, Math.min(VW, this.H) * 0.3, VW / 2, this.H / 2, Math.max(VW, this.H) * 0.7); gr.addColorStop(0, 'rgba(255,40,80,0)'); gr.addColorStop(1, 'rgba(255,40,80,0.55)'); this._vignette = gr; }
      g.globalAlpha = this._reduced ? 0.35 : this.flash; g.fillStyle = this._vignette; g.fillRect(0, 0, this.W, this.H); g.globalAlpha = 1; return;
    }
    if (!this._hitVig) { // unit ellipse: clear inside r 0.66, the palette red at RM_HIT_EDGE_A on the edge midpoints (r 1), a little stronger in the corners
      const gr = g.createRadialGradient(0, 0, 0.66, 0, 0, 1.42);
      gr.addColorStop(0, 'rgba(' + RM_HIT_RGB + ',0)'); gr.addColorStop((1 - 0.66) / (1.42 - 0.66), 'rgba(' + RM_HIT_RGB + ',' + RM_HIT_EDGE_A + ')'); gr.addColorStop(1, 'rgba(' + RM_HIT_RGB + ',0.55)');
      this._hitVig = gr;
    }
    g.save(); g.translate(VW / 2, this.H / 2); g.scale(VW / 2, this.H / 2);
    g.globalAlpha = this._reduced ? 0.8 : Math.min(1, this.flash); g.fillStyle = this._hitVig; g.fillRect(-1, -1, (2 * this.W) / VW, 2);
    g.restore(); g.globalAlpha = 1;
  }
  _drawEBoltArt(g, b) {
    const id = b.ea; if (!id) return false;
    const rot = RM_EB_ROT[id] ? (Math.round(Math.atan2(b.vy, b.vx) / (Math.PI / 8)) + 16) & 15 : 0;
    const cv = this._boltCv(id, rot, this._boltFrame(), RM_BOLT_D.enemy); if (!cv) return false;
    g.drawImage(cv, b.x - cv.width / 2, b.y - cv.height / 2); this._baeDraws++; return true;
  }
  _sparkFamily(b) {
    if (b.ws) { const h = RM_WPN_COLOR[b.ws.shape] || '#ffffff'; const r = parseInt(h.substr(1, 2), 16), gg = parseInt(h.substr(3, 2), 16), bb = parseInt(h.substr(5, 2), 16); return bb > r && bb >= gg ? (r > gg ? 'c' : 'b') : r > gg + 20 && bb > gg + 20 ? 'c' : 'a'; }
    return RM_SPARK_CLASS[this._boltCls] || 'a';
  }
  _spawnSpark(b) { // pooled; the oldest slot is reused when all 24 are live
    const A = this._boltArt, pool = this._sparks; if (!A || !pool) return;
    const id = 'hit_spark_' + this._sparkFamily(b); if (!A.has(id)) return;
    let q = null, old = pool[0];
    for (let i = 0; i < pool.length; i++) { const c = pool[i]; if (!c.active) { q = c; break; } if (c.t > old.t) old = c; }
    if (!q) q = old;
    q.active = true; q.x = b.x; q.y = b.y; q.t = 0; q.id = id; this._sparkSpawned++;
  }
  _updateSparks(dt) { const p = this._sparks; if (!p) return; for (let i = 0; i < p.length; i++) { const q = p[i]; if (q.active) { q.t += dt; if (q.t >= RM_SPARK_LIFE) q.active = false; } } }
  _drawSparks(g) {
    const p = this._sparks; if (!p) return;
    for (let i = 0; i < p.length; i++) {
      const q = p[i]; if (!q.active) continue;
      const red = this._reduced, f = red ? 0 : Math.min(3, Math.floor(q.t / RM_SPARK_LIFE * 4)); // reduce-motion: one frame, fading
      const cv = this._boltCv(q.id, 0, f, 28); if (!cv) continue;
      if (red) g.globalAlpha = 1 - q.t / RM_SPARK_LIFE;
      g.drawImage(cv, q.x - cv.width / 2, q.y - cv.height / 2); this._sparkDraws++;
      if (red) g.globalAlpha = 1;
    }
  }

  // Additive hook: one-shot effect art (MMArt.loadFx FxSet, batch b18). null / ?fxart=0 = no effect sprites. Missing ids are skipped silently.
  // Sprites come from a fixed pool of RM_FX_MAX slots (the oldest is reused when full) and are blitted straight from the strip: no per-effect canvas.
  setFxArt(set) {
    let off = false;
    try { off = typeof location !== 'undefined' && /[?&]fxart=0(&|$)/.test(location.search || ''); } catch (e) { off = false; }
    const ok = !off && set && typeof set.anim === 'function' && typeof set.has === 'function';
    this._fx = ok ? set : null;
    if (ok && !this._fxPool) this._fxPool = Array.from({ length: RM_FX_MAX }, () => ({ active: false, id: '', x: 0, y: 0, t: 0, dur: 0.5, w: 64, h: 64, rot: 0, follow: false, oy: 0 }));
    if (!ok && this._fxPool) this._fxPool.forEach((q) => { q.active = false; });
    return ok;
  }
  // Additive hook: ability bar icons (b20 ability_dash / nova / shield / overdrive and ability_<class>_sig). `root` is the b20 abilities folder URL
  // ('' / null / ?uiicons=0 = emoji only). The emoji span and the Q/E/R/F letter stay in the button; a failed image is removed and never retried.
  setAbilityIcons(root) {
    let off = false;
    try { off = typeof location !== 'undefined' && /[?&]uiicons=0(&|$)/.test(location.search || ''); } catch (e) { off = false; }
    this._abIconRoot = !off && typeof root === 'string' && /^[A-Za-z0-9_.\/:-]+\/$/.test(root) ? root : null;
    this._syncAbilities();
    return !!this._abIconRoot;
  }
  _abIconId(i) {
    if (i === 3 && this._sigOn()) { const c = (this.heroClass() || this._boltCls || '').toLowerCase(); return /^[a-z]+$/.test(c) ? 'ability_' + c + '_sig' : null; }
    return ['ability_dash', 'ability_nova', 'ability_shield', 'ability_overdrive'][i] || null;
  }
  _syncAbilityIcon(el, i) {
    const id = this._abIconRoot ? this._abIconId(i) : null;
    let img = el.querySelector(':scope > img.realm-ab-img');
    const ico = el.querySelector('.ico');
    if (!id || (el.dataset.abBad || '').split(',').indexOf(id) >= 0) { if (img) img.remove(); if (ico) ico.style.opacity = ''; delete el.dataset.abImg; return; }
    if (img && img.dataset.id === id) return;
    if (img) img.remove();
    img = document.createElement('img'); img.className = 'realm-ab-img mm-ico'; // mm-ico: our own UI icon (tests tell it from an injected <img>)
    img.alt = ''; img.draggable = false; img.dataset.id = id; img.setAttribute('aria-hidden', 'true');
    img.style.cssText = 'position:absolute;left:50%;top:50%;width:70%;height:70%;transform:translate(-50%,-50%);object-fit:contain;image-rendering:pixelated;pointer-events:none';
    img.addEventListener('load', () => { el.dataset.abImg = id; if (ico) ico.style.opacity = '0'; });
    img.addEventListener('error', () => { el.dataset.abBad = (el.dataset.abBad ? el.dataset.abBad + ',' : '') + id; img.remove(); if (ico) ico.style.opacity = ''; delete el.dataset.abImg; });
    img.src = this._abIconRoot + id + '.png';
    el.insertBefore(img, el.firstChild);
  }
  fxDraws() { return this._fxDraws; }
  fxLive() { const P = this._fxPool; if (!P) return 0; let n = 0; for (let i = 0; i < P.length; i++) if (P[i].active) n++; return n; } // P2: counted, no array
  // Plays effect `id` once at (x, y). opt: { w, h (draw size), rot (radians), follow (track the hero), oy (offset), dur (seconds) }.
  fxPlay(id, x, y, opt) {
    const A = this._fx, pool = this._fxPool; if (!A || !pool) return false;
    const an = A.anim(id); if (!an) return false;
    const o = opt || {};
    let q = null, old = pool[0];
    for (let i = 0; i < pool.length; i++) { const c = pool[i]; if (!c.active) { q = c; break; } if (c.t / c.dur > old.t / old.dur) old = c; }
    if (!q) q = old;
    q.active = true; q.id = id; q.x = x; q.y = y; q.t = 0; q.dur = o.dur > 0 ? o.dur : an.frames / an.fps;
    q.w = o.w || an.fw; q.h = o.h || o.w || an.fh; q.rot = o.rot || 0; q.follow = !!o.follow; q.oy = o.oy || 0;
    return true;
  }
  fxHeal() { const p = this.player; return this.fxPlay('fx_heal_pulse', p.x, p.y, { follow: true, w: 80, oy: -4 }); }
  _fxUpdate(dt) { const pool = this._fxPool; if (!pool) return; for (let i = 0; i < pool.length; i++) { const q = pool[i]; if (q.active) { q.t += dt; if (q.t >= q.dur) q.active = false; } } }
  _fxDraw(g) {
    const pool = this._fxPool, A = this._fx; if (!pool || !A) return;
    const red = this._reduced, p = this.player;
    for (let i = 0; i < pool.length; i++) {
      const q = pool[i]; if (!q.active) continue;
      const an = A.anim(q.id); if (!an) { q.active = false; continue; }
      const f = red ? Math.min(an.frames - 1, 1) : Math.min(an.frames - 1, Math.floor(q.t * an.fps)); // reduce-motion: one frame, fading out
      const x = q.follow ? p.x : q.x, y = (q.follow ? p.y : q.y) + q.oy;
      if (red) g.globalAlpha = Math.max(0, 1 - q.t / q.dur);
      if (q.rot) { g.save(); g.translate(x, y); g.rotate(q.rot); g.drawImage(an.img, f * an.fw, 0, an.fw, an.fh, -q.w / 2, -q.h / 2, q.w, q.h); g.restore(); }
      else g.drawImage(an.img, f * an.fw, 0, an.fw, an.fh, x - q.w / 2, y - q.h / 2, q.w, q.h);
      if (red) g.globalAlpha = 1;
      this._fxDraws++;
    }
  }

  // Additive hook: draw the player with a hero's animation set (MMArt). Pass (null) to go back to the plain sprite.
  setHeroArt(artSet, heroClass, scale) {
    this._heroArt = artSet && typeof artSet.anim === 'function' && typeof heroClass === 'string' ? artSet : null;
    this._heroClass = this._heroArt ? heroClass : null;
    this._heroScale = Number.isFinite(scale) && scale > 0 ? scale : 0.3125;
    this._heroSt = null; this._heroDbg = null;
  }
  // Additive hook: class stat multipliers {hp,dmg,rate,speed,iframes,name} from MMClasses.arenaProfile. null = today's behaviour. Ignored in team duels.
  setHeroProfile(profile) {
    const ok = profile && typeof profile === 'object';
    const m = (v) => (Number.isFinite(v) ? Math.max(0.7, Math.min(1.4, v)) : 1);
    this.heroProfile = ok ? { name: String(profile.name || '').slice(0, 40), hp: m(profile.hp), dmg: m(profile.dmg), rate: m(profile.rate), speed: m(profile.speed), iframes: m(profile.iframes),
      shots: Math.max(1, Math.min(5, Math.floor(Number(profile.shots)) || 1)), spread: Math.max(0, Math.min(1, Number(profile.spread) || 0)), pierce: Math.max(0, Math.min(3, Math.floor(Number(profile.pierce)) || 0)),
      shotDmg: Math.max(0.2, Math.min(1.5, Number(profile.shotDmg) || 1)), critChance: Math.max(0, Math.min(0.5, Number(profile.critChance) || 0)), boltSpeed: Math.max(0.5, Math.min(1.3, Number(profile.boltSpeed) || 1)) } : null;
    if (this.save) { this.markStatsDirty(); this._calcStats(); if (this.player && this.player.hp > this.stats.maxHp) this.player.hp = this.stats.maxHp; if (this.active) this._syncHud(); }
  }
  // Additive hook (S12): fn() -> the active hero {cls, level} (MMProfile). With a hero, the unlock-tree nodes (MMUnlocks: class passives,
  // Nova II, Dash II) and the styled weapon items follow THAT hero's class and level; without one (null fn / null result) the arena is the
  // classic one: account level only, no nodes. The four ability slots keep their account-level gates (abilityUnlocked) so nothing is lost.
  setHeroLevelSource(fn) { this._heroSrc = typeof fn === 'function' ? fn : null; return this.refreshHeroLevel(); }
  refreshHeroLevel() {
    let h = null;
    if (this._heroSrc) { try { h = this._heroSrc(); } catch (e) { h = null; } }
    const cls = h && typeof h === 'object' && typeof h.cls === 'string' && /^[A-Za-z]{2,16}$/.test(h.cls) ? h.cls : null;
    const lv = h && typeof h === 'object' ? Math.floor(Number(h.level)) : NaN;
    this._hu = cls ? { cls, level: Number.isFinite(lv) && lv >= 1 ? Math.min(RM_MAX_LEVEL, lv) : 0, key: '', agg: null } : null;
    // cycle 27 fixC (journey #1): per-hero gear memory. The worn pieces are stashed under the hero that wore them (additive keys `eqHero` = whose gear
    // `eq` is, `eqByHero` = { heroId: { slot: uid } }) and put back when that hero is picked again; a piece the new hero cannot wear stays in the pack and a toast says so.
    const sv0 = this.save; const hid = h && typeof h === 'object' && typeof h.id === 'string' && /^[\w-]{1,40}$/.test(h.id) ? h.id : null;
    const noPvp = !!sv0 && !(this.team && this.team.isPvp);
    let eqChanged = false;
    if (sv0 && this._heroSrc && hid && noPvp) {
      const prev = (typeof sv0.eqHero === 'string' ? sv0.eqHero : null) || this._curHid || null; // the in-memory hero covers a save that never stored eqHero (an old save stays byte-identical until a real switch)
      if (prev && prev !== hid) {
        const mem = sv0.eqByHero && typeof sv0.eqByHero === 'object' && !Array.isArray(sv0.eqByHero) ? sv0.eqByHero : (sv0.eqByHero = {});
        const worn = {}; RM_EQ_KEYS.forEach((k) => { if (sv0.eq[k]) worn[k] = sv0.eq[k]; });
        mem[prev] = worn;
        const back = mem[hid];
        if (back && typeof back === 'object') RM_EQ_KEYS.forEach((k) => { const u = back[k]; if (u && sv0.eq[k] !== u && sv0.items.some((x) => x.n === u && (RM_ITEM_BY_ID[x.id] || {}).slot === k)) sv0.eq[k] = u; });
        const ids = Object.keys(mem); if (ids.length > 12) ids.filter((k) => k !== hid && k !== prev).slice(0, ids.length - 12).forEach((k) => { delete mem[k]; });
        eqChanged = true;
      }
      if (typeof sv0.eqHero === 'string' ? sv0.eqHero !== hid : eqChanged) sv0.eqHero = hid;
      this._curHid = hid;
    }
    const off = [];
    const wu = this.save && this._heroSrc && noPvp ? this.save.eq.weapon : 0; // switching to a hero of another family takes a styled weapon off (it stays in the backpack)
    const wi = wu ? this.save.items.find((x) => x.n === wu) : null;
    if (wi && RM_ITEM_BY_ID[wi.id] && RM_ITEM_BY_ID[wi.id].wpn && !this._wpnCanEquip(RM_ITEM_BY_ID[wi.id])) { delete this.save.eq.weapon; off.push(RM_ITEM_BY_ID[wi.id].name); }
    if (RM_GEAR_ON && this.save && noPvp) RM_SLOTS.forEach((sl) => { const gi = this.save.eq[sl] ? this.save.items.find((x) => x.n === this.save.eq[sl]) : null; if (gi && !this._gearOk(gi)) { delete this.save.eq[sl]; off.push((RM_ITEM_BY_ID[gi.id] || {}).name || sl); } }); // G7: armor of another family / a tier above the gate comes off (it stays in the backpack)
    if (off.length && this._heroSrc) { try { this.chaseToast((off.length > 2 ? off.slice(0, 2).join(', ') + ' +' + (off.length - 2) : off.join(' and ')) + ' stay' + (off.length > 1 ? '' : 's') + ' in your bag: this hero cannot wear ' + (off.length > 1 ? 'them' : 'it'), '🎒'); } catch (e) { /* cosmetic */ } eqChanged = true; }
    if (eqChanged && this.saveSoon) this.saveSoon();
    if (this.save) { this.markStatsDirty(); this._calcStats(); if (this.player && this.player.hp > this.stats.maxHp) this.player.hp = this.stats.maxHp; if (this.active) this._syncHud(); }
    return this._hu ? { cls: this._hu.cls, level: this.heroLevel() } : null;
  }
  heroClass() { return this._hu ? this._hu.cls : null; }
  // A styled weapon item needs an active hero of its family (MMWeapons.CLASS_FAMILY); never in duels.
  _wpnCanEquip(def) {
    const cls = this.heroClass();
    if (!def || !def.wpn || !cls || (this.team && this.team.isPvp) || typeof MMWeapons === 'undefined') return false;
    try { return MMWeapons.familyOf(cls) === def.family; } catch (e) { return false; }
  }
  _wpnHint(def) { try { return (typeof MMWeaponItems !== 'undefined' && MMWeaponItems.equipHint(def.id)) || def.family; } catch (e) { return def.family; } }
  // The level the unlock nodes read: the active hero's level when a hero is set (and has one), else the account-wide arena level.
  heroLevel() { return this._hu && this._hu.level ? this._hu.level : (this.save ? this.save.level : 1); }
  // Aggregated unlocked mods for the active hero (cached per class+level). null in duels, with ?unlocks=0, without MMUnlocks or a hero.
  _unl() {
    const u = this._hu;
    if (!u || (this.team && this.team.isPvp) || typeof MMUnlocks === 'undefined' || typeof MMUnlocks.aggregate !== 'function' || rmFlagOff('unlocks')) return null;
    const lv = this.heroLevel(), key = u.cls + ':' + lv;
    if (u.key !== key) { try { u.agg = MMUnlocks.aggregate(u.cls, lv); } catch (e) { u.agg = null; } u.key = key; }
    return u.agg;
  }
  // Nova bolts: 16, or 20 once Nova II is unlocked (L11). A co-op guest keeps 16 (the host fires a guest's Nova with 16).
  _novaBolts() { return this._unl() && this.role !== 'guest' && typeof MMUnlocks.novaBolts === 'function' ? MMUnlocks.novaBolts(this.heroLevel()) : 16; }
  // An ability's cooldown after the unlock nodes: Dash II (L16: 3 -> 2.5 s) and `ab` cooldown mods (e.g. trickster Slippery x0.87). 'set' first, then 'mul'.
  // ID-64: the build multiplier applies AFTER the clamp to the base cooldown (cycle 15 trap 1) and also with no hero / ?unlocks=0 (trap 2: an account choice).
  _abCd(ab) {
    const em = ab ? this.epicCdMul()[ab.id === 'dash' ? 'dash' : 'skill'] : 1; // cycle 25: an Epic Swift Charm / Scholar Ring (1 = none)
    if (ab && ab.id !== 'dash' && em < 1) { const g = this.role === 'guest' ? RM_GUEST_SKILL_CD[ab.id] || 0 : 0; return Math.max(RM_SKILL_CD_FLOOR, g, Math.min(ab.cd, ab.cd * em)); }
    const cd0 = this._abCdBase(ab);
    if (!(em < 1)) return cd0;
    return Math.max(this.role === 'guest' ? 2.4 : 1, Math.min(cd0, cd0 * em)); // the same 1 s / 2.4 s guest floors as below
  }
  // cycle 25: { dash, skill } cooldown multipliers from the worn Epic Swift Charm / Scholar Ring (stacking on, never in duels). eq = an eq map (default the save's).
  epicCdMul(eq) {
    const out = { dash: 1, skill: 1 };
    if (!RM_STACK_ON || !this.save || (this.team && this.team.isPvp)) return out;
    const e = eq || this.save.eq || {};
    ['charm', 'ring'].forEach((sl) => { const it = e[sl] && this.save.items.find((x) => x.n === e[sl]); const d = it && RM_ITEM_BY_ID[it.id]; const c = d && d.slot === sl ? rmEpicCd(it) : null; if (c) out[c.cd] *= c.mul; });
    return out;
  }
  _abCdBase(ab) {
    const u = ab && ab.id === 'dash' ? this._unl() : null;
    const bm = ab && ab.id === 'dash' ? this.build1Mul().cd : 1;
    if (!u && bm === 1) return ab.cd;
    let cd = ab.cd;
    if (u) {
      cd = typeof MMUnlocks.dashCooldown === 'function' ? MMUnlocks.dashCooldown(this.heroLevel()) : ab.cd;
      u.ab.forEach((m) => { if (m.ability === 'dash' && m.field === 'cooldown' && m.mode === 'set' && Number.isFinite(m.v)) cd = m.v; });
      u.ab.forEach((m) => { if (m.ability === 'dash' && m.field === 'cooldown' && m.mode === 'mul' && Number.isFinite(m.v)) cd *= m.v; });
      cd = Math.max(1, Math.min(ab.cd, cd));
    }
    cd = Math.max(1, cd * bm);
    return this.role === 'guest' ? Math.max(2.4, cd) : cd; // the host enforces 2.4 s between a guest's dashes
  }
  // ID-64: the Dash build's { cd, dist } multipliers. Default (no build1, "a" not shipped yet, a duel, ?build1=0) = { cd: 1, dist: 1 }.
  build1Mul() {
    const b = this.save ? rmCleanBuild1(this.save.build1) : '';
    if (!b || !RM_BUILD1[b] || (this.team && this.team.isPvp) || rmFlagOff('build1')) return { cd: 1, dist: 1 };
    return RM_BUILD1[b];
  }
  // ID-64: choose the Dash build ("b" = quick dash, cycle 22: "n" = Normal on purpose). Free, any time; stamped (build1T, always above the last stamp) and
  // written at once through the cross-tab merge, so the newest choice wins in every tab. Returns false for anything else ("a" is not shipped).
  setBuild1(v) {
    if (!this.save || (v !== 'b' && v !== 'n')) return false;
    this.save.build1 = v;
    this.save.build1T = Math.min(9e15, Math.max(Date.now(), (rmCleanBuild1T(this.save.build1T) || 0) + 1));
    this.onSave(this.save);
    return true;
  }
  // ID-64 card "Decide later": build1Ask + 1 (0..2). The card never shows again once it is 2 or a choice exists.
  build1Later() {
    if (!this.save) return false;
    this.save.build1Ask = Math.min(2, rmCleanBuild1Ask(this.save.build1Ask) + 1);
    this.onSave(this.save);
    return this.save.build1Ask;
  }
  // ID-64: the Dash cooldown (s) this hero has now under Normal and under Quick, for the card and the Settings line (Dash II, class mods, guest floor included).
  build1Cds() {
    const ab = [0, 1, 2, 3].map((i) => this._ab(i)).find((a) => a && a.id === 'dash'); if (!ab || !this.save) return { n: 3, b: 2.7 };
    const was = this.save.build1; const out = {};
    try { this.save.build1 = 'n'; out.n = this._abCd(ab); this.save.build1 = 'b'; out.b = this._abCd(ab); } finally { if (was === undefined) delete this.save.build1; else this.save.build1 = was; }
    return out;
  }
  // Additive hook: the class signature ability from MMClasses.arenaSignature(classId). It replaces the F slot (Overdrive) at its level.
  // null / unknown kind = today's behaviour. Never active in team duels (the Dash is the only ability there).
  setHeroSignature(desc) {
    const ok = desc && typeof desc === 'object' && RM_SIG_KINDS.indexOf(desc.kind) >= 0;
    const n = (v, lo, hi, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Math.max(lo, Math.min(hi, Number(v))) : d);
    if (!ok) this.sig = null;
    else {
      this.sig = {
        kind: desc.kind, variant: String(desc.variant || '').slice(0, 20), id: String(desc.id || 'sig').slice(0, 24),
        name: String(desc.name || 'Signature').slice(0, 24), short: String(desc.short || '').slice(0, 9), icon: String(desc.icon || '⭐').slice(0, 8),
        cooldown: n(desc.cooldown, 3, 60, 15), level: Math.floor(n(desc.level, 1, RM_MAX_LEVEL, 7)),
        count: Math.floor(n(desc.count, 1, 24, 6)), spread: n(desc.spread, 0, 6, 0.8), dmg: n(desc.dmg, 0, 12, 1), dist: n(desc.dist, 0, 300, 140),
        range: n(desc.range, 0, 500, 200), radius: n(desc.radius, 10, 260, 90), dur: n(desc.dur, 0, 20, 5), heal: n(desc.heal, 0, 60, 0), healFrac: n(desc.healFrac, 0, 1, 0),
        shield: Math.floor(n(desc.shield, 0, 6, 0)), knock: n(desc.knock, 0, 160, 0), slow: n(desc.slow, 0.05, 1, 1), powMul: n(desc.powMul, 1, 1.6, 1), powSec: n(desc.powSec, 0, 12, 0),
      };
      const a = this._sigAb; a.icon = this.sig.icon; a.name = this.sig.name; a.short = this.sig.short; a.level = this.sig.level; a.cd = this.sig.cooldown;
    }
    this._sigReset();
    if (this.abilityCd) this.abilityCd[3] = 0;
    this._syncAbilities();
  }

  _sigOn() { return !!this.sig && !(this.team && this.team.isPvp); }
  _ab(i) { return i === 3 && this._sigOn() ? this._sigAb : RM_ABILITIES[i]; }
  // Additive hook (S8): the hero's weapon style, a spec from MMWeapons.resolve(classId, styleId, rarity).
  // null, a base style (spec.base), ?weapons=0, or missing MMWeapons/MMProjectile = today's fire. Never used in team duels.
  setHeroWeapon(spec) {
    let off = false;
    try { off = typeof location !== 'undefined' && /[?&]weapons=0(&|$)/.test(location.search || ''); } catch (e) { off = false; }
    const w = !off && spec && typeof spec === 'object' && !spec.base && !spec.plain && typeof MMProjectile !== 'undefined' && typeof MMWeapons !== 'undefined' ? rmWpnSpec(spec) : null;
    this.weapon = w; this._wq.length = 0; this._wOrbT.fill(0); this._threatR = this._threatNow(); // cycle 26 fix3: the crit cap of the new fire path
    if (this.pBullets) this.pBullets.forEach((b) => { if (b.active && b.ws && !b.ho) b.active = false; }); // our old-style bolts in flight end
    return !!w;
  }
  _wpnOn() { return !!this.weapon && !(this.team && this.team.isPvp); }
  _wpnRate() { return this._wpnOn() ? this.weapon.rate : 1; }

  // One trigger pull with a weapon style: the first shot now, burst follow-ups queued (fired from where the hero is then).
  _fireWeapon(aim) {
    const w = this.weapon;
    const base = this.stats.dmg * (this.sg.powT > 0 ? this.sg.powMul : 1) * w.dmg;
    this._wShot(aim, base);
    for (let i = 1; i < w.burst.n && this._wq.length < 12; i++) this._wq.push({ t: i * w.burst.gap, aim, base });
  }
  _wShot(aim, base) {
    const w = this.weapon, p = this.player, n = w.count;
    let live = 0;
    for (let i = 0; i < this.pBullets.length; i++) { const b = this.pBullets[i]; if (b.active && b.ws && !b.own && !b.ho) live++; }
    const lobD = w.lob.radius > 0 ? this._lobDist(aim, w) : 0;
    for (let k = 0; k < n && live < RM_WPN_CAP; k++) {
      const ang = aim + (n > 1 ? (k / (n - 1) - 0.5) * w.spread : 0);
      const wc = Math.min(0.5, w.crit + (this.stats.crit || 0)); // G8: + the `keen` affix crit (0 without it: the rng sequence is unchanged)
      const d = wc > 0 && this.rng() < wc ? base * 2 : base;
      const ph = w.wave.alt && (k & 1) ? 1 : 0;
      const b = this.firePlayerBulletFrom(p.x, p.y, ang, d, 0, rmWpnWire(w, ph, lobD));
      if (!b) continue;
      this._styleBolt(b, this._wpnReach(w), ang, ph, lobD); this._gearBolt(b); if (d !== base) b.cr = 1; live++;
    }
  }
  // How far a lobbed shot flies: to the nearest enemy within 0.35 rad of the aim, else its max range.
  _lobDist(aim, w) {
    const p = this.player; let best = w.lob.maxRange;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i]; if (!e.active) continue;
      const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
      let da = Math.atan2(dy, dx) - aim; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
      if (d < best && Math.abs(da) < 0.35) best = d;
    }
    return Math.max(24, Math.min(600, Math.round(best)));
  }
  // Turn a fresh pooled bolt (from firePlayerBulletFrom) into a weapon-style bolt. ph: 1 = the alternate helix phase.
  _styleBolt(b, w, ang, ph, lobD) {
    const k = MMProjectile.make(b.x, b.y, ang, w, ph ? Math.PI : 0);
    b.ws = w; b.age = 0; b.ph = k.ph; b.bc = 0; b.ch = w.chain.n; b.bk = false; b.ho = 0;
    b.cx = k.cx; b.cy = k.cy; b.ux = k.ux; b.uy = k.uy; b.vx = k.vx; b.vy = k.vy; b.sp = k.sp; b.tx = 0; b.ty = 0;
    b.life = w.life; b.pr = w.pierce; b.hn = 0; b.h0 = b.h1 = b.h2 = -1;
    b.st = w.onHit.status ? RM_WPN_ST.indexOf(w.onHit.status) + 1 : 0;
    b.lb = lobD > 0 ? 1 : 0;
    if (b.lb) { b.tx = b.x + Math.cos(ang) * lobD; b.ty = b.y + Math.sin(ang) * lobD; }
  }
  // Guest: style a bolt from the host's `fp` event (its optional 5th element). Unknown or missing code = a plain bolt, as before.
  _wpnRemote(b, code, ang) {
    const r = rmWpnUnwire(code);
    if (!r) return;
    this._styleBolt(b, r.w, ang, r.ph, r.lobD);
    b.ho = 1; // boomerangs fly back to the host, not to us
  }
  // The point a boomerang returns to.
  _wpnHero(b) {
    const h = this._kHero, tm = this.team;
    let src = this.player;
    if (b.ho && tm && tm.hostPl) src = tm.hostPl;
    else if (b.own && tm && tm.guests && tm.guests[b.own]) src = tm.guests[b.own];
    h.x = src.x; h.y = src.y;
    return h;
  }
  _wpnWorld() {
    if (this._kW) return this._kW;
    const W = { bw: 0, bh: 0, hero: null };
    W.isWall = (x, y) => {
      if (x < 0 || y < 0 || x > W.bw || y > W.bh) { this._kWall = 1; return true; }
      if (this.walls) { if (this.isWallAt(x, y)) { this._kWall = 2; return true; } return false; }
      if (this._shotSolidAt && this._shotSolidAt(x, y)) { this._kWall = 3; return true; }
      return false;
    };
    W.nearest = (x, y, range, cone, dir) => {
      let best = null, bd = range;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i]; if (!e.active) continue;
        const dx = e.x - x, dy = e.y - y, d = Math.hypot(dx, dy);
        if (d >= bd) continue;
        let da = Math.atan2(dy, dx) - dir; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2;
        if (Math.abs(da) <= cone) { bd = d; best = e; }
      }
      return best;
    };
    this._kW = W;
    return W;
  }
  // Advance one weapon-style bolt (host, solo and guest). Returns true when it is still flying and may hit something this frame.
  _stepWpn(b, dt, bw, bh) {
    const w = b.ws;
    if (b.lb) { // lob: flies without colliding, a 0.25 s ring on the ground, then an area hit
      const l = MMProjectile.lobStep({ sx: b.cx, sy: b.cy, ax: b.tx, ay: b.ty, age: b.age }, w, dt);
      b.age = l.age; b.x = l.x; b.y = l.y; b.lb = l.phase === 'telegraph' ? 2 : 1;
      if (l.phase === 'land') { b.active = false; this._lobLand(b, l.lx, l.ly); }
      return false;
    }
    const W = this._wpnWorld(); W.bw = bw; W.bh = bh; W.hero = w.boomerang ? this._wpnHero(b) : null;
    const k = this._kIn;
    k.x = b.x; k.y = b.y; k.cx = b.cx; k.cy = b.cy; k.ux = b.ux; k.uy = b.uy; k.vx = b.vx; k.vy = b.vy; k.sp = b.sp;
    k.age = b.age; k.ph = b.ph; k.bounces = b.bc; k.back = b.bk; k.tx = b.tx; k.ty = b.ty;
    this._kWall = 0;
    const r = MMProjectile.step(k, w, dt, W), o = r.bolt;
    const turned = !b.bk && o.back;
    b.x = o.x; b.y = o.y; b.cx = o.cx; b.cy = o.cy; b.ux = o.ux; b.uy = o.uy; b.vx = o.vx; b.vy = o.vy; b.sp = o.sp;
    b.age = o.age; b.bc = o.bounces; b.bk = o.back; b.tx = o.tx; b.ty = o.ty; b.life = w.life - o.age;
    if (r.state === 'dead' || r.state === 'returned') {
      b.active = false;
      if (r.state === 'dead' && !(this.role === 'guest' && this.team)) {
        if (this._kWall === 2 && this.dungeon) this.dungeon.onBoltWall(o.cx + o.vx * dt, o.cy + o.vy * dt);
        else if (this._kWall === 3) this._burst(b.x, b.y, '#c9d1d9', 2, 60);
      }
      return false;
    }
    if (turned) { b.hn = 0; b.h0 = b.h1 = b.h2 = -1; } // a boomerang may hit each enemy once more on the way back
    return true;
  }
  // Extra effects of a weapon-style hit (host / solo only): knockback (never bosses) and one chain jump.
  _wpnHit(b, e, idx) {
    const w = b.ws;
    if (b.st > 0) this._wpnStatus(b, e);
    if (w.knock > 0 && e.type !== 'boss' && e.dg !== 'boss') {
      const nx = e.x + b.ux * w.knock, ny = e.y + b.uy * w.knock;
      if (!this._blocked(nx, ny, 8)) { e.x = nx; e.y = ny; }
    }
    if (b.ch > 0) {
      const list = [];
      for (let i = 0; i < this.enemies.length; i++) { const q = this.enemies[i]; if (q.active) list.push({ id: i, x: q.x, y: q.y }); }
      const hit = [idx]; if (b.hn > 0) hit.push(b.h0); if (b.hn > 1) hit.push(b.h1); if (b.hn > 2) hit.push(b.h2);
      const nx = MMProjectile.chainNext({ x: b.x, y: b.y }, list, hit, { chain: { n: b.ch, range: w.chain.range, falloff: w.chain.falloff } }, b.dmg || this.stats.dmg);
      b.ch = 0; // one jump per bolt
      if (nx) {
        const a = Math.atan2(nx.target.y - b.y, nx.target.x - b.x);
        const c = this.firePlayerBulletFrom(b.x - Math.cos(a) * 14, b.y - Math.sin(a) * 14, a, nx.dmg, b.own, rmWpnWire(w, 0, 0));
        if (c) { this._styleBolt(c, w, a, 0, 0); c.ch = nx.chainLeft; c.pr = 0; c.hn = 1; c.h0 = idx; c.sq = 1; } // chain hops never splash (G11)
      }
    }
  }
  // A lobbed shot lands: area damage on the host / solo, the burst everywhere.
  _lobLand(b, x, y) {
    const w = b.ws;
    this._burst(x, y, RM_WPN_COLOR[w.shape] || '#fff', 10, 160);
    if (this.role === 'guest' && this.team) return;
    const r = w.lob.radius;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i]; if (!e.active) continue;
      const rr = r + this._hitR(e); // cyc16: the drawn body (as bolts), not the smaller _er
      if ((e.x - x) * (e.x - x) + (e.y - y) * (e.y - y) <= rr * rr) { if (b.st > 0) this._wpnStatus(b, e); this._hitEnemy(e, b.dmg || this.stats.dmg, b.cr === 1); }
    }
  }
  // A weapon bolt's `st` (RM_WPN_ST index + 1) rolls its onHit chance and applies that status to the enemy it hit.
  // scale (G11, optional): a splashed enemy rolls at chance x its splash share.
  _wpnStatus(b, e, scale) {
    const oh = b.ws && b.ws.onHit; const id = RM_WPN_ST[b.st - 1];
    if (!id || !oh || !(oh.chance > 0) || !e.active) return false;
    const ch = Math.min(1, oh.chance + (this.stats.status > 0 ? this.stats.status : 0)) * (scale > 0 && scale < 1 ? scale : 1); // G8: + robe armor status chance + the `venom` affix (0 without them)
    if (this.rng() >= ch) return false;
    const so = this._wsO || (this._wsO = { sec: undefined, src: 'wpn' }); so.sec = oh.sec > 0 ? oh.sec : undefined; // P2: one reused opts object
    return this.applyStatus(e, id, so);
  }
  // Burst follow-ups and orbiters (at most 3; they only hit on the host / solo, a guest just draws its own).
  _updateWeapon(dt) {
    const q = this._wq;
    if (!this._wpnOn()) { q.length = 0; return; }
    for (let i = q.length - 1; i >= 0; i--) {
      q[i].t -= dt;
      if (q[i].t <= 0) { const s = q[i]; q.splice(i, 1); if (this.state !== 'dead' && !this.down) this._wShot(s.aim, s.base); }
    }
    const w = this.weapon, n = w.orbit.n;
    if (n <= 0) return;
    this._wOrbA += dt;
    if ((this.role === 'guest' && this.team) || this.state === 'dead' || this.down) return;
    for (let i = 0; i < n; i++) {
      this._wOrbT[i] -= dt;
      if (this._wOrbT[i] > 0) continue;
      const o = MMProjectile.orbitPos(i, n, this._wOrbA, w, this.player);
      const hj = this._boltHitIndex(o.x, o.y);
      if (hj >= 0) { this._wOrbT[i] = w.orbit.rehit; this._hitEnemy(this.enemies[hj], this.stats.dmg * (this.sg.powT > 0 ? this.sg.powMul : 1) * w.orbit.dmg); }
    }
  }
  // Code-drawn bolt shapes (MMFxDraw): drawn once per (shape, size, one of 16 headings) into a small cached canvas, then blitted.
  _wpnSprite(shape, size, rot) {
    if (typeof MMFxDraw === 'undefined') return null;
    if (!this._wCache) this._wCache = MMFxDraw.makeCache(MMFxDraw.defaultCreate, 256);
    const r = 5 * size, S = Math.ceil(r * 3.2) + 4;
    return this._wCache.get(shape + '|' + size + '|' + rot, S, S, (c, W, H) => MMFxDraw.drawShape(c, shape, W / 2, H / 2, r, rot * Math.PI / 8, RM_WPN_COLOR[shape] || '#fff'));
  }
  _drawWpnBolt(g, b) {
    const w = b.ws;
    if (b.lb === 2) { g.strokeStyle = 'rgba(255,90,90,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(b.tx, b.ty, w.lob.radius, 0, Math.PI * 2); g.stroke(); }
    const rot = (Math.round(Math.atan2(b.vy, b.vx) / (Math.PI / 8)) + 16) & 15;
    const cv = this._wpnSprite(w.shape, w.size, w.shape === 'dot' || w.shape === 'orb' ? 0 : rot);
    if (cv) g.drawImage(cv, b.x - cv.width / 2, b.y - cv.height / 2); else g.drawImage(this.sprites.pBullet, b.x - 10, b.y - 10);
  }
  _drawWpnOrbs(g) {
    if (!this._wpnOn() || this.weapon.orbit.n <= 0 || this.state === 'dead') return;
    const w = this.weapon, n = w.orbit.n, cv = this._wpnSprite(w.shape, w.size, 0);
    for (let i = 0; i < n; i++) {
      const o = MMProjectile.orbitPos(i, n, this._wOrbA, w, this.player);
      if (cv) g.drawImage(cv, o.x - cv.width / 2, o.y - cv.height / 2); else g.drawImage(this.sprites.pBullet, o.x - 10, o.y - 10);
    }
  }

  _sigReset() { const g = this.sg; g.powT = 0; g.powMul = 1; g.fx.t = 0; g.bloom.t = 0; g.bones.t = 0; g.bones.n = 0; }

  // Additive hook: draw arena enemies / drifters with creature animations (MMArt.loadEnemies). Pass (null) to go back to the procedural sprites.
  // `map` / `driftMap` default to MMArt's ENEMY_MAP / DRIFTER_MAP. Never attached by the in-town gate.
  // Additive hook: show item art (MMArt.loadItems ItemSet) in the backpack, shop and equipped slots, emoji as fallback. null = emoji only.
  setItemArt(itemSet) {
    this._itemArt = itemSet && typeof itemSet.iconUrl === 'function' ? itemSet : null;
    this._lootIco = Object.create(null); // arena loot icons: id -> { img, cv: [one outlined canvas per rarity] }
    const bpr = document.getElementById('realm-backpack-body');
    if (this.paused && bpr) {
      // cycle 29 A10: item art arrives after the bag may already be open: the re-render must not drop keyboard focus (it fell to <body> and Tab left the dialog)
      const bl = bpr.contains(document.activeElement) ? Array.prototype.indexOf.call(bpr.querySelectorAll('button,[tabindex]'), document.activeElement) : -1;
      this.renderBackpack();
      if (bl >= 0) { const nb = document.getElementById('realm-backpack-body').querySelectorAll('button,[tabindex]')[bl]; if (nb) { try { nb.focus({ preventScroll: true }); } catch (er) { nb.focus(); } } }
    }
  }
  // Icon markup for an item id: <img> from a trusted manifest url (never user data), else the emoji. Fallback on load error is wired by _fixIcons.
  _icon(def) {
    let url = null;
    try { url = this._itemArt ? this._itemArt.iconUrl((def.wpn || def.arm) && def.art ? def.art : def.id) : null; } catch (e) { url = null; }
    if (!url && typeof MMUiIcons !== 'undefined' && this._itemArt) { try { url = MMUiIcons.itemUrl(def); } catch (e) { url = null; } if (url && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(url)) return `<img class="realm-ico" src="${url}" alt="" width="32" height="32" data-item="${def.id}" data-ui-icon="1" style="image-rendering:pixelated">`; url = null; } // cycle 25 G: tome / fist / star weapons have no shipped art: original code art instead of the emoji
    if (!url || !/^[A-Za-z0-9_.\/-]+$/.test(url)) return def.icon;
    return `<img class="realm-ico" src="${url}" alt="" width="32" height="32" data-item="${def.id}" style="image-rendering:pixelated">`;
  }
  // Small floor / floating-text icon for an item id at a rarity: a cached 20x20 canvas (item art + rarity-colour outline), built once per id+rarity.
  // null until the PNG is complete (or when item art is off / missing), so callers keep the old look. No per-frame allocation after the first build.
  _lootIcon(id, r) {
    if (!this._itemArt || !(r >= 0 && r < RM_RARITIES.length)) return null;
    const c = this._lootIco || (this._lootIco = Object.create(null));
    let e = c[id];
    if (e === undefined) {
      let url = null;
      try { const d = RM_ITEM_BY_ID[id]; url = this._itemArt.iconUrl(d && (d.wpn || d.arm) && d.art ? d.art : id); } catch (err) { url = null; }
      if (!url && typeof MMUiIcons !== 'undefined') { try { const d = RM_ITEM_BY_ID[id]; const u = MMUiIcons.itemUrl(d); if (u && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(u)) url = u; } catch (err) { url = null; } } // cycle 25 G: code-art fallback
      if (!url || !(/^[A-Za-z0-9_.\/-]+$/.test(url) || /^data:image\/png;base64,/.test(url))) return null; // not cached: may become available later
      const img = new Image(); e = c[id] = { img, cv: [null, null, null, null], dead: false };
      img.onerror = () => { e.dead = true; if (this._itemArt && this._itemArt.markBad) this._itemArt.markBad(id); };
      img.src = url;
    }
    if (e.dead) return null;
    if (e.cv[r]) return e.cv[r];
    const im = e.img;
    if (!(im.complete && im.naturalWidth > 0)) return null;
    const cv = document.createElement('canvas'); cv.width = 20; cv.height = 20;
    const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(im, 1, 2, 16, 16); g.drawImage(im, 3, 2, 16, 16); g.drawImage(im, 2, 1, 16, 16); g.drawImage(im, 2, 3, 16, 16);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = RM_RARITIES[r].color; g.fillRect(0, 0, 20, 20);
    g.globalCompositeOperation = 'source-over'; g.drawImage(im, 2, 2, 16, 16);
    if (r === 3 && typeof MMUiIcons !== 'undefined') { try { MMUiIcons.bakeEpic(g, 20); } catch (err) { /* the plain outline stays */ } } // cycle 25 G: Epic = corner frame baked into the cached icon (the twinkle is drawn per frame, see _epicGlint)
    e.cv[r] = cv;
    return cv;
  }
  // Floating "icon + name" text: the icon is drawn from _lootIcon when ready, else the emoji text stays.
  _itemText2(x, y, id, rarity, name, emoji, color) {
    const t = this._floatText(x, y, `${emoji} ${name}`, color);
    if (t) { t.ico = id; t.ir = rarity; t.plain = name; }
  }
  _fixIcons(root) {
    root.querySelectorAll('img.realm-ico').forEach((img) => {
      const def = RM_ITEM_BY_ID[img.dataset.item];
      const swap = () => { if (this._itemArt && this._itemArt.markBad) this._itemArt.markBad(img.dataset.item); img.replaceWith(document.createTextNode(def ? def.icon : '')); };
      if (img.complete && !img.naturalWidth) swap(); else img.addEventListener('error', swap, { once: true });
    });
  }

  setEnemyArt(artSet, map, driftMap, biomeMap) {
    const ok = artSet && typeof artSet.anim === 'function' && typeof artSet.draw === 'function';
    this._enemyArt = ok ? artSet : null;
    const A = typeof MMArt !== 'undefined' ? MMArt : null;
    this._enemyMap = ok ? (map || (A && A.ENEMY_MAP) || null) : null;
    this._driftMap = ok ? (driftMap || (A && A.DRIFTER_MAP) || null) : null;
    this._biomeEnemyMap = ok ? (biomeMap || (!map && A && A.BIOME_ENEMY_MAP) || null) : null;
    this._edGhosts = ok ? this._edGhosts || Array.from({ length: RM_ED_GHOSTS }, () => ({ active: false, name: '', dir: 'down', flip: false, x: 0, y: 0, k: 1, t0: 0 })) : null; // preallocated death-ghost pool
    if (!ok && this._edGhosts) this._edGhosts.forEach((q) => { q.active = false; });
    this._enemyVis = (A && A.ENEMY_VISIBLE_W) || 130;
    this._enemyDbg = null;
  }
  // Art creature for an enemy type: the current biome's skin first (deterministic), then the plain type map.
  _enemyNameFor(type) {
    const bm = this._biomeEnemyMap && this._biomeEnemyMap[RM_BIOMES[this.biome].id];
    if (bm && Object.prototype.hasOwnProperty.call(bm, type)) return bm[type];
    return this._enemyMap && Object.prototype.hasOwnProperty.call(this._enemyMap, type) ? this._enemyMap[type] : undefined;
  }
  // Starts a pooled death animation at an art-drawn enemy's feet (same dir/flip/scale as when it died). Reuses the oldest slot when full.
  _spawnEnemyGhost(e, def) {
    const art = this._enemyArt, pool = this._edGhosts;
    if (!art || !pool || e._at === undefined) return; // never drawn with art: nothing to continue
    const name = e.art && art.has(e.art) ? e.art : this._enemyNameFor(e.type);
    if (!name) return;
    const dir = art.anim(name, 'death', e._dir) ? e._dir : 'down';
    if (!art.anim(name, 'death', dir)) return;
    let q = null;
    for (let i = 0; i < pool.length; i++) if (!pool[i].active) { q = pool[i]; break; }
    if (!q) { q = pool[0]; for (let i = 1; i < pool.length; i++) if (pool[i].t0 < q.t0) q = pool[i]; }
    q.active = true; q.name = name; q.dir = dir; q.flip = !!e._flip; q.x = e.x; q.y = e.y + this._er(e) * 0.9; q.k = 2.8 * this._er(e) / this._enemyVis; q.t0 = this.clock;
  }
  // Plays every live death ghost once, then frees the slot. Game time (this.clock) drives it, so pause freezes it; reduced motion = last frame, short fade.
  _drawEnemyGhosts(g) {
    const pool = this._edGhosts, art = this._enemyArt;
    if (!pool) return;
    for (let i = 0; i < pool.length; i++) {
      const q = pool[i]; if (!q.active) continue;
      const a = art && art.anim(q.name, 'death', q.dir);
      const t = this.clock - q.t0;
      if (!a) { q.active = false; continue; }
      const len = a.frames / a.fps;
      if (this._reduced) {
        if (t > RM_ED_REDUCED) { q.active = false; continue; }
        const ga = g.globalAlpha; g.globalAlpha = ga * (1 - t / RM_ED_REDUCED);
        art.draw(g, a, len, q.x, q.y, q.k, q.flip); g.globalAlpha = ga;
      } else {
        if (t > len + 0.3) { q.active = false; continue; }
        if (t > len && this._dissolveOn()) { this._dissolveGhost(g, a, len, q, (t - len) / 0.3); continue; }
        const ga = g.globalAlpha; if (t > len) g.globalAlpha = ga * (1 - (t - len) / 0.3);
        art.draw(g, a, t, q.x, q.y, q.k, q.flip); g.globalAlpha = ga;
      }
    }
  }
  // Cycle 3 art (G): death dissolve. Over the last 0.3 s (after the death strip's last frame) the corpse no longer fades as a whole: it
  // breaks up in 2x2 screen-pixel blocks in a 4x4 ordered-dither (Bayer) order, squashing 12 % flatter and 8 % wider at the feet, the
  // pixel-art way. One shared 256x256 scratch canvas and 17 preset dither patterns (built once); per dissolving ghost: one clear, one
  // art.draw, one pattern fill (destination-out), one drawImage. ?dissolve=0 (or no canvas) = the old whole-sprite alpha fade.
  // Test hooks: this.dissolveStats {draws, ms, level}.
  _dissolveOn() {
    if (this._dslOn === undefined) {
      let off = false; try { off = /[?&]dissolve=0(&|$)/.test(location.search); } catch (e) { off = false; }
      this._dslOn = !off && typeof document !== 'undefined' && !!document.createElement;
      this.dissolveStats = { on: this._dslOn, draws: 0, ms: 0, level: -1 };
    }
    return this._dslOn;
  }
  _dissolveKit() {
    if (this._dslKit) return this._dslKit;
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]; // 4x4 Bayer thresholds
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
    const pats = [];
    for (let lv = 0; lv <= 16; lv++) { // level lv: the cells whose threshold < lv are erased (lv 16 = all)
      const pc = document.createElement('canvas'); pc.width = pc.height = 8; const x = pc.getContext('2d'); x.fillStyle = '#000';
      for (let i = 0; i < 16; i++) if (B[i] < lv) x.fillRect((i % 4) * 2, ((i / 4) | 0) * 2, 2, 2);
      pats.push(c.createPattern(pc, 'repeat'));
    }
    this._dslKit = { cv, c, pats };
    return this._dslKit;
  }
  _dissolveGhost(g, a, len, q, p) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const kit = this._dissolveKit(), c = kit.cv && kit.c, st = this.dissolveStats;
    if (!c) { this._dslOn = false; return; }
    const lv = Math.min(16, Math.max(1, Math.ceil(p * 16)));
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, 256, 256);
    const sx = 1 + 0.08 * p, sy = 1 - 0.12 * p; // squash toward the feet (128, 200 in the scratch)
    c.setTransform(sx, 0, 0, sy, 128 * (1 - sx), 200 * (1 - sy));
    this._enemyArt.draw(c, a, len, 128, 200, q.k, q.flip);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = kit.pats[lv]; c.fillRect(0, 0, 256, 256);
    c.globalCompositeOperation = 'source-over';
    g.drawImage(kit.cv, Math.round(q.x - 128), Math.round(q.y - 200));
    st.draws++; st.level = lv; st.ms += (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
  }
  // Draws one enemy's creature animation; per-enemy state lives on the pooled enemy object (no allocation). Returns true when drawn.
  // Timing uses e.t (advanced only while the game runs), so pausing freezes the animation.
  _drawEnemyArt(g, e, def) {
    const art = this._enemyArt, name = e.art && art.has(e.art) ? e.art : this._enemyNameFor(e.type); // a world enemy may carry its own creature id
    if (!name) return false;
    if (e._at === undefined || e.t < e._lt) { e._at = -9; e._px = e.x; e._py = e.y; e._mvT = -9; e._dir = 'down'; e._flip = false; e._key = ''; e._ka = ''; e._t0 = 0; e._pcd = e.cd; e._atSeen = -9; }
    e._lt = e.t;
    const dx = e.x - e._px, dy = e.y - e._py; e._px = e.x; e._py = e.y;
    if (e.cd > e._pcd + 0.001) e._at = e.t; // the cooldown jumped up: it just fired
    e._pcd = e.cd;
    let moving = false;
    if (dx * dx + dy * dy > 0.0004) { e._mvT = e.t; moving = true; }
    const attacking = e.t - e._at < 0.3;
    let vx = dx, vy = dy;
    if (attacking || (!moving && e.t - e._mvT >= 0.15)) { const p = this.player; vx = p.x - e.x; vy = p.y - e.y; } // shooting / standing: face the player
    if (attacking || moving || e._key === '') { if (Math.abs(vy) > Math.abs(vx)) { e._dir = vy > 0 ? 'down' : 'up'; } else { e._dir = 'right'; e._flip = vx < 0; } }
    const action = attacking ? 'attack' : (e.t - e._mvT < 0.15 ? 'move' : 'idle');
    let a = art.anim(name, action, e._dir);
    let act = action;
    if (!a && action !== 'idle') { a = art.anim(name, 'idle', e._dir); act = 'idle'; }
    if (!a) return false;
    const key = act + e._dir;
    if (key !== e._key) { const keepPh = e._ka === act && (act === 'idle' || act === 'move'); e._key = key; e._ka = act; if (!keepPh) e._t0 = e.t; } // cycle 29 A8: same phase rule as the hero (a looping idle / move keeps its frame when only the facing flips)
    if (act === 'attack' && e._atSeen !== e._at) { e._atSeen = e._at; e._t0 = e.t; }
    const t = this._reduced && act === 'idle' ? 0 : e.t - e._t0;
    const er = this._er(e); const f = art.draw(g, a, t, e.x, e.y + er * 0.9, 2.8 * er / this._enemyVis, e._flip);
    if (this._enemyDbgOn) this._enemyDbg = { type: e.type, name, action: act, dir: e._dir, flip: e._flip, frame: f, id: a.id };
    return f >= 0;
  }
  // Additive hook: draw the arena boss with boss art (MMArt.loadBosses). `loader(name)` (optional) is called once per boss id that has no strips yet
  // so the page can load it lazily. setBossArt(null) goes back to the procedural Gloomheart. Never attached by the in-town gate.
  setBossArt(artSet, loader) {
    const ok = artSet && typeof artSet.anim === 'function' && typeof artSet.draw === 'function' && typeof artSet.has === 'function';
    this._bossArt = ok ? artSet : null;
    this._bossLoad = ok && typeof loader === 'function' ? loader : null;
    this._bossReq = ok ? Object.create(null) : null; this._bossDbg = null; this._bossGhost = null;
  }
  // Boss art id for this boss: tier (0-based) comes from the run wave, so the same wave always shows the same boss.
  _bossName(e) {
    if (e._bk !== 'boss' || e.t < e._lt) { e._bk = 'boss'; e._at = undefined; const A = typeof MMArt !== 'undefined' ? MMArt : null; const w = this.run && this.run.wave; e._bn = A && A.BOSS_MAP && typeof e.bossArt === 'string' && A.BOSS_MAP.indexOf(e.bossArt) >= 0 ? e.bossArt : A && A.bossArtFor ? A.bossArtFor(Math.max(0, Math.round((Number(w) || 0) / RM_BOSS_EVERY) - 1)) : null; }
    return e._bn;
  }
  // Draws the live boss with art; per-boss state lives on the pooled enemy (no allocation). Timing uses e.t (game time), so pausing freezes it.
  // Actions: hit (flash) > attack_b (ring specials, phases 2/3) > attack_a (aimed fans, phase 3 spiral start) > move > idle.
  _drawBossArt(g, e) {
    const art = this._bossArt, name = this._bossName(e);
    if (!name) return false;
    if (!art.has(name)) { if (this._bossLoad && !this._bossReq[name]) { this._bossReq[name] = 1; try { this._bossLoad(name); } catch (err) { /* fallback */ } } return false; }
    if (e._at === undefined) { e._at = -9; e._bt = -9; e._ht = -9; e._mvT = -9; e._px = e.x; e._py = e.y; e._pcd = e.cd; e._pcd2 = e.cd2; e._pfl = 0; e._key = ''; e._t0 = 0; e._hSeen = -9; e._aSeen = -9; e._bSeen = -9; }
    e._lt = e.t;
    const dx = e.x - e._px, dy = e.y - e._py; e._px = e.x; e._py = e.y;
    if (e.invuln <= 0) { // a cooldown that jumped up means that pattern just fired
      const ph = e.phase;
      if (e.cd > e._pcd + 0.001 && ph === 2) e._bt = e.t; // ring of 20
      if (e.cd2 > e._pcd2 + 0.001) { if (ph === 3) e._bt = e.t; else e._at = e.t; } // phase 3 ring / the aimed fans
    }
    e._pcd = e.cd; e._pcd2 = e.cd2;
    if (e.flash > e._pfl + 0.001) e._ht = e.t; e._pfl = e.flash;
    let action = 'idle';
    if (e.t - e._ht < 0.22) action = 'hit';
    else if (e.t - e._bt < 0.5) action = 'attack_b';
    else if (e.t - e._at < 0.4) action = 'attack_a';
    else if (dx * dx + dy * dy > 0.0004) { e._mvT = e.t; action = 'move'; }
    else if (e.t - e._mvT < 0.15) action = 'move';
    let a = art.anim(name, action, 'down'), act = action;
    if (!a && action !== 'idle') { a = art.anim(name, 'idle', 'down'); act = 'idle'; }
    if (!a) return false;
    if (act !== e._key) { e._key = act; e._t0 = e.t; }
    if (act === 'hit' && e._hSeen !== e._ht) { e._hSeen = e._ht; e._t0 = e.t; }
    else if (act === 'attack_a' && e._aSeen !== e._at) { e._aSeen = e._at; e._t0 = e.t; }
    else if (act === 'attack_b' && e._bSeen !== e._bt) { e._bSeen = e._bt; e._t0 = e.t; }
    const t = this._reduced && act === 'idle' ? 0 : e.t - e._t0;
    const r = RM_ENEMIES.boss.r, vis = (typeof MMArt !== 'undefined' && MMArt.BOSS_VISIBLE_W) || 220;
    const f = art.draw(g, a, t, e.x, e.y + r * 1.5, 3 * r / vis, false);
    if (this._enemyDbgOn) this._bossDbg = { name, action: act, frame: f, id: a.id, phase: e.phase };
    return f >= 0;
  }
  // The boss death animation, played where the boss fell (the boss entity is already inactive). Uses this.clock (game time: freezes on pause).
  _drawBossGhost(g) {
    const gh = this._bossGhost; if (!gh) return;
    const a = this._bossArt && this._bossArt.anim(gh.name, 'death', 'down');
    const t = this.clock - gh.t0;
    if (!a || t > a.frames / a.fps + 0.8) { this._bossGhost = null; return; }
    const r = RM_ENEMIES.boss.r, vis = (typeof MMArt !== 'undefined' && MMArt.BOSS_VISIBLE_W) || 220;
    this._bossArt.draw(g, a, t, gh.x, gh.y + r * 1.5, 3 * r / vis, false);
  }
  _drawDrifterArt(g, d) {
    const name = this._driftMap && this._driftMap[d.kind];
    if (!name) return false;
    const a = this._enemyArt.anim(name, 'move', 'down') || this._enemyArt.anim(name, 'idle', 'down');
    if (!a) return false;
    return this._enemyArt.draw(g, a, this._reduced ? 0 : d.t, d.x, d.y + 12, 31 / this._enemyVis, false) >= 0;
  }
  // Picks the animation (dead > hurt > attack > walk > idle) and draws it feet-anchored at the player. Returns true when drawn.
  _drawHero(g, p) {
    const art = this._heroArt, cls = this._heroClass, now = performance.now() / 1000;
    const st = this._heroSt || (this._heroSt = { key: '', act: '', t0: now, dir: 'down', flip: false });
    const fromVec = (dx, dy) => { if (Math.abs(dy) > Math.abs(dx)) st.dir = dy > 0 ? 'down' : 'up'; else { st.dir = 'right'; st.flip = dx < 0; } };
    const atkAge = now - this._heroAtkAt;
    let action = 'idle';
    if (this.state === 'dead' || this.down) action = 'death';
    else if (now - this._heroHurtAt < 0.25) action = 'hit';
    else if (!this._reduced && now - this._heroFxAt < RM_HERO_FX_T && art.anim(cls, this._heroFxKind, st.dir)) action = this._heroFxKind; // cycle 29 A8: roll (dash) / cast (ability) strip while it plays; a hit or death still wins, a missing strip falls through
    else if (atkAge < 0.34) action = 'attack';
    else if (p.moving) action = 'walk';
    if (action === 'attack' || (action === 'hit' && atkAge < 0.34)) fromVec(Math.cos(p.aim), Math.sin(p.aim));
    else if (action === 'walk') fromVec(this._mx || 0, this._my || 0);
    else if (action === 'cast' || action === 'roll') { if (this._heroFxSeen !== this._heroFxAt && action === 'roll' && Math.hypot(this._mx || 0, this._my || 0) > 0.1) fromVec(this._mx, this._my); else if (this._heroFxSeen !== this._heroFxAt) fromVec(Math.cos(p.aim), Math.sin(p.aim)); } // cycle 29 A8: face the dash heading / the aim once, when the strip starts
    const key = action + '_' + st.dir;
    if (key !== st.key) { const keepPh = st.act === action && (action === 'idle' || action === 'walk'); st.key = key; st.act = action; if (!keepPh) st.t0 = now; } // cycle 29 A8: a looping idle / walk keeps its frame phase when only the facing changes (all dirs share frames / fps), so a diagonal / joystick edge no longer restarts the cycle at frame 0 every flip
    if (action === 'attack' && this._heroAtkSeen !== this._heroAtkAt) { this._heroAtkSeen = this._heroAtkAt; st.t0 = now; }
    if ((action === 'cast' || action === 'roll') && this._heroFxSeen !== this._heroFxAt) { this._heroFxSeen = this._heroFxAt; st.t0 = now; } // cycle 29 A8: every new dash / cast starts its strip at frame 0
    let a = art.anim(cls, action, st.dir);
    if (!a && action !== 'idle') a = art.anim(cls, 'idle', st.dir);
    if (!a) { this._heroDbg = null; return false; }
    let t = now - st.t0;
    if (action === 'idle' && this._reduced) t = 0; // reduced motion: a static first frame
    const f = art.draw(g, a, t, p.x, p.y + 14, this._heroScale || 0.3125, st.flip);
    this._heroDbg = { action: a.id ? a.id.split('_')[1] : action, dir: st.dir, flip: st.flip, frame: f, id: a.id };
    return f >= 0;
  }

  // ---------- input ----------

  // The one-line control hint, built from the shared MMInput mapping so it never drifts from the keys (old aliases listed after).
  _syncHelp() {
    if (typeof document === 'undefined' || typeof MMInput === 'undefined') return;
    const el = document.querySelector('#realm-help .key-hint'); if (!el) return;
    const base = MMInput.hint({ only: ['move', 'primary', 'secondary', 'menu'], names: { primary: 'fire', secondary: 'ability 2', menu: 'menu' } });
    el.textContent = base + ' · mouse aims · Q E R F abilities · B bag · K board';
    el.dataset.mmInput = '1';
  }

  // cycle 27 fixC (B3-07): the open Realm dialog (menu, hero picker / stats, bag, board, shop, the fall card) traps Tab; focus goes back to what had it when the dialog closes.
  _dialogEl() { const id = this._deathShown ? 'realm-death' : ({ menu: 'realm-pause', hero: 'realm-hero', bp: 'realm-backpack', board: 'realm-board', shop: 'realm-shop' })[this.panel]; return id ? document.getElementById(id) : null; }
  _trapTab(e) {
    const d = this._dialogEl(); if (!d || !d.getClientRects().length) return false;
    const f = Array.prototype.filter.call(d.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]'), (x) => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length && getComputedStyle(x).visibility !== 'hidden');
    if (!f.length) { e.preventDefault(); return true; }
    const a = document.activeElement; const i = f.indexOf(a);
    const out = !a || !d.contains(a) || i < 0; // cycle 29 A10: focus on the dialog itself (i < 0) counts as outside: Tab goes to the first control, Shift+Tab to the last
    if (out || (i === f.length - 1 && !e.shiftKey) || (i === 0 && e.shiftKey)) { e.preventDefault(); const t = e.shiftKey ? f[f.length - 1] : f[0]; try { t.focus({ preventScroll: true }); } catch (er) { t.focus(); } return true; }
    return false;
  }

  _bindInput() {
    this.onKeyDown = (e) => {
      if (!this.active) return;
      this._wake(); // ID-51: any key is play input (ends an idle rest at once)
      const k = e.key.toLowerCase();
      if (k === 'tab' && this._trapTab(e)) return; // cycle 27 fixC (B3-07): Tab / Shift+Tab never leave an open Realm dialog
      if (k === 'escape') {
        e.preventDefault();
        if (this._menuMode) { this._escMenu(); return; }
        if (this.paused || this.panel) this.setPaused(false); else this.leave();
        return;
      }
      // Universal controls (shared/mm-input.js, design/CONTROLS.md): P = Menu/Pause, R = Restart where safe, Shift = E, Enter = Space (fire).
      // Every old key keeps its meaning; these only add aliases.
      const act = typeof MMInput !== 'undefined' && !MMInput.isTyping(e.target) ? MMInput.actionOf(e) : null;
      if (act === 'restart' && !e.repeat && (this._deathShown || this.panel === 'menu')) { // R is Shield in play: restart only from the fall screen or the open menu
        e.preventDefault();
        if (this._deathShown) { const b = this._deathDom && this._deathDom.querySelector('button[data-d="again"]'); if (b) b.click(); } else if (this.canRestart()) this._menuConfirm(true);
        return;
      }
      if (k === 'p' && act === 'menu') {
        e.preventDefault(); if (e.repeat || this._deathShown) return;
        if (this._menuMode) { this._escMenu(); return; }
        if (this.paused || this.panel) this.setPaused(false); else this._panel('bp'); // like pad Start: P pauses, never leaves
        return;
      }
      if (k === 'shift' && act === 'secondary') { if (!e.repeat) this.cast(1); return; } // Shift = E (second ability)
      if (k === 'enter' && act === 'primary') { const onBtn = !!(e.target && e.target.closest && e.target.closest('button, a, summary')); if (!onBtn) this.keys[' '] = true; return; } // Enter fires like Space
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) {
        const ai = RM_ABILITIES.findIndex((a) => a.key === k);
        if (ai >= 0) { this.cast(ai); return; }
        if (k === 'b' || k === 'i') { this._panel(this.panel === 'bp' ? null : 'bp'); return; }
        if (k === 'k') { this._panel(this.panel === 'board' ? null : 'board'); return; }
        if (k === 'v') { this._panel(this.panel === 'shop' ? null : 'shop'); return; }
      }
      this.keys[k] = true;
    };
    this.onKeyUp = (e) => { const k = e.key.toLowerCase(); this.keys[k] = false; if (k === 'enter') this.keys[' '] = false; };
    this._syncHelp();
    this.onBlur = () => { this.keys = {}; this.mouse.down = false; this.moveVec.x = 0; this.moveVec.y = 0; this.aimVec.on = false; this.aimVec.x = 0; this.aimVec.y = 0; }; // G-18 (b01-08): a lost pointerup never leaves the sticks running
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this._onGesture = () => { this._unlockAudio(); };
    ['keydown', 'pointerdown', 'touchstart', 'touchend', 'click'].forEach((ev) => window.addEventListener(ev, this._onGesture, { capture: true, passive: true }));

    const toArena = (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * (this._dv ? this._dv.vw : this.W); // screen units (the dungeon view shows a slice)
      this.mouse.y = ((e.clientY - r.top) / r.height) * this.H;
      this.mouse.seen = true;
    };
    this.onPointerMove = (e) => { if (e.pointerType === 'mouse') { toArena(e); this._wake(); } }; // ID-51: aiming with the mouse is play input
    // AR aim toggle: a click latches firing on, the next click lets go (instead of holding the button down)
    this.onPointerDown = (e) => { this._wake(); if (e.pointerType === 'mouse') { toArena(e); this.mouse.down = this._aimToggle && this._ax2On() ? !this.mouse.down : true; } };
    this.onPointerUp = (e) => { if (e.pointerType === 'mouse' && !(this._aimToggle && this._ax2On())) this.mouse.down = false; };
    // cyc7 L: on the window, not the canvas: the HUD (#realm-abilities, the info line, the boss bar) lies over the canvas and swallowed
    // the move, so the aim froze while the cursor crossed it. toArena maps against the canvas rect wherever the cursor is.
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // R4 (b13-07 rotate storm): events are coalesced to one _resize per frame, and the canvas backing store (the costly part:
    // a re-allocation + full redraw) follows 150 ms after the LAST event; meanwhile the old backing is CSS-scaled. Frames within
    // 1 s of a resize do not feed the perf guard, so a storm cannot drop the render quality to 0.75.
    this.onResize = () => {
      if (!this.active) return;
      this._rzAt = performance.now();
      if (this._rzRaf) return;
      this._rzRaf = requestAnimationFrame(() => { this._rzRaf = 0; if (this.active) this._resize(false, true); });
    };
    window.addEventListener('resize', this.onResize);
    window.addEventListener('orientationchange', this.onResize);
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', this.onResize); window.visualViewport.addEventListener('scroll', this.onResize); }
  }

  // ID-51: play input ends an idle rest on the spot (the next frame's _updatePlayer would also see it; enemies read `resting` first)
  _wake() { this._idleT = 0; this.resting = false; }
  // Touch sticks are DOM elements (set up by main.js); they only feed these two vectors.
  setMoveStick(x, y) { this.moveVec.x = x; this.moveVec.y = y; this._wake(); } // ID-51: a touch on a stick is play input (even a tap)
  // AR "hold to aim" -> toggle: with the aim toggle on, letting go of a dragged aim stick keeps aiming and firing that way (latched); a short tap
  // (never dragged past 0.25) lets go. Without it (and on every page that never enabled access2) the stick is hold-to-fire as before.
  setAimStick(x, y, on) {
    this._wake(); // ID-51: play input
    if (this._aimToggle && this._ax2On()) {
      if (on) { const m = Math.sqrt(x * x + y * y); if (m > this._aimPressMax) this._aimPressMax = m; // (Math.hypot boxes its arguments)
        this.aimVec.x = x; this.aimVec.y = y; this.aimVec.on = true; return; }
      const drag = this._aimPressMax > 0.25; this._aimPressMax = 0;
      if (!drag) { this.aimVec.on = false; this.aimVec.x = 0; this.aimVec.y = 0; } // a tap: stop (the last dragged direction stays latched otherwise)
      return;
    }
    this.aimVec.x = x; this.aimVec.y = y; this.aimVec.on = !!on;
  }

  // ---------- AR: one-thumb mode (auto-fire), aim toggle, bullet shapes, HUD text scale ----------
  // Prefs are per device in their own small keys (like mm-aim-assist): never in the save, never in pixeltown-access-v1 (its schema is shared).
  enableAccess2() { this._ax2 = true; this._readAccess2(); return this.access2(); }
  _ax2On() { return this._ax2 && !(this.team && this.team.isPvp); }
  _readAccess2() {
    const rd = (k) => { try { return localStorage.getItem(k) === '1'; } catch (e) { return false; } };
    this._autoFire = rd('mm-auto-fire'); this._aimToggle = rd('mm-aim-toggle'); this._shapes = rd('mm-bullet-shapes');
    this._bakeCBBullets(); this._syncTxtFont();
  }
  _setAx2(key, field, on) {
    this[field] = !!on; try { localStorage.setItem(key, on ? '1' : '0'); } catch (e) { /* this visit only */ }
    if (field === '_aimToggle' && !on) { this.aimVec.on = false; this.mouse.down = false; this._aimPressMax = 0; } // never leave a latch behind
    this._bakeCBBullets(); return this.access2();
  }
  setAutoFire(on) { return this._setAx2('mm-auto-fire', '_autoFire', on); }
  setAimToggle(on) { return this._setAx2('mm-aim-toggle', '_aimToggle', on); }
  setBulletShapes(on) { return this._setAx2('mm-bullet-shapes', '_shapes', on); }
  // One-thumb mode = auto-fire + the aim toggle: the move stick alone plays the Realm.
  setOneThumb(on) { this.setAimToggle(on); return this.setAutoFire(on); }
  access2() { return { on: this._ax2On(), autoFire: this._autoFire, aimToggle: this._aimToggle, shapes: this._shapes, oneThumb: this._autoFire && this._aimToggle, textScale: this._txtScale, autoFireN: this.autoFireN }; }
  // The floating combat text follows the shared HUD size (pixeltown-access-v1 hudScale); the font string is built once per change, never per frame.
  _syncTxtFont() {
    const hs = this._ax2On() && this.acc && Number.isFinite(this.acc.hudScale) ? this.acc.hudScale : 1;
    if (hs === this._txtScale && this._txtFont) return;
    this._txtScale = hs; this._txtFont = 'bold ' + Math.round(14 * hs) + 'px system-ui, sans-serif';
  }
  // Auto-fire target: the nearest live enemy within RM_AF_RANGE (no arrays, no objects: one pass over the pool). null = hold fire.
  _autoFireTarget() {
    const p = this.player; let best = null; let bd = RM_AF_RANGE * RM_AF_RANGE;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i]; if (!e.active) continue;
      const dx = e.x - p.x; const dy = e.y - p.y; const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // B7: an enemy's hit radius: its own e.rad (a big creature) or its type's.
  _er(e) { return e.rad > 0 ? e.rad : RM_ENEMIES[e.type].r; }
  // cyc25 ?hitdbg=1: the real hit areas over the sprites. Yellow = where your bolts hit an enemy (_hitR), cyan = where enemy bolts hurt
  // the hero (_hurtR, centre distance) with the hero's 11 px body in white, green = drifter (15), orange dots = enemy bolt centres.
  // Draw-only: reads positions and radii, changes nothing; never called unless the flag is on.
  _drawHitDbg(g, vx0, vy0, vx1, vy1) {
    g.save(); g.lineWidth = 1.5; g.globalAlpha = 0.9;
    const ring = (x, y, r, c) => { g.strokeStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); this.hitDbgN++; };
    for (let i = 0; i < this.enemies.length; i++) { const e = this.enemies[i]; if (e.active && e.x > vx0 && e.x < vx1 && e.y > vy0 && e.y < vy1) ring(e.x, e.y, this._hitR(e), '#ffe24a'); }
    for (let i = 0; i < this.drifters.length; i++) { const d = this.drifters[i]; if (d.active) ring(d.x, d.y, 15, '#6aff8a'); }
    const p = this.player; ring(p.x, p.y, this._hurtR > 0 ? this._hurtR : RM_PLAYER.r + 4, '#4ae8ff'); ring(p.x, p.y, RM_PLAYER.r, '#ffffff');
    g.fillStyle = '#ff8a3a';
    for (let i = 0; i < this.eBullets.length; i++) { const b = this.eBullets[i]; if (b.active && b.x > vx0 && b.x < vx1 && b.y > vy0 && b.y < vy1) g.fillRect(b.x - 1, b.y - 1, 2, 2); }
    g.restore();
  }
  // Radius a player bolt hits at: the art is drawn 2.8 x _er wide (half 1.4 x), so the old _er + 5 left the outer body of big enemies un-hittable.
  _hitR(e) { // cycle 27 fix B: a creature / boss whose strip is wider than the generic 130 / 220 px body has its own bolt hit radius (RM_HIT_R, measured from the drawn pixels)
    if (e.type === 'boss') { const nm = this._bossName(e); const hb = nm ? RM_HIT_R[nm] : 0; if (hb) return hb; }
    else if (e.art && !(e.rad > 0)) { const hc = RM_HIT_R[e.art]; if (hc) return hc; }
    return Math.ceil(this._er(e) * 1.3) + 2;
  } // whole number: the hash insert would box every fractional radius (cyc7-lead-hash-alloc)
  // B7 public helper: damage one live enemy from outside the arena (a companion, a world effect). Clamped to 1e6; returns the damage passed on.
  damageEnemy(e, dmg, src) {
    if (!e || !e.active || this.enemies.indexOf(e) < 0) return 0;
    const d = Math.min(1e6, Number(dmg)); if (!(d > 0)) return 0;
    this.lastDmgSrc = typeof src === 'string' ? src.slice(0, 16) : null;
    this._hitEnemy(e, d); return d;
  }
  // B7 public helper: show a TG3 telegraph on `e`: shape 'ring' | 'line' | 'cone', `sec` = seconds until the attack lands (the first call
  // of a wind-up sets its length). Falsy shape or sec <= 0 clears it. Reuses the TG3 sprites, palette and reduced-motion look; solo world only.
  tgFor(e, shape, sec) {
    if (!e) return false;
    const code = RM_TG_CODE[shape] || 0; const s = Number(sec);
    if (!code || !(s > 0) || !this._tgOn()) { e._tg = 0; return false; }
    if (e._tg !== code || !(e._tgW >= s)) { // a new wind-up
      this.tgStarted++;
      if (this.clock - this._tgSndAt > 0.6 || this._tgSndAt > this.clock) { this._tgSndAt = this.clock; this._snd('warn'); }
      e._tgW = s;
    }
    const p = this._nearest(e.x, e.y);
    e._tg = code; e._tgP = Math.max(0, Math.min(1, 1 - s / e._tgW)); e._tgA = Math.atan2(p.y - e.y, p.x - e.x);
    return true;
  }

  // ---------- scrolling world + camera (additive; null world = the screen is the world, exactly as before) ----------
  // setWorld({w, h, tile, camera, solidAt(x,y), shotSolidAt(x,y), drawUnder(g,cam), drawOver(g,cam), tick(dt), onStart(), wake, pools:{enemies,eBullets}}):
  // the world is w x h logical px, larger than the screen; the camera follows the player (smoothed, clamped to the world, integer-snapped,
  // snapped instantly under reduced motion). Every world<->screen conversion goes through this.camera {x, y, vw, vh} (read it, never write it):
  // drawing translates once per frame, mouse aim maps screen -> world, the player / enemies / bags clamp to the world instead of the screen.
  // solidAt(x, y) (px) blocks the player and enemies; shotSolidAt (default solidAt) absorbs bullets. setWorld(null) turns it all off.
  // B7 optional hooks (BIOME-ARCH-PLAN 2.4; every one null = unchanged; only a world page passes them, never the Town, duels or co-op):
  //   enemyStep(e, dt, p) -> true: this creature (e.cre) moved itself this frame (the built-in AI and fire are skipped; clamp + slide still apply)
  //   onLethal(e, dmg) -> true: a lethal hit knocks out instead of killing (e keeps 1 hp: no kill, shards, XP, kb or bag)
  //   drawEnemy(g, e) -> true: the hook drew this enemy (the built-in sprite, flash, hp bar and pips are skipped)
  //   drawMid(g, cam): drawn after the enemies / bolts, under the hero (a mount); heroLift() -> px the hero is drawn raised; dashMul() -> dash scale
  //   restOk(p) -> true: an idle hero (RM_IDLE_REST_S with no play input) may rest here (ID-51: enemies stand down); null = never rests
  setWorld(opts) {
    if (!opts || typeof opts !== 'object') { this.world = null; this._solidAt = null; this._shotSolidAt = null; this._camF.x = 0; this._camF.y = 0; this.camera.x = 0; this.camera.y = 0; if (this.stats) this._calcStats(); return null; }
    const n = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.min(1 << 20, Math.floor(Number(v))) : d);
    const fn = (f) => (typeof f === 'function' ? f : null);
    this.world = Object.freeze({ w: n(opts.w, this.W), h: n(opts.h, this.H), tile: n(opts.tile, 32), camera: opts.camera !== false, wake: n(opts.wake, 0),
      drawUnder: fn(opts.drawUnder), drawOver: fn(opts.drawOver), tick: fn(opts.tick), moveScaleAt: fn(opts.moveScaleAt), onStart: fn(opts.onStart),
      enemyStep: fn(opts.enemyStep), restOk: fn(opts.restOk), onLethal: fn(opts.onLethal), drawEnemy: fn(opts.drawEnemy), drawMid: fn(opts.drawMid), heroLift: fn(opts.heroLift), dashMul: fn(opts.dashMul) }); // B7 arena hooks (null = today's behaviour)
    this._solidAt = fn(opts.solidAt); this._shotSolidAt = fn(opts.shotSolidAt) || this._solidAt;
    const pl = opts.pools && typeof opts.pools === 'object' ? opts.pools : {};
    const grow = (pool, want, max, f) => { const k = Math.min(max, n(want, 0)); while (pool.length < k) pool.push(f()); };
    grow(this.enemies, pl.enemies, 96, RM_NEW_ENEMY); // cyc8 L: the same factory as _makePools (a second literal here gave the extra enemies a different hidden shape)
    grow(this.eBullets, pl.eBullets, 900, RM_NEW_EBOLT);
    const p = this.player; const R = RM_PLAYER.r;
    p.x = Math.max(R, Math.min(this.world.w - R, p.x)); p.y = Math.max(R, Math.min(this.world.h - R, p.y));
    this._camStep(-1); this._calcStats(); // the world hero scale depends on it
    return this.world;
  }

  // 'world' turns the wave director off (no waves, no wave banners: a continuous world); anything else = the classic waves.
  setMode(m) { this.mode = m === 'world' ? 'world' : 'waves'; if (this.stats) this._calcStats(); return this.mode; }

  _bw() { return this.world ? this.world.w : this.W; }
  _bh() { return this.world ? this.world.h : this.H; }
  _coll() { return !!(this.walls || this._solidAt); }

  // Follow the player. dt < 0 (or reduced motion) snaps. No allocation: writes this.camera in place.
  _camStep(dt) {
    const c = this.camera; const wd = this.world; const p = this.player; const f = this._camF;
    c.vw = this.W; c.vh = this.H;
    const dv = this._dv;
    if (dv && !wd) { // dungeon view: pan sideways only, smoothed like the world camera, clamped to the room
      c.vw = dv.vw; c.y = 0; f.y = 0;
      const tx = p.x - dv.vw / 2;
      if (dt < 0 || this._reduced) f.x = tx; else f.x += (tx - f.x) * (1 - Math.exp(-Math.min(dt, 0.1) * 12));
      const mx = Math.min(80, dv.vw * 0.2);
      if (p.x - f.x < mx) f.x = p.x - mx; else if (p.x - f.x > dv.vw - mx) f.x = p.x - dv.vw + mx;
      f.x = Math.max(0, Math.min(this.W - dv.vw, f.x)); c.x = Math.round(f.x);
      return;
    }
    if (!wd || !wd.camera) { f.x = 0; f.y = 0; c.x = 0; c.y = 0; return; }
    const tx = p.x - this.W / 2; const ty = p.y - this.H / 2;
    if (dt < 0 || this._reduced) { f.x = tx; f.y = ty; } else { const k = 1 - Math.exp(-Math.min(dt, 0.1) * 12); f.x += (tx - f.x) * k; f.y += (ty - f.y) * k; }
    const mx = Math.min(80, this.W * 0.2); const my = Math.min(80, this.H * 0.2); // the player never leaves the view while the camera catches up
    if (p.x - f.x < mx) f.x = p.x - mx; else if (p.x - f.x > this.W - mx) f.x = p.x - this.W + mx;
    if (p.y - f.y < my) f.y = p.y - my; else if (p.y - f.y > this.H - my) f.y = p.y - this.H + my;
    f.x = wd.w <= this.W ? (wd.w - this.W) / 2 : Math.max(0, Math.min(wd.w - this.W, f.x));
    f.y = wd.h <= this.H ? (wd.h - this.H) / 2 : Math.max(0, Math.min(wd.h - this.H, f.y));
    c.x = Math.round(f.x); c.y = Math.round(f.y);
  }

  // Screen (logical arena units, as in this.mouse) <-> world px. Identity when there is no world.
  screenToWorld(sx, sy) { return { x: sx + this.camera.x, y: sy + this.camera.y }; }
  worldToScreen(wx, wy) { return { x: wx - this.camera.x, y: wy - this.camera.y }; }

  // Sizing rule (documented): the arena fills the VISIBLE viewport (visualViewport when available, so the mobile URL bar and
  // rotation are followed). The world's short side is always RM_SHORT logical units and the long side follows the screen up to
  // 1400, so the world aspect matches the viewport and nothing is stretched. Only beyond aspect 0.386..2.59 (or a fixed dungeon
  // room) is the canvas letterboxed: fitted inside the viewport and centred. The backing store is min(dpr, 2) capped at 1.5
  // per logical unit and never more than the CSS size needs, times the perf-guard quality (1 or 0.75).
  _resize(force, storm) {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null;
    const ov = this.container.parentElement;
    let w; let h;
    if (vv && vv.width > 0 && vv.height > 0 && ov && ov.id === 'realm-overlay') {
      if (vv.scale > 1.01) return; // pinch-zoomed: keep the layout stable
      w = vv.width; h = vv.height;
      const key = `${w}|${h}|${vv.offsetLeft}|${vv.offsetTop}`;
      if (key !== this._vpKey) { // pin the overlay to the visible viewport (URL bar / keyboard / rotation)
        this._vpKey = key; const os = ov.style;
        os.inset = 'auto'; os.left = `${vv.offsetLeft}px`; os.top = `${vv.offsetTop}px`; os.width = `${w}px`; os.height = `${h}px`;
      }
    } else { w = this.container.clientWidth || window.innerWidth; h = this.container.clientHeight || window.innerHeight; }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rkey = `${w}|${h}|${dpr}|${this._pf.q}|${this.fixedWorld ? 1 : 0}`;
    if (!force && rkey === this._rzKey) return;
    this._rzKey = rkey;
    const oldW = this.W; const oldH = this.H;
    if (this.fixedWorld) { this.W = this.fixedWorld.w; this.H = this.fixedWorld.h; } else { // short side is always RM_SHORT logical units; the long side follows the screen
      const aspect = w / h;
      if (aspect >= 1) { this.H = RM_SHORT; this.W = Math.round(Math.min(1400, Math.max(RM_SHORT, RM_SHORT * aspect))); } else { this.W = RM_SHORT; this.H = Math.round(Math.min(1400, Math.max(RM_SHORT, RM_SHORT / aspect))); }
    }
    let k = Math.min(w / this.W, h / this.H);
    let cw = Math.floor(this.W * k); let ch = Math.floor(this.H * k);
    // PLAYTEST-REVIEW-3 #4 (dungeon view): a fixed dungeon room on a tall portrait screen was a letterboxed strip (~35% of the height). There the
    // whole room height is shown at RM_DV_FILL of the screen height and the view pans sideways with the hero (this.camera.x; rooms, bounds and
    // seeds unchanged, this.W / this.H stay the room). ?dview=0 restores the full-room strip.
    this._dv = null;
    if (this.fixedWorld && !this.world && !this._dvOff && ch < h * RM_DV_MIN) {
      const k2 = Math.min(h * RM_DV_FILL / this.H, k * RM_DV_ZOOM_MAX); const vw = Math.min(this.W, Math.floor(w / k2));
      if (vw < this.W) { k = k2; cw = Math.floor(vw * k); ch = Math.floor(this.H * k); this._dv = { vw, k }; }
    }
    this._cssK = k;
    const ckey = `${cw}|${ch}|${w}|${h}`;
    if (ckey !== this._cvKey) { // letterboxed only when the world aspect cannot match the screen
      this._cvKey = ckey; const cs = this.canvas.style;
      cs.position = 'absolute'; cs.width = `${cw}px`; cs.height = `${ch}px`; cs.left = `${Math.floor((w - cw) / 2)}px`; cs.top = `${Math.floor((h - ch) / 2)}px`; this.canvas.classList.toggle('rm-dv', !!this._dv); // page CSS may seat the dungeon view (mad-maze.css: above the phone sticks)
    }
    if (storm) {
      clearTimeout(this._bkT);
      this._bkT = setTimeout(() => { this._bkT = 0; if (this.active) { this._applyBacking(); this._stAnchorT = -1e9; } }, 150);
    } else { clearTimeout(this._bkT); this._bkT = 0; this._applyBacking(); }
    this._stAnchorT = -1e9; // the HUD rects moved
    const p = this.player; const bw = this._bw(); const bh = this._bh();
    p.x = Math.max(RM_PLAYER.r, Math.min(bw - RM_PLAYER.r, p.x || bw / 2));
    p.y = Math.max(RM_PLAYER.r, Math.min(bh - RM_PLAYER.r, p.y || bh / 2));
    if ((oldW !== this.W || oldH !== this.H) && !this.fixedWorld && !this.world) this._fitPools();
    this._camStep(-1);
  }

  // Backing-store size: min(dpr, 2), at most 1.5 px per logical unit, no finer than the CSS size needs, times the perf-guard quality.
  _applyBacking() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const s = Math.min(dpr, 1.5, this._cssK * dpr) * this._pf.q;
    const vw = this._dv ? this._dv.vw : this.W; // dungeon view: the backing store holds only the visible slice of the room
    const cw = Math.max(1, Math.round(vw * s)); const ch = Math.max(1, Math.round(this.H * s));
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    this.scale = this.canvas.width / vw; this._vignette = null; this._hitVig = null;
  }

  // After a rotation the world changes shape: pull anything that is now outside back in.
  _fitPools() {
    const W = this.W; const H = this.H;
    [this.enemies, this.bags, this.hazards, this.drifters].forEach((pool) => { if (pool) pool.forEach((o) => { if (o.active) { o.x = Math.max(20, Math.min(W - 20, o.x)); o.y = Math.max(20, Math.min(H - 20, o.y)); } }); });
  }

  // ---------- performance guard (phones) ----------
  // Feed one raw frame time in ms. A rolling average above 33 ms for 2 s drops the render resolution to 0.75; below 22 ms for 6 s restores it.
  _perfFeed(ms) {
    if (!(ms > 0) || ms > 250) return; // tab switches / debugger pauses are not slow frames
    const pf = this._pf; pf.ema += (ms - pf.ema) * 0.1;
    if (!pf.on) return;
    const sec = ms / 1000;
    if (pf.q === 1) {
      if (pf.ema > 33) { pf.slow += sec; if (pf.slow >= 2) this._perfSet(0.75); } else pf.slow = 0;
    } else if (pf.ema < 22) { pf.fast += sec; if (pf.fast >= 6) this._perfSet(1); } else pf.fast = 0;
  }

  _perfSet(q) { const pf = this._pf; pf.q = q; pf.slow = 0; pf.fast = 0; this._resize(true); }

  // Debug hook for tests: perfState() reads, perfFeed(ms) injects a frame, setPerfPhone(on) forces phone detection.
  perfState() { const pf = this._pf; return { quality: pf.q, ema: pf.ema, phone: pf.on, scale: this.scale, w: this.canvas.width, h: this.canvas.height }; }
  perfFeed(ms) { this._perfFeed(ms); }
  setPerfPhone(on) { this._pf.on = !!on; this._pf.slow = 0; this._pf.fast = 0; if (!on && this._pf.q !== 1) this._perfSet(1); }

  // ---------- lifecycle ----------

  start() {
    this.active = true;
    this.resyncSave(); // pick up progress another tab saved while this arena sat idle
    if (rmStorageBlocked()) { this.saveOk = false; this._syncSaveWarn(true); } // cycle 26 (beta M2): blocked storage is told from the first second
    this._resize(true);
    this._beginRun();
    this._lastT = performance.now();
    this._raf = requestAnimationFrame(this._loop);
  }

  // Everything a fresh run needs (shared by start() and restart()); never touches the loop or the save.
  _beginRun() {
    [this.pBullets, this.eBullets, this.enemies, this._edGhosts || [], this.particles, this.texts, this.bags, this.drifters, this.hazards, this._sparks || [], this._fxPool || []].forEach((pool) => pool.forEach((o) => { o.active = false; }));
    this.bags.forEach((b) => { b.gear = null; }); // review F9
    this._wireRefresh(); this._padPrev.fill(false); this._wq.length = 0;
    this.keys = {}; this.mouse.down = false; this.moveVec.x = 0; this.moveVec.y = 0; this.aimVec.on = false; this.aimVec.x = 0; this.aimVec.y = 0; // no stuck input from the last run
    this._idleT = 0; this.resting = false; // ID-51: a new run starts awake
    const p = this.player;
    p.status = null; p._stm = null; p._stNext = Infinity; p._stAcc = 0; this._stList = null; // statuses never carry over into a new run
    this._calcStats();
    this.abilityCd = [0, 0, 0, 0]; this.shield.hits = 0; this.shield.t = 0; this.overdriveT = 0; this.paused = false; this._sigReset();
    this.focus = null; this._focusSync(); // FO2: every run starts with full focus (null when focus is off)
    p.x = this.W / 2; p.y = this.H / 2; p.hp = this.stats.maxHp; p.dashT = 0; p.iframes = 1; p.fireCd = 0; p.aim = -Math.PI / 2;
    this.run = { wave: 0, kills: 0, shards: 0, assisted: false }; this._waveSc = null;
    if (this._assistOn() && MMAssist.isAssisted(this._assistPref())) this.run.assisted = true; // ID-06: tagged from the start
    this._felledBy = ''; this._hitSrc = null; this.biome = 0; this.clock = 0; this._speedMul = 1; this.down = false; this.reviveT = 0; this._syncBoss();
    this.shake = 0; this.flash = 0;
    this.displayShards = this.save.shards;
    this.state = 'banner';
    this.bannerT = 1.4;
    this.bannerText = this.team && this.team.isPvp ? (this.team.mode === '2v2' ? '2v2 — first to 2 rounds!' : 'Duel — first to 2 rounds!') : this._worldCopy() ? 'The Realm' : 'Realm — survive the waves!';
    if (this.team && this.team.isPvp) { this.state = 'play'; this.run.wave = 1; this.team.duelReset(); }
    this.nextWaveIn = 1.4;
    this._syncHud(true);
    this._showBanner(this.bannerText);
    if (this.dungeon && !this.team) { this.state = 'play'; this.dungeon.onStart(); }
    if (this.mode === 'world' && !this.team && !this.dungeon) { // a continuous world: no wave banner, the world controller places the player
      this.state = 'play'; this._hideBanner(); clearTimeout(this._bannerTimer);
      if (this.world && this.world.onStart) this.world.onStart();
      this._camStep(-1);
    }
    this._deathShown = false; this._hideDeath();
  }

  stop() {
    this.flushSave(); // review F16: a pending kill save is written before the run ends (exit, leave, team end)
    this.active = false; this._focusHud(true);
    this._syncSaveWarn(true); // ID-65: the chip goes with the run
    if (this.team) { this.team.close(); this.team = null; this.role = 'solo'; }
    const pe = document.getElementById('realm-partner'); if (pe) pe.classList.add('hidden');
    this.keys = {};
    this.mouse.down = false;
    this.aimVec.on = false; this.moveVec.x = 0; this.moveVec.y = 0;
    if (this._raf) cancelAnimationFrame(this._raf);
    clearTimeout(this._bannerTimer);
    this._panel(null, true); // never leave a panel covering a stopped run (the page is leaving: the Back entry is not popped)
    this._hideBanner();
  }

  destroy() {
    this.stop();
    if (typeof window !== 'undefined' && window.removeEventListener) { window.removeEventListener('pagehide', this._onHide); window.removeEventListener('storage', this._onStorage); }
    if (typeof document !== 'undefined' && document.removeEventListener) document.removeEventListener('visibilitychange', this._onVis);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    ['keydown', 'pointerdown', 'touchstart', 'touchend', 'click'].forEach((ev) => window.removeEventListener(ev, this._onGesture, { capture: true }));
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('resize', this.onResize);
    if (this._rzRaf) { cancelAnimationFrame(this._rzRaf); this._rzRaf = 0; } clearTimeout(this._bkT); this._bkT = 0;
    window.removeEventListener('orientationchange', this.onResize);
    if (window.visualViewport) { window.visualViewport.removeEventListener('resize', this.onResize); window.visualViewport.removeEventListener('scroll', this.onResize); }
    if (this.canvas.parentNode) this.canvas.parentNode.removeChild(this.canvas);
  }

  // Leave on your own terms: no penalty, shards stay banked.
  leave() {
    if (!this.active) return;
    this._finishRun();
    this.stop();
    this.onExit('leave');
  }

  _finishRun() {
    this.onSave(this.save);
  }

  _loop = (now) => {
    if (!this.active) return;
    const raw = now - this._lastT; const dt = Math.min(raw / 1000, 0.05);
    this._lastT = now;
    if (!(this._rzAt && now - this._rzAt < 1000)) this._perfFeed(raw); // R4: frames within 1 s of a resize / rotation are not render cost
    this._update(dt);
    if (this.world || this._dv) this._camStep(dt);
    // ID-14: the frame of a big hit is drawn, then the canvas keeps it for RM_HIT_PAUSE_MS (no redraw); the sim above ran as always
    if (this._hitPauseAt >= 0 && now > this._hitPauseAt && now < this._hitPauseAt + RM_HIT_PAUSE_MS) this.hitPausedFrames++;
    else this._draw();
    if (this.active) this._raf = requestAnimationFrame(this._loop); // a death exit inside _update must not leave a second loop
  };

  // ---------- spawning ----------

  enemiesAlive() { return this.countActive('enemies'); }

  spawnEnemy(type, x, y) {
    const e = this._take(this.enemies);
    if (!e) return null;
    const def = RM_ENEMIES[type];
    const scale = (1 + 0.15 * Math.max(0, this.run.wave - 1)) * (this.team && this.role === 'host' ? RT_HP_SCALE : 1); // tougher with a partner
    e.active = true; e.type = type; e.x = x; e.y = y; e.provT = 0; // G-08: a pooled enemy starts unprovoked
    e.maxHp = Math.ceil(def.hp * scale); e.hp = e.maxHp;
    e.slowT = 0; e.slowF = 1; e.boneT = 0; e.status = null; e._stm = null; e._stNext = Infinity; e._stAcc = 0; e.fireMul = 1; e._pipAt = -9; e._pipN = 0; e._pipMore = 0; e._tg = 0; e._tgW = 0; e._tgP = 0; e._tgA = 0;
    e.dg = null; e._at = undefined; e.t = 0; e.flash = 0; e.angle = this.rng() * Math.PI * 2; e.dir = this.rng() < 0.5 ? 1 : -1;
    e.cd = 0.8 + this.rng() * 0.8; // first shot is never instant
    if (this.world) { e.ax = x + (this.rng() - 0.5) * 220; e.ay = y + (this.rng() - 0.5) * 220; } else { e.ax = 80 + this.rng() * (this.W - 160); e.ay = 80 + this.rng() * (this.H - 160); } // drift target for Whirlers (near home in a world)
    e.spdMul = 1; e.dmgMul = 1; e.xpMul = 1; e.shardMul = 1; e.art = null; e.bossArt = null; e.zid = -1; e.evid = null; e.campId = null; e.bossName = null; e.bossTier = 0; e.diff = null; e.zone = undefined; // world-mode extras (zone: ID-01, a reused pool entry never keeps an old zone) (multipliers 1 = unchanged)
    e.rad = 0; e._bk = null; e.cre = null; e.tame = null; // B7: per-creature hit radius (0 = the type's), creature tag (enemyStep runs only for these), taming state
    if (this.world && type === 'boss') { e.ax = x; e.ay = y; }
    if (type === 'boss') this._snd('boss_awaken'); // NEXT-SLICES SF1 cue: any boss spawn (classic wave, world altar / event, dungeon)
    e._hsc = 1; e._hp0 = e.maxHp; this.threatHp(e); // cycle 25 L: a pooled enemy never keeps an old scale
    return e;
  }
  // cycle 25 L: the enemy HP multiplier for the current room. The host (or a solo player) decides: the strongest threat ratio among itself and its guests
  // (their optional `ps` input). A guest never scales: it mirrors the host's HP from the snapshot. 1 = today's numbers (no forge levels, ?scale=0, duels).
  enemyHpScale() {
    if (!RM_SCALE_ON) return 1;
    const t = this.team; if (t && (t.isPvp || this.role !== 'host')) return 1;
    let r = this._threatR = this._threatNow(); // cycle 26 fix3: live (the fire path may change after the stats)
    if (t && Array.isArray(t.guests)) t.guests.forEach((g) => { if (g && !g.gone && Number.isFinite(g.ps) && g.ps > r) r = Math.min(MMGearStack.THREAT_RMAX, g.ps); });
    return MMGearStack.hpScale(r);
  }
  // threatHp(e) -> e with maxHp / hp set from its CURRENT unscaled maxHp x enemyHpScale(). Call it once after the final unscaled HP is set (spawnEnemy does,
  // and each site that overwrites maxHp after spawnEnemy calls it again). e._hp0 = the unscaled max HP, e._hsc = the factor (tests, the boss bar).
  threatHp(e) {
    if (!e) return e;
    const f = this.enemyHpScale(); e._hp0 = e.maxHp; e._hsc = f;
    if (f > 1 && e.maxHp > 0) { e.maxHp = Math.max(1, Math.ceil(Math.min(RM_SAFE_MAX, e.maxHp * f))); e.hp = e.maxHp; }
    return e;
  }

  // Classic-arena difficulty curve (MMDifficulty.waveScale), applied to the wave's spawns at spawn time on top of the old wave scaling.
  // null (= exactly the old numbers) without the module, with ?difficulty=off, and outside the classic waves (world, dungeon, duel).
  _waveScaleFor(wave) {
    if (typeof MMDifficulty === 'undefined' || this.world || this.dungeon || this.mode === 'world' || (this.team && this.team.isPvp)) return null;
    let off = false; try { off = MMDifficulty.isOff(typeof location !== 'undefined' ? location.search : ''); } catch (e) { off = false; }
    if (off) return null;
    let mode = 'classic'; try { if (typeof MMProfile !== 'undefined' && MMProfile.clean && MMProfile.KEY) mode = MMProfile.clean(localStorage.getItem(MMProfile.KEY)).mode; } catch (e) { mode = 'classic'; }
    return MMDifficulty.waveScale(wave, { mode });
  }
  _scaleWaveEnemy(e, sc) {
    if (!e || !sc) return e;
    e.maxHp = Math.max(1, Math.ceil(e.maxHp * sc.hp)); e.hp = e.maxHp;
    e.dmgMul = sc.dmg; e.spdMul = sc.spd; e.fireMul = sc.fire; e.diff = sc;
    return e;
  }

  _startWave() {
    this.run.wave += 1;
    const wave = this.run.wave;
    const sc = this._waveSc = this._waveScaleFor(wave);
    const bi = rmBiomeIndex(wave); const biome = RM_BIOMES[bi]; const changed = bi !== this.biome || wave === 1;
    this.biome = bi;
    this.drifters.forEach((d) => { d.active = false; });
    this._layHazards(biome);
    this._spawnDrifters(biome);
    if (wave % RM_BOSS_EVERY === 0) {
      this._scaleWaveEnemy(this._spawnBoss(), sc);
    } else {
      const n0 = Math.min(2 + wave, 10); const n = sc ? Math.max(1, Math.min(14, Math.round(n0 * sc.count))) : n0;
      const order = biome.mix;
      for (let i = 0; i < n; i++) {
        const type = wave === 1 ? ['aimed', 'aimed', 'ring'][i % 3] : order[(i + Math.floor(this.rng() * order.length)) % order.length];
        let x; let y; let tries = 0; // spawn on the arena rim, away from the player
        do {
          const a = this.rng() * Math.PI * 2;
          x = this.W / 2 + Math.cos(a) * (this.W / 2 - 40);
          y = this.H / 2 + Math.sin(a) * (this.H / 2 - 40);
        } while (Math.hypot(x - this.player.x, y - this.player.y) < 220 && ++tries < 12);
        this._scaleWaveEnemy(this.spawnEnemy(type, x, y), sc);
      }
    }
    this._syncBoss();
    this.state = 'play';
    this._showBanner(wave % RM_BOSS_EVERY === 0 ? `Wave ${wave} — ${RM_ENEMIES.boss.name}!` : changed ? `Wave ${wave} — ${biome.name}` : `Wave ${wave}`, 1.4, true);
    this._syncHud();
  }

  // Lava (Ember) burns, ice (Frost) slows; Hollow has no hazard. Placed away from the player, not overlapping.
  _layHazards(biome) {
    this.hazards.forEach((h) => { h.active = false; });
    if (!biome.hazard) return;
    const placed = [];
    for (let i = 0; i < 3; i++) {
      for (let tries = 0; tries < 20; tries++) {
        const x = 90 + this.rng() * (this.W - 180); const y = 90 + this.rng() * (this.H - 180);
        if (Math.hypot(x - this.player.x, y - this.player.y) < 130) continue;
        if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < RM_HAZARD_R * 2.2)) continue;
        const h = this._take(this.hazards); if (!h) break;
        h.active = true; h.x = x; h.y = y; h.kind = biome.hazard; h.tick = 0; placed.push(h); break;
      }
    }
  }

  // Harmless wandering critters: shoot them for a few shards and a bit of XP. They don't count toward clearing the wave.
  _spawnDrifters(biome) {
    const n = 3 + Math.floor(this.rng() * 3);
    for (let i = 0; i < n; i++) {
      const d = this._take(this.drifters); if (!d) return;
      d.active = true; d.kind = biome.drifter; d.x = 60 + this.rng() * (this.W - 120); d.y = 60 + this.rng() * (this.H - 120);
      d.t = this.rng() * 6; d.turn = 0;
    }
  }

  _spawnBoss() {
    const tier = this.run.wave / RM_BOSS_EVERY;
    const e = this.spawnEnemy('boss', this.W / 2, 132);
    if (!e) return null;
    e.maxHp = Math.ceil((RM_BOSS_HP + RM_BOSS_HP_TIER * (tier - 1)) * (this.team && this.role === 'host' ? RT_HP_SCALE : 1)); e.hp = e.maxHp; this.threatHp(e); e.phase = 1; e.invuln = 1.2; e.cd = 1.2; e.cd2 = 2.4; e.angle = 0;
    this.bossT0 = this.clock;
    this._syncBoss();
    return e;
  }

  _boss() { for (let i = 0; i < this.enemies.length; i++) if (this.enemies[i].active && this.enemies[i].type === 'boss') return this.enemies[i]; return null; }

  _syncBoss() {
    const el = document.getElementById('realm-boss');
    if (!el) return;
    const b = this.state === 'dead' ? null : this._boss(); // b01-07: no boss bar over the 'You fell' card
    el.classList.toggle('hidden', !b);
    if (!b) return;
    const f = document.getElementById('realm-boss-fill'); if (f) f.style.width = `${Math.max(0, b.hp) / b.maxHp * 100}%`;
    const n = document.getElementById('realm-boss-name'); if (n) n.textContent = `${b.bossName || RM_ENEMIES.boss.name} · phase ${b.phase}`;
    el.dataset.phase = String(b.phase);
  }

  fireEnemyBullet(x, y, angle, speed, kind, owner) {
    const fb = this._fireBudget();
    if (fb && this._ebLive >= fb.cap) { this._ebCapped++; return null; } // world fire budget: the zone's live enemy-bullet cap is full
    const b = this._take(this.eBullets);
    if (!b) return null;
    if (this.team && this.role === 'host') this.team.ev('fe', [Math.round(x), Math.round(y), Math.round(angle * 1000) / 1000, speed, kind || 0]);
    b.active = true; b.x = x; b.y = y; b.vx = Math.cos(angle) * speed; b.vy = Math.sin(angle) * speed; b.life = 6; b.kind = kind || 0; b.rl = 0; b.dm = this._curDm; const ow = owner || this._curE; b.ok = ow ? ow.type : null; b.oa = ow ? ow.art : null; b.on = ow ? ow.bossName : null; b.ea = this._boltArt ? this._ebSelect(b.kind) : null;
    if (fb) { this._ebLive++; const t = fb.travel * Math.max(this.W, this.H) / (speed > 1 ? speed : 1); if (t < b.life) b.life = t; } // a bolt flies at most `travel` x the view's long side
    return b; // cyc5 (ID-36): additive, the Trial layers shorten their own bolts' life; every older caller ignores it
  }

  // World mode only (solo overworld, never the classic arena, dungeons or co-op): the fire budget realm-world.js sets per zone, else null.
  _fireBudget() {
    const fb = this.fireBudget;
    return fb && this.world && this.mode === 'world' && !this.dungeon && !this.team && fb.cap > 0 ? fb : null;
  }

  // Class fire tags (heroProfile.shots/spread/pierce/shotDmg/critChance/boltSpeed). Default / duel / no profile = the plain single bolt.
  _firePlayerVolley(aim) {
    if (this._wpnOn()) { this._fireWeapon(aim); return; }
    const hp = this.heroProfile;
    if (!hp || (this.team && this.team.isPvp) || (hp.shots === 1 && hp.pierce === 0 && hp.shotDmg === 1 && hp.critChance === 0 && hp.boltSpeed === 1)) { this.firePlayerBullet(aim); return; }
    const cc = Math.min(0.5, hp.critChance + (this.stats.crit || 0)); // G8: + the `keen` affix crit
    const base = this.stats.dmg * (this.sg.powT > 0 ? this.sg.powMul : 1) * hp.shotDmg;
    const n = hp.shots;
    for (let k = 0; k < n; k++) {
      const d = cc > 0 && this.rng() < cc ? base * 2 : base;
      const b = this.firePlayerBulletFrom(this.player.x, this.player.y, aim + (n > 1 ? (k / (n - 1) - 0.5) * hp.spread : 0), d, 0);
      if (!b) continue;
      b.pr = hp.pierce; if (d !== base) b.cr = 1;
      if (hp.boltSpeed !== 1) { b.vx *= hp.boltSpeed; b.vy *= hp.boltSpeed; b.life /= hp.boltSpeed; }
      this._gearBolt(b);
    }
  }
  // G11: the `reach` (range +%) and `pierce` (+n, cap 3) gear stats on one of your own fresh bolts. Never in duels; 0 / missing keys change nothing.
  // A weapon-style bolt gets its reach through _wpnReach (its life comes from the spec), so only its pierce is added here.
  _gearBolt(b) {
    const st = this.stats;
    if (!st || (this.team && this.team.isPvp)) return;
    if (st.reach > 0 && !b.ws) b.life *= 1 + Math.min(0.5, st.reach);
    if (st.pierce > 0) b.pr = Math.min(3, b.pr + st.pierce);
  }
  // The weapon spec a fresh styled bolt flies with: the hero's, or (with `reach`) a cached copy whose life is longer by that share.
  _wpnReach(w) {
    const k = this.stats && this.stats.reach > 0 && !(this.team && this.team.isPvp) ? Math.min(0.5, this.stats.reach) : 0;
    if (!k) return w;
    const c = this._wReach;
    if (c && c.src === w && c.k === k) return c.w;
    const out = Object.freeze(Object.assign({}, w, { life: Math.min(2, w.life * (1 + k)) }));
    this._wReach = { src: w, k, w: out };
    return out;
  }

  firePlayerBullet(angle) {
    const base = this.stats.dmg * (this.sg.powT > 0 ? this.sg.powMul : 1);
    const kc = this.stats.crit > 0 && !(this.team && this.team.isPvp) ? this.stats.crit : 0; // G8 `keen` crit on the plain bolt (no roll at 0: unchanged rng)
    const crit = kc > 0 && this.rng() < kc;
    const b = this.firePlayerBulletFrom(this.player.x, this.player.y, angle, crit ? base * 2 : base, 0);
    if (b && crit) b.cr = 1;
    if (b) this._gearBolt(b);
  }

  // owner 0 = you (host), 1 = your partner. Everything a bolt does is decided on the host; guests only draw them.
  // wcode (optional): weapon-style wire code, sent as the 5th `fp` element so guests draw the same path (old guests ignore it).
  firePlayerBulletFrom(x, y, angle, dmg, owner, wcode) {
    const b = this._take(this.pBullets);
    if (!b) return null;
    if (this.team && this.role === 'host') this.team.ev('fp', wcode >= 0 ? [Math.round(x), Math.round(y), Math.round(angle * 1000) / 1000, Math.round(dmg * 10) / 10, wcode] : [Math.round(x), Math.round(y), Math.round(angle * 1000) / 1000, Math.round(dmg * 10) / 10], owner);
    b.ws = null; b.ho = 0; b.lb = 0; b.st = 0; b.cr = 0; b.sq = 0; // cr: this bolt rolled a crit (gold damage number); sq: it already splashed (G11, one splash per bolt)
    b.active = true; b.x = x + Math.cos(angle) * 14; b.y = y + Math.sin(angle) * 14; b.dmg = dmg; b.own = owner;
    b.vx = Math.cos(angle) * RM_PLAYER.bulletSpeed; b.vy = Math.sin(angle) * RM_PLAYER.bulletSpeed; b.life = RM_PLAYER.bulletLife;
    b.pr = 0; b.hn = 0; b.h0 = b.h1 = b.h2 = -1; // class pierce: bolts left to pass through, and the enemies already hit
    return b;
  }

  _burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const pt = this._take(this.particles);
      if (!pt) return;
      const a = this.rng() * Math.PI * 2; const sp = speed * (0.3 + this.rng() * 0.7);
      pt.active = true; pt.x = x; pt.y = y; pt.vx = Math.cos(a) * sp; pt.vy = Math.sin(a) * sp; pt.life = pt.max = 0.35 + this.rng() * 0.35; pt.color = color; pt.size = 2 + Math.floor(this.rng() * 3);
    }
  }

  // P2: damage-number strings cached by value (no string built per hit). k 0 = plain "12.3", -1 = crit "12.3!", n > 0 = splash "12.3 ×n".
  _numTxt(v, k) {
    const C = this._numC || (this._numC = new Map()); const key = Math.round(v * 10) * 8 + (k < 0 ? 7 : k); // k is -1..6
    let t = C.get(key);
    if (t === undefined) { const sv = rmCompact(v); t = k < 0 ? `${sv}!` : k > 0 ? `${sv} ×${k}` : sv; if (C.size >= 512) C.clear(); C.set(key, t); } // cycle 24: 12.5K / 3.2M
    return t;
  }
  // P2: the low graphics tier (MMPerf 'low', forced by the Low graphics setting or picked automatically; mad-maze.js publishes it in window.__mmPerf).
  // Read once per frame (_update), so a hit never touches the DOM.
  _lowGfx() { return this._lowF === true; }
  _readLowGfx() { const P = typeof window !== 'undefined' ? window.__mmPerf : null; this._lowF = !!(P && P.lowGfx === true); }

  _floatText(x, y, text, color) {
    const t = this._take(this.texts);
    if (!t) return null;
    t.active = true; t.x = x; t.y = y; t.vy = -48; t.life = 0.7; t.text = text; t.color = color; t.ico = ''; t.plain = ''; t.outline = ''; t.notice = false;
    return t;
  }

  // Cycle 5 L (b01-r3-01): sentence notices above the hero ("The Midlands has better prey", "New notebook page: ...", the trophy
  // and storage lines) used to be float texts spawned on the same kill a few px apart, so one printed over the other. They now
  // go through ONE queue: a notice shows at once when none is up, otherwise it waits until the one before it has faded.
  // Numbers (+xp, damage, shards) stay plain float texts. At most 6 wait; a line already waiting is not queued twice.
  _notice(text, color) {
    const q = this._noticeQ || (this._noticeQ = []);
    if (!(this._noticeT > 0) && !q.length) return this._noticeShow(text, color);
    if (q.length < 6 && !q.some((n) => n.text === text)) q.push({ text, color });
    return null;
  }
  _noticeShow(text, color) {
    const p = this.player; if (!p) return null;
    const t = this._floatText(p.x, p.y - 58, text, color);
    if (t) { t.notice = true; t.outline = '#0b0d1a'; this._noticeT = 0.8; } // 0.7 s life + a short gap before the next one
    return t;
  }
  _noticeTick(dt) {
    if (this._noticeT > 0) this._noticeT -= dt;
    if (!(this._noticeT > 0) && this._noticeQ && this._noticeQ.length) { const n = this._noticeQ.shift(); this._noticeShow(n.text, n.color); }
  }

  // ---------- simulation ----------

  _update(dt) {
    this._readReducedFrame(); this._readLowGfx();
    if (this.paused) { this._readPad(); this._padPauseEdge(); return; } // backpack open (Start can still close it)
    this._stT += dt; this._stTick(dt); this._focusTick(dt); this._gearTick(dt);
    if (this.state === 'play') this._cacheAliveT = (this._cacheAliveT || 0) + dt; // G-09: time alive since the last Survivor's cache
    this._accT += dt; if (this._accT >= 1) { this._accT = 0; this.refreshAccess(); }
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt * 2.2);
    if (this.displayShards !== this.save.shards) { // the shard counter ticks up (or down) instead of jumping
      const d = this.save.shards - this.displayShards;
      this.displayShards += Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) * Math.min(1, dt * 6)));
      if (Math.sign(this.save.shards - this.displayShards) !== Math.sign(d)) this.displayShards = this.save.shards;
      this._syncShards(); // cycle0 L-04: only the counter changes here; a full _syncHud every frame of the tick rewrote the whole HUD (about 25 lookups, 15 DOM writes)
    }

    // Particles and floating numbers keep animating in every state.
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) { pt.active = false; continue; }
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vx *= 0.94; pt.vy *= 0.94;
    }
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) { t.active = false; continue; }
      t.y += t.vy * dt;
    }
    this._noticeTick(dt);

    if (this.role === 'guest' && this.team) { // the guest only moves itself; the host runs everything else
      this._guestSlow();
      this._updatePlayer(dt);
      this._updateAbilities(dt);
      this.team.guestTick(dt);
      this._updateWeapon(dt);
      this._syncBoss();
      return;
    }

    if (this.state === 'dead') {
      this.deadT -= dt;
      if (this.deadT <= 0) {
        if (this._menuMode && !this.team && !this.dungeon) { if (!this._deathShown) this._showDeath(); } // menu mode: recap + Try again / Leave instead of exiting
        else { this.stop(); this.onExit('death'); }
      }
      return;
    }

    if (this.team && this.role === 'host' && this.team.isPvp) { // a duel: no waves, enemies or hazards
      this.clock += dt;
      this._updatePlayer(dt); this._updateAbilities(dt); this._updateBullets(dt);
      this.team.hostTick(dt); this.team.duelTick(dt);
      return;
    }
    this.clock += dt;
    this._updateHazards(dt);
    this._updatePlayer(dt);
    if (this.state === 'banner' && this.mode !== 'world') {
      this.nextWaveIn -= dt;
      if (this.nextWaveIn <= 0) this._startWave();
    }
    this._updateAbilities(dt);
    this._updateEnemies(dt);
    this._updateDrifters(dt);
    this._updateBullets(dt);
    this._updateWeapon(dt);
    this._updateBags(dt);
    if (this.dungeon) this.dungeon.tick(dt);
    if (this.world && this.world.tick) this.world.tick(dt);
    if (this.team && this.role === 'host') this.team.hostTick(dt);
    if (this.state === 'play' && this.run.wave > 0 && this.enemiesAlive() === 0) this._waveCleared();
  }

  // ---------- tile walls (optional; null = open arena, the default) ----------
  // rows: array of strings ('#' = wall) or arrays of 0/1, row-major, RM_TILE px per tile from the arena's top-left.
  setWalls(rows) {
    if (!rows || !rows.length) { this.walls = null; return; }
    const cells = rows.map((r) => Array.from(r, (c) => (c === '#' || c === 1 || c === true ? 1 : 0)));
    this.walls = { rows: cells.length, cols: cells.reduce((m, r) => Math.max(m, r.length), 0), cells };
  }

  isWallAt(x, y) {
    if (this._solidAt && !this.walls) return !!this._solidAt(x, y);
    const w = this.walls; if (!w) return false;
    const c = Math.floor(x / RM_TILE); const r = Math.floor(y / RM_TILE);
    return r >= 0 && c >= 0 && r < w.rows && c < w.cols && w.cells[r][c] === 1;
  }

  // Does a circle of radius rad at (x, y) overlap any wall tile? (AABB of the circle against tiles)
  _blocked(x, y, rad) {
    if (!this.walls && !this._solidAt) return false;
    const T = !this.walls && this.world ? this.world.tile : RM_TILE;
    const c0 = Math.floor((x - rad) / T); const c1 = Math.floor((x + rad) / T);
    const r0 = Math.floor((y - rad) / T); const r1 = Math.floor((y + rad) / T);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (this.isWallAt(c * T + 1, r * T + 1)) return true;
    return false;
  }

  // Move the player by (dx, dy), each axis on its own so a diagonal push into a wall slides along it.
  _movePlayer(dx, dy) {
    const p = this.player; const R = RM_PLAYER.r;
    const bw = this._bw(); const bh = this._bh();
    const clampX = (v) => Math.max(R, Math.min(bw - R, v)); const clampY = (v) => Math.max(R, Math.min(bh - R, v));
    if (!this._coll()) { p.x = clampX(p.x + dx); p.y = clampY(p.y + dy); return; }
    const stuck = this._blocked(p.x, p.y, R); // already inside a wall (grid set under us): let the player walk out
    const nx = clampX(p.x + dx); if (stuck || !this._blocked(nx, p.y, R)) p.x = nx;
    const ny = clampY(p.y + dy); if (stuck || !this._blocked(p.x, ny, R)) p.y = ny;
  }

  _updatePlayer(dt) {
    const p = this.player;
    p.iframes = Math.max(0, p.iframes - dt);
    let mx = this.moveVec.x; let my = this.moveVec.y;
    if (this.keys.a || this.keys.arrowleft) mx -= 1;
    if (this.keys.d || this.keys.arrowright) mx += 1;
    if (this.keys.w || this.keys.arrowup) my -= 1;
    if (this.keys.s || this.keys.arrowdown) my += 1;
    const pad = this._readPad(); this._padPauseEdge();
    if (pad) { mx += pad.move.x; my += pad.move.y; }
    if (this.down) { mx = 0; my = 0; } // downed: no moving or shooting until revived
    const len = Math.hypot(mx, my);
    p.moving = len > 0.05;
    if (len > 1) { mx /= len; my /= len; }
    const terrainScale = this.mode === 'world' && !this.dungeon && !this.team && this.world?.moveScaleAt
      ? this.world.moveScaleAt(p.x, p.y) : 1;
    const step = this.stats.speed * this._speedMul * dt * terrainScale;
    this._movePlayer(mx * step, my * step);
    this._mx = mx; this._my = my;
    if (mx) p.facing = mx > 0 ? 1 : -1;
    p.bob = p.moving ? p.bob + dt * 14 : 0;

    // Twin-stick aim: the right stick wins, otherwise the mouse pointer.
    let firing = false;
    if (pad && pad.aim.on) { p.aim = Math.atan2(pad.aim.y, pad.aim.x); firing = pad.fire; } else if (this.aimVec.on && Math.hypot(this.aimVec.x, this.aimVec.y) > 0.25) {
      p.aim = Math.atan2(this.aimVec.y, this.aimVec.x); firing = true;
      if (this._aimAssist && typeof MMAim !== 'undefined') { // touch aim assist: snap to the nearest enemy within the cone
        const t = this._aimTargets; t.length = 0;
        for (let i = 0; i < this.enemies.length; i++) if (this.enemies[i].active) t.push(this.enemies[i]);
        const a0 = p.aim; p.aim = MMAim.assist(p.aim, p, t, { enabled: true, tile: RM_TILE, cone: this._aimCone || 14 });
        // cycle 27 fix E: the snap lands on the target's centre NOW; a strafing sniper (80 px/s at 280 px) is ~38 px away by the time the bolt arrives, so every bolt missed (a 65 s standoff in the FTUE bot).
        // Lead the snapped target by its measured velocity over the bolt's flight time, exactly as the one-thumb auto-fire does (same smoothing); a still target is unchanged.
        let st = null; if (p.aim !== a0) for (let i = 0; i < t.length; i++) { if (Math.atan2(t[i].y - p.y, t[i].x - p.x) === p.aim) { st = t[i]; break; } }
        if (st) {
          if (st !== this._asT || !(dt > 0)) { this._asT = st; this._asVx = 0; this._asVy = 0; }
          else { this._asVx = this._asVx * 0.6 + ((st.x - this._asX) / dt) * 0.4; this._asVy = this._asVy * 0.6 + ((st.y - this._asY) / dt) * 0.4; }
          this._asX = st.x; this._asY = st.y;
          const sx = st.x - p.x; const sy = st.y - p.y; const sft = Math.sqrt(sx * sx + sy * sy) / RM_PLAYER.bulletSpeed;
          p.aim = Math.atan2(sy + this._asVy * sft, sx + this._asVx * sft);
        } else this._asT = null;
      }
    } else if (this.aimVec.on) { // cyc25-U: a press on the aim pad without a drag is a one-thumb FIRE button: shoot the nearest enemy in range (aim assist on), else along the last aim
      firing = true;
      if (this._aimAssist) { const t = this._autoFireTarget(); if (t) p.aim = Math.atan2(t.y - p.y, t.x - p.x); }
    } else if (this.mouse.seen) {
      p.aim = Math.atan2(this.mouse.y + this.camera.y - p.y, this.mouse.x + this.camera.x - p.x); // mouse is in screen units: + camera = world (camera is 0,0 without a world)
      firing = this.mouse.down || !!this.keys[' '];
    } else if (this.keys[' ']) firing = true;
    if (pad && pad.fire) firing = true;
    // ID-51 idle-hero rest: no play input (stick, keys, mouse, pad, ability, canvas tap) for RM_IDLE_REST_S game seconds -> the hero rests where
    // world.restOk(p) allows it (solo world only): nearby enemies stand down (no pursuit, no fire, no provoke) and the one-thumb auto-fire pauses
    // too (no idle farming). Any input sets _idleT to 0 and the normal rules return on this same frame.
    let inp = p.moving || this.aimVec.on || this.mouse.down || !!this.keys[' '];
    if (!inp && pad) { inp = pad.aim.on || pad.fire || Math.hypot(pad.move.x, pad.move.y) > 0.2; for (let i = 0; !inp && i < 4; i++) inp = !!pad.ability[i]; }
    this._idleT = inp ? 0 : this._idleT + dt;
    const rw = this.world; const rest = this._idleT >= RM_IDLE_REST_S && !!rw && !!rw.restOk && this.mode === 'world' && !this.dungeon && !this.team && !this.down && this.state === 'play' && rw.restOk(p) === true;
    if (rest && !this.resting) this.restN++;
    this.resting = rest;
    if (!firing && this._autoFire && this._ax2On() && !this.down && !this.resting && !(pad && pad.aim.on)) { // AR one-thumb: aim at the nearest enemy in range and fire
      const t = this._autoFireTarget();
      if (t) { // lead the target by its measured velocity over the bolt's flight time (strafing enemies are hit too); plain numbers only
        if (t !== this._afT || !(dt > 0)) { this._afT = t; this._afVx = 0; this._afVy = 0; }
        else { this._afVx = this._afVx * 0.6 + ((t.x - this._afX) / dt) * 0.4; this._afVy = this._afVy * 0.6 + ((t.y - this._afY) / dt) * 0.4; }
        this._afX = t.x; this._afY = t.y;
        const dx = t.x - p.x; const dy = t.y - p.y; const ft = Math.sqrt(dx * dx + dy * dy) / RM_PLAYER.bulletSpeed;
        p.aim = Math.atan2(dy + this._afVy * ft, dx + this._afVx * ft); firing = true; this.autoFireN++;
      } else this._afT = null;
    }
    if (pad) { for (let i = 0; i < 4; i++) { const on = !!pad.ability[i]; if (on && !this._padPrev[i]) this.cast(i); this._padPrev[i] = on; } }
    if (this.down) firing = false;
    this._firing = firing;
    p.fireCd -= dt;
    if (firing && p.fireCd <= 0 && this.state !== 'dead') {
      // cycle29 A7: carry the overshoot of the frame the shot landed in (at most one frame, so idle time never banks a burst): the real rate no longer
      // depends on the display's frame time (it was 6.7 shots/s at 60 Hz, 6.0 at 30 fps, 7.1 at 120 Hz for a stat of 7.5).
      p.fireCd = Math.max(p.fireCd, -dt) + 1 / (this.stats.rate * (this.overdriveT > 0 ? 2 : 1) * this._wpnRate());
      this._firePlayerVolley(p.aim);
      this._heroAtkAt = performance.now() / 1000;
      this._snd('shot');
    }
  }

  // Guest: only the ice slows us locally (the host owns all damage).
  _guestSlow() {
    const p = this.player; let slow = 1;
    for (let i = 0; i < this.hazards.length; i++) { const h = this.hazards[i]; if (h.active && h.kind === 'ice' && Math.hypot(p.x - h.x, p.y - h.y) < RM_HAZARD_R - 4) slow = RM_ICE_SLOW; }
    this._speedMul = slow;
  }

  _updateHazards(dt) {
    const p = this.player; let slow = 1;
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!h.active) continue;
      const inside = Math.hypot(p.x - h.x, p.y - h.y) < RM_HAZARD_R - 4;
      if (h.kind === 'ice' && inside) slow = RM_ICE_SLOW;
      if (h.kind === 'lava') {
        if (inside && this.state === 'play') { h.tick += dt; if (h.tick >= RM_LAVA_TICK && p.iframes <= 0) { h.tick = 0; this._floatText(p.x, p.y - 30, '🔥', '#ffa04a'); this._hitPlayer(RM_LAVA_DAMAGE); } } else h.tick = Math.min(h.tick, RM_LAVA_TICK * 0.6);
      }
    }
    this._speedMul = slow;
  }

  _updateDrifters(dt) {
    for (let i = 0; i < this.drifters.length; i++) {
      const d = this.drifters[i];
      if (!d.active) continue;
      d.t += dt; d.turn -= dt;
      if (d.turn <= 0) { d.turn = 1.2 + this.rng() * 1.8; const a = this.rng() * Math.PI * 2; d.vx = Math.cos(a) * 46; d.vy = Math.sin(a) * 46; }
      d.x += d.vx * dt; d.y += d.vy * dt;
      const bw = this._bw(); const bh = this._bh();
      if (d.x < 20 || d.x > bw - 20) { d.vx = -d.vx; d.x = Math.max(20, Math.min(bw - 20, d.x)); }
      if (d.y < 20 || d.y > bh - 20) { d.vy = -d.vy; d.y = Math.max(20, Math.min(bh - 20, d.y)); }
    }
  }

  _hitDrifter(d, dmg) {
    d.active = false;
    const gain = Math.max(1, Math.round(this.stats.shards));
    this.run.shards += gain; this.save.shards += gain; this.save.kb.drifter += 1;
    if (this.team) this.team.ev('rew', [1, 2, 'drifter']);
    this._burst(d.x, d.y, RM_DRIFTER_COLORS[d.kind], 8, 160);
    this._floatText(d.x, d.y - 14, `+${gain} 💎`, '#8fe9ff');
    this._gainXp(Math.max(1, Math.round(2 * this.stats.xp)));
    this.onSave(this.save);
  }

  _updateBoss(e, dt) {
    e.invuln = Math.max(0, e.invuln - dt);
    const p = this._nearest(e.x, e.y);
    const fast = e.phase === 3 ? 1.35 : 1;
    if (this.world) { e.x = e.ax + Math.sin(e.t * 0.6 * fast) * 110; e.y = e.ay + Math.sin(e.t * 0.9 * fast) * 22; } else { // a world boss sways around its altar
      e.x = this.W / 2 + Math.sin(e.t * 0.6 * fast) * (this.W * 0.3);
      e.y = 132 + Math.sin(e.t * 0.9 * fast) * 22; // below the HUD, even on a phone
    }
    if (e.invuln > 0) return; // a phase change makes it pause, shielded
    e.cd -= dt; e.cd2 -= dt;
    if (e.phase === 1) { // three-armed spiral + aimed fans
      if (e.cd <= 0) { e.cd = 0.14; e.angle += 0.28; for (let k = 0; k < 3; k++) this.fireEnemyBullet(e.x, e.y, MMPatterns.spiralAngle(e.angle, k, 3), 140, 1); }
      if (e.cd2 <= 0) { e.cd2 = 2.4; const a = Math.atan2(p.y - e.y, p.x - e.x); for (let k = 0; k < 5; k++) this.fireEnemyBullet(e.x, e.y, MMPatterns.aimedAngle(a, k, 5, 0.72), 230, 0); }
    } else if (e.phase === 2) { // rings of 20, aimed fans between them
      if (e.cd <= 0) { e.cd = 1.9; const ph = this.rng() * Math.PI * 2; for (let k = 0; k < 20; k++) this.fireEnemyBullet(e.x, e.y, MMPatterns.ringAngle(k, 20, ph), 135, 2); }
      if (e.cd2 <= 0) { e.cd2 = 1.9; e.angle = 0; const a = Math.atan2(p.y - e.y, p.x - e.x); for (let k = 0; k < 3; k++) this.fireEnemyBullet(e.x, e.y, MMPatterns.aimedAngle(a, k, 3, 0.4), 225, 0); e.cd2 = 1.9; e.cd = Math.max(e.cd, 0.9); }
    } else { // enraged: a double spiral and rings
      if (e.cd <= 0) { e.cd = 0.1; e.angle += 0.4; this.fireEnemyBullet(e.x, e.y, e.angle, 150, 1); this.fireEnemyBullet(e.x, e.y, MMPatterns.spiralAngle(e.angle, 1, 2), 150, 1); }
      if (e.cd2 <= 0) { e.cd2 = 2.2; const ph = this.rng() * Math.PI * 2; for (let k = 0; k < 16; k++) this.fireEnemyBullet(e.x, e.y, MMPatterns.ringAngle(k, 16, ph), 150, 2); }
    }
  }

  _bossPhase(e, phase) {
    e.phase = phase; e.invuln = 1.0; e.cd = 1.1; e.cd2 = 2.0;
    this._snd('boss_awaken'); // the phase change roar (same SF1 cue as the spawn)
    this.eBullets.forEach((b) => { if (b.active) { b.active = false; this._burst(b.x, b.y, '#ff5fa2', 1, 60); } });
    this.shake = 12; this._burst(e.x, e.y, '#ff5fa2', 30, 280);
    const bn = e.bossName || 'Gloomheart';
    this._showBanner(phase === 2 ? `${bn} — it summons help!` : `${bn} — ENRAGED!`, 1.6, true);
    if (this.team) { this.team.ev('clr', []); this.team.ev('fx', [12]); }
    if (phase === 2) { for (let k = 0; k < 2; k++) { const a = this.world ? this.spawnEnemy('aimed', e.ax + (k ? 140 : -140), e.ay + 60) : this._scaleWaveEnemy(this.spawnEnemy('aimed', k ? this.W - 60 : 60, 140), this._waveSc); if (a) a.cd = 1.5; } }
  }

  _bossDefeated(e) {
    const tier = e.bossTier > 0 ? e.bossTier : this.run.wave / RM_BOSS_EVERY; // a world boss carries its own tier
    const gain = Math.max(1, Math.round((40 + 10 * tier) * this.stats.shards));
    this.run.shards += gain; this.save.shards += gain; this.run.kills += 1; this.save.kills += 1; this.save.kb.boss += 1;
    const tenths = Math.max(1, Math.round((this.clock - this.bossT0) * 10));
    const newBest = !e.bossName && (!this.save.bossBestT || tenths < this.save.bossBestT); // the best time is Gloomheart's only
    if (newBest) this._setBossBest(tenths);
    this.eBullets.forEach((b) => { if (b.active) { b.active = false; this._burst(b.x, b.y, '#ffe27a', 1, 60); } });
    this._burst(e.x, e.y, '#ff5fa2', 40, 340); this._burst(e.x, e.y, '#ffe27a', 30, 260);
    this.shake = 14;
    if (this._fxPool) this.fxPlay('fx_explosion_big', e.x, e.y, { w: 160 });
    this._floatText(e.x, e.y - 30, `+${gain} 💎`, '#8fe9ff');
    this._gainXp(Math.round(RM_XP.boss * tier * this.stats.xp));
    this.dropBag(e.x - 20, e.y + 20, 2); this.dropBag(e.x + 20, e.y + 20, this.rollRarity()); // a guaranteed rare, plus one more
    this._showBanner(`${e.bossName || 'Gloomheart'} defeated!  +${gain} 💎${newBest ? `  New best time!${this.run.assisted ? ' (Assisted)' : ''}` : ''}`, 2.4, true);
    if (this.team) { this.team.ev('rew', [40 + 10 * tier, RM_XP.boss * tier, 'boss', 1, tenths]); this.team.ev('clr', []); }
    this.onSave(this.save);
    this._syncBoss();
  }

  // World mode only: may this enemy shoot? It must be on screen (a 24 px margin) and within RM_FIRE_RANGE x the view's half-diagonal of
  // the player, so nothing snipes from outside the camera. The classic arena and dungeons (the whole room is the view) are unchanged.
  _canFire(e, p) {
    if (!this._holdFire) return true;
    if (this._dv && !this.world) { const cx = this.camera.x; return e.type === 'boss' || (e.x >= cx - 40 && e.x <= cx + this._dv.vw + 40); } // dungeon view (phone portrait): shooters far outside the slice hold their fire
    if (!this.world || this.mode !== 'world' || this.dungeon) return true;
    const c = this.camera; const m = 24;
    if (e.x < c.x - m || e.x > c.x + this.W + m || e.y < c.y - m || e.y > c.y + this.H + m) return false;
    const fr = Math.hypot(this.W, this.H) * 0.5 * RM_FIRE_RANGE;
    return (e.x - p.x) * (e.x - p.x) + (e.y - p.y) * (e.y - p.y) <= fr * fr;
  }

  _updateEnemies(dt0) {
    const wd = this.world; const wake = wd ? (wd.wake || Math.max(this.W, this.H) * 0.75) : 0; const wake2 = wake * wake;
    const tg = this._tgOn();
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;
      let dt = dt0;
      if (e.slowT > 0) { e.slowT -= dt0; dt = dt0 * e.slowF; } // a signature slow (Blizzard Ring / Thorn Bloom); never set otherwise
      const p = this._nearest(e.x, e.y);
      e.t += dt; e.flash = Math.max(0, e.flash - dt * 6);
      if (this.resting && e.type !== 'boss' && p === this.player) { e.provT = 0; e._tg = 0; continue; } // ID-51: an idle hero rests: no pursuit, no fire, no provoke (bosses keep their rules)
      if (wd && !(e.provT > 0) && (p.x - e.x) * (p.x - e.x) + (p.y - e.y) * (p.y - e.y) > wake2) { e._tg = 0; continue; } // world: an enemy far from every player sleeps (no moving, no firing); a provoked one (G-08) wakes
      this._curE = e; this._curDm = e.dmgMul || 1; // bullets fired below carry this enemy's damage multiplier (1 = unchanged)
      let sm = null;
      if (e.status) { if (e._stNext <= this._stT * 1000) this._stRefresh(e); sm = e._stm; if (sm) { this._curDm *= sm.enemyDmg; if (sm.dot > 0) this._stEnemyDot(e, sm, dt0); if (!e.active) continue; } }
      if (e.provT > 0) e.provT = Math.max(0, e.provT - dt0); // G-08: provoked countdown
      const hold = (wd || this._dv) && !(e.provT > 0) && !this._canFire(e, p); // world: off-screen shooters hold their fire (cooldowns wait at 0.2 s); a provoked one does not
      if (hold) { e.cd = Math.max(e.cd, 0.2); if (e.type === 'boss') e.cd2 = Math.max(e.cd2, 0.2); }
      if (e.type === 'boss') { if (sm && sm.speed < 1) e.t -= dt * (1 - sm.speed); this._updateBoss(e, dt * (e.fireMul || 1) / (sm ? sm.enemyFire : 1)); if (tg) this._tgBoss(e, hold, p); this._curDm = 1; this._curE = null; continue; } // slowed: the sway runs slower
      if (sm && sm.stun) { e._tg = 0; continue; } // stunned: no moving, no firing
      if (e.cre && wd && wd.enemyStep) { const cx = e.x; const cy = e.y; if (wd.enemyStep(e, dt, p)) { this._enemyClamp(e, cx, cy); continue; } } // B7: a creature moves itself
      if (!hold) e.cd -= dt * (e.fireMul || 1) / (sm ? sm.enemyFire : 1); // fireMul: classic wave scale; dazed makes fire cooldowns x1.5
      const ox = e.x; const oy = e.y; const sp = (e.spdMul || 1) * (sm ? sm.speed : 1);
      const dx = p.x - e.x; const dy = p.y - e.y; const dist = Math.hypot(dx, dy) || 1;
      if (e.type === 'spiral') {
        // Drifts toward its anchor and keeps spinning out a steady spiral.
        if (e.provT > 0 && wd && !this._canFire(e, p)) { e.ax += (dx / dist) * RM_ENEMIES.spiral.speed * 1.6 * sp * dt; e.ay += (dy / dist) * RM_ENEMIES.spiral.speed * 1.6 * sp * dt; } // G-08: provoked + off screen: the anchor walks in
        const ax = e.ax - e.x; const ay = e.ay - e.y; const ad = Math.hypot(ax, ay);
        if (ad > 8) { e.x += (ax / ad) * RM_ENEMIES.spiral.speed * sp * dt; e.y += (ay / ad) * RM_ENEMIES.spiral.speed * sp * dt; }
        if (e.cd <= 0) { e.cd = 0.09; e.angle += 0.47; this.fireEnemyBullet(e.x, e.y, e.angle, 150, 1); }
      } else if (e.type === 'aimed') {
        // Circles the player at a distance and fires aimed three-bolt bursts.
        const want = dist > 280 ? 1 : dist < 200 ? -1 : 0;
        const tx = -dy / dist * e.dir; const ty = dx / dist * e.dir;
        e.x += ((dx / dist) * want * 0.7 + tx) * RM_ENEMIES.aimed.speed * sp * dt;
        e.y += ((dy / dist) * want * 0.7 + ty) * RM_ENEMIES.aimed.speed * sp * dt;
        if (e.cd <= 0) {
          e.cd = 1.3;
          const a = Math.atan2(dy, dx);
          for (let k = 0; k < 3; k++) this.fireEnemyBullet(e.x, e.y, MMPatterns.aimedAngle(a, k, 3, 0.44), 235, 0);
        }
      } else {
        // Drifts in and fires a ring of bolts with a random phase.
        if (dist > 150) { e.x += (dx / dist) * RM_ENEMIES.ring.speed * sp * dt; e.y += (dy / dist) * RM_ENEMIES.ring.speed * sp * dt; }
        if (e.cd <= 0) {
          e.cd = 2.4;
          const phase = this.rng() * Math.PI * 2;
          for (let k = 0; k < 14; k++) this.fireEnemyBullet(e.x, e.y, MMPatterns.ringAngle(k, 14, phase), 140, 2);
        }
      }
      if (tg) this._tgStep(e, hold, p);
      this._enemyClamp(e, ox, oy);
    }
    this._curDm = 1; this._curE = null;
  }
  // Keep an enemy inside the world; world tiles block enemies too: slide along one axis, else stay at (ox, oy).
  _enemyClamp(e, ox, oy) {
    e.x = Math.max(20, Math.min(this._bw() - 20, e.x));
    e.y = Math.max(20, Math.min(this._bh() - 20, e.y));
    if (this._solidAt && this._blocked(e.x, e.y, 8)) {
      if (!this._blocked(e.x, oy, 8)) e.y = oy; else if (!this._blocked(ox, e.y, 8)) e.x = ox; else { e.x = ox; e.y = oy; if (e.type === 'aimed') e.dir = -e.dir; /* A18: a circling shooter pinned against a solid tile turns the other way round the hero instead of standing there for ever (world-shore-c day -3: 94 s with no reward, its bolts blocked by the rock it hugged) */ }
      if (e.type === 'spiral') { e.ax = e.x; e.ay = e.y; }
    }
  }

  _updateBullets(dt) {
    const p = this.player; const bw = this._bw(); const bh = this._bh();
    // Player bolts: move, hit enemies (spatial hash over the enemies, rebuilt once per frame).
    if (this._hash) { let any = false; for (let i = 0; i < this.pBullets.length; i++) if (this.pBullets[i].active) { any = true; break; } if (any) this._buildHash(); } // no bolts, no hash
    this._spFrame = 0; // G11: splash events with FX this frame
    for (let i = 0; i < this.pBullets.length; i++) {
      const b = this.pBullets[i];
      if (!b.active) continue;
      if (b.ws) { if (!this._stepWpn(b, dt, bw, bh)) continue; } // weapon-style bolt: MMProjectile kernels (walls and edges handled there)
      else {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < -10 || b.y < -10 || b.x > bw + 10 || b.y > bh + 10) { b.active = false; continue; }
      if (this.walls && this.isWallAt(b.x, b.y)) { if (this.dungeon) this.dungeon.onBoltWall(b.x, b.y); b.active = false; continue; }
      if (!this.walls && this._shotSolidAt && this._shotSolidAt(b.x, b.y)) { b.active = false; this._burst(b.x, b.y, '#c9d1d9', 2, 60); continue; } // world: solid tiles absorb bolts
      }
      if (this.team && this.role === 'host' && this.team.isPvp) { if (this.team.duelBoltHit(b)) b.active = false; continue; }
      let hj = this._boltHitIndex(b.x, b.y);
      if (hj >= 0 && b.hn > 0 && (hj === b.h0 || hj === b.h1 || hj === b.h2)) hj = -1; // a piercing bolt hits each enemy once
      if (hj >= 0) {
        if (b.pr > 0) { b.pr--; if (b.hn === 0) b.h0 = hj; else if (b.hn === 1) b.h1 = hj; else b.h2 = hj; b.hn++; } else b.active = false;
        const he = this.enemies[hj];
        if (this._sparks) this._spawnSpark(b);
        if (b.ws) this._wpnHit(b, he, hj);
        if (!b.own && this.stats.leech > 0) this._leechAdd(Math.min(b.dmg || this.stats.dmg, Math.max(0, he.hp))); // G8 leech: your own bolts only (never a partner's)
        if (!b.own && this.stats.venom > 0 && !(b.ws && b.st > 0)) this._venomBleed(he, 1); // G11: `venom` on a style without a status = a bleed chance (no roll at 0)
        this._hitEnemy(he, b.dmg || this.stats.dmg, b.cr === 1);
        if (!b.sq && RM_SPLASH_ON) { const sp = this._splashSpec(b); if (sp) { b.sq = 1; this._splashAt(b, b.x, b.y, hj, b.dmg || this.stats.dmg, sp); } } // G11: one splash per bolt (pierce: the first hit)
      }
      if (!b.active) continue;
      for (let j = 0; j < this.drifters.length; j++) {
        const d = this.drifters[j];
        if (d.active && (b.x - d.x) * (b.x - d.x) + (b.y - d.y) * (b.y - d.y) < 15 * 15) { b.active = false; this._hitDrifter(d, b.dmg || this.stats.dmg); break; }
      }
    }
    this._updateSparks(dt); this._fxUpdate(dt); this._splashRingTick(dt);
    // Enemy bullets: move, hit the player. World mode: a bullet more than one view diagonal from the player can never matter: it is dropped.
    const pr = this._hurtR > 0 ? this._hurtR : RM_PLAYER.r + 4; // cyc25: the hero's hurt circle for enemy bolts (see RM_HURT_R)
    const cull = this.world && this.mode === 'world' && !this.dungeon ? (this.W * this.W + this.H * this.H) : 0;
    let ebLive = 0;
    for (let i = 0; i < this.eBullets.length; i++) {
      const b = this.eBullets[i];
      if (!b.active) continue;
      ebLive++; // counted before the move: a bolt that ends this frame frees its budget slot next frame (conservative)
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.y < -20 || b.x > bw + 20 || b.y > bh + 20) { b.active = false; continue; }
      if (cull && (b.x - p.x) * (b.x - p.x) + (b.y - p.y) * (b.y - p.y) > cull) { b.active = false; continue; }
      if (this.walls && this.isWallAt(b.x, b.y)) { b.active = false; continue; }
      if (!this.walls && this._shotSolidAt && this._shotSolidAt(b.x, b.y)) { b.active = false; continue; }
      if (this.state !== 'dead' && !this.down && p.iframes <= 0 && (b.x - p.x) * (b.x - p.x) + (b.y - p.y) * (b.y - p.y) < pr * pr) {
        b.active = false; this._hitSrc = b; // cyc7 L: the bolt's owner, read (and cleared) by _hitPlayer for the fall card
        this._hitPlayer(this._guarded(b.dm > 0 && b.dm !== 1 ? Math.round(RM_ENEMY_BULLET_DAMAGE * b.dm) : RM_ENEMY_BULLET_DAMAGE));
      } else if (this.team && this.role === 'host' && this.team.partner && this.team.partner.ready) {
        const q = this.team.partner; // the partner takes the same (wave-scaled) bolt damage as the host; dm 1 = the old 8
        if ((b.x - q.x) * (b.x - q.x) + (b.y - q.y) * (b.y - q.y) < pr * pr && this.team.hitPartner(b.dm > 0 && b.dm !== 1 ? Math.round(RM_ENEMY_BULLET_DAMAGE * b.dm) : RM_ENEMY_BULLET_DAMAGE)) b.active = false;
      }
    }
    this._ebLive = ebLive;
  }

  // The damage-number colour for a hit on `e` (S14): a crit keeps gold, marked keeps its pink, armorBroken draws purple, else white.
  _dmgColor(e, crit) {
    if (crit) return RM_DMG_COL.crit;
    const fx = e && e.status && e.status.fx; if (!fx) return RM_DMG_COL.plain;
    const now = this._stT * 1000;
    if (fx.marked && fx.marked.until > now) return RM_DMG_COL.marked;
    if (fx.armorBroken && fx.armorBroken.until > now) return RM_DMG_COL.armorBroken;
    return RM_DMG_COL.plain;
  }

  // quiet (G11 splash): no per-hit damage number / spark burst (the splash event shows one combined number); kills behave as usual.
  _hitEnemy(e, dmg, crit, quiet) {
    if (e._stm && e._stm.taken !== 1) dmg *= e._stm.taken; // status mods (marked / curse / armorBroken), capped at x1.5 by MMStatus
    if (this.dungeon && e.dg === 'boss') { this.dungeon.hitBoss(e, dmg); return; }
    if (e.type === 'boss' && e.invuln > 0) { if (quiet) return; this._floatText(e.x, e.y - 40, 'shielded', '#c9d1d9'); this._burst(e.x, e.y, '#fff', 1, 60); return; }
    if (this.onEnemyHit) this.onEnemyHit(e, dmg);
    // G-08 (b01-03): a world shooter hit while it holds its fire (off screen) is provoked for RM_PROVOKE_S: it may fire, and a
    // non-approaching type steps toward the hero until it is on screen. No farming from beyond the edge of the view.
    // Allocation-free (arena-p2-hotpath): a plain camera-rect test on numbers, no _nearest / _canFire / Math.hypot call per hit.
    if (this._holdFire && this.world && this.mode === 'world' && !this.dungeon && e.type !== 'boss') {
      const c = this.camera, ex = e.x, ey = e.y;
      if (ex < c.x - 24 || ex > c.x + this.W + 24 || ey < c.y - 24 || ey > c.y + this.H + 24) e.provT = RM_PROVOKE_S;
    }
    e.hp -= dmg; e.flash = 1;
    if (!quiet || e.hp <= 0) this._snd(e.hp > 0 ? 'hit' : 'kill'); // P2: a splashed (quiet) target that survives plays no extra 'hit' (the primary hit just played one; no voice per target)
    if (e.type === 'boss') {
      this._syncBoss();
      if (e.hp > 0) {
        const f = e.hp / e.maxHp; const want = f > 0.66 ? 1 : f > 0.33 ? 2 : 3;
        if (want > e.phase) { this._bossPhase(e, want); this._syncBoss(); }
        return;
      }
      if (this.world && this.world.onLethal && this.world.onLethal(e, dmg)) { e.hp = 1; return; } // B7: knocked out, not killed
      e.active = false; this._bossDefeated(e);
      if (this._bossArt && e._bn && this._bossArt.anim(e._bn, 'death', 'down')) this._bossGhost = { name: e._bn, x: e.x, y: e.y, t0: this.clock };
      if (this.onEnemyKilled) this.onEnemyKilled(e);
      return;
    }
    if (!quiet) {
      const dc = this._dmgColor(e, crit); this.lastDmgColor = dc; // S14 (test hook: the colour of the last enemy damage number)
      // P2: on the low graphics tier a plain (non-crit) number shows at most every RM_LOW_DMG_GAP s; crits always show. The rng draw is kept either way.
      const jx = (this.rng() - 0.5) * 14;
      if (crit || !this._lowGfx() || !(this._stT - (this._dmgTxtT === undefined ? -1e9 : this._dmgTxtT) < RM_LOW_DMG_GAP)) {
        if (!crit) this._dmgTxtT = this._stT;
        this._floatText(e.x + jx, e.y - 14, this._numTxt(Math.round(dmg * 10) / 10, crit ? -1 : 0), dc);
      } else this.dmgTxtSkipped = (this.dmgTxtSkipped || 0) + 1; // test hook
      this._burst(e.x, e.y, RM_ENEMIES[e.type].color, 3, 110);
    }
    if (e.hp > 0) return;
    if (this.world && this.world.onLethal && this.world.onLethal(e, dmg)) { e.hp = 1; return; } // B7: knocked out, not killed
    e.active = false;
    const def = RM_ENEMIES[e.type];
    if (this._edGhosts) this._spawnEnemyGhost(e, def);
    const gain = Math.max(1, Math.round(def.shards * (e.shardMul || 1) * this.stats.shards));
    this.run.kills += 1; this.run.shards += gain;
    this.save.kills += 1; this.save.shards += gain; this.save.kb[e.type] += 1;
    if (this.team) this.team.ev('rew', [def.shards, RM_XP[e.type] * (1 + 0.1 * Math.max(0, this.run.wave - 1)), e.type]);
    this._burst(e.x, e.y, def.color, 16, 230);
    if (this._fxPool) { if (e.type === 'spiral') this.fxPlay('fx_explosion_small', e.x, e.y, { w: 72 }); else this.fxPlay('fx_poof_death', e.x, e.y, { w: 64 }); }
    this._floatText(e.x, e.y - 22, `+${gain} 💎`, '#8fe9ff');
    // ID-01 Shore XP fade: only for a world kill in zone 0 (MMZones.shoreFade by the level being gained); rounded after, never below 1 XP
    const fade = this._shoreFadeOn && e.zone === 0 && typeof MMZones !== 'undefined' && MMZones.shoreFade ? MMZones.shoreFade(this.save.level, 0) : 1;
    const xpRaw = RM_XP[e.type] * (1 + 0.1 * Math.max(0, this.run.wave - 1)) * (e.xpMul || 1) * this.stats.xp;
    let xpGain = fade < 1 ? Math.max(1, Math.round(xpRaw * fade)) : Math.round(xpRaw);
    // ID-68 first-level floor: a Lv 1 hero still not levelled after 15 s of world play gets, from the next Shore kill, just enough XP to
    // reach Lv 2 (never more: the bar lands on the level, no overflow). Through this same kill path (same +xp text, same level-up banner).
    // Lv 1 is the only level it can touch, so the hero's own level is the "used" record: no new save key. ?lvfloor=0 turns it off.
    if (this._lvFloorOn && this.mode === 'world' && !this.dungeon && !this.team && e.zone === 0 && this.save.level === 1 && this.clock >= RM_LV_FLOOR_S) {
      const need = rmXpNeeded(1) - this.save.xp;
      if (need > xpGain) { xpGain = need; this.lvFloorUsed += 1; }
    }
    this._gainXp(xpGain);
    if (fade < 1 && !this._shoreFadeToast) { this._shoreFadeToast = true; this._notice('The Midlands has better prey', '#ffe27a'); } // once per session, no number
    if (this.mode !== 'world' && this.rng() < RM_BAG_CHANCE) this.dropBag(e.x, e.y, this.rollRarity()); // a world rolls its own zone drops (onEnemyKilled)
    this.shake = Math.max(this.shake, 3);
    this.saveSoon(); // review F16: a splash that kills 8 in one frame persists once (a bag pickup, wave or death that follows persists at once anyway)
    if (this.dungeon) this.dungeon.onKill(e);
    if (this.onEnemyKilled) this.onEnemyKilled(e);
  }

  // ---------- G11 player splash (MMSplash kernel, GEAR-DROPS-BUILD-PLAN section d) ----------
  // The splash spec of one of YOUR bolts (never a partner's, a guest's, a duel's or a lobbed one), or null. A splash style (`bow_blast` ...) uses its
  // own {r, frac, inner, edge, max} plus the `blast` affix px; any other bolt splashes only with `blast` ({r 24 + px, frac .30, max 3}, from _calcStats).
  // Reuses one object (no per-hit allocation).
  _splashSpec(b) {
    if (!RM_SPLASH_ON || b.own || b.lb || (this.team && (this.team.isPvp || this.role === 'guest'))) return null;
    const st = this.stats, o = this._spS || (this._spS = { r: 0, frac: 0, inner: 0.35, edge: 0.5, max: 0 });
    const ws = b.ws && b.ws.splash && b.ws.splash.r > 0 ? b.ws.splash : null;
    if (ws) {
      const b0 = MMSplash.BLAST ? MMSplash.BLAST.R0 : 24, px = st.splashR > b0 ? st.splashR - b0 : 0; // the `blast` affix widens a splash style by its px and adds its share growth
      o.r = Math.min(MMSplash.MAX_R, ws.r + px); o.frac = Math.min(MMSplash.MAX_FRAC, ws.frac + (px > 0 && MMSplash.BLAST ? Math.max(0, st.splashFrac - MMSplash.BLAST.F0) : 0)); o.inner = ws.inner; o.edge = ws.edge; o.max = ws.max;
    } else if (st.splashFrac > 0 && st.splashR > 0 && st.splashMax > 0) {
      const BL = MMSplash.BLAST; o.r = Math.min(MMSplash.MAX_R, st.splashR); o.frac = st.splashFrac; o.inner = BL ? BL.INNER : MMSplash.DEF_INNER; o.edge = BL ? BL.EDGE : MMSplash.DEF_EDGE; o.max = st.splashMax;
    } else return null;
    return o.frac > 0 && o.max > 0 ? o : null;
  }
  // Splash around (x, y) after a primary hit on enemy `skip` for `hit` damage (crit included; each target's own status mods apply in _hitEnemy).
  // The nearest `max` (<= 6) active hostile enemies inside r take hit x frac x falloff; partners, the player, drifters and inactive pool slots never do
  // (only this.enemies is searched). A splashed enemy rolls the bolt's onHit status (or the venom bleed) at chance x its share. Returns the count.
  _splashAt(b, x, y, skip, hit, sp) {
    const E = this.enemies, n = E.length;
    if (!this._spX || this._spX.length < n) { const c = Math.max(64, n); this._spX = new Float32Array(c); this._spY = new Float32Array(c); this._spR = new Float32Array(c); this._spOk = new Uint8Array(c); this._spOut = new Int16Array(MMSplash.MAX_TARGETS); this._spD = new Float32Array(MMSplash.MAX_TARGETS); this._spF = new Float64Array(MMSplash.MAX_TARGETS); }
    const xs = this._spX, ys = this._spY, rs = this._spR, ok = this._spOk, out = this._spOut, dd = this._spD;
    for (let i = 0; i < n; i++) { const e = E[i]; const live = !!(e.active && e.hp > 0 && !e.tame); ok[i] = live ? 1 : 0; xs[i] = live ? e.x : 0; ys[i] = live ? e.y : 0; rs[i] = live ? this._er(e) : 0; }
    const k = MMSplash.pick(xs, ys, rs, n, x, y, sp, skip, out, ok);
    for (let j = 0; j < k; j++) dd[j] = MMSplash.dist[j]; // copied first: nothing below may touch the kernel's scratch
    const ff = this._spF || (this._spF = new Float64Array(MMSplash.MAX_TARGETS)); // P2: each target's falloff (float64: the same numbers as frac() returned)
    if (typeof MMSplash.fracInto === 'function') MMSplash.fracInto(dd, k, sp, ff); else for (let j = 0; j < k; j++) ff[j] = MMSplash.frac(dd[j], sp);
    let tot = 0, cnt = 0;
    for (let j = 0; j < k; j++) {
      const e = E[out[j]]; if (!e || !e.active) continue;
      const f = ff[j], dmg = hit * sp.frac * f;
      if (!(dmg > 0)) continue;
      if (b.ws && b.st > 0) this._wpnStatus(b, e, sp.frac * f); else if (this.stats.venom > 0) this._venomBleed(e, sp.frac * f);
      this._hitEnemy(e, dmg, false, true);
      tot += dmg; cnt++;
    }
    this.splashN = (this.splashN || 0) + 1; // test hooks; P2: lastSplash is one reused object (no per-hit allocation)
    const L = this.lastSplash || (this.lastSplash = { x: 0, y: 0, r: 0, n: 0, dmg: 0 }); L.x = x; L.y = y; L.r = sp.r; L.n = cnt; L.dmg = Math.round(tot * 100) / 100;
    if (++this._spFrame <= RM_SPLASH_FX) this._splashFx(x, y, sp.r, cnt, tot);
    return cnt;
  }
  // A `venom` bleed (3 s) on an enemy hit by a bolt whose style has no status of its own, at venom x scale (scale = its share on a splashed enemy).
  _venomBleed(e, scale) {
    if (!e || !e.active || !(this.stats.venom > 0)) return false;
    if (this.rng() >= Math.min(1, this.stats.venom * scale)) return false;
    return this.applyStatus(e, 'bleed', RM_VENOM_ST); // P2: a constant opts object (applyStatus only reads it)
  }
  // The ring (b29 `fx_splash_ring` art when loaded and two effect slots are free, else a cached code-drawn ring), the b18 small explosion for big
  // splashes (r >= 40, >= 4 free slots, never with reduced motion) and one combined orange number ("2.4 ×3"), rate-limited.
  _splashFx(x, y, r, cnt, tot) {
    const free = this._fxPool ? RM_FX_MAX - this.fxLive() : 0;
    const fo = this._spFxO || (this._spFxO = { w: 0 }); // P2: one reused fxPlay option object (fxPlay copies what it reads)
    fo.w = Math.max(24, r * 2);
    const art = free >= 2 && this._fx && this._fx.has('fx_splash_ring') && this.fxPlay('fx_splash_ring', x, y, fo);
    if (art) this.splashArtN = (this.splashArtN || 0) + 1; else this._splashRing(x, y, r);
    if (r >= RM_SPLASH_BOOM_R && free >= 4 && !this._reduced && this._fx && this._fx.has('fx_explosion_small')) { fo.w = Math.max(64, r * 1.8); this.fxPlay('fx_explosion_small', x, y, fo); }
    const gap = this._lowGfx() ? RM_SPLASH_TXT_GAP * RM_LOW_TXT_MUL : RM_SPLASH_TXT_GAP; // P2: the low graphics tier shows fewer splash numbers
    if (cnt <= 0 || (this._spTxtT !== undefined && this._stT - this._spTxtT < gap)) return;
    let live = 0; for (let i = 0; i < this.texts.length; i++) if (this.texts[i].active) live++;
    if (live > RM_SPLASH_TXT_MAX) return;
    this._spTxtT = this._stT;
    this._floatText(x, y - 20, this._numTxt(Math.round(tot / cnt * 10) / 10, cnt), RM_SPLASH_COL);
  }
  _splashRing(x, y, r) {
    const P = this._spRings || (this._spRings = Array.from({ length: RM_SPLASH_RINGS }, () => ({ active: false, x: 0, y: 0, r: 0, t: 0, dur: 0.18 })));
    let q = P[0];
    for (let i = 0; i < P.length; i++) { if (!P[i].active) { q = P[i]; break; } if (P[i].t > q.t) q = P[i]; }
    q.active = true; q.x = x; q.y = y; q.r = r; q.t = 0; q.dur = this._reduced ? 0.15 : 0.18;
    this.splashRingN = (this.splashRingN || 0) + 1;
  }
  _splashRingTick(dt) { const P = this._spRings; if (!P) return; for (let i = 0; i < P.length; i++) { const q = P[i]; if (q.active) { q.t += dt; if (q.t >= q.dur) q.active = false; } } }
  // Code ring: one canvas per 8 px radius bucket (MMFxDraw.makeCache key `splash:<bucket>:<hex>`), blitted 0.6r -> r over 0.18 s; reduced motion: static.
  _drawSplashRings(g) {
    const P = this._spRings; if (!P) return;
    for (let i = 0; i < P.length; i++) {
      const q = P[i]; if (!q.active) continue;
      const k = this._reduced ? 1 : 0.6 + 0.55 * Math.min(1, q.t / q.dur), rr = q.r * k; // cycle 27: the ring overshoots to 1.15 r (a blast wave), calm with reduced motion
      const cv = this._splashCanvas(q.r);
      g.globalAlpha = Math.max(0, 1 - q.t / q.dur) * (this._reduced ? 0.9 : 1);
      if (cv) g.drawImage(cv, q.x - rr, q.y - rr, rr * 2, rr * 2);
      else { g.strokeStyle = RM_SPLASH_COL; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y, rr, 0, Math.PI * 2); g.stroke(); }
      g.globalAlpha = 1;
    }
  }
  _splashCanvas(r) {
    if (typeof MMFxDraw === 'undefined' || typeof MMFxDraw.makeCache !== 'function') return null;
    if (!this._spCache) this._spCache = MMFxDraw.makeCache(MMFxDraw.defaultCreate, 16);
    const bk = Math.max(1, Math.min(10, Math.ceil(r / 8))), S = bk * 16 + 4;
    return this._spCache.get(`splash:${bk}:${RM_SPLASH_COL.slice(1)}`, S, S, (c) => { c.strokeStyle = RM_SPLASH_COL; c.lineWidth = 3; c.beginPath(); c.arc(S / 2, S / 2, S / 2 - 3, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 0.4; c.fillStyle = RM_SPLASH_COL; c.fill(); c.globalAlpha = 1; });
  }

  // ---------- ID-06 assist (MMAssist, device pref 'mm-assist'): damage taken + aim help. Assisted runs still record bests, tagged ----------
  _assistOn() { return typeof MMAssist !== 'undefined' && !!MMAssist && typeof MMAssist.read === 'function'; }
  _assistPref() { try { return MMAssist.read(localStorage); } catch (e) { return { dmg: 100, aim: 0 }; } }
  assistInfo() { const a = this._assistOn() ? this._assistPref() : { dmg: 100, aim: 0 }; return { dmg: a.dmg, aim: a.aim, cone: this._aimCone || 14, runAssisted: !!(this.run && this.run.assisted), bestWaveA: !!this.save.bestWaveA, bossBestTA: !!this.save.bossBestTA }; }
  // A new best keeps the run's tag; an unassisted run that ties the best clears it (the same score, now without assist).
  _setBestWave(w) {
    const sv = this.save; const as = !!(this.run && this.run.assisted);
    if (w > sv.bestWave) { sv.bestWave = w; if (as) sv.bestWaveA = 1; else delete sv.bestWaveA; } else if (w > 0 && w === sv.bestWave && !as) delete sv.bestWaveA;
  }
  _setBossBest(t) { const sv = this.save; sv.bossBestT = t; if (this.run && this.run.assisted) sv.bossBestTA = 1; else delete sv.bossBestTA; }

  _hitPlayer(dmg) {
    const p = this.player;
    const src = this._hitSrc; this._hitSrc = null; // set only by an enemy bolt; lava, slams and duel shots leave it null
    if (this.down) return; // already down: hazards must not reset the revive
    if (this.shield.hits > 0) { // Shield soaks the hit
      this.shield.hits -= 1; p.iframes = 0.25; this._burst(p.x, p.y, '#8fe9ff', 6, 140); this._floatText(p.x, p.y - 22, 'blocked', '#8fe9ff'); return;
    }
    let tk = this.buffTaken > 0 && this.buffTaken < 1 ? this.buffTaken : 1; // additive timed buff (world shrine of Warding)
    if (p._stm) tk = Math.max(0.5, Math.min(1.5, tk * p._stm.taken)); // status mods (armored / armorBroken / curse), capped 0.5..1.5
    if (tk !== 1) dmg = Math.max(1, Math.round(dmg * tk));
    let hpFloor = 0; // b08-r2-04: the first-run coach may soften hits ({ mult, floor }) so a new player never falls before they have played
    if (typeof this.hurtGuard === 'function') { let g = null; try { g = this.hurtGuard(dmg); } catch (e) { g = null; } if (g) { if (g.mult > 0 && g.mult < 1) dmg = Math.max(1, Math.round(dmg * g.mult)); if (g.floor > 0) hpFloor = Math.min(p.hp, g.floor); } }
    if (this._assistOn() && !(this.team && this.team.isPvp)) { // ID-06 damage taken (device pref mm-assist, read per hit so Settings apply at once; never in a duel)
      const as = this._assistPref();
      if (MMAssist.isAssisted(as)) { dmg = MMAssist.scaleDamage(dmg, as); this.run.assisted = true; }
    }
    p.hp = Math.max(hpFloor, p.hp - dmg);
    if (this._hitPauseOn && !this._reduced && dmg >= RM_HIT_PAUSE_FRAC * (this.stats.maxHp || 1)) this._hitPauseAt = this._lastT || 0; // ID-14: draw-only hold (see _loop)
    this._heroHurtAt = performance.now() / 1000; this._gHurtT = this._stT; // _gHurtT: game time of the last hit (G8 regen waits 3 s)
    this._snd('hurt');
    p.iframes = this.stats.iframes;
    this.flash = 1; this.shake = Math.max(this.shake, 8);
    this._burst(p.x, p.y, '#ff6f91', 8, 160);
    this._floatText(p.x, p.y - 22, `-${dmg}`, '#ff6f91');
    this._syncHud();
    if (p.hp <= 0) { this._felledBy = src ? this._boltOwnerName(src) : ''; this._downOrDie(); }
  }

  // cyc7 L: display name of the enemy that fired a bolt (fields written in fireEnemyBullet): the boss's own name, else the creature art id
  // made readable ('frost_wolf' -> 'Frost Wolf'), else the base kind (Whirler / Sniper / Burster). '' = unknown owner (no row on the card).
  _boltOwnerName(b) {
    if (!b || !b.ok) return '';
    if (typeof b.on === 'string' && b.on) return b.on.slice(0, 40);
    if (typeof b.oa === 'string' && b.oa) return b.oa.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ').slice(0, 40);
    const d = RM_ENEMIES[b.ok]; return d ? d.name : '';
  }

  // With a living partner you go down (they can revive you); alone, or when both are down, the run ends.
  _downOrDie() {
    const t = this.team;
    if (t && t.isPvp) { this.down = true; this.player.hp = 0; this._syncHud(); t.duelCheck(); return; } // the host is out: when their whole side is down the round is lost
    if (t && this.role === 'host' && t.partner && t.partner.ready && !t.partner.down) {
      this.down = true; this.reviveT = 0; this.player.hp = 0;
      this._showBanner('You are down — your partner can revive you!', 2.2);
      this._syncHud();
    } else if (t && this.role === 'host') this._teamWipe();
    else this._die();
  }

  _waveCleared() {
    const bonus = 5 * this.run.wave;
    this.run.shards += bonus; this.save.shards += bonus;
    this._setBestWave(this.run.wave);
    this.onSave(this.save);
    this.state = 'banner';
    this.nextWaveIn = RM_WAVE_PAUSE;
    this.eBullets.forEach((b) => { if (b.active) { b.active = false; this._burst(b.x, b.y, '#8fe9ff', 1, 40); } }); // clearing a wave pops the leftover bolts
    this._showBanner(`Wave ${this.run.wave} cleared!  +${bonus} 💎`, RM_WAVE_PAUSE - 0.2, true);
    if (this.team) this.team.ev('rew', [bonus, 0, 'wave']);
    if (this.team) this.team.ev('clr', []);
    if (this.down) this._revive(0.4);
    if (this.team && this.team.partner && this.team.partner.down) { const pp = this.team.partner; pp.down = false; pp.reviveT = 0; pp.hp = Math.ceil(pp.maxHp * 0.4); pp.iframes = 1.5; }
    this._burst(this.W / 2, this.H / 2, '#ffe27a', 24, 280);
    this._syncHud();
  }

  // Falling costs nothing. Instead you keep a Survivor's Cache: one item whose rarity grows with the wave you reached.
  // Deterministic (no randomness): the item cycles with your falls so repeat runs bring variety.
  _deathBonus() {
    const sv = this.save; const w = Math.max(1, this.run.wave);
    // G-09 (owner default O-06): the Survivor's cache needs effort: 3+ kills or 60 s alive since the last cache (shards are still never lost).
    // Counted per page visit (kills from save.kills, time from _cacheAliveT, which _update adds while you play).
    const kills = (sv.kills | 0) - (typeof this._cacheKAt === 'number' ? this._cacheKAt : (sv.kills | 0) - (this.run.kills | 0));
    if (kills < RM_CACHE_KILLS && (this._cacheAliveT || 0) < RM_CACHE_ALIVE_S) {
      this._cacheKAt = sv.kills | 0; this._cacheAliveT = 0;
      return { id: '', rarity: 0, text: 'no cache this time (3 kills or a minute alive earns one)', n: 0 };
    }
    this._cacheKAt = sv.kills | 0; this._cacheAliveT = 0;
    const rarity = w >= 6 ? 2 : w >= 3 ? 1 : 0;
    const def = RM_BASE_ITEMS[(sv.deaths + w) % RM_BASE_ITEMS.length]; const rar = RM_RARITIES[rarity];
    let text;
    let n = 0;
    if (sv.items.length >= RM_BACKPACK) { sv.shards += rar.sell; text = `pack full, cache sold +${rar.sell} 💎`; } else { n = sv.nextUid++; sv.items.push(rmTagged({ n, id: def.id, r: rarity })); text = `cache: ${def.icon} ${rar.name} ${def.name}`; }
    return { id: def.id, rarity, text, n }; // n = backpack uid of the cache item (0 = sold)
  }

  // ---------- shop ----------

  // Offers: every item at each rarity your best wave has unlocked, priced at sell value x RM_SHOP_MULT. Fixed stock, no luck.
  shopStock() {
    const best = this.save.bestWave; const out = []; const wc = this._worldCopy(); const lv = this.save.level;
    RM_RARITIES.forEach((rar, r) => { if (r < RM_SHOP_UNLOCK.length && (best >= RM_SHOP_UNLOCK[r] || (wc && lv >= RM_SHOP_UNLOCK_LV[r]))) RM_BASE_ITEMS.forEach((def) => out.push({ id: def.id, r, price: rmShopPrice(r) })); });
    // S12: with an active hero, the styled weapons of the hero's family at the same unlocked rarities (never Epic), sell value x RM_SHOP_MULT.
    const fam = RM_WPN_ITEMS.length && this.heroClass() && typeof MMWeapons !== 'undefined' ? MMWeapons.familyOf(this.heroClass()) : null;
    if (fam) {
      const rs = []; out.forEach((o) => { if (rs.indexOf(o.r) < 0) rs.push(o.r); });
      rs.forEach((r) => RM_WPN_ITEMS.forEach((def) => { if (def.family === fam) out.push({ id: def.id, r, price: rmShopPrice(r) }); }));
    }
    // Armour: the hero's armour family. The tier follows the rarity unlock (Common t1, Uncommon t3, Rare t5 = bands 1/2/3, gates 1/4/8), never Epic,
    // and a row shows only once the hero level meets that tier's gate, so a bought piece can always be worn. Same price rule as every other row.
    const af = RM_GEAR_ON && this.heroClass() && MMGear.armorFamilyOf ? MMGear.armorFamilyOf(this.heroClass()) : null;
    const ids = af && MMGear.ARMOR_IDS && MMGear.ARMOR_IDS[af] ? MMGear.ARMOR_IDS[af] : null;
    if (ids) {
      const rs = []; out.forEach((o) => { if (rs.indexOf(o.r) < 0) rs.push(o.r); });
      const hl = this.heroGateLevel();
      rs.forEach((r) => { const t = r * 2 + 1; const aid = ids[r]; const row = MMGear.TIERS && MMGear.TIERS[t - 1]; if (aid && RM_ITEM_BY_ID[aid] && row && hl >= row.gate) out.push({ id: aid, r, price: rmShopPrice(r), t }); });
    }
    return out;
  }

  buy(id, r) {
    const sv = this.save;
    if (!Object.prototype.hasOwnProperty.call(RM_ITEM_BY_ID, id) || !Number.isInteger(r) || r < 0 || r >= RM_RARITIES.length) return false;
    if (!this.shopStock().some((o) => o.id === id && o.r === r)) return false;
    const price = rmShopPrice(r);
    if (sv.shards < price || sv.items.length >= RM_BACKPACK) return false;
    sv.shards -= price; sv.items.push(rmTagged(RM_ITEM_BY_ID[id].arm ? { n: sv.nextUid++, id, r, t: r * 2 + 1 } : { n: sv.nextUid++, id, r }));
    if (rmShopPinGet() === `${id}:${r}`) { rmShopPinSet(null); this._pinKey = ''; } // ID-56: the goal is bought, the pin clears silently
    this.displayShards = sv.shards;
    this._snd('pickup');
    this._itemText2(this.player.x, this.player.y - 24, id, r, RM_ITEM_BY_ID[id].name, RM_ITEM_BY_ID[id].icon, RM_RARITIES[r].color);
    this.onSave(sv); this._syncHud(); this.renderShop();
    return true;
  }

  setShop(on) { if (on && this.team && this.team.isPvp) return; this._panel(on ? 'shop' : null); } // a duel is fought with identical stats: no shopping

  _ensureShopDom() {
    if (this._shopDom) return this._shopDom;
    const ov = document.getElementById('realm-overlay'); if (!ov) return null;
    const wrap = document.createElement('div');
    wrap.id = 'realm-shop'; wrap.className = 'hidden'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', 'Shop');
    wrap.style.cssText = 'position:absolute;inset:0;background:rgba(8,3,18,0.85);display:none;align-items:center;justify-content:center;padding:12px;z-index:3';
    wrap.innerHTML = '<div class="realm-bp-card"><div class="realm-bp-head"><strong>🛒 Shop</strong><button id="realm-shop-close" type="button" aria-label="Close shop">✖</button></div><div id="realm-shop-body"></div></div>';
    ov.appendChild(wrap);
    wrap.querySelector('#realm-shop-close').addEventListener('click', () => this.setShop(false));
    wrap.querySelector('#realm-shop-body').addEventListener('click', (e) => {
      const pb = e.target.closest('button[data-pin]'); if (pb) { this._togglePin(pb.dataset.pin); return; }
      const btn = e.target.closest('button[data-buy]'); if (!btn) return;
      this._shopTap(btn.dataset.buy, Number(btn.dataset.r));
    });
    const bpBody = document.getElementById('realm-backpack-body'); // the backpack carries a Shop button (the HUD row is full on phones); V works too
    if (bpBody) bpBody.addEventListener('click', (e) => {
      if (e.target.closest('button[data-open-shop]')) { this.setShop(true); return; }
      const no = e.target.closest('button[data-combine-no]'); if (no) { this._cbAsk = 0; this.renderBackpack(); return; } // cycle 25: the combine "Sure?" step
      const yes = e.target.closest('button[data-combine-yes]'); if (yes) { const u = Number(yes.dataset.combineYes); this._cbAsk = 0; this.combine(u); return; }
      const cb = e.target.closest('button[data-combine]');
      if (cb) { const u = Number(cb.dataset.combine); if (this.combinePerType() && this._cbAsk !== u && this.combineNeedsConfirm(u).length) { this._cbAsk = u; this.renderBackpack(); return; } this._cbAsk = 0; this.combine(u); }
    });
    return (this._shopDom = wrap);
  }

  // cyc6: a tap on a Buy always answers in the panel (a refused Buy used to be a silent `disabled` button that looked live).
  _shopTap(id, r) {
    const sv = this.save; const def = RM_ITEM_BY_ID[id]; const rar = RM_RARITIES[r];
    // cyc9 S: an id / rarity that does not resolve (a stale or edited button) used to return here with no answer at all
    if (!def || !rar) { this._shopMsg = 'That is not for sale right now.'; this.renderShop(); return false; }
    const price = rmShopPrice(r); const n0 = sv.items.length;
    const ok = this.buy(id, r);
    // cyc9 S: buy() persists through _persist; when that write fails (storage full or blocked) the only warning was a canvas notice drawn
    // BEHIND this 85% overlay, so the panel said "Bought" while the buy would be gone after a reload. Say it here; the next good save writes it.
    const unsaved = ok && this.saveOk === false ? ' Not saved yet: browser storage is full or blocked, so it is kept for this visit until a save works.' : '';
    this._shopMsg = ok ? `Bought ${rar.name} ${def.name}: it is in your backpack (${sv.items.length} / ${RM_BACKPACK}).${unsaved}`
      : n0 >= RM_BACKPACK ? 'Your backpack is full: sell or combine something first.'
        : sv.shards < price ? `You need ${price - sv.shards} more 💎 for the ${rar.name} ${def.name}.` : 'That is not for sale right now.';
    this.renderShop();
    const again = document.querySelector(`#realm-shop-body button[data-buy="${def.id}"][data-r="${r}"]`); // the re-render dropped focus: keep keyboard / pad users on the same row
    if (again && this._shopDom && !this._shopDom.contains(document.activeElement)) { try { again.focus({ preventScroll: true }); } catch (e) { /* focus is cosmetic */ } }
    return ok;
  }

  // ID-56: the pinned offer, checked against today's stock. A pin that is no longer in stock clears itself, silently.
  // -> null or { id, def, rar, price, need } (need 0 = ready to buy).
  _shopPin(clear) {
    const pid = rmShopPinGet(); if (!pid) return null;
    const o = this.shopStock().find((x) => `${x.id}:${x.r}` === pid);
    if (!o) { if (clear) rmShopPinSet(null); return null; } // cleared only when the shop itself is drawn without it (the HUD just shows nothing)
    return { id: pid, def: RM_ITEM_BY_ID[o.id], rar: RM_RARITIES[o.r], price: o.price, need: Math.max(0, o.price - this.save.shards) };
  }

  _togglePin(pid) {
    rmShopPinSet(rmShopPinGet() === pid ? null : pid); // one pin: another star moves it, the lit star clears it
    this._pinKey = ''; this.renderShop(); this._syncHud();
    const again = document.querySelector(`#realm-shop-body button[data-pin="${pid}"]`);
    if (again) { try { again.focus({ preventScroll: true }); } catch (e) { /* focus is cosmetic */ } }
  }

  renderShop() {
    const root = document.getElementById('realm-shop-body'); if (!root) return;
    const sv = this.save; const full = sv.items.length >= RM_BACKPACK;
    const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const pin = this._shopPin(true);
    const goal = pin ? `<div class="rm-pin-goal">★ ${pin.need > 0 ? `Saving for ${esc(pin.rar.name)} ${esc(pin.def.name)}: ${pin.need} more 💎` : `${esc(pin.rar.name)} ${esc(pin.def.name)}: ready to buy`}</div>` : '';
    let html = `<div class="realm-bp-count rm-shop-top">You have ${rmCompact(sv.shards)} 💎 · ${sv.items.length} / ${RM_BACKPACK} items${full ? ' · backpack full' : ''}${goal}<div id="realm-shop-msg" role="status" aria-live="polite">${esc(this._shopMsg || '')}</div></div><ul id="realm-bp-list" class="rm-shop-list">`;
    this.shopStock().forEach((o) => {
      const pid = `${o.id}:${o.r}`; const on = !!pin && pin.id === pid;
      const def = RM_ITEM_BY_ID[o.id]; const rar = RM_RARITIES[o.r]; const can = sv.shards >= o.price && !full;
      const why = full ? 'backpack full' : can ? '' : `need ${o.price - sv.shards} more shards`; // not `disabled`: a dead button swallows the tap, this one answers it
      const star = `<button type="button" class="rm-pin" data-pin="${pid}" aria-pressed="${on}" aria-label="${on ? 'Stop saving for' : 'Save for'} ${rar.name} ${def.name}">${on ? '★' : '☆'}</button>`;
      html += `<li${on ? ' class="rm-pinned"' : ''}><span class="nm" style="color:${rar.color}">${this._icon(def)} ${def.name}</span><span class="rar">${rar.name}</span><span class="st">${this._itemText(o.t ? { id: o.id, r: o.r, t: o.t } : { id: o.id, r: o.r })}</span>${star}<button type="button" class="eq${can ? '' : ' off'}" data-buy="${def.id}" data-r="${o.r}"${can ? '' : ' aria-disabled="true"'} aria-label="Buy ${rar.name} ${def.name} for ${o.price} shards${why ? ` (${why})` : ''}">Buy ${o.price}💎</button></li>`;
    });
    let foot = '';
    if (this._worldCopy()) { const nr = RM_SHOP_UNLOCK_LV.findIndex((l, r) => sv.level < l && sv.bestWave < RM_SHOP_UNLOCK[r]); if (nr > 0) foot = `Reach level ${RM_SHOP_UNLOCK_LV[nr]} to unlock ${RM_RARITIES[nr].name} gear.`; } else {
      const nextR = RM_SHOP_UNLOCK.findIndex((w) => sv.bestWave < w);
      if (nextR > 0) foot = `Reach wave ${RM_SHOP_UNLOCK[nextR]} to unlock ${RM_RARITIES[nextR].name} gear.`;
    }
    html += `</ul>${foot ? `<div class="dim">${foot}</div>` : ''}`;
    root.innerHTML = html; this._fixIcons(root);
  }

  _die() {
    this.save.deaths += 1;
    this._setBestWave(this.run.wave - 1);
    const cache = this._deathBonus();
    this._lastCache = cache.text;
    if (this.onDeathCache) this.onDeathCache(cache);
    this.lastLoss = 0;
    this.state = 'dead';
    this._syncBoss(); // b01-07: hide the boss bar with the fall
    this.deadT = 2.6;
    this._snd('death'); // CHIP-AUDIO: the fall jingle (MMChip voice; old sfx.js recipes skip unknown names)
    this.shake = 14;
    this._burst(this.player.x, this.player.y, '#ff6f91', 30, 300);
    this._deathZone = this._worldCopy() ? this._zoneLabel() : '';
    const dg = this.dungeon && this.dungeon.api && typeof this.dungeon.api.fellText === 'string' ? this.dungeon.api.fellText : ''; // G-24 (b03-14): "You fell in the Crypt", no "wave" in a dungeon
    const fb = this._felledBy ? `  ·  felled by ${this._felledBy}` : ''; // cyc7 L: appended last, so every older banner match still holds
    this._showBanner(dg ? `${dg}…  no 💎 lost — ${cache.text}  ·  ${this.run.kills} kill${this.run.kills === 1 ? '' : 's'}, +${this.run.shards} 💎 this run${this.run.assisted ? '  ·  Assisted' : ''}${fb}` : `You fell in the Realm…  no 💎 lost — ${cache.text}  ·  ${this._deathZone ? `in ${this._deathZone}` : `wave ${Math.max(1, this.run.wave)}`}, ${this.run.kills} kill${this.run.kills === 1 ? '' : 's'}, +${this.run.shards} 💎 this run${this.run.assisted ? '  ·  Assisted' : ''}${fb}`, 2.6);
    this.onSave(this.save);
    this._syncHud();
  }

  // ---------- XP, levels, loot ----------

  _gainXp(n) {
    const sv = this.save;
    if (sv.level >= RM_MAX_LEVEL || n <= 0) return;
    sv.xp += n;
    this._floatText(this.player.x, this.player.y - 34, `+${n} xp`, '#c9a7ff');
    let up = false;
    while (sv.level < RM_MAX_LEVEL && sv.xp >= rmXpNeeded(sv.level)) { sv.xp -= rmXpNeeded(sv.level); sv.level += 1; up = true; }
    if (sv.level >= RM_MAX_LEVEL) sv.xp = 0;
    if (up) this._levelUp();
    if (up) this.onSave(this.save); else this.saveSoon(); // review F16: plain xp rides the coalesced kill save; a level-up persists at once
    this._syncHud();
  }

  _levelUp() {
    this._snd('levelup');
    const before = this.stats.maxHp;
    this.markStatsDirty(); this._calcStats();
    const p = this.player;
    p.hp = Math.min(this.stats.maxHp, p.hp + Math.round(this.stats.maxHp * 0.3) + (this.stats.maxHp - before)); // a level heals a bit and the new max HP is free
    this.shake = Math.max(this.shake, 4);
    this._burst(p.x, p.y, '#ffe27a', 28, 260);
    if (this._fxPool) this.fxPlay('fx_levelup', p.x, p.y, { follow: true, w: 112, oy: -8 });
    const unlocked = [0, 1, 2, 3].map((i) => this._ab(i)).filter((a) => a.level === this.save.level);
    this._showBanner(`Level ${this.save.level}!${unlocked.length ? `  ${unlocked[0].icon} ${unlocked[0].name} unlocked` : ''}`, 2);
    this._syncAbilities();
  }

  rollRarity() {
    const w = this.run.wave;
    const r = this.rng();
    const rare = Math.min(0.2, 0.02 + 0.02 * w); const unc = Math.min(0.4, 0.15 + 0.04 * w);
    return r < rare ? 2 : r < rare + unc ? 1 : 0;
  }

  // gear (optional): { t, a?, sig? } of a tiered drop; null otherwise (pooled bags are reused, so a classic bag never keeps an earlier drop's tier, review F9).
  dropBag(x, y, rarity, itemId, worldLoot, gear) {
    const b = this._take(this.bags);
    if (!b) return null;
    b.active = true; b.x = x; b.y = y; b.t = 0; b.r = rarity; b.gear = gear && typeof gear === 'object' && !Array.isArray(gear) ? gear : null;
    b.tier = worldLoot?.tierIndex;
    b.lifetime = worldLoot?.lifetime || Infinity;
    b.id = this._wpnDrop(itemId || RM_BASE_ITEMS[Math.floor(this.rng() * RM_BASE_ITEMS.length)].id, worldLoot);
    const a = this.rng() * Math.PI * 2; b.vx = Math.cos(a) * 60; b.vy = Math.sin(a) * 60;
    if (this._fxPool) this.fxPlay('fx_loot_spawn', x, y, { w: 48 });
    if (rarity >= 2) this._snd('bag_rare'); // SF1 cue: a Rare-or-better bag appears (MMSfx rate-limits it)
    return b;
  }

  // Styled weapon drops (S12): in a world or dungeon run with an active hero, a rolled classic weapon (Spark / Quickfire Wand) becomes a
  // `wpn_<style>` item with a chance that grows with the bag tier; MMWeaponItems.dropItem picks it (70% the hero's family, 30% any).
  // Seeded (_wpnRng), rarity unchanged. Classic waves, duels, no hero, ?weapons=0 or a page without mm-weapon-items.js: the id is unchanged.
  _wpnDrop(id, worldLoot, rng) { // `rng` (optional function) replaces the shared _wpnRng stream, e.g. a per-chest seeded stream
    if (!RM_WPN_ITEMS.length || !(worldLoot || this.dungeon) || (this.team && this.team.isPvp) || typeof MMWeaponItems === 'undefined') return id;
    const def = RM_ITEM_BY_ID[id], cls = this.heroClass();
    if (!def || def.slot !== 'weapon' || def.wpn || !cls) return id;
    const tier = worldLoot && Number.isFinite(worldLoot.tierIndex) ? Math.max(0, Math.min(4, worldLoot.tierIndex)) : 1;
    const R = typeof rng === 'function' ? rng : this._wpnRng;
    if (R() >= Math.min(0.85, 0.45 + 0.1 * tier)) return id;
    let w = null; try { w = MMWeaponItems.dropItem(R, cls); } catch (e) { w = null; }
    return typeof w === 'string' && RM_ITEM_BY_ID[w] && RM_ITEM_BY_ID[w].wpn ? w : id;
  }

  // Picks an item up. A full backpack sells it on the spot for shards.
  // gear (optional, additive): { t, a?, sig? } of a tiered drop. The entry is built WITH them before onItem (the stash record) and the save write, so no
  // T0 copy of a tiered drop ever reaches storage or the stash (review F2). Cleaned like a stored item (rmCleanGear / rmCleanSig).
  // G-04 (b02-04/05, owner default O-06): is this drop worth more than a free slot? A tiered drop above the best tier held in its slot, a T12 chase
  // piece, or a signature / relic. Such a drop is never auto-sold by a full pack.
  _fullPackKeeps(id, gear, gt, rarity) {
    if (!gt) { if (!RM_STACK_ON) return false; // the Town page and ?stack=0 keep the old rule (an untiered find is sold on a full pack)
      // cycle 27 fix A (F4): an untiered Rare+ charm / ring waits too when it beats the best rarity held (or worn) in its slot
      const d0 = RM_ITEM_BY_ID[id]; if (!d0 || (d0.slot !== 'charm' && d0.slot !== 'ring')) return false;
      if (!(Number(rarity) >= 2)) return false; // Common / Uncommon charms still sell: only a Rare+ piece better than every one held waits
      let bestR = -1; this.save.items.forEach((x) => { if (x && !x.t && (RM_ITEM_BY_ID[x.id] || {}).slot === d0.slot) bestR = Math.max(bestR, x.r); });
      const eqU = this.save.eq && this.save.eq[d0.slot]; const eqIt = eqU ? this.save.items.find((x) => x.n === eqU) : null; if (eqIt && !eqIt.t) bestR = Math.max(bestR, eqIt.r);
      return Number(rarity) > bestR;
    }
    if (gt >= 12 || (gear && gear.sig)) return true;
    if (RM_GEAR_ON && typeof MMGear !== 'undefined' && typeof MMGear.isSig === 'function' && MMGear.isSig(id)) return true;
    const sl = (RM_ITEM_BY_ID[id] || {}).slot; let best = 0;
    this.save.items.forEach((x) => { if (x && x.t && (RM_ITEM_BY_ID[x.id] || {}).slot === sl) best = Math.max(best, x.t); });
    return gt > best;
  }
  // A HUD toast for the full pack (the banner line, not a faint float text), at most once per 4 s.
  _fullPackToast(text) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (this._fullToastAt && now - this._fullToastAt < 4000) return false;
    this._fullToastAt = now; this.lastFullToast = text; // test hook
    try { this._showBanner(text, 2.5); } catch (e) { /* cosmetic */ }
    return true;
  }
  // collectItem(id, rarity, gear, fromBag) -> true when the drop was taken (into the pack, or sold by a full pack), false when an upgrade waits on the
  // ground for room (G-04). fromBag: the caller keeps its own bag on the ground; otherwise a direct grant (chest, rush) is dropped as a bag at the hero.
  collectItem(id, rarity, gear, fromBag) {
    const sv = this.save; const def = RM_ITEM_BY_ID[id]; const rar = RM_RARITIES[rarity];
    if (sv.items.length >= RM_BACKPACK) {
      // review F11: a full pack sells a tiered drop at its tiered value (rmSellValue, the same price the backpack's Sell button pays), never the classic one
      const gt = gear && typeof gear === 'object' && !Array.isArray(gear) ? rmCleanGear(id, rarity, gear).t : 0;
      if (this._fullPackKeeps(id, gear, gt, rarity)) { // G-04: an upgrade stays on the ground, nothing paid, nothing saved
        this._fullPackToast(`Backpack full: make room for ${def.name} T${gt}`);
        if (!fromBag && this.player) { const b = this.dropBag(this.player.x, this.player.y + 30, rarity, id, null, gear); if (b) { b.id = id; b.vx = 0; b.vy = 0; b.waitRoom = true; } }
        return false;
      }
      this._snd('pickup');
      const val = rmSellValue(gt ? { r: rarity, t: gt } : { r: rarity });
      sv.shards += val; this.lastFullSale = { id, r: rarity, t: gt, shards: val }; // test hook
      const ft = this._floatText(this.player.x, this.player.y - 24, `sold ${def.name} +${val} 💎`, rar.color); if (ft) ft.outline = '#0b0d1a'; // G-04: readable on grass
      this._fullPackToast(`Backpack full: sold ${def.name} +${val} 💎`);
    } else {
      this._snd('pickup');
      const ent = rmTagged({ n: sv.nextUid++, id, r: rarity }); const prevBest = this._bestTierHeld();
      if (gear && typeof gear === 'object' && !Array.isArray(gear)) {
        const g = rmCleanGear(id, rarity, gear);
        if (g.t) { ent.t = g.t; if (g.a) ent.a = g.a; const sg = rmCleanSig(id, g.t, g.a, gear.sig); if (sg) ent.sig = sg; }
      }
      sv.items.push(ent);
      this._itemText2(this.player.x, this.player.y - 24, id, rarity, def.name, def.icon, rar.color);
      this._burst(this.player.x, this.player.y, rar.color, 10, 150);
      if (this.onItem) this.onItem(sv.items[sv.items.length - 1]);
      this._chaseNewItem(ent, prevBest);
    }
    this.onSave(this.save);
    this._syncHud(); if (this.paused) this.renderBackpack();
    return true;
  }

  _updateBags(dt) {
    const p = this.player;
    for (let i = 0; i < this.bags.length; i++) {
      const b = this.bags[i];
      if (!b.active) continue;
      if (b.waitRoom && Number.isFinite(b.lifetime) && Math.hypot(p.x - b.x, p.y - b.y) < 240) b.t = Math.min(b.t, Math.max(0.3, b.lifetime - 10)); // G-04: never vanishes while you stand by it
      b.t += dt;
      if (b.t >= b.lifetime) { b.active = false; b.gear = null; b.waitRoom = false; continue; } // review F9: an inactive bag never keeps its tier
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.93; b.vy *= 0.93;
      b.x = Math.max(14, Math.min(this._bw() - 14, b.x)); b.y = Math.max(14, Math.min(this._bh() - 14, b.y));
      const dx = p.x - b.x; const dy = p.y - b.y; const d = Math.hypot(dx, dy) || 1;
      const full = this.save.items.length >= RM_BACKPACK;
      if (b.waitRoom && !full) b.waitRoom = false; // room again: the bag behaves like any other
      if (b.waitRoom) { // G-04: an upgrade waiting for room does not drift into you, and does not vanish while you stand near it
        if (d < 20 && !this.down) this._fullPackToast(`Backpack full: make room for ${(RM_ITEM_BY_ID[b.id] || {}).name || 'this item'}`);
        continue;
      }
      if (b.t > 0.4 && d < 110) { const k = (230 * dt) / d; b.x += dx * k; b.y += dy * k; } // bags drift toward you
      if (b.t > 0.25 && d < 20 && !this.down) { // the tier goes INTO the pickup (a full pack sells it at its tiered value, review F11)
        const g = b.gear; b.active = false;
        if (this.collectItem(b.id, b.r, g || undefined, true) === false) { b.active = true; b.waitRoom = true; continue; } // G-04: kept on the ground, tier and all
        b.gear = null; continue;
      }
      const q = this.team && this.role === 'host' && this.team.partner && this.team.partner.ready && !this.team.partner.down ? this.team.partner : null;
      // `loot` stays [id, r] (the wire format never carries t / a / sig). Review F9, the choice: a TIERED bag (b.gear) is never handed to a partner at all, so a
      // T12 can never arrive there as a T0 copy and soulbound gear never crosses; each seat rolls its own tiered drops locally (seeded per seat). Armor too.
      if (q && b.t > 0.25 && !b.gear && !RM_ARM_ID.test(b.id) && Math.hypot(q.x - b.x, q.y - b.y) < 20) { b.active = false; this.team.ev('loot', [b.id, b.r], 1); }
    }
  }

  // ---------- abilities ----------

  abilityUnlocked(i) { return this.save.level >= this._ab(i).level; }

  cast(i) {
    if (!this.active || this.state === 'dead' || this.paused) return false;
    this._wake(); // ID-51: an ability press is play input
    const ab = this._ab(i);
    if (!ab || !this.abilityUnlocked(i) || this.abilityCd[i] > 0) return false;
    if (this.team && this.team.isPvp && ab.id !== 'dash') return false; // duels allow only the Dash
    const f = this._focusSync(); let paid = null; // FO2: short on focus = the bar flashes and nothing is cast (the cooldown is not started)
    if (f) { paid = MMFocus.spend(f, RM_FOCUS_ID[ab.id] || 'signature'); if (!paid.ok) { this._focusShort(); return false; } }
    const p = this.player;
    if (paid) { this.focus = paid.state; this._focusHud(true); }
    if (ab === this._sigAb) this._castSignature();
    else if (ab.id === 'dash') {
      let dx = this._mx || 0; let dy = this._my || 0;
      if (Math.hypot(dx, dy) < 0.1) { dx = Math.cos(p.aim); dy = Math.sin(p.aim); }
      const len = Math.hypot(dx, dy) || 1;
      this._burst(p.x, p.y, '#8fe9ff', 8, 120);
      const sx0 = p.x, sy0 = p.y;
      const wdm = this.world && this.world.dashMul ? Number(this.world.dashMul()) : 1; const dk = wdm > 0 ? Math.max(0.25, Math.min(3, wdm)) : 1; // B7: a mount's dash scale (1 = unchanged)
      if (this._coll()) { const ns = Math.round(15 * dk); for (let k = 0; k < ns; k++) this._movePlayer((dx / len) * 10, (dy / len) * 10); } // stepwise so a dash cannot tunnel through a wall
      else {
        p.x = Math.max(RM_PLAYER.r, Math.min(this._bw() - RM_PLAYER.r, p.x + (dx / len) * 150 * dk));
        p.y = Math.max(RM_PLAYER.r, Math.min(this._bh() - RM_PLAYER.r, p.y + (dy / len) * 150 * dk));
      }
      this._fxDashTrail(sx0, sy0);
      p.iframes = Math.max(p.iframes, 0.4);
    } else if (ab.id === 'nova') {
      const nb = this._novaBolts();
      for (let k = 0; k < nb; k++) this.firePlayerBullet((k / nb) * Math.PI * 2);
      this.shake = Math.max(this.shake, 3);
      if (this._fxPool) this.fxPlay(this.heroClass() === 'frostcaller' || this._boltCls === 'frostcaller' ? 'fx_blizzard_ring' : 'fx_slam_ring', p.x, p.y, { w: 128 });
    } else if (ab.id === 'shield') {
      this.shield.hits = 3; this.shield.t = 6;
      if (this._fxPool) this.fxPlay('fx_shield_up', p.x, p.y, { follow: true, w: 80 });
    } else if (ab.id === 'overdrive') {
      this.overdriveT = 4;
    }
    this.abilityCd[i] = this._abCd(ab);
    this._heroFxAt = performance.now() / 1000; this._heroFxKind = ab.id === 'dash' ? 'roll' : 'cast'; // cycle 29 A8: the shipped roll / cast hero strips (dash tumble, ability cast) were never played
    if (this.team && this.role === 'guest' && ab !== this._sigAb) this.team.sendAbility(ab.id);
    this._floatText(p.x, p.y - 30, `${ab.icon} ${ab.name}`, '#fff');
    if (ab === this._sigAb) this._showBanner(`${ab.icon} ${ab.name}!`, 1.1);
    this._syncAbilities();
    return true;
  }

  // Dash trail: a horizontal strip laid along the dash line (rotated to the heading), centred between where the hero left and where they landed.
  _fxDashTrail(sx, sy) {
    if (!this._fxPool) return;
    const p = this.player, len = Math.hypot(p.x - sx, p.y - sy); if (len < 8) return;
    this.fxPlay('fx_dash_trail', (sx + p.x) / 2, (sy + p.y) / 2, { w: Math.max(64, len + 24), h: 48, rot: Math.atan2(p.y - sy, p.x - sx) });
  }

  _updateAbilities(dt) {
    let changed = false;
    const cdr = this.player._stm ? this.player._stm.cdRate : 1; // inspired: cooldowns tick x1.4
    for (let i = 0; i < 4; i++) if (this.abilityCd[i] > 0) { this.abilityCd[i] = Math.max(0, this.abilityCd[i] - dt * cdr); changed = true; }
    if (this.overdriveT > 0) this.overdriveT = Math.max(0, this.overdriveT - dt);
    if (this.shield.t > 0) { this.shield.t -= dt; if (this.shield.t <= 0) this.shield.hits = 0; }
    this._updateSignature(dt);
    this._abTick = (this._abTick || 0) + dt;
    if (changed && this._abTick > 0.1) { this._abTick = 0; this._syncAbilities(); }
  }

  // ---------- focus (FO2, MMFocus): a blue bar under HP; Nova/Shield/Overdrive/Signature cost focus, the Dash is free ----------
  // On only with MMFocus loaded, an active Mad Maze hero, no ?focus=0 and never in duels. Off = null state = today's cooldown-only play.
  _focusOn() { return !this._focusOff && typeof MMFocus !== 'undefined' && !!this._hu && !(this.team && this.team.isPvp); }
  // The live focus state for the active hero (made / resized on a hero or level change, keeping what you had), or null when off.
  _focusSync() {
    if (!this._focusOn()) { if (this.focus) { this.focus = null; this._focusHud(true); } return null; }
    const lv = Math.max(1, this.heroLevel()); const cls = this._hu.cls; let f = this.focus;
    if (!f || f.level !== lv || f.classId !== cls) {
      const n = MMFocus.create(cls, lv);
      if (f && f.classId === cls) n.cur = Math.min(n.max, f.cur);
      this.focus = f = n; this._focusHud(true);
    }
    return f;
  }
  // Regen in place (our own copy; no per-frame allocation). The HUD is touched at most 10x a second and only when the number changes.
  _focusTick(dt) {
    const f = this._focusSync();
    if (f && f.cur < f.max && this.state !== 'dead') f.cur = Math.min(f.max, f.cur + f.regen * Math.min(0.25, Math.max(0, dt)));
    this._fHudT += dt;
    if (this._fHudT >= 0.1) { this._fHudT = 0; this._focusHud(false); }
  }
  // Public hook for world pickups (RB3 / DP3): kind 'focus' (orb, +15) or 'potion_focus' (half the max). Returns true when focus is on.
  restoreFocus(kind) {
    const f = this._focusSync();
    if (!f) return false;
    this.focus = MMFocus.restore(f, kind); this._focusHud(true);
    return true;
  }
  // Test / debug hook: {on, cur, max, regen} (cur rounded to 0.1).
  focusState() { const f = this._focusSync(); return f ? { on: true, cur: Math.round(f.cur * 10) / 10, max: f.max, regen: f.regen } : { on: false, cur: 0, max: 0, regen: 0 }; }
  _focusShort() {
    this.focusShorts++;
    const d = this._ensureFocusDom(); if (!d) return;
    d.el.classList.remove('short'); void d.el.offsetWidth; d.el.classList.add('short'); // restart the flash
    clearTimeout(this._fShortTimer); this._fShortTimer = setTimeout(() => d.el.classList.remove('short'), 450);
  }
  // The bar: made by realm.js inside the overlay (the pages' HTML is unchanged), placed under #realm-hp from its rect.
  _ensureFocusDom() {
    if (this._fDom && this._fDom.el.isConnected) return this._fDom;
    if (typeof document === 'undefined') return null;
    const host = document.getElementById('realm-overlay') || (this.container && this.container.parentNode);
    if (!host) return null;
    let el = document.getElementById('realm-focus');
    if (!el) {
      el = document.createElement('div'); el.id = 'realm-focus'; el.className = 'hidden';
      el.setAttribute('role', 'meter'); el.setAttribute('aria-label', 'Focus'); el.setAttribute('aria-valuemin', '0');
      if (RM_UI_ART) {
        const ico = document.createElement('img'); ico.className = 'rf-ico mm-ico'; ico.alt = ''; ico.draggable = false; ico.setAttribute('aria-hidden', 'true');
        ico.addEventListener('error', () => ico.remove(), { once: true }); ico.src = RM_UI_ART + 'ui_stat_focus.png';
        el.appendChild(ico);
      }
      const bar = document.createElement('div'); bar.className = 'rf-bar';
      if (RM_UI_ART && /^[A-Za-z0-9_.:\/%-]+$/.test(RM_UI_ART)) bar.style.setProperty('--rf-frame', `url("${RM_UI_ART}ui_bar_focus_frame.png")`);
      const fill = document.createElement('div'); fill.id = 'realm-focus-fill'; bar.appendChild(fill);
      el.appendChild(bar);
      host.appendChild(el);
    }
    this._fDom = { el, fill: el.querySelector('#realm-focus-fill') };
    this._fShown = ''; this._fPlaceT = -9;
    return this._fDom;
  }
  _focusHud(force) {
    const f = this.focus;
    if (!f && !this._fDom) return;
    const d = this._ensureFocusDom(); if (!d) return;
    const on = !!f && this.active;
    const key = on ? `${Math.floor(f.cur)}/${f.max}` : 'off';
    if (key !== this._fShown || force) {
      this._fShown = key;
      d.el.classList.toggle('hidden', !on);
      if (on) {
        d.fill.style.width = `${(f.cur / f.max) * 100}%`;
        d.el.setAttribute('aria-valuemax', String(f.max)); d.el.setAttribute('aria-valuenow', String(Math.floor(f.cur)));
        d.el.title = `Focus ${Math.floor(f.cur)} / ${f.max}`;
      }
    }
    if (!on) return;
    let mask = 0; // which ability slots are short on focus right now (dimmed in the bar)
    for (let i = 0; i < 4; i++) { const ab = this._ab(i); const c = ab ? MMFocus.cost(RM_FOCUS_ID[ab.id] || 'signature') : 0; if (c > f.cur) mask |= 1 << i; }
    if (mask !== this._fMask) { this._fMask = mask; this._syncAbilities(); }
    if (force || this.clock - this._fPlaceT > 0.5 || this._fPlaceT > this.clock) { this._fPlaceT = this.clock; this._focusPlace(d.el); }
  }
  // Under the HP bar: same left edge and width, 2 px below it (DOM rects read at most twice a second).
  _focusPlace(el) {
    try {
      const hp = document.getElementById('realm-hp'); const host = el.parentNode;
      if (!hp || !host || !hp.getClientRects().length) return;
      const r = hp.getBoundingClientRect(); const hr = host.getBoundingClientRect();
      const l = `${Math.round(r.left - hr.left)}px`, t = `${Math.round(r.bottom - hr.top + 2)}px`, w = `${Math.round(r.width)}px`;
      if (el.style.left !== l) el.style.left = l;
      if (el.style.top !== t) el.style.top = t;
      if (el.style.width !== w) el.style.width = w;
    } catch (e) { /* layout only */ }
  }

  // ---------- telegraphs (TG3, MMTelegraph) ----------
  // A wind-up drawn over the LAST `windup` seconds of a volley's existing cooldown: nothing is delayed, added or removed, so bullet counts,
  // timings and the rng stream are exactly the same with ?telegraph=0. Solo world only (never the classic arena, dungeons, co-op or duels).
  _tgOn() { return !this._tgOff && typeof MMTelegraph !== 'undefined' && !!this.world && this.mode === 'world' && !this.dungeon && !this.team; }
  // Ring (Burster) and aimed (Sniper) volleys of tier 3+ world enemies (zone tier 0..3 -> 1..4: the Highlands and the Godlands).
  _tgStep(e, hold, p) {
    if (e.type !== 'aimed' && e.type !== 'ring') { e._tg = 0; return; }
    const tier = (Number(e.tier) || 0) + 1;
    this._tgSet(e, MMTelegraph.windupFor(tier, false), e.cd, e.type, hold, p);
  }
  // World bosses (bossTier > 0): phase 1 aimed fans (cone), phase 2 rings / aimed triples (whichever fires next), phase 3 rings.
  _tgBoss(e, hold, p) {
    if (!(e.bossTier > 0) || e.invuln > 0 || !e.active) { e._tg = 0; return; }
    let cd = e.cd2; let pat = 'fan';
    if (e.phase === 2) { if (e.cd < e.cd2) { cd = e.cd; pat = 'ring'; } else pat = 'aimed'; } else if (e.phase >= 3) pat = 'ring';
    this._tgSet(e, MMTelegraph.windupFor(0, true), cd, pat, hold, p);
  }
  _tgSet(e, w, cd, pattern, hold, p) {
    if (!(w > 0) || hold || !(cd > 0) || cd > w) { e._tg = 0; return; }
    const sc = this._tgCodes || (this._tgCodes = Object.create(null)); // pattern -> shape code, looked up once per pattern (no per-frame strings)
    const code = sc[pattern] || (sc[pattern] = RM_TG_CODE[MMTelegraph.shapeFor(pattern)] || 1);
    if (!e._tg) { // a new wind-up: count it and play the `warn` cue (at most every 0.6 s; a silent no-op until the cue exists)
      this.tgStarted++;
      if (this.clock - this._tgSndAt > 0.6 || this._tgSndAt > this.clock) { this._tgSndAt = this.clock; this._snd('warn'); }
    }
    e._tg = code; e._tgW = w; e._tgP = Math.max(0, Math.min(1, 1 - cd / w)); e._tgA = Math.atan2(p.y - e.y, p.x - e.x);
  }
  // The shared look (colour, alpha, pulse) from MMTelegraph.forVolley for the current palette / reduce-motion, made only when those change.
  _tgLook() {
    const pal = this.acc ? this.acc.palette : 'normal'; const red = !!this._reduced; const key = pal + (red ? '|r' : '');
    if (key !== this._tgDescKey || !this._tgDesc) { this._tgDescKey = key; this._tgDesc = MMTelegraph.forVolley('ring', 3, false, { reduced: red, palette: pal }); this._tgSpr = null; }
    return this._tgDesc;
  }
  _tgSprites(color) {
    if (this._tgSpr && this._tgSpr.color === color) return this._tgSpr;
    const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
    const ring = mk(128, 128, (g) => {
      g.globalAlpha = 0.16; g.fillStyle = color; g.beginPath(); g.arc(64, 64, 60, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 1; g.strokeStyle = '#140a14'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 59, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = color; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 59, 0, Math.PI * 2); g.stroke();
    });
    const line = mk(256, 16, (g) => {
      g.fillStyle = '#140a14'; g.fillRect(0, 4, 238, 8); g.fillStyle = color; g.fillRect(1, 6, 236, 4);
      g.beginPath(); g.moveTo(236, 0); g.lineTo(256, 8); g.lineTo(236, 16); g.closePath(); g.fillStyle = '#140a14'; g.fill();
      g.beginPath(); g.moveTo(238, 3); g.lineTo(252, 8); g.lineTo(238, 13); g.closePath(); g.fillStyle = color; g.fill();
    });
    const cone = mk(256, 256, (g) => {
      g.beginPath(); g.moveTo(0, 128); g.arc(0, 128, 250, -RM_TG_CONE, RM_TG_CONE); g.closePath();
      g.globalAlpha = 0.18; g.fillStyle = color; g.fill(); g.globalAlpha = 1; g.strokeStyle = color; g.lineWidth = 3; g.stroke();
    });
    return (this._tgSpr = { color, ring, line, cone });
  }
  // Scale and alpha for one telegraph (into a reused object): pulsing = it grows / tightens and brightens with the wind-up;
  // static (reduce motion) = one fixed size and alpha for the whole wind-up.
  _tgShape(e, d) {
    const o = this._tgLk; const t = e._tgP;
    o.scale = d.pulse ? 1.6 - 0.6 * t : 1;
    o.alpha = d.pulse ? d.alpha * (0.45 + 0.55 * t) * (0.85 + 0.15 * Math.sin(this.clock * 24)) : d.alpha;
    o.len = d.pulse ? RM_TG_LINE * (0.35 + 0.65 * t) : RM_TG_LINE;
    return o;
  }
  _drawTelegraphs(g, vx0, vy0, vx1, vy1) {
    let n = 0;
    if (!this._tgOn()) { this.tgDrawn = 0; return; }
    const d = this._tgLook(); const spr = this._tgSprites(d.color);
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active || !e._tg || e.x < vx0 || e.x > vx1 || e.y < vy0 || e.y > vy1) continue;
      const o = this._tgShape(e, d); g.globalAlpha = Math.max(0, Math.min(1, o.alpha));
      if (e._tg === 1) { const R = (this._er(e) + 26) * o.scale; g.drawImage(spr.ring, e.x - R, e.y - R, R * 2, R * 2); }
      else {
        g.save(); g.translate(e.x, e.y); g.rotate(e._tgA);
        if (e._tg === 2) g.drawImage(spr.line, 0, -8, o.len, 16);
        else { const L = RM_TG_LINE * (d.pulse ? 0.6 + 0.4 * e._tgP : 1); g.drawImage(spr.cone, 0, -L / 2, L, L); }
        g.restore();
      }
      n++;
    }
    g.globalAlpha = 1; this.tgDrawn = n;
  }
  // Test / debug hook: the telegraph an enemy shows now, or null: {shape, windup, progress, color, pulse, scale, alpha}.
  telegraphOf(e) {
    if (!e || !e._tg || !this._tgOn()) return null;
    const d = this._tgLook(); const o = this._tgShape(e, d);
    return { shape: ['', 'ring', 'line', 'cone'][e._tg], windup: e._tgW, progress: e._tgP, color: d.color, pulse: d.pulse, scale: o.scale, alpha: d.pulse ? null : o.alpha, len: o.len };
  }

  // ---------- accessibility prefs (TG3, MMAccess.prefs / `pixeltown-access-v1`) ----------
  // Re-read once a second (the settings sheet writes the key; another tab fires `storage`): only parsed when the raw string changed.
  refreshAccess() {
    if (typeof MMAccess === 'undefined' || !MMAccess.prefs) { this.acc = null; this._ebCB = null; return null; }
    let raw = null; try { raw = localStorage.getItem(MMAccess.prefs.KEY); } catch (e) { raw = null; }
    if (raw === this._accRaw && this.acc) { if (this._ax2) { this._bakeCBBullets(); this._syncTxtFont(); } return this.acc; } // AR: a duel starting / ending flips the gate
    this._accRaw = raw;
    let pr = null; try { pr = MMAccess.prefs.load(localStorage); } catch (e) { pr = null; }
    this.acc = pr || MMAccess.prefs.defaults();
    this._bakeCBBullets(); this._syncTxtFont();
    return this.acc;
  }
  _flashesOn() { return !this.acc || this.acc.flashes !== false; }
  // Colour-blind enemy bullets: with a non-normal palette the three bullet kinds take its colours (aimed = `bullet`, spiral / ring =
  // `enemy`), with a 2 px dark outline while bulletOutline is on. Same 16 px sprites, same hit size; null = today's hues and art.
  // The normal palette with bulletOutline OFF bakes today's three hues with no dark rim (and no bolt art, which carries its own rim), so
  // the outline pref works on every palette. Baked once per pref change (3 canvases); the draw loop only picks a cached canvas.
  // AR: on a page that enabled access2 (never in a duel), a colour-blind palette or the Bullet shapes toggle gives each kind its own SHAPE too:
  // aimed = round dot, spiral = diamond, ring = hollow ring, each in the MMAccess palette colours with the outline following the shape.
  _bakeCBBullets() {
    const a = this.acc; const on = a && a.palette && a.palette !== 'normal';
    const shp = this._ax2On() && (on || this._shapes) && typeof MMAccess !== 'undefined' && typeof MMAccess.palette === 'function';
    const bare = !!(a && !on && !shp && a.bulletOutline === false);
    const key = shp ? `shape|${a ? a.palette : 'normal'}|${!a || a.bulletOutline ? 1 : 0}` : on ? `${a.palette}|${a.bulletOutline ? 1 : 0}` : bare ? 'normal|0' : '';
    if (key === this._ebCBKey) return;
    this._ebCBKey = key; this._ebCB = null;
    if (typeof document === 'undefined') return;
    const R = RM_BOLT_R.enemy;
    if (shp) {
      const pal = MMAccess.palette(a ? a.palette : 'normal'); const outline = !a || a.bulletOutline !== false;
      const path = (g, k, r) => {
        g.beginPath();
        if (k === 1) { g.moveTo(8, 8 - r); g.lineTo(8 + r, 8); g.lineTo(8, 8 + r); g.lineTo(8 - r, 8); g.closePath(); }
        else g.arc(8, 8, r, 0, Math.PI * 2);
      };
      this._ebCB = [pal.bullet, pal.enemy, pal.enemy].map((col, k) => {
        const c = document.createElement('canvas'); c.width = 16; c.height = 16; const g = c.getContext('2d');
        const r = k === 1 ? R + 1 : R; // the diamond's corners reach a little further so its area matches the dot
        g.fillStyle = col; path(g, k, r); g.fill();
        if (k === 2) { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(8, 8, 2.6, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over'; } // hollow ring
        if (outline) {
          g.strokeStyle = '#000'; g.lineWidth = pal.outlinePx || 2; path(g, k, r + 1); g.stroke();
          if (k === 2) { g.lineWidth = 1; g.beginPath(); g.arc(8, 8, 2.6, 0, Math.PI * 2); g.stroke(); }
        }
        return c;
      });
      return;
    }
    if (bare) {
      this._ebCB = this._ebHues().map(([hue, tint]) => {
        const c = document.createElement('canvas'); c.width = 16; c.height = 16; const g = c.getContext('2d');
        g.fillStyle = hue; g.beginPath(); g.arc(8, 8, R, 0, Math.PI * 2); g.fill();
        g.fillStyle = tint; g.beginPath(); g.arc(8, 8, 1.6, 0, Math.PI * 2); g.fill();
        return c;
      });
      return;
    }
    if (!on) return;
    const pal = MMAccess.palette(a.palette);
    this._ebCB = [pal.bullet, pal.enemy, pal.enemy].map((col, k) => {
      const c = document.createElement('canvas'); c.width = 16; c.height = 16; const g = c.getContext('2d');
      g.fillStyle = col; g.beginPath(); g.arc(8, 8, R, 0, Math.PI * 2); g.fill();
      if (k === 2) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.arc(8, 8, 2.4, 0, Math.PI * 2); g.fill(); } // rings get a dark core: told apart by shape, not hue
      if (a.bulletOutline) { g.strokeStyle = '#000'; g.lineWidth = pal.outlinePx || 2; g.beginPath(); g.arc(8, 8, R + 1, 0, Math.PI * 2); g.stroke(); }
      return c;
    });
  }

  // ---------- class signature (F slot) ----------

  _sigDmg(mul) { return this.stats.dmg * (this.sg.powT > 0 ? this.sg.powMul : 1) * mul; }

  _sigHeal(n) {
    const p = this.player; if (this.down || n <= 0 || p.hp >= this.stats.maxHp || (p._stm && p._stm.noHeal)) return 0; // sick: no healing
    const got = Math.min(Math.round(n), this.stats.maxHp - p.hp); if (got <= 0) return 0;
    p.hp += got; this._floatText(p.x, p.y - 40, `+${got}`, '#7ee787'); if (this._fxPool) this.fxHeal(); this._syncHud(); return got;
  }

  _sigFx(x, y, r, color, sec) { const f = this.sg.fx; f.x = x; f.y = y; f.r = r; f.color = color; f.t = f.max = sec; }

  // Damage every live enemy within r of (x, y); returns the damage actually dealt (capped by remaining hp) for drain heals.
  _sigAoe(x, y, r, dmg, knock, slow, slowSec) {
    let dealt = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i]; if (!e.active) continue;
      const er = this._hitR(e); const dx = e.x - x; const dy = e.y - y; const rr = r + er; // cyc16: drawn body
      if (dx * dx + dy * dy > rr * rr) continue;
      if (slow < 1) { e.slowT = Math.max(e.slowT || 0, slowSec); e.slowF = slow; }
      if (knock > 0 && e.type !== 'boss') {
        const d = Math.hypot(dx, dy) || 1; const nx = Math.max(20, Math.min(this._bw() - 20, e.x + (dx / d) * knock)); const ny = Math.max(20, Math.min(this._bh() - 20, e.y + (dy / d) * knock));
        if (!this._coll() || !this.isWallAt(nx, ny)) { e.x = nx; e.y = ny; }
      }
      if (dmg > 0) { dealt += Math.min(dmg, Math.max(0, e.hp)); this._hitEnemy(e, dmg); }
    }
    return dealt;
  }

  _sigCancelBullets(x, y, r) {
    const rr = r * r;
    for (let i = 0; i < this.eBullets.length; i++) { const b = this.eBullets[i]; if (b.active && (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) <= rr) { b.active = false; if (i % 3 === 0) this._burst(b.x, b.y, '#8fe9ff', 1, 50); } }
  }

  _sigVolley(count, spread, dmgMul) {
    const p = this.player; const d = this._sigDmg(dmgMul);
    for (let k = 0; k < count; k++) this.firePlayerBulletFrom(p.x, p.y, p.aim + (count > 1 ? (k / (count - 1) - 0.5) * spread : 0), d, 0);
  }

  _castSignature() {
    const s = this.sig; const p = this.player; const g = this.sg;
    const ax = Math.cos(p.aim); const ay = Math.sin(p.aim);
    if (s.kind === 'volley') {
      this._sigVolley(s.count, s.spread, s.dmg); this._burst(p.x, p.y, '#ffe27a', 8, 160); this.shake = Math.max(this.shake, 2);
    } else if (s.kind === 'dash-volley') {
      let dx = this._mx || 0; let dy = this._my || 0;
      if (Math.hypot(dx, dy) < 0.1) { dx = ax; dy = ay; }
      const len = Math.hypot(dx, dy) || 1;
      this._burst(p.x, p.y, '#b69cff', 10, 150);
      const sx0 = p.x, sy0 = p.y;
      if (this._coll()) { for (let k = 0; k < 15; k++) this._movePlayer((dx / len) * (s.dist / 15), (dy / len) * (s.dist / 15)); }
      else { p.x = Math.max(RM_PLAYER.r, Math.min(this._bw() - RM_PLAYER.r, p.x + (dx / len) * s.dist)); p.y = Math.max(RM_PLAYER.r, Math.min(this._bh() - RM_PLAYER.r, p.y + (dy / len) * s.dist)); }
      p.iframes = Math.max(p.iframes, s.variant === 'smoke' ? 0.8 : 0.5);
      this._fxDashTrail(sx0, sy0);
      this._burst(p.x, p.y, '#b69cff', 8, 150);
      this._sigVolley(s.count, s.spread, s.dmg);
    } else if (s.kind === 'drain-orb') {
      const blizzard = s.variant === 'blizzard';
      let cx = p.x; let cy = p.y;
      if (!blizzard) { cx = Math.max(10, Math.min(this._bw() - 10, p.x + ax * s.range)); cy = Math.max(10, Math.min(this._bh() - 10, p.y + ay * s.range)); }
      const dealt = this._sigAoe(cx, cy, s.radius, this._sigDmg(s.dmg), 0, blizzard ? s.slow : 1, s.dur);
      this._sigFx(cx, cy, s.radius, blizzard ? '#bfe9ff' : '#c06bff', 0.5);
      this._burst(cx, cy, blizzard ? '#bfe9ff' : '#c06bff', 14, 200);
      if (s.healFrac > 0) this._sigHeal(Math.min(s.heal, s.healFrac * dealt));
    } else if (s.kind === 'oath-shield') {
      this.shield.hits = Math.max(this.shield.hits, s.shield); this.shield.t = Math.max(this.shield.t, s.dur);
      p.iframes = Math.max(p.iframes, 0.3);
      this._sigCancelBullets(p.x, p.y, s.radius);
      if (this._fxPool) this.fxPlay('fx_shield_up', p.x, p.y, { follow: true, w: 80 });
      this._sigFx(p.x, p.y, s.radius, '#ffe27a', 0.5);
      this._burst(p.x, p.y, '#ffe27a', 12, 170);
      this._sigHeal(s.heal);
    } else if (s.kind === 'rage-slam') {
      this._sigAoe(p.x, p.y, s.radius, this._sigDmg(s.dmg), s.knock, 1, 0);
      this._sigCancelBullets(p.x, p.y, s.radius);
      if (s.powSec > 0) { g.powT = s.powSec; g.powMul = s.powMul; }
      p.iframes = Math.max(p.iframes, 0.3);
      this._sigFx(p.x, p.y, s.radius, '#ff7a3a', 0.45);
      this._burst(p.x, p.y, '#ff7a3a', 18, 240); this.shake = Math.max(this.shake, 6);
    } else if (s.kind === 'thorn-bloom') {
      const b = g.bloom;
      b.x = Math.max(10, Math.min(this._bw() - 10, p.x + ax * s.range * 0.8)); b.y = Math.max(10, Math.min(this._bh() - 10, p.y + ay * s.range * 0.8));
      b.r = s.radius; b.t = s.dur; b.tick = 0.5;
      this._sigApplyBloom(0);
      this._sigFx(b.x, b.y, b.r, '#7ee787', 0.4);
      this._burst(b.x, b.y, '#7ee787', 14, 160);
      this._sigHeal(s.heal);
    } else if (s.kind === 'bone-guard') {
      const bn = g.bones; bn.t = s.dur; bn.n = Math.max(1, Math.min(6, s.count)); bn.heal = s.heal; bn.frac = s.healFrac;
      this._burst(p.x, p.y, '#e9e4d0', 12, 150);
    }
  }

  // Thorn Bloom zone: enemies inside are rooted (heavily slowed); thorns tick every 0.5s.
  _sigApplyBloom(dmg) {
    const b = this.sg.bloom;
    return this._sigAoe(b.x, b.y, b.r, dmg, 0, this.sig.slow, 0.3);
  }

  _updateSignature(dt) {
    const g = this.sg;
    if (g.powT > 0) g.powT = Math.max(0, g.powT - dt);
    if (g.fx.t > 0) g.fx.t -= dt;
    if (!this._sigOn() || this.state === 'dead') return;
    const s = this.sig;
    if (g.bloom.t > 0) {
      const b = g.bloom; b.t -= dt; b.tick -= dt;
      if (b.tick <= 0) { b.tick += 0.5; this._sigApplyBloom(this._sigDmg(s.dmg)); } else this._sigApplyBloom(0);
    }
    if (g.bones.t > 0) {
      const bn = g.bones; const p = this.player; bn.t -= dt; bn.a += dt * 3.2;
      const dmg = this._sigDmg(s.dmg);
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i]; if (!e.active) continue;
        if (e.boneT > 0) { e.boneT -= dt; continue; }
        const rr = this._hitR(e) + 6; // cyc16: a bone (~6 px) touching the drawn body
        for (let k = 0; k < bn.n; k++) {
          const a = bn.a + k * Math.PI * 2 / bn.n; const bx = p.x + Math.cos(a) * s.radius; const by = p.y + Math.sin(a) * s.radius;
          if ((e.x - bx) * (e.x - bx) + (e.y - by) * (e.y - by) > rr * rr) continue;
          const dealt = Math.min(dmg, Math.max(0, e.hp));
          e.boneT = 0.45; this._burst(bx, by, '#e9e4d0', 2, 90); this._hitEnemy(e, dmg);
          if (bn.frac > 0 && bn.heal > 0) { const h = Math.min(bn.heal, bn.frac * dealt); bn.heal -= this._sigHeal(Math.max(1, h)) || 0; }
          break;
        }
      }
    }
  }

  _drawSignature(g) {
    const sg = this.sg; const p = this.player;
    if (sg.fx.t > 0) {
      const f = sg.fx; const k = f.t / f.max;
      g.globalAlpha = 0.7 * k; g.strokeStyle = f.color; g.lineWidth = 3; g.beginPath(); g.arc(f.x, f.y, f.r * (this._reduced ? 1 : 1.05 - 0.15 * k), 0, Math.PI * 2); g.stroke();
      g.globalAlpha = 0.12 * k; g.fillStyle = f.color; g.fill(); g.globalAlpha = 1;
    }
    if (sg.bloom.t > 0) {
      const b = sg.bloom;
      g.globalAlpha = 0.16; g.fillStyle = '#7ee787'; g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.fill();
      g.globalAlpha = 0.6; g.strokeStyle = '#7ee787'; g.lineWidth = 2; g.stroke();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.3; g.beginPath(); g.moveTo(b.x + Math.cos(a) * b.r * 0.5, b.y + Math.sin(a) * b.r * 0.5); g.lineTo(b.x + Math.cos(a) * b.r * 0.78, b.y + Math.sin(a) * b.r * 0.78); g.stroke(); }
      g.globalAlpha = 1;
    }
    if (sg.bones.t > 0 && this.state !== 'dead') {
      const bn = sg.bones; g.fillStyle = '#efe9d2'; g.strokeStyle = '#3a2f4a'; g.lineWidth = 1.5;
      for (let k = 0; k < bn.n; k++) {
        const a = bn.a + k * Math.PI * 2 / bn.n; const x = p.x + Math.cos(a) * this.sig.radius; const y = p.y + Math.sin(a) * this.sig.radius;
        g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 5, y); g.lineTo(x, y + 8); g.lineTo(x - 5, y); g.closePath(); g.fill(); g.stroke();
      }
    }
    if (sg.powT > 0 && this.state !== 'dead') { g.strokeStyle = 'rgba(255,110,60,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 18, 0, Math.PI * 2); g.stroke(); }
  }

  // ---------- backpack UI ----------

  // One panel at a time (backpack or kill board); either one pauses the fight.
  // Cycle 5 L (b15-13): on the standalone page (menu mode) an open panel (Menu, backpack, board, heroes, shop) owns the shared
  // Back entry (MMNav.backLayer), so the browser / phone Back gesture closes the panel and the run goes on instead of the
  // page leaving for the Hub. Never in the Town gate (no menu mode there) and never inside an iframe (MMNav refuses).
  _backGuard(on, keepEntry) {
    const N = typeof window !== 'undefined' && this._menuMode ? window.MMNav : null;
    if (!N || !N.backLayer) return;
    // Cycle 6 L: the hero picker that opens by itself on a first visit (the player has not touched the page yet) takes NO Back
    // entry: Back on a screen you never touched leaves at once (a real browser skips such an entry anyway; a scripted one did not).
    if (on && this.panel === 'hero') { try { const ua = navigator.userActivation; if (ua && !ua.hasBeenActive) { N.backRelease('realm-panel', keepEntry === true); return; } } catch (e) { /* older browsers: guard as before */ } }
    try { if (on) N.backLayer('realm-panel', () => { if (this.panel) this._panel(null); }); else N.backRelease('realm-panel', keepEntry === true); } catch (e) { /* history unavailable */ }
  }
  // Cycle 6 L: the fall card owns the Back entry too. Back = "Try again" (the card closes, a fresh run starts, the player stays in
  // the Realm); the next Back leaves as usual. Leave keeps the entry (stop() never hides the card), so Leave is never pulled back.
  _deathGuard(on) {
    const N = typeof window !== 'undefined' && this._menuMode ? window.MMNav : null;
    if (!N || !N.backLayer) return;
    try { if (on) N.backLayer('realm-death', () => { if (this._deathShown && this.active) this.restart(); }); else N.backRelease('realm-death'); } catch (e) { /* history unavailable */ }
  }

  _panel(name, keepEntry) {
    if (name && this.state === 'dead') return; // no panels while the death message runs (it would freeze the exit)
    const prev = this.panel || null;
    if (name && !prev) { const ae = typeof document !== 'undefined' ? document.activeElement : null; this._focusReturn = ae && ae !== document.body ? ae : null; }
    this._panelSet(name);
    // cycle 29 A10: an open dialog is modal to a screen reader (aria-modal) and takes keyboard focus (the dialog itself, tabindex -1, no ring): before, focus stayed on the page
    // behind it, so the first Tab landed anywhere and Shift+Tab left the dialog. Esc / B hand focus back through _focusReturn below.
    if (name) { const dl = this._dialogEl(); if (dl) { try { dl.setAttribute('aria-modal', 'true'); if (!dl.hasAttribute('tabindex')) { dl.setAttribute('tabindex', '-1'); dl.style.outline = 'none'; } if (!dl.contains(document.activeElement) && dl.getClientRects().length) dl.focus({ preventScroll: true }); } catch (er) { /* cosmetic */ } } }
    if (!name && prev && this._focusReturn) { const r = this._focusReturn; this._focusReturn = null; if (r.isConnected && r.getClientRects().length && typeof r.focus === 'function') { try { r.focus({ preventScroll: true }); this._lastRestored = r; } catch (er) { /* cosmetic */ } } } // fixC: focus back where it was
    this._backGuard(!!name, keepEntry);
    if (prev !== (name || null)) this._snd(name ? 'ui_open' : 'ui_close'); // CHIP-AUDIO: panel open / close blips (rate-limited by MMSfx)
    if (this.onPanel && prev !== (name || null)) { try { this.onPanel(name || null, prev); } catch (e) { /* a page hook never breaks the panels */ } } // optional page hook (realm-world: Nexus return)
  }

  _panelSet(name) {
    this.panel = name;
    this.paused = !!name && !this.team; // a shared run never freezes (it would time the partner out)
    const bp = document.getElementById('realm-backpack'); if (bp) bp.classList.toggle('hidden', name !== 'bp');
    const bd = document.getElementById('realm-board'); if (bd) bd.classList.toggle('hidden', name !== 'board');
    if (this._menuDom || name === 'menu') { const mn = this._ensureMenuDom(); if (mn) { mn.classList.toggle('hidden', name !== 'menu'); mn.style.display = name === 'menu' ? 'flex' : 'none'; if (name !== 'menu') this._menuConfirm(false); } }
    const shopEl = this._ensureShopDom(); if (shopEl) { shopEl.classList.toggle('hidden', name !== 'shop'); shopEl.style.display = name === 'shop' ? 'flex' : 'none'; }
    const heroEl = document.getElementById('realm-hero'); if (heroEl) { heroEl.classList.toggle('hidden', name !== 'hero'); heroEl.style.display = name === 'hero' ? 'flex' : 'none'; } // hero picker / stats (mad-maze.js owns the DOM)
    if (name === 'hero') { this.keys = {}; this.mouse.down = false; this.aimVec.on = false; if (this.onHeroPanel) this.onHeroPanel(this._heroTab || 'pick'); return; }
    if (name) { this.keys = {}; this.mouse.down = false; this.aimVec.on = false; if (name === 'bp') this.renderBackpack(); else if (name === 'shop') { this._shopMsg = ''; this.renderShop(); } else if (name === 'menu') this._syncMenu(); else this.renderBoard(); }
  }

  setPaused(on) { this._panel(on ? 'bp' : null); } // false closes whichever panel is open

  setBoard(on) { this._panel(on ? 'board' : null); }
  // The off-screen hold-fire rule (world + phone dungeon slice). On by default; ?holdfire=0 starts with it off. Returns the new state.
  setHoldFire(on) { this._holdFire = on !== false; return this._holdFire; }
  // Hero picker / stats panel (only when the page wired onHeroPanel): tab 'pick' or 'stats'.
  openHeroPanel(tab) { if (!this.onHeroPanel || !this.active || this.team) return false; this._heroTab = tab === 'stats' ? 'stats' : 'pick'; this._panel('hero'); return true; }

  // ---------- in-game menu, settings and death screen (opt-in: setMenuMode(true); the town gate keeps the old behaviour) ----------

  setMenuMode(on) {
    this._menuMode = !!on;
    if (on) this._mountMenuBtn();
    if (this._menuBtn) this._menuBtn.classList.toggle('hidden', !on);
    if (!on && this.panel === 'menu') this._panel(null);
  }

  _mountMenuBtn() {
    if (this._menuBtn || typeof document === 'undefined') return;
    const hud = document.getElementById('realm-hud'); if (!hud) return;
    const b = document.createElement('button'); b.id = 'realm-menu-btn'; b.type = 'button'; b.textContent = '☰'; b.setAttribute('aria-label', 'Open menu: heroes, restart, leave (Esc)'); b.title = 'Menu (Esc)';
    const lb = document.getElementById('realm-leave-btn'); hud.insertBefore(b, lb || null);
    b.addEventListener('click', () => this.setMenu(true));
    this._menuBtn = b;
  }

  setMenu(on) {
    if (!this._menuMode || !this.active) return;
    if (on && this.state === 'dead') return;
    if (on) this.flushSave(); // review F16: the menu (and its stash settle) sees what storage holds
    if (on && this.onMenuOpen) this.onMenuOpen();
    this._panel(on ? 'menu' : null);
    if (on && this._menuDom) { const gd = this._menuDom.querySelector('.rm-guide'); if (gd && !gd.classList.contains('hidden')) { gd.classList.add('hidden'); this._menuDom.querySelector('.rm-main').classList.remove('hidden'); } }
    if (on && this._menuDom) { const f = this._menuDom.querySelector('button[data-m="resume"].rm-btn'); if (f && f.focus) f.focus({ preventScroll: true }); }
    else if (document.activeElement && document.activeElement.blur && document.activeElement !== document.body && document.activeElement !== this._lastRestored) document.activeElement.blur(); // fixC: not the opener focus just restored
    this._lastRestored = null;
  }

  _escMenu() {
    if (this._deathShown) { this.leave(); return; }
    if (this.panel === 'menu') { if (this._menuDom && this._menuDom.querySelector('.rm-guide') && !this._menuDom.querySelector('.rm-guide').classList.contains('hidden')) { this._guideOpen(false); return; } // cycle 25 D: Esc leaves the Gear guide first
      if (this._menuDom && !this._menuDom.querySelector('.rm-confirm').classList.contains('hidden')) this._menuConfirm(false); else this.setMenu(false); return; }
    if (this.paused || this.panel) { this.setPaused(false); return; }
    this.setMenu(true);
  }

  canRestart() { return this.active && !this.team && !this.dungeon; }

  // Start wave 1 again WITHOUT leaving the page. Items, shards, level and the save stay as they are; only the run (wave, enemies, bullets, bags, hp) resets.
  restart() {
    if (!this.canRestart()) return false;
    this._panel(null);
    this.resyncSave();
    this._beginRun();
    return true;
  }

  isMuted() {
    if (this.sfx) { try { return !!this.sfx.isMuted(); } catch (e) { /* fall through */ } }
    try { return localStorage.getItem('mm-sfx-muted') === '1'; } catch (e) { return false; }
  }

  setMuted(on) {
    if (this.sfx) { try { this.sfx.setMuted(!!on); } catch (e) { /* ignore */ } } else { try { localStorage.setItem('mm-sfx-muted', on ? '1' : '0'); } catch (e) { /* ignore */ } }
    this._syncMenu();
  }

  setReduceMotion(on) {
    try { if (typeof MMMotion !== 'undefined') MMMotion.setOverride(localStorage, !!on); else localStorage.setItem('mm-reduce-motion', on ? '1' : '0'); } catch (e) { /* ignore */ }
    this._readReduced(); this._syncMenu();
  }

  _ensureMenuDom() {
    if (this._menuDom) return this._menuDom;
    const ov = document.getElementById('realm-overlay'); if (!ov) return null;
    const wrap = document.createElement('div');
    wrap.id = 'realm-pause'; wrap.className = 'rm-panel hidden'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', 'Menu'); wrap.style.display = 'none';
    wrap.innerHTML = '<div class="realm-bp-card rm-card"><div class="realm-bp-head"><strong>☰ Menu</strong><button id="realm-menu-close" type="button" data-m="resume" aria-label="Close menu">✖</button></div>'
      + '<div class="rm-main"><button type="button" class="rm-btn" data-m="resume">▶ Resume</button><button type="button" class="rm-btn" data-m="heroes">🦸 Pick hero</button><button type="button" class="rm-btn" data-m="herostats">📊 Hero stats</button><button type="button" class="rm-btn" data-m="restart">↻ Restart run</button><p class="rm-note dim"></p><p class="rm-stash dim hidden" aria-live="polite"></p><button type="button" class="rm-btn hidden" data-m="gearguide">📖 Gear guide</button><button type="button" class="rm-btn" data-m="leave">🚪 Leave</button></div>'
      + '<div class="rm-guide hidden" id="rm-gear-guide"></div>'
      + '<div class="rm-confirm hidden"><p class="rm-restart-copy"></p><button type="button" class="rm-btn" data-m="restart-yes">Yes, restart</button><button type="button" class="rm-btn" data-m="restart-no">Keep playing</button></div>'
      + '<div class="rm-settings"><strong>Settings</strong><button type="button" class="rm-tog" data-set="sound"></button><button type="button" class="rm-tog" data-set="motion"></button><button type="button" class="rm-tog" data-set="aim"></button></div></div>';
    ov.appendChild(wrap);
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const m = b.dataset.m; const st = b.dataset.set;
      if (m === 'resume') this.setMenu(false);
      else if (m === 'restart') { if (this.canRestart()) this._menuConfirm(true); }
      else if (m === 'heroes') this.openHeroPanel('pick');
      else if (m === 'herostats') this.openHeroPanel('stats');
      else if (m === 'gearguide') this._guideOpen(true);
      else if (m === 'guide-back') this._guideOpen(false);
      else if (m === 'tips-again') { this.gearCoachReset(); this._guideOpen(true); }
      else if (m === 'restart-yes') this.restart();
      else if (m === 'restart-no') this._menuConfirm(false);
      else if (m === 'leave') this.leave();
      else if (st === 'sound') this.setMuted(!this.isMuted());
      else if (st === 'motion') this.setReduceMotion(!this._reduced);
      else if (st === 'aim') this.setAimAssist(!this._aimAssist);
      if (st) this._syncMenu();
    });
    return (this._menuDom = wrap);
  }

  // cycle 25 D: the Gear guide inside the ☰ Menu (MMGearCoach.guide: every number comes from the real modules / realm.js constants), plus "Show the tips again"
  _guideOpen(on) {
    const d = this._menuDom; if (!d || !this.gearCoachOn()) return;
    const g = d.querySelector('.rm-guide'); if (!g) return;
    if (on) {
      g.textContent = '';
      const h = document.createElement('strong'); h.textContent = '📖 Gear guide'; g.appendChild(h);
      MMGearCoach.guide(this.gearCoachOpts()).forEach((r) => { const p = document.createElement('p'); p.className = 'rm-guide-row'; p.dataset.guide = r.id; const b = document.createElement('b'); b.textContent = r.head + ': '; p.append(b, r.text); g.appendChild(p); });
      const again = document.createElement('button'); again.type = 'button'; again.className = 'rm-btn'; again.dataset.m = 'tips-again'; again.textContent = '↺ Show the gear tips again'; again.disabled = !(this.save.gc && this.save.gc.length);
      const back = document.createElement('button'); back.type = 'button'; back.className = 'rm-btn'; back.dataset.m = 'guide-back'; back.textContent = '← Back'; g.append(again, back);
    }
    g.classList.toggle('hidden', !on); d.querySelector('.rm-main').classList.toggle('hidden', on);
    const f = d.querySelector(on ? 'button[data-m="guide-back"]' : 'button[data-m="gearguide"]'); if (f && f.focus && this.panel === 'menu') f.focus({ preventScroll: true });
  }

  _menuConfirm(on) {
    const d = this._menuDom; if (!d) return;
    d.querySelector('.rm-confirm').classList.toggle('hidden', !on);
    d.querySelector('.rm-main').classList.toggle('hidden', on);
    const f = d.querySelector(on ? 'button[data-m="restart-yes"]' : 'button[data-m="resume"].rm-btn'); if (f && f.focus && this.panel === 'menu') f.focus({ preventScroll: true });
  }

  _syncMenu() {
    const d = this._menuDom; if (!d) return;
    d.querySelector('.rm-restart-copy').textContent = this.mode === 'world' && !this.dungeon
      ? 'Return to the island spawn? You keep your items and shards.'
      : 'Restart? You keep your items and shards; your wave resets.';
    ['heroes', 'herostats'].forEach((k) => { const hb = d.querySelector(`button[data-m="${k}"]`); if (hb) hb.classList.toggle('hidden', !this.onHeroPanel || !!this.team); });
    { const gb = d.querySelector('button[data-m="gearguide"]'); if (gb) gb.classList.toggle('hidden', !this.gearCoachOn()); } // cycle 25 D: only where the stacking gear systems exist
    const rs = d.querySelector('button[data-m="restart"]'); const note = d.querySelector('.rm-note');
    const can = this.canRestart(); rs.disabled = !can;
    note.textContent = can ? '' : this.team ? 'Restart is off during a shared run: your partner is fighting too.' : this.dungeon ? 'Restart is off in a Warren: leave and enter again for a new one.' : '';
    note.classList.toggle('hidden', can);
    const sn = d.querySelector('.rm-stash'); const st = this.menuNote ? String(this.menuNote() || '') : '';
    if (sn.textContent !== st) sn.textContent = st; sn.classList.toggle('hidden', !st);
    const set = (k, label, on) => { const b = d.querySelector(`button[data-set="${k}"]`); const t = `${label}: ${on ? 'on' : 'off'}`; if (b.textContent !== t) b.textContent = t; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('on', on); };
    set('sound', '🔊 Sound', !this.isMuted()); set('motion', '🌀 Reduce motion', !!this._reduced); set('aim', '🎯 Aim assist', !!this._aimAssist);
  }

  _ensureDeathDom() {
    if (this._deathDom) return this._deathDom;
    const ov = document.getElementById('realm-overlay'); if (!ov) return null;
    const wrap = document.createElement('div');
    wrap.id = 'realm-death'; wrap.className = 'rm-panel hidden'; wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-label', 'You fell'); wrap.style.display = 'none';
    wrap.innerHTML = '<div class="realm-bp-card rm-card"><div class="realm-bp-head"><strong>☠️ You fell in the Realm</strong></div><div class="rm-recap"></div>'
      + '<div class="rm-main"><button type="button" class="rm-btn" data-d="again">↻ Try again</button><button type="button" class="rm-btn" data-d="leave">🚪 Leave</button></div></div>';
    ov.appendChild(wrap);
    wrap.addEventListener('click', (e) => { const b = e.target.closest('button[data-d]'); if (!b) return; if (b.dataset.d === 'again') this.restart(); else this.leave(); });
    return (this._deathDom = wrap);
  }

  _showDeath() {
    const d = this._ensureDeathDom(); if (!d) { this.stop(); this.onExit('death'); return; }
    this._deathShown = true; this.keys = {}; this.mouse.down = false; this.aimVec.on = false; this.moveVec.x = 0; this.moveVec.y = 0;
    const showWave = this.mode !== 'world' || !!this.dungeon;
    const waveRow = showWave ? `<div class="realm-board-row"><span>🌊 Wave reached</span><b>${Math.max(1, this.run.wave)}</b></div>` : '<div class="realm-board-row rm-zone-row"><span>🗺️ Zone</span><b></b></div>';
    d.querySelector('.rm-recap').innerHTML = `${waveRow}<div class="realm-board-row"><span>⚔️ Kills</span><b>${this.run.kills}</b></div><div class="realm-board-row"><span>💎 Shards this run</span><b>+${this.run.shards}</b></div><div class="realm-board-row"><span>🎁 Survivor's cache</span><b>${this._lastCache.replace(/^cache: /, '')}</b></div>${this.run.assisted ? '<div class="realm-board-row rm-assisted"><span>🛟 Run</span><b>Assisted</b></div>' : ''}`;
    if (!showWave) { const zb = d.querySelector('.rm-zone-row b'); if (zb) zb.textContent = this._deathZone || this._zoneLabel(); } // textContent: the zone name comes from the page
    const sn = this.menuNote ? String(this.menuNote() || '') : '';
    if (this._felledBy) { const fr = document.createElement('div'); fr.className = 'realm-board-row rm-felled-row'; const a = document.createElement('span'); a.textContent = '💥 Felled by'; const v = document.createElement('b'); v.textContent = this._felledBy; fr.appendChild(a); fr.appendChild(v); const rc = d.querySelector('.rm-recap'); rc.insertBefore(fr, rc.firstChild); } // textContent: boss names come from the page
    if (sn) { const row = document.createElement('div'); row.className = 'realm-board-row rm-stash-row'; row.textContent = sn; d.querySelector('.rm-recap').appendChild(row); }
    d.classList.remove('hidden'); d.style.display = 'flex'; this._deathGuard(true);
    const f = d.querySelector('button[data-d="again"]'); if (f && f.focus) f.focus({ preventScroll: true });
  }

  _hideDeath() { const d = this._deathDom; if (d) { d.classList.add('hidden'); d.style.display = 'none'; this._deathGuard(false); } }

  renderBoard() {
    const root = document.getElementById('realm-board-body');
    if (!root) return;
    const sv = this.save; const kb = sv.kb;
    const t = sv.bossBestT ? `${(sv.bossBestT / 10).toFixed(1)} s` : '—';
    const rows = [
      ['🏆', 'Best wave', sv.bestWave + (sv.bestWaveA ? ' (Assisted)' : '')], ['⭐', 'Level', sv.level], ['💎', 'Shards banked', sv.shards], ['☠️', 'Falls', sv.deaths],
      ['🟣', 'Whirlers', kb.spiral], ['🔺', 'Snipers', kb.aimed], ['🟠', 'Bursters', kb.ring], ['✨', 'Wanderers', kb.drifter],
      ['👹', 'Gloomheart defeated', kb.boss], ['⏱️', 'Fastest Gloomheart', t],
    ];
    root.innerHTML = rows.map(([i, l, v]) => `<div class="realm-board-row"><span>${i} ${l}</span><b>${v}</b></div>`).join('');
  }

  equip(uid) {
    const it = this.save.items.find((x) => x.n === uid);
    if (!it) return false;
    const slot = RM_ITEM_BY_ID[it.id].slot;
    if (RM_SLOTS.indexOf(slot) < 0) return false; // inert wpn_ / arm_ item from a newer build (or ?gear=0): kept, never equipped
    if (this.save.eq[slot] !== uid && RM_ITEM_BY_ID[it.id].wpn && !this._wpnCanEquip(RM_ITEM_BY_ID[it.id])) return false; // styled weapon: the hero's family only
    if (this.save.eq[slot] !== uid && !this._gearOk(it)) return false; // G7: armor by class family (MMGear), tiers by heroGateLevel(); unequipping is always allowed
    if (this.save.eq[slot] === uid) delete this.save.eq[slot]; else this.save.eq[slot] = uid;
    this._afterGearChange();
    return true;
  }

  // ---------- cycle 25 D: gear tips + Gear guide (MMGearCoach). The seen tips live in the additive optional save key `gc` (cleaned by rmCleanSave). ----------
  gearCoachOn() { return !!RM_STACK_ON && typeof MMGearCoach !== 'undefined' && !!MMGearCoach && !rmFlagOff('gearcoach'); }
  gearCoachOpts() { return { combineCount: RM_COMBINE_COUNT, rarities: RM_RARITIES.map((r) => r.name), slots: RM_EQ_KEYS.length, rateCap: RM_RATE_CAP }; }
  gearCoachSeen(id) { return !this.gearCoachOn() || MMGearCoach.seen(this.save.gc, id); }
  gearCoachText(id) { return this.gearCoachOn() ? MMGearCoach.tip(id, this.gearCoachOpts()) : ''; }
  gearCoachMark(ids) { // ids: one tip id, an array, or 'all' (Skip tips); persists once
    if (!this.gearCoachOn()) return false;
    const list = ids === 'all' ? MMGearCoach.IDS.slice() : [].concat(ids); let g = MMGearCoach.clean(this.save.gc);
    list.forEach((id) => { g = MMGearCoach.mark(g, id); });
    if (g.length === MMGearCoach.clean(this.save.gc).length) return false;
    this.save.gc = g; try { this.onSave(this.save); } catch (e) { /* storage blocked: shown once this visit anyway */ }
    return true;
  }
  gearCoachReset() { if (!this.gearCoachOn() || !this.save.gc) return false; delete this.save.gc; this._gcLive = null; try { this.onSave(this.save); } catch (e) { /* storage blocked */ } return true; }
  // the tip text to show for `id` inside a panel keyed by `key` (the open forge item): marks it seen at its first display and keeps it up while that same panel stays open
  gearCoachShow(id, key) {
    if (!this.gearCoachOn()) return '';
    if (this._gcLive && this._gcLive.id === id && this._gcLive.key === key) return this.gearCoachText(id);
    if (this.gearCoachSeen(id)) return '';
    this.gearCoachMark(id); this._gcLive = { id, key }; return this.gearCoachText(id);
  }
  // what the world coach asks at a quiet moment: { trio: three items of one slot type could combine now, epic: an Epic is held }. Cheap: re-read only when the bag changed.
  gearCoachCtx() {
    const sv = this.save; const items = sv && Array.isArray(sv.items) ? sv.items : []; const sig = items.length + ':' + sv.nextUid;
    if (this._gcSig !== sig) {
      this._gcSig = sig; let trio = false;
      if (this.combinePerType() && items.length >= RM_COMBINE_COUNT) { for (let i = 0; i < items.length && !trio; i++) { let c = null; try { c = this.combinable(items[i].n); } catch (e) { c = null; } if (c && !c.blocked) trio = true; } }
      this._gcCtx = { trio, epic: items.some((x) => x && x.r === RM_RARITIES.length - 1) };
    }
    return this._gcCtx;
  }

  // Fuse RM_COMBINE_COUNT identical items (same gear + rarity) into ONE of the next rarity: +50%..+80% of the stat. The item you clicked survives upgraded.
  // cycle 19: per slot TYPE (weapon / armor / charm / ring) with gear stacking on; ?stack=0 = identical items only (rmCombinePlan). Same tier always.
  combinePerType() { return RM_STACK_ON; }
  combinable(uid) {
    const sv = this.save;
    const eqUids = new Set(RM_EQ_KEYS.map((sl) => sv.eq[sl]).filter(Boolean));
    const canWear = (x) => this._combineWearOk(x); // cycle 24: survivor tie-break; cycle 25: also who may take a worn slot
    const canWearLater = (x) => this._combineWearLater(x); // cycle 26 (M3): locked only by the hero level = a survivor that waits in the bag
    return rmCombinePlan(sv.items, uid, eqUids, this.combinePerType(), { canWear, canWearLater });
  }
  // cycle 29 A16: while renderBackpack runs, the answers are memoised per item (this._cwMemo, a Map set and cleared there)
  _combineWearLater(x) { const m = this._cwMemo; if (!m || !x || typeof x !== 'object') return this._combineWearLater0(x); const k = 'l'; let r = m.get(x); if (!r) { r = {}; m.set(x, r); } if (r[k] === undefined) r[k] = this._combineWearLater0(x); return r[k]; }
  _combineWearOk(x) { const m = this._cwMemo; if (!m || !x || typeof x !== 'object') return this._combineWearOk0(x); const k = 'o'; let r = m.get(x); if (!r) { r = {}; m.set(x, r); } if (r[k] === undefined) r[k] = this._combineWearOk0(x); return r[k]; }
  _combineWearLater0(x) { const d = x && RM_ITEM_BY_ID[x.id]; return !!d && !this._gearOk(x) && this._gearWhy(x) === 'level' && !(d.wpn && !this._wpnCanEquip(d)); }
  _combineWearOk0(x) { const d = x && RM_ITEM_BY_ID[x.id]; return !!d && this._gearOk(x) && !(d.wpn && !this._wpnCanEquip(d)); }

  // combineText(plan) -> 'Combine 3 Rare weapons → Epic: keeps T9 Spark Wand (equipped), uses Quickfire Wand + Spark Wand' (per-type only, else '').
  combineText(c) {
    if (!c || !this.combinePerType()) return '';
    const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const sv = this.save, def = RM_ITEM_BY_ID[c.keep.id];
    const word = { weapon: 'weapons', armor: 'armour pieces', charm: 'charms', ring: 'rings' }[def.slot] || 'items';
    const nm = (x) => `${RM_RARITIES[x.r].name} ${x.t ? 'T' + x.t + ' ' : ''}${(RM_ITEM_BY_ID[x.id] || {}).name || x.id}`;
    const eqd = RM_EQ_KEYS.some((sl) => sv.eq[sl] === c.keep.n);
    // cycle 24 (owner: any 3 of a type, the best survives one rarity up): say exactly what happens, whichever row was tapped
    const wt = c.wear === 'none' ? ` Your hero cannot wear any of these 3 ${word}.` : ''; // cycle 25: wearability
    const byN = (u) => sv.items.find((x) => x.n === u);
    const gl = (x) => { let g = 0; try { g = x && x.t && typeof MMGear !== 'undefined' ? MMGear.gate(x.t) : 0; } catch (e) { g = 0; } return g > 0 ? `hero Lv ${g}` : 'a higher hero level'; };
    if (c.later && c.blocked) { const w = byN(c.worn); return esc(`Cannot combine yet: your equipped ${w ? nm(w) : 'item'} would be used, and the best of these 3 ${word} (${nm(c.keep)}) needs ${gl(c.keep)} to wear, so it would wait in your backpack and the slot would be empty. Nothing is used. Get one more ${word.replace(/s$/, '')} (your equipped one then stays on) or reach ${gl(c.keep)}.`); } // cycle 26 (M3)
    if (c.blocked === 'wear') { const w = byN(c.worn); return esc(`Cannot combine: your equipped ${w ? nm(w) : 'item'} would be used, and your hero cannot wear the best of these 3 ${word} (${nm(c.keep)}). Unequip it or get more ${word} first.`); }
    if (c.blocked) return esc(`Already ${RM_RARITIES[c.keep.r].name}: nothing to upgrade (the best of these 3 ${word} is ${nm(c.keep)})${wt}`);
    // cycle 25: what happens to the worn item (the owner lost a weapon: the worn one was used and the survivor stayed in the bag)
    const tk = c.eqTake ? byN(c.eqTake) : null, kp = c.eqKept ? byN(c.eqKept) : null;
    const eqt = (tk ? `. Your equipped ${nm(tk)} will be used and the ${RM_RARITIES[c.to].name} ${nm(c.keep).replace(/^\S+ /, '')} takes its place.` : '') + (kp ? `${tk ? ' ' : '. '}Your equipped ${nm(kp)} stays equipped (not used).` : '');
    if (c.wear === 'later') return esc(`Combine ${RM_COMBINE_COUNT} ${word}: keeps the best (${nm(c.keep)}${eqd ? ', equipped' : ''}; you can wear it at ${gl(c.keep)}, it waits in your backpack), uses ${c.spend.map(nm).join(' + ')} → ${RM_RARITIES[c.to].name}${eqt}`); // cycle 26 (M3)
    if (c.wear === 'pref' || c.wear === 'equip') return esc(`Combine ${RM_COMBINE_COUNT} ${word}: keeps the best one you can wear (${nm(c.keep)}${eqd ? ', equipped' : ''}), uses ${c.spend.map(nm).join(' + ')} → ${RM_RARITIES[c.to].name}${eqt}`);
    return esc(`Combine ${RM_COMBINE_COUNT} ${word}: keeps the best (${nm(c.keep)}${eqd ? ', equipped' : ''}), uses the ${RM_COMBINE_COUNT - 1} weakest (${c.spend.map(nm).join(' + ')}) → ${RM_RARITIES[c.to].name}${wt}${eqt}`);
  }
  // cycle 25 (D econ P2): the spent pieces worth a "Sure?" first: worn, forged / levelled, soulbound (T11+), a signature / relic, or the best tier you own in
  // the slot (when the survivor does not keep that tier). -> [{ n, why }] ([] = plain junk: one tap). combine(uid) itself stays one call (test hooks).
  combineNeedsConfirm(uid) {
    const c = this.combinable(uid); if (!c || c.blocked) return [];
    const sv = this.save, G = RM_GEAR_ON && typeof MMGear !== 'undefined' ? MMGear : null, out = [];
    c.spend.forEach((x) => {
      const why = [];
      if (RM_EQ_KEYS.some((sl) => sv.eq[sl] === x.n)) why.push('equipped');
      if (rmCombineForged(x)) why.push([x.f].concat(x.fx || []).some((p) => rmLvOf(p) > 1) ? 'forged, levelled' : 'forged');
      if (x.t && G && typeof G.soulbound === 'function' && G.soulbound(x.t)) why.push('soulbound');
      if (x.sig || (G && typeof G.isSig === 'function' && G.isSig(x.id))) why.push('signature');
      if (x.t && !(c.keep.t >= x.t)) { const sl = (RM_ITEM_BY_ID[x.id] || {}).slot; let best = 0; sv.items.forEach((y) => { if (y.t && (RM_ITEM_BY_ID[y.id] || {}).slot === sl) best = Math.max(best, y.t); }); if (x.t >= best) why.push('your best tier'); }
      if (rmCombineStat(x) > rmCombineStat(c.keep)) why.push('YOUR HIGHEST-STAT PIECE'); // cycle 26 (M3): only when no other way keeps the worn slot filled
      if (why.length) out.push({ n: x.n, why });
    });
    return out;
  }
  combineSureText(uid) {
    const l = this.combineNeedsConfirm(uid); if (!l.length) return '';
    const nm = (u) => { const x = this.save.items.find((y) => y.n === u); return x ? `${RM_RARITIES[x.r].name} ${x.t ? 'T' + x.t + ' ' : ''}${(RM_ITEM_BY_ID[x.id] || {}).name || x.id}` : '?'; };
    // cycle 27 fix A (F8): the survivor is the piece with the highest stat total (sell value + forged perk levels), NOT the worn one and not simply the highest tier,
    // so unequipping first changes nothing. Say so when a higher-tier piece is spent for a lower-tier survivor.
    let why = ''; try { const c = this.combinable(uid); if (c && c.keep && c.spend.some((x) => (x.t || 0) > (c.keep.t || 0))) why = ' The piece with the most stat (rarity, tier and forged perk levels) survives, so the lower-tier one outranks the higher tier.'; } catch (e) { why = ''; }
    return `Sure? This combine uses ${l.map((e) => `${nm(e.n)} (${e.why.join(', ')})`).join(' and ')}. They are gone after it.${why}`;
  }
  _cbSureHtml(uid) { // cycle 25: the "Sure?" line + Confirm / Cancel under the tapped row (12 px text, 44 px targets)
    const t = this.combineSureText(uid); if (!t) return '';
    const esc = (x) => String(x).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    return `<span class="rm-cb-sure" data-cb-sure="${uid}" role="alert">${esc(t)}</span><button type="button" class="eq cb rm-cb-yes" data-combine-yes="${uid}" aria-label="Confirm combine: ${esc(t)}">Confirm combine</button><button type="button" class="eq rm-cb-no" data-combine-no="${uid}">Cancel</button>`;
  }
  // cycle 25 U: a short before / after for the Combine preview + the row highlight (survivor green, the two consumed rows red).
  combineBA(c) {
    if (!c || c.blocked || c.to === null) return '';
    const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const nm = (x) => `${RM_RARITIES[x.r].name} ${x.t ? 'T' + x.t + ' ' : ''}${(RM_ITEM_BY_ID[x.id] || {}).name || x.id}`;
    return `<b>Before</b> ${RM_COMBINE_COUNT} items: ${esc(nm(c.keep))}, ${c.spend.map((x) => esc(nm(x))).join(', ')}<br><b>After</b> 1 item: ${esc(`${RM_RARITIES[c.to].name} ${c.keep.t ? 'T' + c.keep.t + ' ' : ''}${(RM_ITEM_BY_ID[c.keep.id] || {}).name || c.keep.id}`)} (keeps its perks)<br><i>Best = highest rarity, tier and perk levels, worn or not: equipping a different piece first changes nothing.</i>`; // cycle 29 A5: why this one survives
  }
  _cbMark(root, uid) { // uid 0 clears
    const list = root && root.querySelector ? root.querySelector('#realm-bp-list') : null; if (!list) return;
    list.querySelectorAll('li.rm-cb-keep, li.rm-cb-use, li.rm-cb-src').forEach((l) => { l.classList.remove('rm-cb-keep', 'rm-cb-use', 'rm-cb-src'); const r = l.querySelector('.rm-cb-role'); if (r) r.textContent = ''; });
    list.querySelectorAll('.rm-cb-hint[aria-pressed="true"]').forEach((h) => h.setAttribute('aria-pressed', 'false'));
    if (!uid) return;
    const c = this.combinable(uid); if (!c || c.blocked) return;
    const mark = (x, cls, txt) => { const l = list.querySelector(`li[data-uid="${x.n}"]`); if (!l) return; l.classList.add(cls); const r = l.querySelector('.rm-cb-role'); if (r) r.textContent = txt; };
    mark(c.keep, 'rm-cb-keep', `KEEP: becomes ${RM_RARITIES[c.to].name}`);
    c.spend.forEach((x) => mark(x, 'rm-cb-use', 'USED UP: leaves your backpack'));
    const src = list.querySelector(`li[data-uid="${uid}"]`); if (src) src.classList.add('rm-cb-src');
    const h = list.querySelector(`.rm-cb-hint[data-cb-hint="${uid}"]`); if (h) h.setAttribute('aria-pressed', 'true');
  }
  _bindCbPrev(root) {
    if (!root || root.dataset.cbPrevBound) return;
    root.dataset.cbPrevBound = '1';
    const tog = (h) => { const u = Number(h.dataset.cbHint); this._cbPin = this._cbPin === u ? 0 : u; this._cbMark(root, this._cbPin); const nh = this._cbPin ? root.querySelector(`.rm-cb-hint[data-cb-hint="${u}"]`) : null; if (nh && nh.scrollIntoView) nh.scrollIntoView({ block: 'nearest' }); };
    root.addEventListener('click', (e) => { const h = e.target.closest && e.target.closest('.rm-cb-hint'); if (h) tog(h); });
    root.addEventListener('keydown', (e) => { const h = e.target.closest && e.target.closest('.rm-cb-hint'); if (h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tog(h); } });
    root.addEventListener('focusin', (e) => { const b = e.target.closest && e.target.closest('button[data-combine]'); if (b && !b.disabled && b.matches && b.matches(':focus-visible')) { this._cbPin = Number(b.dataset.combine); this._cbMark(root, this._cbPin); } }); // keyboard only: focusing Combine previews it (a mouse / touch focus would shift the layout between press and release and the click would miss)
  }
  combine(uid) {
    const c = this.combinable(uid); if (!c || c.blocked) return false; // cycle 24: an Epic-led trio is never consumed (cycle 25: nor a 'wear'-blocked one)
    if (c.eqTake && !this._combineWearOk(c.keep)) return false; // cycle 25: never empty a worn slot
    const sv = this.save;
    // The survivor: with stacking on the best of the three (rmCombinePlan, cycle 24), with ?stack=0 the equipped copy, else the one you clicked.
    const others = c.spend;
    const gone = new Set(others.map((x) => x.n));
    sv.items = sv.items.filter((x) => !gone.has(x.n));
    const wornGone = {}; RM_EQ_KEYS.forEach((slot) => { if (gone.has(sv.eq[slot])) { wornGone[slot] = sv.eq[slot]; delete sv.eq[slot]; } });
    // review F4: the survivor is replaced by a FRESH uid entry one rarity up (like reforge), never changed in place: a tab still holding the old r would
    // otherwise see a uid collision in the cross-tab merge and keep both copies. Its t / a / sig / f and its slot are kept.
    const ki = sv.items.indexOf(c.keep); const old = c.keep.n;
    const n = Math.max(sv.nextUid || 1, 1 + sv.items.reduce((m, x) => Math.max(m, x.n), 0)); sv.nextUid = n + 1;
    c.keep = Object.assign({}, c.keep, { n, r: c.keep.r + 1, u: rmItemTag() }); // a new entry: a new UR tag
    const ent = (p) => (p.l >= 2 ? { id: p.id, v: p.v, l: p.l } : { id: p.id, v: p.v }); // cycle 24: and every perk level
    if (c.keep.f) c.keep.f = ent(c.keep.f);
    if (Array.isArray(c.keep.fx)) c.keep.fx = c.keep.fx.map(ent); // cycle 19: the survivor keeps every forged perk
    if (ki >= 0) sv.items[ki] = c.keep; else sv.items.push(c.keep);
    RM_EQ_KEYS.forEach((slot) => { if (sv.eq[slot] === old) sv.eq[slot] = n; });
    // cycle 25 (owner: "I had weapon disappear upon combine"): the survivor takes the slot of a worn item this combine spent (the plan made sure it can be
    // worn), so a worn slot never ends empty.
    const ks = (RM_ITEM_BY_ID[c.keep.id] || {}).slot;
    if (ks && wornGone[ks] && !sv.eq[ks] && this._combineWearOk(c.keep)) sv.eq[ks] = n;
    if (this._forgeUid === old) this._forgeUid = n;
    rmGearHintOwn(sv);
    this._snd('levelup');
    this._itemText2(this.player.x, this.player.y - 34, c.keep.id, c.keep.r, `${RM_RARITIES[c.keep.r].name}!`, RM_ITEM_BY_ID[c.keep.id].icon, RM_RARITIES[c.keep.r].color);
    this._afterGearChange();
    return true;
  }

  discard(uid) {
    const i = this.save.items.findIndex((x) => x.n === uid);
    if (i < 0) return false;
    const it = this.save.items[i];
    this.save.shards += rmSellValue(it);
    this.save.items.splice(i, 1);
    RM_EQ_KEYS.forEach((slot) => { if (this.save.eq[slot] === uid) delete this.save.eq[slot]; });
    rmGearHintOwn(this.save);
    this._afterGearChange();
    return true;
  }
  // G-03 (b02-02/03/12/14): Sell asks "Sure?" first for an item worth keeping: equipped, soulbound, a signature / relic piece, or the best tier owned
  // in its slot. Plain junk stays one click. discard(uid) itself is unchanged (one call sells: test hooks and other code paths).
  sellNeedsConfirm(uid) {
    const sv = this.save; const it = sv.items.find((x) => x.n === uid); if (!it) return false;
    if (RM_EQ_KEYS.some((sl) => sv.eq[sl] === uid)) return true;
    if (it.sig) return true;
    if (rmCombineForged(it)) return true; // cycle 26 (beta M4): a forged / levelled piece asks first too
    const G = RM_GEAR_ON && typeof MMGear !== 'undefined' ? MMGear : null;
    if (G && ((typeof G.isSig === 'function' && G.isSig(it.id)) || (it.t && typeof G.soulbound === 'function' && G.soulbound(it.t)))) return true;
    if (it.t) { const sl = (RM_ITEM_BY_ID[it.id] || {}).slot; let best = 0; sv.items.forEach((x) => { if (x.t && (RM_ITEM_BY_ID[x.id] || {}).slot === sl) best = Math.max(best, x.t); }); if (it.t >= best) return true; }
    return false;
  }
  // G-03 arm delay: after a backpack / forge re-render every action button is inert for RM_ARM_MS, so the second click of a double-click (or a
  // double-tap) lands on a dead button instead of the row that slid under the pointer. Real `disabled` (keyboard Enter and the delegated
  // mad-maze.js handler respect it; Playwright waits for it). The look is kept (no 300 ms flash): the computed colours are pinned inline meanwhile.
  _armButtons(root) {
    if (!root || typeof setTimeout === 'undefined') return;
    const list = Array.from(root.querySelectorAll('#realm-bp-list button[data-act], #realm-bp-list button[data-combine], #realm-bp-list button.fg')).filter((b) => !b.disabled);
    // cycle 29 A16: read every computed style FIRST, then write (it was read-write-read-write per button: one forced style recalc per button, ~24 ms of 53 per 60-row render)
    const snapCs = list.map((b) => { const cs = getComputedStyle(b); return [cs.background, cs.color, cs.opacity, b.style.cssText]; });
    const keep = list.map((b, i) => { const v = snapCs[i]; b.style.background = v[0]; b.style.color = v[1]; b.style.opacity = v[2]; b.disabled = true; b.dataset.arm = '1'; return v[3]; });
    (this._armTs || []).forEach((t) => clearTimeout(t)); this._armTs = [];
    // b02-12: the destructive forge buttons (Salvage, Confirm salvage / reforge) wake after RM_FORGE_ARM_MS, and a click before then is ignored
    // even if it reaches the handler, so the second tap of a double-tap on "Confirm reforge" never lands on the Salvage under the finger.
    // cyc5 (b02-r3-01): Confirm salvage sleeps RM_FORGE_SAL_YES_MS after this render (the tap-chain rule is in _bindForge).
    const now = rmNowMs();
    const yesMs = Math.max(RM_FORGE_ARM_MS, RM_FORGE_SAL_YES_MS);
    const delay = (b) => (b.dataset.forgeYes === 'salvage' || b.dataset.msYes ? yesMs : b.dataset.msGo ? RM_FORGE_ARM_MS : b.dataset.forgeYes || b.dataset.forgeSalvage || b.dataset.forgeQuick ? RM_FORGE_ARM_MS : RM_ARM_MS);
    this._forgeArmUntil = now + RM_FORGE_ARM_MS;
    this._forgeSalYesUntil = now + yesMs;
    const ds = list.map(delay);
    const wake = (ms) => {
      let focusEl = null;
      list.forEach((b, i) => { if (ds[i] !== ms || !b.isConnected || !b.dataset.arm) return; b.disabled = false; b.style.cssText = keep[i]; delete b.dataset.arm; if (b.dataset.armFocus) { delete b.dataset.armFocus; focusEl = b; } });
      if (focusEl) { try { focusEl.focus({ preventScroll: true }); } catch (e) { /* focus is cosmetic */ } }
    };
    Array.from(new Set(ds.concat([RM_ARM_MS, RM_FORGE_ARM_MS]))).forEach((ms) => this._armTs.push(setTimeout(() => wake(ms), ms)));
  }
  _focusArmed(el) { if (!el) return; if (el.disabled && el.dataset.arm) el.dataset.armFocus = '1'; else { try { el.focus({ preventScroll: true }); } catch (e) { /* focus is cosmetic */ } } }
  // First click on a protected Sell: the button turns into "Sure? Sell +N" for RM_SELL_ASK_MS (re-armed, so a double-click cannot confirm it);
  // the second click sells through the normal discard path. No click for 3 s restores it.
  _bindSellAsk(root) {
    if (!root || root.dataset.sellAskBound) return;
    root.dataset.sellAskBound = '1';
    root.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button[data-act="sell-ask"]');
      if (!b || b.disabled) return;
      const uid = Number(b.dataset.uid); const it = this.save.items.find((x) => x.n === uid); if (!it) return;
      setTimeout(() => { // after every other click listener of this same click (mad-maze.js ignores 'sell-ask')
        if (!b.isConnected || b.dataset.act !== 'sell-ask') return;
        const label = b.textContent; const aria = b.getAttribute('aria-label') || '';
        b.dataset.act = 'discard'; b.textContent = `Sure? Sell +${rmSellValue(it)}💎`; b.setAttribute('aria-label', `Sure? Sell ${RM_ITEM_BY_ID[it.id].name} for ${rmSellValue(it)} shards`); b.classList.add('rm-sure');
        b.disabled = true; b.dataset.arm = '1';
        const lt = this.lossText(uid); let warn = null; // cycle 26 (beta M4): a worn / forged piece names what goes with it
        if (lt && b.parentNode) { warn = document.createElement('span'); warn.className = 'rm-sell-loss'; warn.dataset.sellLoss = String(uid); warn.setAttribute('role', 'alert'); warn.textContent = lt; b.parentNode.insertBefore(warn, b.nextSibling); }
        setTimeout(() => { if (b.isConnected && b.dataset.arm) { b.disabled = false; delete b.dataset.arm; } }, RM_ARM_MS);
        setTimeout(() => { if (b.isConnected && b.dataset.act === 'discard' && b.classList.contains('rm-sure')) { b.dataset.act = 'sell-ask'; b.textContent = label; b.setAttribute('aria-label', aria); b.classList.remove('rm-sure'); if (warn && warn.parentNode) warn.parentNode.removeChild(warn); } }, RM_SELL_ASK_MS);
      }, 0);
    });
  }

  // ---------- Forge (GW): salvage for dust, deterministic reforge (MMGearForge). Free in-game dust + shards only; no randomness anywhere. ----------
  // Off with ?gear=0, without mm-gear-forge.js or while the GW gate is closed (RM_FORGE_ON: on by default since P2; ?forge=0 closes it): no Forge section,
  // nothing creates `dust` / `f`, and the ones already saved are kept (a forged `f` still counts in the stats).
  forgeOn() { return RM_GEAR_ON && RM_FORGE_ON && typeof MMGearForge !== 'undefined' && !!MMGearForge && typeof MMGearForge.salvage === 'function' && !(this.team && this.team.isPvp); }
  // ---------- cycle 27: the dust faucet ----------
  // dustFaucetOn() -> the faucet pays here (forge on, ?dust=0 not given, a forge module that has the table).
  dustFaucetOn() { return RM_DUST_ON && this.forgeOn() && typeof MMGearForge.faucetDust === 'function'; }
  // grantDust(kind, i, o) -> the dust paid (0 = off / unknown kind). kind / i / o as MMGearForge.faucetDust. The daily soft caps live in the additive save key
  // `dd` ({ d: UTC day, t: Trial runs paid, g: dungeon bosses paid }): 'dboss' counts itself here, a Trial run is counted by dustBump('trial') when it starts.
  // The caller saves (a kill path uses saveSoon). A balance above RM_WALLET_MAX is clipped, with a note, by the next write (_walletClip).
  // cycle 29 A6: the day's counters, never reset by a clock that goes back or by a stale tab. _ddNow() returns the counters for the LATER of today and any
  // stored day (a clock set back keeps the later day's counters, it does not open a fresh day), and takes the larger counters of this tab and storage (a
  // second tab that has not saved yet cannot pay the first run / boss of the day again). Storage is read only for the daily-capped kinds (rare, never per mob).
  _ddNow(readStore) {
    const sv = this.save; if (!sv) return { d: rmDustDay(), t: 0, g: 0, b: 0 };
    let dd = sv.dd && typeof sv.dd === 'object' ? sv.dd : null; const today = rmDustDay();
    if (readStore) { let st = null; try { const r = rmReadStoredRealm(); st = r && r.dd && typeof r.dd.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dd.d) ? { d: r.dd.d, t: rmCleanCount(r.dd.t), g: rmCleanCount(r.dd.g), b: rmCleanCount(r.dd.b) } : null; } catch (e) { st = null; } if (st) dd = !dd || st.d > dd.d ? st : dd.d > st.d ? dd : { d: dd.d, t: Math.max(dd.t, st.t), g: Math.max(dd.g, st.g), b: Math.max(dd.b || 0, st.b || 0) }; }
    if (!dd || dd.d < today) dd = { d: today, t: 0, g: 0, b: 0 }; else dd = { d: dd.d, t: dd.t | 0, g: dd.g | 0, b: dd.b | 0 }; // a stored day LATER than today (clock set back) stays
    return dd;
  }
  grantDust(kind, i, o) {
    if (!this.dustFaucetOn()) return 0;
    const sv = this.save; if (!sv) return 0;
    const dd = this._ddNow(kind === 'dboss' || kind === 'boss' || kind === 'trialStep' || kind === 'trialDone');
    const opts = Object.assign({}, o);
    if (kind === 'dboss') opts.done = dd.g; else if (kind === 'boss') opts.done = dd.b; else if ((kind === 'trialStep' || kind === 'trialDone') && !Number.isFinite(opts.done)) opts.done = dd.t;
    let n = 0; try { n = MMGearForge.faucetDust(kind, i, opts); } catch (e) { n = 0; }
    if (!(n > 0)) return 0;
    sv.dust = (sv.dust || 0) + n;
    if (kind === 'dboss') { dd.g = Math.min(999, dd.g + 1); sv.dd = dd; }
    else if (kind === 'boss') { dd.b = Math.min(999, dd.b + 1); sv.dd = dd; }
    this.lastDust = { kind, n, done: opts.done };
    if (this.player) this._floatText(this.player.x, this.player.y - 58, `+${n} ✨`, '#d9b8ff');
    return n;
  }
  // dustDone(kind) -> how many 'trial' runs / 'dboss' clears were paid today (the Trial reads it at the start of a run, so leaving mid-run never resets it).
  dustDone(kind) { if (!this.save) return 0; const dd = this._ddNow(true); return kind === 'trial' ? dd.t : kind === 'boss' ? dd.b : dd.g; }
  dustBump(kind) { // one Trial run started today (dd.t + 1)
    const sv = this.save; if (!sv || kind !== 'trial' || !this.dustFaucetOn()) return;
    const dd = this._ddNow(true);
    dd.t = Math.min(999, dd.t + 1); sv.dd = dd;
  }
  // cycle 25: what replacing forged perk `index` throws away: { l, dust, shards } (its level and what levels 1 -> l cost at this item's tier and rarity),
  // or null when the perk is level 1 / not a levelled weapon perk. Replace never refunds levels (MMGearForge.replacePerk starts the new perk at Lv 1).
  forgeLevelLoss(uid, index) {
    const p = (this.forgePerks(uid) || [])[index]; if (!p || !(p.l > 1)) return null;
    const it = this.save.items.find((x) => x.n === uid); let c = null;
    try { c = typeof MMGearForge.levelCostTotal === 'function' ? MMGearForge.levelCostTotal(it.t, it.r, 1, p.l) : null; } catch (e) { c = null; }
    return { l: p.l, dust: c ? c.dust : 0, shards: c ? c.shards : 0 };
  }
  // cycle 26 (beta M4): what a Salvage / Sell throws away besides the item: { worn, perks: [{ text, l }], dust, shards } (about: every forged perk's add
  // cost at this tier / rarity plus its levels 1 -> l, MMGearForge.levelCost / levelCostTotal), or null when the item is neither worn nor forged.
  forgeSpentInfo(uid) {
    const sv = this.save, it = sv.items.find((x) => x.n === uid); if (!it) return null;
    const worn = RM_EQ_KEYS.some((sl) => sv.eq[sl] === uid);
    const list = [it.f].concat(Array.isArray(it.fx) ? it.fx : []).filter((p) => p && typeof p === 'object' && p.id);
    let dust = 0, shards = 0; const perks = [];
    const F = typeof MMGearForge !== 'undefined' ? MMGearForge : null;
    list.forEach((p, k) => {
      const l = rmLvOf(p); let text = p.id;
      try { text = (typeof MMGearAffix !== 'undefined' && MMGearAffix.describe([{ id: p.id, v: p.v }])[0]) || p.id; } catch (e) { text = p.id; }
      perks.push({ text: String(text).replace(/\s*[+-]?[\d.]+%?.*$/, '') || p.id, l });
      try { if (F && it.t && typeof F.levelCost === 'function') { const a = F.levelCost(it.t, it.r, 0); dust += a.dust * (k + 1); shards += a.shards * (k + 1); }
        if (F && it.t && l > 1 && typeof F.levelCostTotal === 'function') { const c = F.levelCostTotal(it.t, it.r, 1, l); dust += c.dust; shards += c.shards; } } catch (e) { /* cost unknown: names only */ }
    });
    if (!worn && !perks.length) return null;
    return { worn, perks, dust, shards };
  }
  // cycle 26 (beta M4): the warning line of a Salvage / protected Sell ('' for a plain spare): worn slot, forged perks with levels, about what they cost.
  lossText(uid) {
    const sp = this.forgeSpentInfo(uid); if (!sp) return '';
    const it = this.save.items.find((x) => x.n === uid), sl = (RM_ITEM_BY_ID[it.id] || {}).slot;
    const c = rmCompact;
    const k = sp.perks.length;
    return `⚠ ${sp.worn ? `This is your EQUIPPED ${sl === 'armor' ? 'armour' : sl || 'item'}: the slot is empty after it. ` : ''}${k ? `Its ${k} forged perk${k > 1 ? 's' : ''} (${sp.perks.map((p) => `${p.text} Lv ${p.l}`).join(', ')}) ${k > 1 ? 'are' : 'is'} lost${sp.dust || sp.shards ? `: about ${c(sp.dust)} dust + ${c(sp.shards)} 💎 spent, not refunded` : ''}.` : ''}`.trim();
  }
  _forgeView(it) { const v = { n: it.n, id: it.id, r: it.r }; if (it.t) v.t = it.t; if (it.a) v.a = it.a; if (it.sig) v.sig = it.sig; if (it.f) v.f = it.f; if (it.fx) v.fx = it.fx; return v; } // sig: review F5; fx: cycle 19
  // salvageInfo(uid) -> { dust, t, r, soulbound } or null (any tiered item; soulbound ones too).
  salvageInfo(uid) {
    if (!this.forgeOn()) return null;
    const it = this.save.items.find((x) => x.n === uid);
    if (!it || !it.t) return null;
    let r = null; try { r = MMGearForge.salvage(this._forgeView(it), RM_STACK_ON ? { stack: true } : undefined); } catch (e) { r = null; }
    return r && Number.isInteger(r.dust) && r.dust > 0 ? r : null;
  }
  // salvage(uid) -> the dust gained, or 0. The item leaves the backpack (and its slot).
  salvage(uid) {
    const info = this.salvageInfo(uid);
    if (!info) return 0;
    const sv = this.save; const i = sv.items.findIndex((x) => x.n === uid);
    if (i < 0) return 0;
    sv.items.splice(i, 1);
    RM_EQ_KEYS.forEach((slot) => { if (sv.eq[slot] === uid) delete sv.eq[slot]; });
    sv.dust = (sv.dust || 0) + info.dust;
    this._forgeUid = 0; this._forgeAsk = null;
    rmGearHintOwn(sv);
    this._afterGearChange();
    return info.dust;
  }
  // cycle 27 (owner: "tap a bunch and salvage at once"): salvageMany(uids) -> { n, dust }. Same rules as salvage(), for every listed uid in ONE save: a worn piece
  // is never taken (it is skipped, not unequipped), an item that is gone or not salvageable is skipped, the dust of each is added once.
  salvageMany(uids) {
    if (!this.forgeOn() || !Array.isArray(uids)) return { n: 0, dust: 0 };
    this.resyncSave();
    const sv = this.save; const worn = new Set(RM_EQ_KEYS.map((sl) => sv.eq[sl]).filter(Boolean));
    let n = 0, dust = 0;
    Array.from(new Set(uids)).forEach((uid) => {
      if (worn.has(uid)) return;
      const info = this.salvageInfo(uid); if (!info) return;
      const i = sv.items.findIndex((x) => x.n === uid); if (i < 0) return;
      sv.items.splice(i, 1); sv.dust = (sv.dust || 0) + info.dust; dust += info.dust; n++;
    });
    if (n) { this._forgeUid = 0; this._forgeAsk = null; this._msSel = new Set(); this._msAsk = false; rmGearHintOwn(sv); this._afterGearChange(); }
    return { n, dust };
  }
  // reforgeOptions(uid) -> [{ id, v, text, cost: { dust, shards }, current, afford }] (T7+ only; a signature affix is never offered) or null.
  reforgeOptions(uid) {
    if (!this.forgeOn() || typeof MMGearForge.reforgeOptions !== 'function') return null;
    const it = this.save.items.find((x) => x.n === uid);
    if (!it || !(it.t >= 7)) return null;
    let o = null; try { o = MMGearForge.reforgeOptions(this._forgeView(it)); } catch (e) { o = null; }
    if (!o) return null;
    const sv = this.save;
    return o.filter((x) => !(it.sig && x.id === it.sig)).map((x) => ({ id: x.id, v: x.v, text: x.text, cost: { dust: x.cost.dust, shards: x.cost.shards }, current: !!x.current, afford: (sv.dust || 0) >= x.cost.dust && sv.shards >= x.cost.shards }));
  }
  // reforge(uid, affixId) -> the new uid, or 0. Charges exactly the shown dust + shards once; the entry is replaced (a fresh uid, so the cross-tab merge
  // carries the new `f` like a new item) keeping t, a, sig and its slot.
  reforge(uid, affixId) {
    if (this.forgeOn()) this.resyncSave(); // FZ I6-dust: price it against what every tab has written (another tab may have spent this dust already)
    const opts = this.reforgeOptions(uid);
    const o = opts ? opts.find((x) => x.id === affixId) : null;
    if (!o || o.current || !o.afford) return 0;
    const sv = this.save; const i = sv.items.findIndex((x) => x.n === uid);
    if (i < 0) return 0;
    const it = sv.items[i];
    let nf = null; try { nf = MMGearForge.reforge(this._forgeView(it), affixId); } catch (e) { nf = null; }
    if (!nf || !nf.f || nf.f.id !== o.id) return 0;
    const n = sv.nextUid++;
    const ne = { n, id: it.id, r: it.r, u: rmItemTag(), t: it.t }; // a new entry: a new UR tag
    if (it.a) ne.a = it.a;
    if (it.sig) ne.sig = it.sig;
    ne.f = { id: nf.f.id, v: nf.f.v };
    if (Array.isArray(it.fx)) { const fx = it.fx.filter((p) => p && p.id !== ne.f.id).map((p) => (p.l >= 2 ? { id: p.id, v: p.v, l: p.l } : { id: p.id, v: p.v })); if (fx.length) ne.fx = fx; } // cycle 19: never drop the other perks (cycle 24: nor their levels)
    const undo = this._dustTxnStart();
    sv.items[i] = ne;
    RM_EQ_KEYS.forEach((slot) => { if (sv.eq[slot] === uid) sv.eq[slot] = n; });
    sv.dust = (sv.dust || 0) - o.cost.dust; sv.shards -= o.cost.shards;
    if (!this._dustTxnCommit(undo)) return 0;
    // review F13: a pending Lantern find of the old uid moves to the new one (same id / r / t / a), so the next settle still pays it
    try { if (typeof MMStash !== 'undefined' && MMStash.renumberFindIn && typeof localStorage !== 'undefined') MMStash.renumberFindIn(localStorage, uid, n, ne); } catch (e) { /* storage blocked: the find stays as it was */ }
    this._forgeUid = n; this._forgeAsk = null;
    this._snd('levelup');
    this._afterGearChange(true);
    return n;
  }
  // ---------- cycle 19: stacked forged perks (owner: "Realm forge works but doesn't stack perks"). Gear stacking on only (?stack=0: reforge above). ----------
  // forgeStackOn() -> the forge adds perks (up to MMGearForge.MAX_PERKS) instead of replacing the one forged affix.
  forgeStackOn() { return this.forgeOn() && RM_STACK_ON && typeof MMGearForge.addOptions === 'function' && typeof MMGearForge.addPerk === 'function' && typeof MMGearForge.perks === 'function'; }
  forgePerks(uid) {
    if (!this.forgeStackOn()) return null;
    const it = this.save.items.find((x) => x.n === uid);
    if (!it || !(it.t >= 7)) return null;
    let p = null; try { p = MMGearForge.perks(this._forgeView(it), RM_FOPT); } catch (e) { p = null; }
    return p ? p.map((x) => (x.l > 1 ? { id: x.id, v: x.v, l: x.l } : { id: x.id, v: x.v })) : null; // cycle 24: + the level (weapons)
  }
  // ---------- cycle 24 (owner: "stacked perks so you can max weapons to very high levels"): forge levels on WEAPON perks (gear stacking on only) ----------
  forgeLevelOn() { return this.forgeStackOn() && typeof MMGearForge.levelOptions === 'function' && typeof MMGearForge.levelUp === 'function'; }
  // _gearDps(st) -> the single-target damage/s proxy of a stats object: dmg x rate x (1 + crit) x (1 + venom / 2) (the gear-balance-sim weights).
  // cycle 26 fix3: crit and venom are what the active fire path really rolls (_critCtx: a weapon style / class volley crits at min(50%, own + keen));
  // venom is a chance (<= 100%). Same factor as MMGearStack.dpsFactor, so the panel's Damage/s and the enemy HP scale read one number.
  _gearDps(st) { if (!st) return 0; const c = this._critCtx(); return st.dmg * st.rate * (1 + Math.min(c.critCap, c.crit0 + (st.crit || 0))) * (1 + 0.5 * Math.min(1, st.venom || 0)) * this._blastGain(st); }
  // cycle 27: the group bonus of the Blast explosion in the Damage/s proxy: MMSplash.groupGain (the splash on one neighbour, share x area-average falloff). 1 without Blast / ?splash=0.
  // It is NOT in MMGearStack.dpsFactor (enemy HP scaling stays single-target: Blast levels kill groups faster, bosses are untouched).
  _blastGain(st) {
    if (!RM_SPLASH_ON || !st || !(st.splashFrac > 0) || !(st.splashR > 0) || !MMSplash.groupGain || !MMSplash.BLAST) return 1;
    const o = this._spG || (this._spG = { r: 0, frac: 0, inner: 0, edge: 0, max: 0 }); o.r = st.splashR; o.frac = st.splashFrac; o.inner = MMSplash.BLAST.INNER; o.edge = MMSplash.BLAST.EDGE; o.max = st.splashMax;
    return MMSplash.groupGain(o);
  }
  // _critCtx() -> { crit0, critCap } of the active fire path (_wShot / _firePlayerVolley / firePlayerBullet), the MMGearStack.dpsFactor ctx.
  _critCtx() {
    if (this._wpnOn()) return { crit0: this.weapon.crit > 0 ? this.weapon.crit : 0, critCap: 0.5 };
    const hp = this.heroProfile;
    if (hp && !(this.team && this.team.isPvp) && !(hp.shots === 1 && hp.pierce === 0 && hp.shotDmg === 1 && hp.critChance === 0 && hp.boltSpeed === 1)) return { crit0: hp.critChance > 0 ? hp.critChance : 0, critCap: 0.5 };
    return { crit0: 0, critCap: RM_STACK_ON ? 1 : 0.5 };
  }
  // _threatNow() -> the forge-level threat ratio: real damage/s of the build / the same build without forge levels (1 without levels, ?scale=0, ?stack=0).
  _threatNow() {
    const t = this._thrT; if (!RM_SCALE_ON || !t || typeof MMGearStack.threatTotals !== 'function') return 1;
    let r = 1; try { r = MMGearStack.threatTotals(t.full, t.ref, this._critCtx()); } catch (e) { r = 1; }
    return Number.isFinite(r) && r > 1 ? r : 1;
  }
  // _dpsWith(uid, item) -> the damage/s proxy with `item` in place of the backpack entry `uid`, worn as the weapon (pure: the save is restored at once).
  // cycle 25: the hero's defensive stats with armour `uid` worn (and replaced by `item` when given): { hp, guard, resist, speed, regen } (rounded for display).
  _defWith(uid, item) {
    const sv = this.save; const i = sv.items.findIndex((x) => x.n === uid); if (i < 0) return null;
    const was = sv.items[i]; let st = null;
    try { if (item) sv.items[i] = Object.assign({}, item, { n: uid }); st = this._calcStats({ eqOverride: { armor: uid } }); } catch (e) { st = null; } finally { sv.items[i] = was; }
    if (!st) return null;
    return { hp: Math.round(st.maxHp), guard: Math.round((st.guard || 0) * 10) / 10, resist: Math.round((st.resist || 0) * 1000) / 10, speed: Math.round(st.speed), regen: Math.round((st.regen || 0) * 100) / 100 };
  }
  _dpsWith(uid, item) {
    const sv = this.save; const i = sv.items.findIndex((x) => x.n === uid); if (i < 0) return 0;
    const was = sv.items[i]; let d = 0;
    try { if (item) sv.items[i] = Object.assign({}, item, { n: uid }); d = this._gearDps(this._calcStats({ eqOverride: { weapon: uid } })); } catch (e) { d = 0; } finally { sv.items[i] = was; }
    return d;
  }
  // cycle 26 (beta m7): the hero's real stats with weapon `uid` worn (as `item` when given): a compact numeric signature, so a level that changes nothing
  // (a perk past a mechanical limit: crit / status 100%, pierce 3 ...) is told apart from one that does. '' when it cannot be computed.
  _statSigWith(uid, item) {
    const sv = this.save; const i = sv.items.findIndex((x) => x.n === uid); if (i < 0) return '';
    const was = sv.items[i]; let sig = '';
    try { if (item) sv.items[i] = Object.assign({}, item, { n: uid }); const st = this._calcStats({ eqOverride: { weapon: uid } }) || {};
      sig = Object.keys(st).filter((k) => typeof st[k] === 'number').sort().map((k) => k + ':' + (Number.isFinite(st[k]) ? Number(st[k].toPrecision(9)) : 'x')).join(','); } catch (e) { sig = ''; } finally { sv.items[i] = was; }
    return sig;
  }
  // forgeLevelOptions(uid) -> [{ index, id, l, max, next, v, vNext, text, textNext, cost, afford, dps, dpsNext }] for a forged WEAPON, else null.
  // cycle 26: + noGain (true = the next level changes no real stat: at its limit) and limit (a short name of that limit).
  forgeLevelOptions(uid) {
    if (!this.forgeLevelOn()) return null;
    const it = this.save.items.find((x) => x.n === uid);
    if (!it || !(it.t >= 7)) return null; // cycle 25: armour perks level too
    let o = null; try { o = MMGearForge.levelOptions(this._forgeView(it), RM_FOPT); } catch (e) { o = null; }
    if (!o || !o.length) return null;
    const sv = this.save, arm = it.id.indexOf('arm_') === 0, dps = arm ? 0 : this._dpsWith(uid, null), df = arm ? this._defWith(uid, null) : null;
    let sig0 = null;
    return o.map((x) => {
      let nx = null; if (x.next !== null) { try { nx = MMGearForge.levelUp(this._forgeView(it), x.index, RM_FOPT); } catch (e) { nx = null; } }
      const r = { index: x.index, id: x.id, l: x.l, max: x.max, next: x.next, v: x.v, vNext: x.vNext, text: x.text, textNext: x.textNext, cost: x.cost ? { dust: x.cost.dust, shards: x.cost.shards } : null,
        afford: !!x.cost && (sv.dust || 0) >= x.cost.dust && sv.shards >= x.cost.shards, dps, dpsNext: nx && !arm ? this._dpsWith(uid, nx) : dps };
      if (arm) { r.arm = true; r.def = df; r.defNext = nx ? this._defWith(uid, nx) : df; } // cycle 25: armour shows real HP / guard / resist / speed / regen before -> after
      if (nx) { // cycle 26 (beta m7): a level that buys no real stat says so (it is still sold: a later build may need it)
        if (arm) r.noGain = JSON.stringify(r.def) === JSON.stringify(r.defNext);
        else { if (sig0 === null) sig0 = this._statSigWith(uid, null); const s1 = this._statSigWith(uid, nx); r.noGain = !!sig0 && sig0 === s1; }
        if (r.noGain) r.limit = ({ keen: 'crit 100%', venom: 'status chance 100%', pierce: 'pierce 3', resist: 'resist 40%', mend: 'the regen ceiling' })[x.id] || 'its limit';
      }
      return r;
    });
  }
  // forgeLevelUp(uid, index) -> the new uid, or 0. The same dust transaction as forgeAdd (resync, exact price, fresh uid + tag, write at once).
  forgeLevelUp(uid, index) {
    if (!this.forgeLevelOn()) return 0;
    this.resyncSave();
    const opts = this.forgeLevelOptions(uid); const o = opts ? opts.find((x) => x.index === index) : null;
    if (!o || !o.cost || !o.afford) return 0;
    const it = this.save.items.find((x) => x.n === uid);
    let nf = null; try { nf = MMGearForge.levelUp(this._forgeView(it), index, RM_FOPT); } catch (e) { nf = null; }
    return this._forgeCommit(uid, nf, o.cost);
  }
  // forgeAddOptions(uid) -> { k, max, opts: [{ id, v, text, cost, afford, current }] }: every legal affix; the ones already forged read current (not
  // offered), the rest cost costFor x (k + 1). null when the forge cannot act on the item.
  forgeAddOptions(uid) {
    const have = this.forgePerks(uid);
    if (!have) return null;
    const it = this.save.items.find((x) => x.n === uid);
    let o = null; try { o = MMGearForge.addOptions(this._forgeView(it)); } catch (e) { o = null; }
    if (!o) return null;
    const sv = this.save, max = MMGearForge.MAX_PERKS || 3;
    const aff = (c) => (sv.dust || 0) >= c.dust && sv.shards >= c.shards;
    const opts = o.filter((x) => !(it.sig && x.id === it.sig)).map((x) => ({ id: x.id, v: x.v, text: x.text, cost: { dust: x.cost.dust, shards: x.cost.shards }, afford: aff(x.cost), current: false }));
    const cur = have.map((p) => { let t = ''; try { t = MMGearAffix.describe([p])[0] || p.id; } catch (e) { t = p.id; } return { id: p.id, v: p.v, text: t, cost: null, afford: false, current: true }; });
    return { k: have.length, max, opts, cur };
  }
  // cycle 20 U: is the stacked weapon power already at its cap? (MMGearStack power { raw, hard }: raw is the plain sum of every power affix of the build,
  // hard is the ceiling the stack allows, = knee + (knee - 1) x MMGearStack.HEADROOM: 0.14 since cycle 23.) Once the plain sum is past that ceiling the
  // soft curve has already given most of the room and another keen / swift / venom / blast adds little, so the forge says so (between the knee and the
  // ceiling a perk still adds: no note). false with ?stack=0, gear off, no T7+ weapon (hard 1) or below the cap. Reads the stack only: no balance number is touched.
  powerAtCap() {
    if (!RM_STACK_ON) return false;
    let st = null; try { st = this._calcStats({ eqOverride: {} }); } catch (e) { st = null; }
    const p = st && st.stack && st.stack.power;
    if (p && p.uncapped) return false; // cycle 24 owner "There shouldn't be a cap on dps": no power cap exists with stacking on, so there is no note
    if (p && p.lv) return p.lv.raw >= p.lv.ceil - 1e-9;
    return !!(p && p.hard > 1 && p.raw >= p.hard - 1e-9);
  }
  forgeReplaceOptions(uid, index) {
    if (!this.forgeStackOn() || typeof MMGearForge.replaceOptions !== 'function') return null;
    const it = this.save.items.find((x) => x.n === uid);
    if (!it || !(it.t >= 7)) return null;
    let o = null; try { o = MMGearForge.replaceOptions(this._forgeView(it), index); } catch (e) { o = null; }
    if (!o) return null;
    const sv = this.save;
    return o.filter((x) => !(it.sig && x.id === it.sig)).map((x) => ({ id: x.id, v: x.v, text: x.text, cost: { dust: x.cost.dust, shards: x.cost.shards }, afford: (sv.dust || 0) >= x.cost.dust && sv.shards >= x.cost.shards }));
  }
  // forgeAdd(uid, affixId) / forgeReplace(uid, index, affixId) -> the new uid, or 0. Same transaction as reforge: resync, price, a fresh uid + tag, write at once.
  forgeAdd(uid, affixId) {
    if (!this.forgeStackOn()) return 0;
    this.resyncSave();
    const a = this.forgeAddOptions(uid); const o = a ? a.opts.find((x) => x.id === affixId) : null;
    if (!o || !o.afford) return 0;
    const it = this.save.items.find((x) => x.n === uid);
    let nf = null; try { nf = MMGearForge.addPerk(this._forgeView(it), affixId, RM_FOPT); } catch (e) { nf = null; }
    return this._forgeCommit(uid, nf, o.cost);
  }
  forgeReplace(uid, index, affixId) {
    if (!this.forgeStackOn()) return 0;
    this.resyncSave();
    const opts = this.forgeReplaceOptions(uid, index); const o = opts ? opts.find((x) => x.id === affixId) : null;
    if (!o || !o.afford) return 0;
    const it = this.save.items.find((x) => x.n === uid);
    let nf = null; try { nf = MMGearForge.replacePerk(this._forgeView(it), index, affixId, RM_FOPT); } catch (e) { nf = null; }
    return this._forgeCommit(uid, nf, o.cost);
  }
  _forgeCommit(uid, nf, cost) {
    const sv = this.save; const i = sv.items.findIndex((x) => x.n === uid);
    if (i < 0 || !nf || !nf.f) return 0;
    const it = sv.items[i];
    const n = sv.nextUid++;
    const ne = { n, id: it.id, r: it.r, u: rmItemTag(), t: it.t };
    if (it.a) ne.a = it.a;
    if (it.sig) ne.sig = it.sig;
    const ent = (p) => (p.l >= 2 ? { id: p.id, v: p.v, l: p.l } : { id: p.id, v: p.v }); // cycle 24: the perk level travels with the perk
    ne.f = ent(nf.f);
    if (nf.fx && nf.fx.length) ne.fx = nf.fx.map(ent);
    const undo = this._dustTxnStart();
    sv.items[i] = ne;
    RM_EQ_KEYS.forEach((slot) => { if (sv.eq[slot] === uid) sv.eq[slot] = n; });
    sv.dust = (sv.dust || 0) - cost.dust; sv.shards -= cost.shards;
    if (!this._dustTxnCommit(undo)) return 0;
    try { if (typeof MMStash !== 'undefined' && MMStash.renumberFindIn && typeof localStorage !== 'undefined') MMStash.renumberFindIn(localStorage, uid, n, ne); } catch (e) { /* storage blocked */ }
    this._forgeUid = n; this._forgeAsk = null;
    this._snd('levelup');
    this._afterGearChange(true);
    return n;
  }
  // FZ I6-dust: a dust spend is a transaction. The caller resyncs first (so the balance it checks is what storage holds plus this tab's own unsaved
  // delta), then the spend is written AT ONCE. If that write fails while storage holds a realm, the spend is undone: otherwise another tab could
  // spend the same dust from storage's balance, and the three-way merge (which never goes below 0) would hand out the difference for free.
  // With no readable storage at all (a page that saves elsewhere) no other tab can see this dust, so the spend stands as before.
  _dustTxnStart() { return JSON.parse(JSON.stringify(this.save)); }
  _dustTxnCommit(undo) {
    const ok = this.onSave(this.save);
    if (ok !== false || !rmReadStoredRealm()) return true;
    this._adopt(rmCleanSave(undo)); this.displayShards = this.save.shards;
    try { if (this.player) this._notice('Not saved (storage full): nothing was charged', '#ff9a8a'); } catch (e) { /* cosmetic */ }
    this._syncHud(); this.renderBackpack();
    return false;
  }
  // cycle 27: multi-select salvage (owner: "tap a bunch and salvage at once"). State: _msOn (select mode), _msSel (Set of uids), _msAsk (the Sure? step).
  // A worn piece cannot be ticked. The Sure? step names the total and anything that costs more than its dust (forged perks, Epic) and wakes after the
  // same short delay as Confirm salvage, so a fast double-tap never confirms.
  _msWorn() { const sv = this.save; return new Set(RM_EQ_KEYS.map((sl) => sv.eq[sl]).filter(Boolean)); }
  // cycle 27 fix A (F1): a piece a type chip hides is never ticked: the selection, the bar count and the Salvage action only ever cover VISIBLE pieces.
  _bpHides(it) { if (!this.bpViewOn()) return false; const ty = this._bpType || 'all'; return ty !== 'all' && this._bpTypeOf(it) !== ty; }
  _msPrune() {
    const sv = this.save; const worn = this._msWorn(); const keep = new Set();
    (this._msSel instanceof Set ? Array.from(this._msSel) : []).forEach((u) => { const it = sv.items.find((x) => x.n === u); if (it && !worn.has(u) && !this._bpHides(it) && this.salvageInfo(u)) keep.add(u); });
    this._msSel = keep; if (!keep.size) this._msAsk = false; return keep;
  }
  _msTotals() {
    const sel = this._msPrune(); let dust = 0, forged = 0, epic = 0;
    sel.forEach((u) => { const it = this.save.items.find((x) => x.n === u); const info = this.salvageInfo(u); dust += info ? info.dust : 0; if (it && (it.f || (it.fx && it.fx.length))) forged++; if (it && it.r === RM_RARITIES.length - 1) epic++; });
    return { n: sel.size, dust, forged, epic };
  }
  _msBar(root, mk, btn) {
    const list = root.querySelector('#realm-bp-list'); if (!list || !list.parentNode) return;
    const any = this.save.items.some((x) => x.t && this.salvageInfo(x.n));
    if (!this._msOn && !any) return;
    const bar = mk('div', 'rm-ms-bar'); bar.id = 'realm-bp-ms'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Salvage several pieces at once');
    const row = () => { const r = mk('div', 'rm-ms-row'); return r; };
    if (!this._msOn) {
      bar.appendChild(btn('☑ Select several to salvage', { msToggle: 1 }, 'Pick several pieces and salvage them at once'));
    } else {
      const t = this._msTotals();
      bar.appendChild(mk('div', 'rm-ms-help', 'Tap pieces to tick them. Worn pieces cannot be ticked.'));
      bar.appendChild(mk('div', 'rm-ms-count', `${t.n} selected · ${rmCompact(t.dust)} dust`));
      const r1 = row();
      r1.appendChild(btn('Tick all unworn', { msAll: 1 })); r1.appendChild(btn('Clear', { msClear: 1 })); r1.appendChild(btn('Done', { msToggle: 1 }, 'Leave select mode'));
      bar.appendChild(r1);
      if (t.n && !this._msAsk) { const r2 = row(); const go = btn(`Salvage ${t.n} for ${rmCompact(t.dust)} dust`, { msGo: 1 }); go.classList.add('rm-ms-go'); r2.appendChild(go); bar.appendChild(r2); }
      if (t.n && this._msAsk) {
        const q = mk('div', 'rm-forge-q rm-ms-q', `Salvage ${t.n} piece${t.n > 1 ? 's' : ''} for ${rmCompact(t.dust)} dust? They leave your backpack.`);
        bar.appendChild(q);
        if (t.forged || t.epic) bar.appendChild(mk('div', 'rm-ms-warn', `⚠ ${t.forged ? `${t.forged} ha${t.forged > 1 ? 've' : 's'} forged perks (what you spent on them is not refunded). ` : ''}${t.epic ? `${t.epic} ${t.epic > 1 ? 'are' : 'is'} Epic. ` : ''}Untick them first if you want to keep them.`));
        const r3 = row(); const yes = btn(`Confirm: salvage ${t.n}`, { msYes: 1 }); yes.classList.add('rm-ms-yes'); r3.appendChild(yes); r3.appendChild(btn('Cancel', { msNo: 1 })); bar.appendChild(r3);
      }
    }
    list.parentNode.insertBefore(bar, list);
  }
  _msRow(li, it, mk, btn) {
    const info = this.salvageInfo(it.n); if (!info) return;
    const worn = this._msWorn().has(it.n); const on = !worn && this._msSel instanceof Set && this._msSel.has(it.n);
    li.classList.toggle('rm-ms-on', on);
    const b = btn(worn ? 'Worn' : on ? `☑ Selected · ${rmCompact(info.dust)} dust` : `☐ Select · ${rmCompact(info.dust)} dust`, worn ? { msWorn: it.n } : { msPick: it.n }, worn ? 'Worn pieces cannot be ticked' : `${on ? 'Untick' : 'Tick'} this piece for salvage`);
    b.classList.add('rm-ms-pick'); b.style.gridColumn = '1 / -1'; b.style.justifySelf = 'start'; b.setAttribute('aria-pressed', on ? 'true' : 'false'); if (worn) b.disabled = true;
    const cmpEl = li.querySelector('.rm-cmp'); if (cmpEl) li.insertBefore(b, cmpEl); else li.appendChild(b);
  }
  // The Forge section of the open item (DOM + textContent only; 44 px targets). Built after the backpack list is rendered.
  _forgeDom(root) {
    if (!this.forgeOn() || !root) return;
    const sv = this.save;
    const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const btn = (text, data, label) => {
      const b = mk('button', 'fg', text); b.type = 'button';
      Object.keys(data).forEach((k) => { b.dataset[k] = String(data[k]); });
      if (label) b.setAttribute('aria-label', label);
      b.style.cssText = 'height:auto;min-height:44px;min-width:44px;max-width:100%;white-space:normal;text-align:left;padding:6px 10px;box-sizing:border-box;overflow-wrap:anywhere';
      return b;
    };
    const cost = (c) => `${rmCompact(c.dust)} dust + ${rmCompact(c.shards)} 💎`; // cycle 24: compact above 10 000
    this._msBar(root, mk, btn); // cycle 27: the multi-select salvage toggle / bar above the list
    const row = () => { const r = mk('div'); r.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px'; return r; };
    // cycle 20 U: with the weapon power already at its cap (MMGearStack) a power perk (keen / swift / venom / blast) adds almost nothing: say so under it
    const capOn = this.powerAtCap(); const POW = (typeof MMGearStack !== 'undefined' && MMGearStack && MMGearStack.POWER_IDS) || ['keen', 'swift', 'venom', 'blast'];
    const capNote = (box, id) => { if (capOn && POW.indexOf(id) >= 0) { const n = mk('div', 'rm-forge-cap', 'Power is at its cap: this perk adds little'); n.dataset.capNote = id; box.appendChild(n); } };
    sv.items.forEach((it) => {
      if (!it.t) return;
      const li = root.querySelector(`#realm-bp-list li[data-uid="${it.n}"]`);
      if (!li) return;
      if (this._msOn) { this._msRow(li, it, mk, btn); return; } // cycle 27: select mode: one Select button per row, no Forge / Quick salvage
      const open = this._forgeUid === it.n;
      const tg = btn(open ? '⚒ Close forge' : '⚒ Forge', { forgeOpen: it.n }, open ? 'Close the forge' : 'Open the forge for this item');
      tg.setAttribute('aria-expanded', open ? 'true' : 'false'); tg.style.gridColumn = '1 / -1'; tg.style.justifySelf = 'start';
      const cmpEl = li.querySelector('.rm-cmp'); if (cmpEl) li.insertBefore(tg, cmpEl); else li.appendChild(tg); // above the hover / long-press compare line, so showing it never moves the toggle
      { const qsi = open ? null : this.salvageInfo(it.n); // cycle 27: one-tap "Quick salvage" on each tiered row: picks only this item and asks Sure? (the forge confirm, with the same warnings and wake delay)
        if (qsi) { const qs = btn(`♻ Salvage ${qsi.dust}`, { forgeQuick: it.n }, `Quick salvage: this item only, for ${qsi.dust} dust (asks first)`); qs.classList.add('rm-qsalv'); qs.style.gridColumn = '1 / -1'; qs.style.justifySelf = 'start'; tg.after(qs); } }
      if (!open) return;
      li.classList.add('rm-forge-open'); // cycle 20 U: realm-ui.css gives an open-forge row one column of its own width (the forge box no longer runs past the card)
      let box = mk('div', 'rm-forge'); box.id = 'realm-bp-forge'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Forge');
      box.style.cssText = 'grid-column:1 / -1;display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:8px;background:rgba(0,0,0,.35);font-size:12px;line-height:1.35;min-width:0;max-width:100%;box-sizing:border-box;overflow-wrap:anywhere';
      box.appendChild(mk('div', 'rm-forge-wallet', `You have ${rmCompact(sv.dust || 0)} dust · ${rmCompact(sv.shards)} 💎`));
      { const gt = this.gearCoachShow('forge', it.n); if (gt) { // cycle 25 D: the one-time forge tip (12 px, a 44 px Got it and Skip tips)
        const g = mk('div', 'rm-gear-tip'); g.id = 'rm-gear-tip-forge'; g.setAttribute('role', 'status'); g.appendChild(mk('span', 'rm-gear-tip-t', gt));
        const gr = row(); gr.appendChild(btn('Got it', { gcDone: 'forge' })); gr.appendChild(btn('Skip tips', { gcDone: 'all' })); g.appendChild(gr); box.appendChild(g); } }
      const ask = this._forgeAsk;
      const sal = this.salvageInfo(it.n);
      if (ask && ask.kind === 'salvage' && sal) {
        box.appendChild(mk('div', 'rm-forge-q', `Salvage this item for ${sal.dust} dust? It leaves your backpack.${sal.soulbound ? ' Soulbound items can be salvaged.' : ''}`));
        const sp = this.forgeSpentInfo(it.n); // cycle 26 (beta M4): warn like Replace does (worn, forged perk levels, what they cost)
        if (sp) {
          const w = mk('div', 'rm-forge-lvloss rm-sal-loss', this.lossText(it.n));
          w.dataset.salLoss = sp.worn ? 'worn' : 'forged'; w.setAttribute('role', 'alert'); box.appendChild(w);
        }
        const r = row();
        r.appendChild(btn(`Confirm salvage +${sal.dust} dust`, { forgeYes: 'salvage', uid: it.n }));
        r.appendChild(btn('Cancel', { forgeNo: 1 }));
        box.appendChild(r);
      } else if (ask && ask.kind === 'reforge' && this.forgeStackOn()) { // cycle 19: add a perk (the others stay)
        const a = this.forgeAddOptions(it.n); const o = a ? a.opts.find((x) => x.id === ask.id) : null;
        if (o) {
          box.appendChild(mk('div', 'rm-forge-q', a.k ? `Forge ${o.text} onto this item as perk ${a.k + 1} of ${a.max} for ${cost(o.cost)}? Your other forged perks stay.` : `Forge ${o.text} onto this item for ${cost(o.cost)}?`));
          capNote(box, o.id);
          const r = row();
          const yes = btn(`Confirm: pay ${cost(o.cost)}`, { forgeYes: 'reforge', forgeMode: 'add', uid: it.n, affix: o.id }); if (!o.afford) yes.disabled = true;
          r.appendChild(yes); r.appendChild(btn('Cancel', { forgeNo: 1 }));
          box.appendChild(r);
        }
      } else if (ask && ask.kind === 'lv' && this.forgeLevelOn()) { // cycle 24: level up one forged weapon perk (asks first, like every forge spend)
        const lo = (this.forgeLevelOptions(it.n) || []).find((x) => x.index === ask.index);
        if (lo && lo.next !== null) {
          box.appendChild(mk('div', 'rm-forge-q', lo.arm ? `Level up ${lo.text} to Lv ${lo.next}/${lo.max} (${lo.textNext}) for ${cost(lo.cost)}? HP ${lo.def ? lo.def.hp : '?'} → ${lo.defNext ? lo.defNext.hp : '?'}, guard ${lo.def ? lo.def.guard : '?'} → ${lo.defNext ? lo.defNext.guard : '?'}.` : `Level up ${lo.text} to Lv ${lo.next}/${lo.max} (${lo.textNext}) for ${cost(lo.cost)}? Damage/s ${rmCompact(Math.round(lo.dps * 10) / 10)} → ${rmCompact(Math.round(lo.dpsNext * 10) / 10)}.`));
          if (lo.noGain) { const ng = mk('div', 'rm-forge-lvloss rm-forge-nogain', `⚠ No visible change: ${lo.limit === 'its limit' ? 'this stat is at its limit' : lo.limit + ' is already reached'}. This level costs ${cost(lo.cost)} and adds nothing now.`); ng.dataset.noGain = '1'; ng.setAttribute('role', 'alert'); box.appendChild(ng); } // cycle 26 (beta m7)
          capNote(box, lo.id);
          const r = row();
          const yes = btn(`Confirm: pay ${cost(lo.cost)}`, { forgeYes: 'level', forgeIdx: ask.index, uid: it.n }); if (!lo.afford) yes.disabled = true;
          r.appendChild(yes); r.appendChild(btn('Cancel', { forgeNo: 1 }));
          box.appendChild(r);
        }
      } else if (ask && (ask.kind === 'rep' || ask.kind === 'repPick') && this.forgeStackOn()) { // cycle 19: replace ONE chosen perk
        const have = this.forgePerks(it.n) || []; const old = have[ask.index];
        const opts = this.forgeReplaceOptions(it.n, ask.index) || [];
        let ot = ''; try { ot = old ? (MMGearAffix.describe([old])[0] || old.id) : ''; } catch (e) { ot = ''; }
        const o = ask.kind === 'repPick' ? opts.find((x) => x.id === ask.id) : null;
        const loss = this.forgeLevelLoss(it.n, ask.index); // cycle 25: name the levels this Replace throws away, before any pick and on the confirm
        const lossLine = () => { if (!loss) return; const w = mk('div', 'rm-forge-lvloss', `⚠ This loses ${ot} Lv ${loss.l}: the new perk starts at Lv 1 and the ${loss.l - 1} level${loss.l > 2 ? 's' : ''} (${cost({ dust: loss.dust, shards: loss.shards })} spent) ${loss.l > 2 ? 'are' : 'is'} not refunded.`); w.dataset.lvLoss = String(loss.l); w.setAttribute('role', 'alert'); box.appendChild(w); };
        if (o) {
          box.appendChild(mk('div', 'rm-forge-q', `Replace the forged ${ot}${loss ? ` (Lv ${loss.l})` : ''} with ${o.text} for ${cost(o.cost)}? Your other forged perks stay.`));
          lossLine();
          capNote(box, o.id);
          const r = row();
          const yes = btn(loss ? `Confirm: pay ${cost(o.cost)}, lose Lv ${loss.l}` : `Confirm: pay ${cost(o.cost)}`, { forgeYes: 'reforge', forgeMode: 'replace', forgeIdx: ask.index, uid: it.n, affix: o.id }); if (!o.afford) yes.disabled = true;
          r.appendChild(yes); r.appendChild(btn('Cancel', { forgeNo: 1 }));
          box.appendChild(r);
        } else if (old) {
          box.appendChild(mk('div', 'rm-forge-h', `Replace the forged ${ot}${loss ? ` (Lv ${loss.l})` : ''} with (the other perks stay):`)); lossLine();
          opts.forEach((x) => { const b = btn(`${x.text} · ${cost(x.cost)}${!x.afford ? ' · not enough' : ''}`, { forgeRepPick: x.id, forgeIdx: ask.index, uid: it.n }); if (!x.afford) b.disabled = true; box.appendChild(b); capNote(box, x.id); });
          box.appendChild(btn('Cancel', { forgeNo: 1 }));
        }
      } else if (ask && ask.kind === 'reforge') {
        const o = (this.reforgeOptions(it.n) || []).find((x) => x.id === ask.id);
        if (o) {
          const prev = this._forgedOf(it);
          let pt = ''; try { pt = prev ? (MMGearAffix.describe([prev])[0] || '') : ''; } catch (e) { pt = ''; }
          box.appendChild(mk('div', 'rm-forge-q', `Forge ${o.text} onto this item for ${cost(o.cost)}?${pt ? ` It replaces the forged ${pt}.` : ''}`));
          const r = row();
          const yes = btn(`Confirm: pay ${cost(o.cost)}`, { forgeYes: 'reforge', uid: it.n, affix: o.id }); if (!o.afford || o.current) yes.disabled = true;
          r.appendChild(yes); r.appendChild(btn('Cancel', { forgeNo: 1 }));
          box.appendChild(r);
        }
      } else {
        const add = this.forgeAddOptions(it.n); let opts = null;
        // cycle 19: with stacked perks the box grows after each confirm, so Salvage moves to the END of the box (never under the finger that just confirmed)
        const salBtn = sal ? btn(`Salvage for ${sal.dust} dust`, { forgeSalvage: it.n }, `Salvage for ${sal.dust} dust (asks first)`) : null;
        if (salBtn && !add) box.appendChild(salBtn);
        if (add) { // cycle 25 U: the forged perks (level, Level up, Replace) come first so they never sit under a long add-a-perk list, then the add picks, then Salvage
          const perkRows = () => {
          if (add.cur.length) {
            box.appendChild(mk('div', 'rm-forge-h rm-forge-perks', `Forged perks (${add.k} of ${add.max}):`));
            const lvo = this.forgeLevelOptions(it.n); // cycle 24: weapon perks level up (null for armour / ?stack=0)
            add.cur.forEach((p, i) => {
              const lo = lvo ? lvo.find((x) => x.index === i) : null;
              const card = mk('div', 'rm-forge-perk'); card.dataset.perkIdx = String(i); const bx = box; box = card; // cycle 25 U: one card per perk (name + Lv, next level, Level up, Replace)
              { const nm = String(p.text || p.id).split(' ')[0]; const ph = mk('div', 'rm-forge-ph'); ph.appendChild(mk('b', 'rm-forge-pn', nm)); ph.appendChild(mk('span', 'rm-forge-lvb', lo ? (lo.next === null ? `Lv ${lo.l}/${lo.max} max` : `Lv ${lo.l}/${lo.max}`) : '')); card.appendChild(ph); }
              if (lo) { // "Swift Lv 4/10" + the next level's value, cost and the damage/s it adds, then a Level up button
                const pct = (a, b) => (a > 0 ? Math.round((b / a - 1) * 1000) / 10 : 0);
                const ln = mk('div', 'rm-forge-lv', lo.next === null ? `${lo.text} · Lv ${lo.l}/${lo.max} (max level)` : `${lo.text} · Lv ${lo.l}/${lo.max} → Lv ${lo.next}: ${lo.textNext}`);
                ln.dataset.lvIdx = String(i); ln.dataset.lv = String(lo.l); ln.insertAdjacentHTML('afterbegin', this._perkIco(p.id, lo.l)); box.appendChild(ln); // cycle 25 G: perk icon + level ring
                if (lo.next !== null && lo.arm && lo.def && lo.defNext) { // cycle 25: an armour perk level shows what it adds to the real stats
                  const a = lo.def, b = lo.defNext, lab = { hp: 'HP', guard: 'guard', resist: 'resist', speed: 'speed', regen: 'regen' }, u = { resist: '%', regen: '/s' };
                  const ch = Object.keys(lab).filter((k) => a[k] !== b[k]).map((k) => `${lab[k]} ${rmCompact(a[k])}${u[k] || ''} → ${rmCompact(b[k])}${u[k] || ''}`);
                  const dl = mk('div', 'rm-forge-lvdef dim', `${ch.length ? ch.join(' · ') : 'no visible change: this stat is at its limit (resist 40%, regen ' + (MMGearStack.CURVES && MMGearStack.CURVES.mend ? MMGearStack.CURVES.mend.C : 1.38) + '/s)'} · ${cost(lo.cost)}`);
                  if (!lo.afford) dl.classList.add('rm-cost-no'); dl.dataset.def = JSON.stringify(a); dl.dataset.defNext = JSON.stringify(b); box.appendChild(dl);
                  const name = (lo.text.split(' ')[0] || lo.id);
                  const lb = btn(`⬆ Level up ${name} → Lv ${lo.next} · ${cost(lo.cost)}${!lo.afford ? ' · not enough' : ''}`, { forgeLv: i, uid: it.n }, `Level up the forged ${lo.text} to level ${lo.next} for ${cost(lo.cost)} (asks first)`);
                  lb.dataset.dust = String(lo.cost.dust); lb.dataset.shards = String(lo.cost.shards); if (!lo.afford) { lb.disabled = true; lb.classList.add('rm-cost-no'); }
                  lb.insertAdjacentHTML('afterbegin', this._perkIco(p.id, lo.next));
                  box.appendChild(lb);
                } else if (lo.next !== null) {
                  const dl = mk('div', 'rm-forge-lvdps dim', `Damage/s ${rmCompact(Math.round(lo.dps * 10) / 10)} → ${rmCompact(Math.round(lo.dpsNext * 10) / 10)} (+${pct(lo.dps, lo.dpsNext)}%) · ${cost(lo.cost)}${lo.noGain ? ` · no visible change: at its limit (${lo.limit})` : ''}`);
                  if (!lo.afford) dl.classList.add('rm-cost-no'); dl.dataset.dps = String(lo.dps); dl.dataset.dpsNext = String(lo.dpsNext); if (lo.noGain) dl.dataset.noGain = '1'; box.appendChild(dl);
                  const name = (lo.text.split(' ')[0] || lo.id);
                  const lb = btn(`⬆ Level up ${name} → Lv ${lo.next} · ${cost(lo.cost)}${lo.noGain ? ' · no visible change: at its limit' : ''}${!lo.afford ? ' · not enough' : ''}`, { forgeLv: i, uid: it.n }, `Level up the forged ${lo.text} to level ${lo.next} for ${cost(lo.cost)}${lo.noGain ? ` (no visible change: ${lo.limit} is reached)` : ''} (asks first)`);
                  if (lo.noGain) lb.dataset.noGain = '1';
                  lb.dataset.dust = String(lo.cost.dust); lb.dataset.shards = String(lo.cost.shards); if (!lo.afford) { lb.disabled = true; lb.classList.add('rm-cost-no'); }
                  lb.insertAdjacentHTML('afterbegin', this._perkIco(p.id, lo.next)); // the ring it will have after the level up
                  box.appendChild(lb);
                }
              }
              { const ll = lo && lo.l > 1 ? lo.l : 0; const rb = btn(`⚒ ${p.text} · Replace…${ll ? ` (loses Lv ${ll})` : ''}`, { forgeRep: i, uid: it.n }, `Replace the forged ${p.text} (the other perks stay)${ll ? `; this loses its level ${ll}` : ''}`); rb.insertAdjacentHTML('afterbegin', this._perkIco(p.id, lo ? lo.l : p.l)); box.appendChild(rb); } capNote(box, p.id); // the cycle 20 note stays under the perk's Replace row
              box = bx; bx.appendChild(card);
            });
          }
          };
          const addPicks = () => {
          if (add.k < add.max && add.opts.length) {
            box.appendChild(mk('div', 'rm-forge-h', add.k ? `Reforge: add perk ${add.k + 1} of ${add.max} (exact value and cost; the cost grows with each perk):` : 'Reforge: add one forged affix (exact value and cost):'));
            const cheap = add.opts.slice().sort((x, y) => (x.cost.dust + x.cost.shards) - (y.cost.dust + y.cost.shards))[0];
            let hint = null; try { hint = cheap && !cheap.afford && typeof MMGearForge.shortHint === 'function' ? MMGearForge.shortHint(cheap.cost, { dust: sv.dust || 0, shards: sv.shards }) : null; } catch (e) { hint = null; }
            if (hint) { const h = mk('div', 'rm-forge-short dim', hint.text); h.title = 'Counted in Godlands kills with every bag salvaged'; box.appendChild(h); }
            add.cur.concat(add.opts).forEach((o) => {
              const b = btn(o.current ? `${o.text} · forged now` : `${o.text} · ${cost(o.cost)}${!o.afford ? ' · not enough' : ''}`, { forgePick: o.id, uid: it.n });
              if (o.cost) { b.dataset.dust = String(o.cost.dust); b.dataset.shards = String(o.cost.shards); }
              b.dataset.v = String(o.v); b.insertAdjacentHTML('afterbegin', this._perkIco(o.id));
              if (o.current || !o.afford) b.disabled = true;
              if (!o.current && !o.afford) b.classList.add('rm-cost-no');
              box.appendChild(b);
              if (!o.current) capNote(box, o.id); // a perk already forged gets its note in the "Forged perks" rows below
            });
          }
          };
          perkRows();
          addPicks();
          if (add.k >= add.max) box.appendChild(mk('div', 'dim rm-forge-full', `All ${add.max} perk slots are forged. Replace one to change it.`));
          if (salBtn) box.appendChild(salBtn);
        } else if ((opts = this.reforgeOptions(it.n)) && opts.length) {
          box.appendChild(mk('div', 'rm-forge-h', 'Reforge: add one forged affix (exact value and cost):'));
          const cheap = opts.filter((o) => !o.current).sort((x, y) => (x.cost.dust + x.cost.shards) - (y.cost.dust + y.cost.shards))[0]; // ID-40: which side is short (fixed income table)
          let hint = null; try { hint = cheap && !cheap.afford && typeof MMGearForge.shortHint === 'function' ? MMGearForge.shortHint(cheap.cost, { dust: sv.dust || 0, shards: sv.shards }) : null; } catch (e) { hint = null; }
          if (hint) { const h = mk('div', 'rm-forge-short dim', hint.text); h.title = 'Counted in Godlands kills with every bag salvaged'; box.appendChild(h); }
          opts.forEach((o) => {
            const b = btn(`${o.text} · ${cost(o.cost)}${o.current ? ' · forged now' : !o.afford ? ' · not enough' : ''}`, { forgePick: o.id, uid: it.n });
            b.dataset.dust = String(o.cost.dust); b.dataset.shards = String(o.cost.shards); b.dataset.v = String(o.v); b.insertAdjacentHTML('afterbegin', this._perkIco(o.id));
            if (o.current || !o.afford) b.disabled = true;
            box.appendChild(b);
          });
        } else if (it.t < 7) box.appendChild(mk('div', 'dim', 'Reforge opens at T7.'));
      }
      if (cmpEl) li.insertBefore(box, cmpEl); else li.appendChild(box);
    });
  }
  _bindForge(root) {
    if (!root || root.dataset.forgeBound) return;
    root.dataset.forgeBound = '1';
    root.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button.fg');
      if (!b || b.disabled || !this.forgeOn()) return;
      const d = b.dataset;
      if (d.gcDone) { this.gearCoachMark(d.gcDone === 'all' ? 'all' : d.gcDone); this._gcLive = null; this.renderBackpack(); return; } // cycle 25 D: Got it / Skip tips
      if (d.msToggle || d.msPick || d.msAll || d.msClear || d.msGo || d.msNo || d.msYes) { // cycle 27: multi-select salvage
        if (d.msYes && rmNowMs() < (this._forgeSalYesUntil || 0)) return;
        const card = root.closest('.realm-bp-card') || root; const top = card.scrollTop;
        if (!(this._msSel instanceof Set)) this._msSel = new Set();
        if (d.msToggle) { this._msOn = !this._msOn; this._msSel = new Set(); this._msAsk = false; this._forgeUid = 0; this._forgeAsk = null; }
        else if (d.msPick) { const u = Number(d.msPick); if (this._msSel.has(u)) this._msSel.delete(u); else if (!this._msWorn().has(u) && this.salvageInfo(u)) this._msSel.add(u); this._msAsk = false; }
        else if (d.msAll) { const worn = this._msWorn(); root.querySelectorAll('#realm-bp-list li:not([hidden])').forEach((li) => { const u = Number(li.dataset.uid); if (!worn.has(u) && this.salvageInfo(u)) this._msSel.add(u); }); this._msAsk = false; }
        else if (d.msClear) { this._msSel = new Set(); this._msAsk = false; }
        else if (d.msGo) { if (this._msPrune().size) this._msAsk = true; }
        else if (d.msNo) this._msAsk = false;
        else if (d.msYes) { const r = this.salvageMany(Array.from(this._msPrune())); this._msOn = false; if (r.n) { try { this._notice(`Salvaged ${r.n} piece${r.n > 1 ? 's' : ''} for ${rmCompact(r.dust)} dust`, '#9ee8a8'); } catch (e) { /* cosmetic */ } } }
        this.renderBackpack(); card.scrollTop = top; return;
      }
      { // cyc5 (b02-r3-01): a tap chain starts on "Confirm reforge" and runs while taps keep coming less than RM_FORGE_RHYTHM_MS apart;
        // a Salvage / Confirm salvage tap inside it is ignored. Taps outside a chain (Forge, then Salvage) are not affected.
        const now = rmNowMs(), inChain = Number.isFinite(this._forgeChainAt) && now - this._forgeChainAt < RM_FORGE_RHYTHM_MS;
        if (inChain || d.forgeYes === 'reforge' || d.forgeYes === 'level') this._forgeChainAt = now; // cycle 24: a level-up confirm starts a chain too
        if (inChain && (d.forgeSalvage || d.forgeQuick || d.forgeYes === 'salvage')) return; }
      if ((d.forgeYes || d.forgeSalvage || d.forgeQuick) && rmNowMs() < (this._forgeArmUntil || 0)) return; // b02-12: too soon after a re-render
      if (d.forgeYes === 'salvage' && rmNowMs() < (this._forgeSalYesUntil || 0)) return; // cyc5: too soon after the salvage ask opened
      if (d.forgeOpen) { const u = Number(d.forgeOpen); this._forgeUid = this._forgeUid === u ? 0 : u; this._forgeAsk = null; this._gcLive = null; }
      else if (d.forgeQuick) { this._forgeUid = Number(d.forgeQuick); this._forgeAsk = { kind: 'salvage' }; this._gcLive = null; } // cycle 27: Quick salvage on the row opens the same Sure? step as Forge > Salvage (every guard and loss warning applies)
      else if (d.forgeSalvage) this._forgeAsk = { kind: 'salvage' };
      else if (d.forgePick) this._forgeAsk = { kind: 'reforge', id: d.forgePick };
      else if (d.forgeLv !== undefined) this._forgeAsk = { kind: 'lv', index: Number(d.forgeLv) }; // cycle 24
      else if (d.forgeYes === 'level') { this.forgeLevelUp(Number(d.uid), Number(d.forgeIdx)); return; }
      else if (d.forgeRep !== undefined) this._forgeAsk = { kind: 'rep', index: Number(d.forgeRep) }; // cycle 19: replace one chosen perk
      else if (d.forgeRepPick) this._forgeAsk = { kind: 'repPick', index: Number(d.forgeIdx), id: d.forgeRepPick };
      else if (d.forgeNo) this._forgeAsk = null;
      else if (d.forgeYes === 'salvage') { this.salvage(Number(d.uid)); return; }
      else if (d.forgeYes === 'reforge' && d.forgeMode === 'add') { this.forgeAdd(Number(d.uid), d.affix); return; } // cycle 19
      else if (d.forgeYes === 'reforge' && d.forgeMode === 'replace') { this.forgeReplace(Number(d.uid), Number(d.forgeIdx), d.affix); return; }
      else if (d.forgeYes === 'reforge') { this.reforge(Number(d.uid), d.affix); return; }
      else return;
      this.renderBackpack();
      const nb = root.querySelector('#realm-bp-forge button.fg') || root.querySelector(`button.fg[data-forge-open="${this._forgeUid}"]`); // keep keyboard focus in the forge
      if (nb && nb.focus) this._focusArmed(nb); // G-03: an armed button takes focus once it wakes
    });
  }

  // ---------- Nexus vendor stall (VN, NEXT-SLICES-3 Wave 4): MMGearForge.vendorStock / buyBack, free in-game dust only ----------
  // A fixed T1-T3 list at fixed dust prices (never soulbound, nothing rolled, no timer, no rotation, no random pack, no real money). Buy-back pays
  // MMGearForge.BUYBACK_RATIO of the item's sell value in dust for T1-T3 items only. Follows the forge gate (forgeOn: ?forge=0 / ?gear=0 / duels: off).
  // No new save key: a bought item is a plain { n, id, r: 0, t } entry (t 1-3 needs no affix seed) and dust is the GW `dust` field.
  vendorOn() { return this.forgeOn() && typeof MMGearForge.vendorStock === 'function' && typeof MMGearForge.buyBack === 'function'; }
  // vendorStock() -> [{ id, t, r: 0, price, name, afford, room }] or null when the stall is off.
  vendorStock() {
    if (!this.vendorOn()) return null;
    const d = new Date(); const th = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 4 - (d.getUTCDay() || 7))); // ISO week (the list does not depend on it)
    const wk = th.getUTCFullYear() + '-W' + String(Math.ceil(((th - Date.UTC(th.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0');
    let s = null; try { s = MMGearForge.vendorStock(wk); } catch (e) { s = null; }
    if (!Array.isArray(s)) return null;
    const sv = this.save; const dust = sv.dust || 0; const room = sv.items.length < RM_BACKPACK;
    return s.filter((o) => o && Object.prototype.hasOwnProperty.call(RM_ITEM_BY_ID, o.id) && Number.isInteger(o.t) && o.t >= 1 && o.t <= 3 && o.r === 0 && Number.isInteger(o.price) && o.price > 0)
      .map((o) => ({ id: o.id, t: o.t, r: 0, price: o.price, name: RM_ITEM_BY_ID[o.id].name, afford: dust >= o.price, room }));
  }
  // vendorBuy(id, t) -> the new item's uid, or 0. Charges exactly the listed dust once; refused without the dust or a free backpack slot.
  vendorBuy(id, t) {
    if (this.vendorOn()) this.resyncSave(); // FZ I6-dust: the balance every tab has written (see _dustTxnCommit)
    const o = (this.vendorStock() || []).find((x) => x.id === id && x.t === t);
    if (!o || !o.afford || !o.room) return 0;
    const undo = this._dustTxnStart();
    const sv = this.save; const n = Math.max(sv.nextUid || 1, 1 + sv.items.reduce((m, x) => Math.max(m, x.n), 0)); sv.nextUid = n + 1;
    sv.dust = (sv.dust || 0) - o.price;
    sv.items.push({ n, id: o.id, r: 0, u: rmItemTag(), t: o.t });
    if (!this._dustTxnCommit(undo)) return 0;
    this._snd('pickup');
    this._afterGearChange(true);
    return n;
  }
  // vendorBuyBackInfo(uid) -> { dust } or null (T1-T3 tiered items only; soulbound / T4+ / classic items are refused).
  vendorBuyBackInfo(uid) {
    if (!this.vendorOn()) return null;
    const it = this.save.items.find((x) => x.n === uid);
    if (!it || !it.t || it.t > 3) return null;
    let r = null; try { r = MMGearForge.buyBack(this._forgeView(it)); } catch (e) { r = null; }
    return r && Number.isInteger(r.dust) && r.dust > 0 ? { dust: r.dust } : null;
  }
  // vendorSellBack(uid) -> the dust paid, or 0. The item leaves the backpack (and its slot).
  vendorSellBack(uid) {
    const info = this.vendorBuyBackInfo(uid);
    if (!info) return 0;
    const sv = this.save; const i = sv.items.findIndex((x) => x.n === uid);
    if (i < 0) return 0;
    sv.items.splice(i, 1);
    RM_EQ_KEYS.forEach((slot) => { if (sv.eq[slot] === uid) delete sv.eq[slot]; });
    sv.dust = (sv.dust || 0) + info.dust;
    if (this._forgeUid === uid) { this._forgeUid = 0; this._forgeAsk = null; }
    rmGearHintOwn(sv);
    this._afterGearChange();
    return info.dust;
  }
  // openForge(): the backpack with the Forge section of a tiered item open (the equipped weapon first). false when the forge is off.
  openForge() {
    if (!this.forgeOn() || !this.active || this.state === 'dead') return false;
    const sv = this.save; const w = sv.items.find((x) => x.n === sv.eq.weapon && x.t);
    const it = w || sv.items.find((x) => x.t);
    this._forgeUid = it ? it.n : 0; this._forgeAsk = null;
    this._panel('bp');
    const f = typeof document !== 'undefined' ? document.querySelector('#realm-bp-forge button.fg') || document.getElementById('realm-bp-close') : null;
    if (f && f.focus) this._focusArmed(f);
    return true;
  }

  _afterGearChange(saved) { // saved: the caller has just written this change (a dust transaction), so no second write
    this.markStatsDirty(); this._calcStats();
    const p = this.player;
    p.hp = Math.min(this.stats.maxHp, p.hp); // swapping gear never heals (no free HP by toggling a charm); losing max HP just lowers the cap
    this.displayShards = this.save.shards;
    if (!saved) this.onSave(this.save);
    this._syncHud(); this.renderBackpack();
  }

  _statLine() {
    const st = this.stats; const bits = [`${st.maxHp} HP`, `${(Math.round(st.dmg * 10) / 10)} dmg`, `${(Math.round(st.rate * 10) / 10)} shots/s`, `${Math.round(st.speed)} speed`];
    if (this.heroProfile && this.heroProfile.name && !(this.team && this.team.isPvp)) bits.unshift(this.heroProfile.name);
    if (st.shards > 1) bits.push(`+${Math.round((st.shards - 1) * 100)}% 💎`);
    if (st.xp > 1) bits.push(`+${Math.round((st.xp - 1) * 100)}% XP`);
    // G11 gear stats (only when a piece gives them), each with its b29 stat icon
    const gi = (k) => this._gearIco('ui_stat_' + k);
    if (st.crit > 0) bits.push(`${gi('crit')}${Math.round(st.crit * 1000) / 10}% crit`);
    if (st.splashR > 0 && st.splashFrac > 0) bits.push(`${gi('splash')}splash ${Math.round(st.splashR)} px`);
    if (st.reach > 0) bits.push(`${gi('range')}+${Math.round(st.reach * 1000) / 10}% range`);
    if (st.resist > 0) bits.push(`${gi('resist')}${Math.round(st.resist * 100)}% resist`);
    if (st.leech > 0) bits.push(`${gi('leech')}${Math.round(st.leech * 1000) / 10}% leech`);
    if (st.regen > 0) bits.push(`${gi('regen')}${Math.round(st.regen * 10) / 10} HP/s regen`);
    return bits.join(' · ');
  }
  // A decorative b29 UI icon (16 px, aria-hidden: the text beside it carries the meaning); '' when off or the id is unknown. Load errors remove it.
  _gearIco(id) {
    if (!RM_GEAR_UI || !RM_GEAR_UI_RE.test(id) || !/^[A-Za-z0-9_.:\/%-]+$/.test(RM_GEAR_UI)) return '';
    return `<img class="rm-gear-ico mm-ico" src="${RM_GEAR_UI}${id}.png" alt="" aria-hidden="true" width="16" height="16" data-gico="${id}" style="vertical-align:-3px;margin-right:2px;image-rendering:pixelated">`;
  }
  // cycle 25 G: a forged-perk icon with its level ring (MMUiIcons, original code art; '' without the module / an unknown id).
  _perkIco(id, lv) { if (typeof MMUiIcons === 'undefined' || typeof id !== 'string' || !/^[a-z]+$/.test(id)) return ''; try { return MMUiIcons.perkImg(id, lv); } catch (e) { return ''; } }
  // T7+ affix names under a tiered item's stat text, each with its b29 affix icon ('' below T7, without an affix seed or with gear off).
  _affixHtml(it, def) {
    if (!RM_GEAR_ON || !it || !(it.t >= 7) || typeof MMGearAffix === 'undefined' || !def || (def.slot !== 'weapon' && def.slot !== 'armor')) return '';
    const fgs = this._forgedListOf(it, RM_STACK_ON); // cycle 19: every forged perk is listed (stacking on: untrimmed, the summed list is capped once)
    let list = null; try { list = (it.a ? MMGearAffix.roll(it.id, def.slot, it.t, it.r, it.a, it.sig) : []).slice(); fgs.forEach((fg) => list.push(fg)); } catch (e) { list = null; }
    if (!list || !list.length) return '';
    const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    let h = '';
    list.forEach((x) => { let t = ''; try { t = (MMGearAffix.describe([x]) || [])[0] || ''; } catch (e) { t = ''; } if (t && /^[a-z]+$/.test(x.id)) h += `<span class="rm-afx-i" data-affix="${x.id}"${fgs.indexOf(x) >= 0 ? ' data-forged="1"' : ''} style="margin-right:6px;white-space:nowrap">${(fgs.indexOf(x) >= 0 && this._perkIco(x.id, x.l)) || this._gearIco('ui_affix_' + x.id)}${fgs.indexOf(x) >= 0 ? '⚒ ' : ''}${esc(t)}${fgs.indexOf(x) >= 0 ? (x.l > 1 ? ` (forged, Lv ${x.l}/${RM_PERK_LV_MAX})` : ' (forged)') : ''}</span>`; }); // cycle 24: the forge level
    return h ? `<span class="rm-afx" style="display:block;font-size:12px;opacity:.9">${h}</span>` : '';
  }

  _itemText(it) {
    const def = RM_ITEM_BY_ID[it.id];
    if (def.inert) return def.text;
    if (def.arm) { // G7 armor: its MMGear numbers
      let a = null; try { a = rmArmorStats(it.id, it.t, it.r); } catch (e) { a = null; } // cycle 24: the Epic numbers
      if (!a) return def.text;
      return [`+${a.hp} HP`, `+${a.guard} guard`].concat(a.speed ? [`${a.speed > 0 ? '+' : ''}${a.speed} speed`] : [], a.res > 0 ? [`${Math.round(a.res * 100)}% resist`] : []).join(' · ');
    }
    const tb = RM_GEAR_ON && it.t && def.stat === 'dmg' ? MMGear.weaponBonus(def.amount, it.t, it.r) : null;
    const v = tb !== null ? tb : def.amount * RM_RARITIES[it.r].mult;
    const num = def.pct ? `+${Math.round(v * 100)}%` : `+${Math.round(v * 10) / 10}`;
    const ex = rmEpicText(it); // cycle 24: the Epic charm / ring extra (cycle 25: + its cooldown extra)
    return `${num} ${def.text}${ex ? ` · Epic: ${ex}` : ''}`;
  }

  // BP8: the backpack is one clean 8-bit panel. Top: hero name / class / level with HP and XP bars. Tabs (max 3): Gear (slots grid with tier
  // colour + letter/shape badges, the item list, shop, forge, dust), Stats (Power / Defense / Speed / Luck with a one-line meaning and the
  // +/- of the hovered or tapped item, the old stat line and the full Stats table drop-down), Relics ("Collections": the chase line + relic book).
  // Every id the old panel had is kept; nothing is removed, only regrouped. The open tab is remembered for this page only.
  bpTab(name) {
    if (name === 'gear' || name === 'stats' || name === 'relics') {
      const was = this._bpTabName || 'gear';
      this._bpTabName = name;
      if (was !== name && this._bpDeltaUid) { this._bpHoverUid = 0; this.bpShowDelta(0); } // b02-08: a Gear-tab compare never lingers on another tab
      const root = document.getElementById('realm-backpack-body');
      if (root) {
        root.querySelectorAll('[data-bp-tab]').forEach((b) => { const on = b.dataset.bpTab === name; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; b.classList.toggle('on', on); });
        root.querySelectorAll('[data-bp-pane]').forEach((p) => { p.hidden = p.dataset.bpPane !== name; });
        const rp = name === 'relics' && root.querySelector('#realm-bp-pane-relics'); if (rp) this._chaseDom(rp, rp.querySelector('.rm-bp8-h')); // fresh pity numbers each visit
      }
    }
    return this._bpTabName || 'gear';
  }
  // The four plain stats (rounded), from a stats object.
  _bp4(st) {
    return {
      power: Math.round((Number(st.dmg) || 0) * 10) / 10,
      defense: Math.round(Number(st.maxHp) || 0) + Math.round((Number(st.guard) || 0) * 10) / 10,
      speed: Math.round(Number(st.speed) || 0),
      luck: Math.round((Number(st.crit) || 0) * 1000) / 10,
    };
  }
  // The +/- of wearing item uid instead of what is in its slot now (or of taking it off when worn): { power, defense, speed, luck }, or null.
  bpDelta(uid) {
    const sv = this.save; if (!sv) return null;
    const it = sv.items.find((x) => x.n === Number(uid)); const def = it && RM_ITEM_BY_ID[it.id]; if (!def || !def.slot || def.inert) return null;
    let a = null, b = null;
    try { a = this._calcStats({ eqOverride: {} }); const ov = {}; ov[def.slot] = sv.eq[def.slot] === it.n ? 0 : it.n; b = this._calcStats({ eqOverride: ov }); } catch (e) { return null; }
    const x = this._bp4(a), y = this._bp4(b), out = {};
    Object.keys(x).forEach((k) => { out[k] = Math.round((y[k] - x[k]) * 10) / 10; });
    return out;
  }
  _bpTopHtml() {
    const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const sv = this.save, st = this.stats || {}, p = this.player;
    const pvp = !!(this.team && this.team.isPvp);
    const name = this.heroProfile && this.heroProfile.name && !pvp ? String(this.heroProfile.name).slice(0, 24) : 'Hero';
    const cls = this.heroClass(); const C = cls ? cls.charAt(0).toUpperCase() + cls.slice(1) : 'Adventurer';
    const mx = Math.max(1, Math.round(st.maxHp || 1)); const hp = Math.max(0, Math.min(mx, Math.round(p && Number.isFinite(p.hp) ? p.hp : mx)));
    const max = sv.level >= RM_MAX_LEVEL; const need = max ? 1 : rmXpNeeded(sv.level); const xp = max ? 1 : Math.max(0, Math.min(need, sv.xp || 0));
    const bar = (k, lab, v, m, txt) => `<div class="rm-bp8-bar ${k}" role="meter" aria-label="${lab}" aria-valuemin="0" aria-valuemax="${m}" aria-valuenow="${v}"><span class="lb">${lab}</span><span class="px-bar"><span style="width:${Math.round((v / m) * 100)}%"></span></span><span class="vl">${esc(txt)}</span></div>`;
    return `<div id="realm-bp-top" class="rm-bp8-top"><div class="who"><b class="nm">${esc(name)}</b><span class="cl">${esc(C)}</span><span class="px-badge lv">Lv ${sv.level}</span></div>`
      + bar('hp', 'HP', hp, mx, `${hp} / ${mx}`) + bar('xp', 'XP', xp, need, max ? 'MAX' : `${xp} / ${need}`) + '</div>';
  }
  // Cycle 17 gear stacking: what all the equipped gear adds together (total with gear minus the no-gear base, the four plain stats), or null with
  // ?stack=0 / gear off / in duels. `power` is the stacked weapon power product (MMGearStack) when a T7+ piece carries power affixes.
  gearTotal() {
    if (!RM_STACK_ON || !this.save || (this.team && this.team.isPvp)) return null;
    let a = null, b = null; try { a = this._calcStats({ eqOverride: {} }); b = this._calcStats({ noGear: true }); } catch (e) { return null; }
    const x = this._bp4(a), y = this._bp4(b), out = {};
    Object.keys(x).forEach((k) => { out[k] = Math.round((x[k] - y[k]) * 10) / 10; });
    const sk = a.stack; out.pw = sk && sk.power ? { raw: sk.power.raw, eff: sk.power.eff, knee: sk.power.knee, hard: sk.power.hard } : null;
    out.epic = this._epicWornTexts(); // cycle 25: the worn Epic charm / ring extras (cycle 24 left them out of the total)
    return out;
  }
  // cycle 25: ['Swift Charm: +0.05 s safe time, -5% dash cooldown', ...] for the worn Epic charm / ring (stacking on), in slot order. eq = an eq map.
  _epicWornTexts(eq) {
    const e = eq || (this.save && this.save.eq) || {}, out = [];
    if (!RM_STACK_ON || !this.save || (this.team && this.team.isPvp)) return out;
    ['charm', 'ring'].forEach((sl) => { const it = e[sl] && this.save.items.find((x) => x.n === e[sl]); const d = it && RM_ITEM_BY_ID[it.id]; const t = d && d.slot === sl ? rmEpicText(it) : ''; if (t) out.push(`${d.name}: ${t}`); });
    return out;
  }
  _gearTotText(g) {
    const sg = (n) => (n > 0 ? '+' : '') + n;
    return `Gear total: PWR ${sg(g.power)} · DEF ${sg(g.defense)} · SPD ${sg(g.speed)} · LCK ${sg(g.luck)}%` + (g.pw && g.pw.raw > g.pw.knee + 1e-9 ? ` (affix power +${Math.round((g.pw.eff - 1) * 1000) / 10}%, soft cap)` : '')
      + (g.epic && g.epic.length ? ` · Epic: ${g.epic.join('; ')}` : ''); // cycle 25
  }
  _gearTotHtml(id) {
    const g = this.gearTotal(); if (!g) return '';
    return `<div class="rm-gear-tot" id="${id}" data-gear-total="1" style="font-size:12px;line-height:1.35;overflow-wrap:anywhere;color:#d2a8ff;margin:2px 0">${this._gearTotText(g)}</div>`;
  }
  // The stat block: four plain stats, each with a one-line meaning and (data-d) the +/- of the item being looked at.
  _bpStatBlockHtml() {
    const v = this._bp4(this.stats || {});
    const rows = [['power', 'Power', 'P', 'How hard each shot hits'], ['defense', 'Defence', 'D', 'How much hurt you can take'], ['speed', 'Speed', 'S', 'How fast you move'], ['luck', 'Luck', 'L', 'Chance of a critical hit (%)']];
    return `<div id="realm-bp-stat4" class="rm-bp8-stat4" aria-live="polite">${rows.map(([k, lab, ch, mean]) => `<div class="s4" data-s4="${k}"><span class="ic" aria-hidden="true">${ch}</span><span class="lb">${lab}</span><b class="vl">${v[k]}</b><span class="dd" data-d=""></span><span class="mn">${mean}</span></div>`).join('')}<div class="s4-for dim" id="realm-bp-stat4-for">Tap an item on the Gear tab to see its +/-</div>${this._gearTotHtml('realm-bp-gear-total')}</div>`;
  }
  // Fill the stat block's +/- for one item (uid) or clear it (0). The block shows on the Stats tab and as a strip on the Gear tab.
  bpShowDelta(uid) {
    const d = uid ? this.bpDelta(uid) : null; const it = d && this.save.items.find((x) => x.n === Number(uid)); const def = it && RM_ITEM_BY_ID[it.id];
    document.querySelectorAll('#realm-bp-stat4 [data-s4], #realm-bp-cmp4 [data-s4]').forEach((row) => {
      const k = row.dataset.s4, el = row.querySelector('.dd'); const n = d ? d[k] : 0;
      el.textContent = d && n ? (n > 0 ? '+' : '') + n : d ? '=' : '';
      el.dataset.d = d ? (n > 0 ? 'up' : n < 0 ? 'down' : 'same') : '';
    });
    const txt = def ? (this.save.eq[def.slot] === it.n ? 'Taking off: ' : 'Wearing: ') + def.name : 'Hover or tap an item to see its +/-';
    document.querySelectorAll('#realm-bp-stat4-for, #realm-bp-cmp4 .s4-for').forEach((f) => { f.textContent = !def && f.id === 'realm-bp-stat4-for' ? 'Tap an item on the Gear tab to see its +/-' : txt; }); // the Stats tab has no items to tap
    this._bpDeltaUid = d ? Number(uid) : 0;
    const ba = document.getElementById('realm-bp-ba'); // cycle 17: before -> after of the four stats for the looked-at item (stacking on only)
    if (ba) {
      let txt = '';
      if (d && def) { const a = this._bp4(this._calcStats({ eqOverride: {} })); const lb = { power: 'PWR', defense: 'DEF', speed: 'SPD', luck: 'LCK' }; txt = 'Before → after: ' + Object.keys(lb).map((k) => `${lb[k]} ${a[k]}→${Math.round((a[k] + d[k]) * 10) / 10}${k === 'luck' ? '%' : ''}`).join(' · '); }
      if (txt && def && (def.slot === 'charm' || def.slot === 'ring')) { // cycle 25: the Epic extras this swap adds or loses (not in the four stats)
        const ov = Object.assign({}, this.save.eq); ov[def.slot] = this.save.eq[def.slot] === it.n ? 0 : it.n;
        const was = this._epicWornTexts(), now = this._epicWornTexts(ov);
        now.forEach((x) => { if (was.indexOf(x) < 0) txt += ` · + Epic ${x}`; }); was.forEach((x) => { if (now.indexOf(x) < 0) txt += ` · loses Epic ${x}`; });
      }
      ba.textContent = txt || 'Before → after: tap an item'; ba.dataset.ba = d ? String(uid) : '';
    }
    return d;
  }
  // A compact strip of the same four stats over the item list (Gear tab), so compare-on-tap needs no tab switch.
  _bpCmpStripHtml() {
    const v = this._bp4(this.stats || {});
    return `<div id="realm-bp-cmp4" class="rm-bp8-cmp4" aria-live="polite">${[['power', 'PWR'], ['defense', 'DEF'], ['speed', 'SPD'], ['luck', 'LCK']].map(([k, l]) => `<span class="s4" data-s4="${k}"><span class="lb">${l}</span><b class="vl">${v[k]}</b><span class="dd" data-d=""></span></span>`).join('')}<span class="s4-for dim">Hover or tap an item to see its +/-</span>${RM_STACK_ON ? '<span class="s4-ba dim" id="realm-bp-ba" data-ba="">Before → after: tap an item</span>' : ''}${this._gearTotHtml('realm-bp-cmp-total')}</div>`;
  }
  // A small badge: rarity letter in a rarity-shaped chip (shape + letter, never colour alone).
  _bpBadge(it) {
    const r = Math.max(0, Math.min(RM_RARITIES.length - 1, it.r | 0)); const rar = RM_RARITIES[r];
    return `<span class="rm-bp8-badge r${r}" style="--bc:${rar.color}" title="${rar.name}" aria-hidden="true">${rar.name.charAt(0)}</span>`;
  }
  _bindBpTabs(root) {
    if (!root || root.dataset.bpTabBound) return;
    root.dataset.bpTabBound = '1';
    root.addEventListener('click', (e) => {
      const t = e.target.closest && e.target.closest('[data-bp-tab]'); if (t) { this.bpTab(t.dataset.bpTab); return; }
      const row = e.target.closest && e.target.closest('#realm-bp-list li[data-uid]'); // compare-on-tap: a tap on a row (not on its buttons) shows its +/-
      if (row && !e.target.closest('button')) { const u = Number(row.dataset.uid); this.bpShowDelta(this._bpDeltaUid === u && !this._bpHoverUid ? 0 : u); this._bpHoverUid = 0; }
    });
    root.addEventListener('keydown', (e) => { // arrow keys move between the three tabs
      const t = e.target.closest && e.target.closest('[data-bp-tab]'); if (!t || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      const order = ['gear', 'stats', 'relics']; const i = order.indexOf(t.dataset.bpTab); const n = order[(i + (e.key === 'ArrowRight' ? 1 : 2)) % 3];
      e.preventDefault(); e.stopPropagation(); this.bpTab(n); const nb = root.querySelector(`[data-bp-tab="${n}"]`); if (nb) nb.focus();
    });
    const look = (e) => { const row = e.target.closest && e.target.closest('#realm-bp-list li[data-uid]'); if (row && Number(row.dataset.uid) !== this._bpDeltaUid) { this.bpShowDelta(Number(row.dataset.uid)); this._bpHoverUid = Number(row.dataset.uid); } };
    root.addEventListener('mouseover', (e) => { if (!e.sourceCapabilities || !e.sourceCapabilities.firesTouchEvents) look(e); });
    root.addEventListener('focusin', look);
  }

  // ---------- cycle 26 S: 60-slot pack view (owner 'En large bag size') ----------
  // Only with the 60-slot pack (stacking on): a 'Best first' toggle (equipped, then tier, then rarity: the order the merge keeps when it must cut) and
  // type chips (All / Weapon / Armour / Charm / Ring). View only, per tab, never saved: the stored item order is untouched. Filtered rows stay in the
  // DOM with `hidden`, so every lookup by data-uid keeps working. ?bagview=0 turns the chips off.
  bpViewOn() { return RM_BACKPACK > RM_BACKPACK_OLD && !rmFlagOff('bagview'); }
  _bpTypeOf(it) { const def = RM_ITEM_BY_ID[it.id] || {}; return def.slot === 'armor' || RM_ARM_ID.test(it.id) ? 'armor' : def.slot === 'weapon' || def.wpn ? 'weapon' : def.slot === 'charm' ? 'charm' : def.slot === 'ring' ? 'ring' : 'other'; }
  _bpViewItems(eqUids) {
    const items = this.save.items.map((it, i) => ({ it, i, hide: false }));
    if (!this.bpViewOn()) return items;
    const ty = this._bpType || 'all';
    if (ty !== 'all') items.forEach((x) => { x.hide = this._bpTypeOf(x.it) !== ty; });
    if (this._bpBest) items.sort((x, y) => ((eqUids.has(y.it.n) ? 1 : 0) - (eqUids.has(x.it.n) ? 1 : 0)) || ((y.it.t || 0) - (x.it.t || 0)) || (y.it.r - x.it.r) || (x.i - y.i));
    return items;
  }
  _bpViewHtml() {
    if (!this.bpViewOn() || !this.save.items.length) return '';
    const ty = this._bpType || 'all'; const n = {}; this.save.items.forEach((it) => { const k = this._bpTypeOf(it); n[k] = (n[k] || 0) + 1; });
    const chip = (k, lab) => `<button type="button" class="rm-bp26-chip${ty === k ? ' on' : ''}" data-bp-type="${k}" aria-pressed="${ty === k ? 'true' : 'false'}">${lab}${k === 'all' ? '' : ` ${n[k] || 0}`}</button>`;
    return `<div class="rm-bp26-view" role="group" aria-label="Sort and filter the backpack"><button type="button" class="rm-bp26-chip rm-bp26-sort${this._bpBest ? ' on' : ''}" data-bp-sort="1" aria-pressed="${this._bpBest ? 'true' : 'false'}">Sort: ${this._bpBest ? 'best first' : 'newest last'}</button>${chip('all', 'All')}${chip('weapon', 'Weapon')}${chip('armor', 'Armour')}${chip('charm', 'Charm')}${chip('ring', 'Ring')}</div>`;
  }
  _bindBpView(root) {
    const v = root.querySelector('.rm-bp26-view'); if (!v) return;
    v.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('button'); if (!b) return; e.stopPropagation();
      if (b.dataset.bpSort) this._bpBest = !this._bpBest; else if (b.dataset.bpType) { this._bpType = b.dataset.bpType; this._msPrune(); } else return; // F1: a filter change drops the ticks it hides
      const card = root.closest('.realm-bp-card') || root; const top = card.scrollTop; // no layout jump: keep the scroll position
      this.renderBackpack(); card.scrollTop = top;
      const again = root.querySelector(b.dataset.bpSort ? '.rm-bp26-view [data-bp-sort]' : `.rm-bp26-view [data-bp-type="${b.dataset.bpType}"]`); if (again) again.focus({ preventScroll: true });
    });
  }

  renderBackpack() {
    const root = document.getElementById('realm-backpack-body');
    if (!root) return;
    const sv = this.save;
    const eqUids = new Set(RM_SLOTS.map((sl) => sv.eq[sl]).filter(Boolean));
    const tab = this.bpTab();
    const tb = (k, lab) => `<button type="button" role="tab" class="rm-bp8-tab${tab === k ? ' on' : ''}" data-bp-tab="${k}" id="realm-bp-tab-${k}" aria-controls="realm-bp-pane-${k}" aria-selected="${tab === k ? 'true' : 'false'}" tabindex="${tab === k ? 0 : -1}">${lab}</button>`;
    let html = `<div class="rm-bp8">${this._bpTopHtml()}<div class="rm-bp8-tabs" role="tablist" aria-label="Backpack">${tb('gear', 'Gear')}${tb('stats', 'Stats')}${tb('relics', 'Relics')}</div>`;
    html += `<section id="realm-bp-pane-gear" class="rm-bp8-pane" data-bp-pane="gear" role="tabpanel" aria-labelledby="realm-bp-tab-gear"${tab === 'gear' ? '' : ' hidden'}>`;
    html += `<div class="realm-bp-slots rm-bp8-slots" data-n="${RM_SLOTS.length}">`;
    RM_SLOTS.forEach((slot) => {
      const it = sv.items.find((x) => x.n === sv.eq[slot]);
      const cw = !it && slot === 'weapon' ? this._classWeaponName() : ''; // PT2 #15: the class weapon the hero fires, not "weapon: empty"
      const tc = it && it.t && RM_GEAR_ON && typeof MMGear !== 'undefined' ? MMGear.TIER_COLORS[it.t - 1] || '' : '';
      html += `<div class="realm-bp-slot${it ? ' full' : ''}${it && it.r === 3 ? ' rm-epic' : ''}" data-slot="${slot}"${tc ? ` style="--tc:${tc}"` : it ? ` style="--tc:${RM_RARITIES[it.r].color}"` : ''}><span class="sl" aria-hidden="true">${slot === 'armor' ? 'armour' : slot}</span>${it ? `${this._bpBadge(it)}<span style="color:${RM_RARITIES[it.r].color}">${this._icon(RM_ITEM_BY_ID[it.id])} ${this._tierTag(it)}${RM_ITEM_BY_ID[it.id].name}</span>` : cw ? `<span class="rm-classwpn" title="Class weapon">${this._slotIcon('weapon')}${cw}</span>` : `<span class="dim">${slot === 'armor' ? this._slotIcon('armor') : ''}${slot === 'armor' ? 'armour' : slot}: empty</span>`}</div>`;
    });
    html += `</div><div class="rm-bp8-row"><div class="realm-bp-count">${sv.items.length} / ${RM_BACKPACK} items${this.forgeOn() ? ` · <span id="realm-bp-dust">✨ ${rmCompact(sv.dust || 0)} dust</span>` : ''}</div><button type="button" class="eq" data-open-shop="1" aria-label="Open the shop (V)">🛒 Shop (V)</button></div>${this._bpCmpStripHtml()}${this._bpViewHtml()}<ul id="realm-bp-list"${this.bpViewOn() ? ' class="rm-bp26-list"' : ''}>`;
    if (!sv.items.length) html += '<li class="dim">Nothing yet — defeat enemies to find loot bags.</li>';
    else if (this.bpViewOn() && (this._bpType || 'all') !== 'all' && !sv.items.some((x) => this._bpTypeOf(x) === this._bpType)) html += '<li class="dim rm-bp26-none" data-bp-none="1">No pieces of this type in your backpack. Tap All to see everything.</li>'; // cycle 29 A5: an empty chip said nothing
    this._cwMemo = new Map(); try { // cycle 29 A16: per-render memo of "can the hero wear it" (each row's combine plan asked it O(n log n) times); cleared in the finally below
    this._bpViewItems(eqUids).forEach(({ it, hide }) => { // cycle 26: 'Best first' order / type filter (60-slot pack only; otherwise the stored order, nothing hidden)
      const def = RM_ITEM_BY_ID[it.id]; const rar = RM_RARITIES[it.r]; const on = eqUids.has(it.n); const sell = rmSellValue(it); const why = on ? '' : this._gearWhy(it);
      const cbOk = this.combinable(it.n); const cbTxt = cbOk ? this.combineText(cbOk) : ''; // cycle 19: per-type combine says what happens ('' with ?stack=0). G-02: a row with a Combine button gets its own cell layout (li.cbr) so Combine never sits on top of Equip
      html += `<li data-uid="${it.n}" class="${on ? 'on' : ''}${cbOk ? ' cbr' : ''}${it.r === 3 ? ' rm-epic' : ''}"${hide ? ' hidden' : ''}><span class="nm" style="color:${rar.color}">${this._bpBadge(it)}${this._icon(def)} ${this._tierTag(it)}${def.name}</span><span class="rar">${rar.name}</span><span class="st">${this._itemText(it)}</span>${this._affixHtml(it, def)}${def.slot === 'weapon' ? this._cmpHtml(it, on) : ''}${def.inert ? '<button type="button" class="eq" disabled aria-label="Not usable yet">Equip</button>' : def.wpn && !on && !this._wpnCanEquip(def) ? `<button type="button" class="eq" disabled data-wpn-lock="1" aria-label="${this._wpnHint(def)} only" title="${this._wpnHint(def)}">🔒 ${def.family.charAt(0).toUpperCase() + def.family.slice(1)}</button>` : why ? this._gearLockHtml(it, def, why) : `<button type="button" class="eq" data-act="equip" data-uid="${it.n}">${on ? 'Unequip' : 'Equip'}</button>`}${cbOk ? (cbOk.blocked ? `<button type="button" class="eq cb" data-combine="${it.n}" data-cb-blocked="${cbOk.blocked === 'wear' ? 'wear' : '1'}" disabled aria-label="${cbTxt}">${cbOk.blocked === 'wear' ? 'Can’t combine' : `Already ${RM_RARITIES[cbOk.keep.r].name}`}</button>` : cbTxt ? `<button type="button" class="eq cb" data-combine="${it.n}" aria-label="${cbTxt}">Combine ${RM_COMBINE_COUNT}→${RM_RARITIES[cbOk.to].name}</button>` : `<button type="button" class="eq cb" data-combine="${it.n}" aria-label="Combine ${RM_COMBINE_COUNT} ${rar.name} ${def.name} into one ${RM_RARITIES[it.r + 1].name}">Combine ${RM_COMBINE_COUNT}→${RM_RARITIES[it.r + 1].name}</button>`) : ''}<button type="button" class="dc" data-act="${this.sellNeedsConfirm(it.n) ? 'sell-ask' : 'discard'}" data-uid="${it.n}" aria-label="Sell ${def.name} for ${sell} shards">Sell ${sell}💎</button>${cbTxt ? `<span class="rm-cb-hint" data-cb-hint="${it.n}" role="button" tabindex="0" aria-pressed="false">${cbTxt}</span>` : ''}${cbTxt && !cbOk.blocked ? `<span class="rm-cb-ba" data-cb-ba="${it.n}">${this.combineBA(cbOk)}</span>` : ''}${cbOk ? '<span class="rm-cb-role" aria-hidden="true"></span>' : ''}${cbOk && !cbOk.blocked && this._cbAsk === it.n ? this._cbSureHtml(it.n) : ''}</li>`;
    }); } finally { this._cwMemo = null; }
    html += '</ul></section>';
    html += `<section id="realm-bp-pane-stats" class="rm-bp8-pane" data-bp-pane="stats" role="tabpanel" aria-labelledby="realm-bp-tab-stats"${tab === 'stats' ? '' : ' hidden'}>${this._bpStatBlockHtml()}<div id="realm-bp-stats">${this._statLine()}</div>${this._statsDropHtml()}</section>`;
    html += `<section id="realm-bp-pane-relics" class="rm-bp8-pane" data-bp-pane="relics" role="tabpanel" aria-labelledby="realm-bp-tab-relics"${tab === 'relics' ? '' : ' hidden'}><div class="rm-bp8-h">Collections</div></section></div>`;
    if (this._forgeUid && !sv.items.some((x) => x.n === this._forgeUid)) { this._forgeUid = 0; this._forgeAsk = null; }
    root.innerHTML = html; this._fixIcons(root); this._bindCmp(root); this._bindCbPrev(root); this._bindStatsDrop(root); this._bindBpTabs(root); this._bindBpView(root);
    const gp = root.querySelector('#realm-bp-pane-gear'), rp = root.querySelector('#realm-bp-pane-relics');
    this._forgeDom(gp || root); this._bindForge(root); this._relicDom(rp || root);
    if (rp) { this._chaseDom(rp, rp.querySelector('.rm-bp8-h')); if (rp.children.length < 2) { const e = document.createElement('div'); e.className = 'dim rm-bp8-none'; e.textContent = 'Relics you find in the godlands are listed here.'; rp.appendChild(e); } }
    if (this._cbPin) { if (root.querySelector(`#realm-bp-list li[data-uid="${this._cbPin}"] .rm-cb-hint`)) this._cbMark(root, this._cbPin); else this._cbPin = 0; } // cycle 25 U: a pinned Combine preview survives a re-render
    if (this._cmpOnUid) { const on = root.querySelector(`#realm-bp-list li[data-uid="${this._cmpOnUid}"]`); if (on) on.classList.add('cmp-on'); } // a long-pressed compare line survives a re-render
    if (this._bpDeltaUid) this.bpShowDelta(sv.items.some((x) => x.n === this._bpDeltaUid) ? this._bpDeltaUid : 0);
    root.querySelectorAll('img.rm-slot-ico, img.rm-gear-ico').forEach((img) => { if (img.complete && !img.naturalWidth) img.remove(); else img.addEventListener('error', () => img.remove(), { once: true }); });
    this._bindSellAsk(root); this._armButtons(root); // G-03
  }

  // ---------- backpack Stats drop-down (G13) ----------
  // A collapsible "Stats" section: a 44 px toggle (aria-expanded) over its own scrolling table of every _calcStats number as total / base / gear
  // (base = _calcStats({noGear}); gear = total - base, with an up/down arrow and an aria-label such as "Damage up 1.2 from gear"), plus the
  // equipped items. Open/closed is remembered for this browser session only (sessionStorage `pixeltown-bp-stats-open`, never the save).
  // ?gear=0 hides the gear-only rows (crit, status, splash, resist, guard, leech, regen, reach, pierce). Built only while open.
  statsRows() {
    if (!this.save) return [];
    let tot = null, base = null;
    try { tot = this._calcStats({ eqOverride: {} }); base = this._calcStats({ noGear: true }); } catch (e) { return []; }
    const n1 = (v) => rmCompact(Math.round(v * 10) / 10), pc = (v) => `${rmCompact(Math.round(v * 1000) / 10)}%`, i0 = (v) => rmCompact(Math.round(v)); // cycle 25 U: compact above 10 000
    const defs = [ // [key, label, icon ('ui_*' = b29 via _gearIco, 'b19:<k>' = b19 ui_stat_<k>), format, delta unit, gear-only]
      ['maxHp', 'Max HP', 'b19:life', i0, '', false], ['dmg', 'Damage', 'b19:power', n1, '', false], ['rate', 'Fire rate', 'ui_affix_swift', (v) => `${n1(v)}/s`, '/s', false],
      ['speed', 'Speed', 'b19:swift', i0, '', false], ['crit', 'Crit', 'ui_stat_crit', pc, '%', true], ['status', 'Status chance', 'ui_affix_venom', pc, '%', true],
      ['splashR', 'Splash radius', 'ui_stat_splash', (v) => `${i0(v)} px`, ' px', true], ['splashFrac', 'Splash share', 'ui_stat_splash', pc, '%', true],
      ['resist', 'Resist', 'ui_stat_resist', pc, '%', true], ['guard', 'Guard', 'b19:guard', n1, '', true], ['leech', 'Leech', 'ui_stat_leech', pc, '%', true],
      ['regen', 'Regen', 'ui_stat_regen', (v) => `${n1(v)}/s`, '/s', true], ['reach', 'Reach', 'ui_stat_range', pc, '%', true], ['pierce', 'Pierce', 'ui_affix_pierce', i0, '', true],
      ['shards', 'Shard bonus', '', (v) => pc(v - 1), '%', false], ['xp', 'XP bonus', 'b19:xp', (v) => pc(v - 1), '%', false], ['iframes', 'Safe time', '', (v) => `${Math.round(v * 100) / 100} s`, ' s', false],
    ];
    const out = [];
    defs.forEach(([k, label, ico, fmt, unit, gearOnly]) => {
      if (gearOnly && !RM_GEAR_ON) return;
      const t = Number(tot[k]) || 0, b = Number(base[k]) || 0, d = t - b;
      const dv = unit === '%' ? Math.round(d * 1000) / 10 : unit === ' px' || k === 'maxHp' || k === 'speed' || k === 'pierce' ? Math.round(d) : Math.round(d * 100) / 100;
      const dir = dv > 0 ? 'up' : dv < 0 ? 'down' : 'same';
      out.push({ key: k, label, ico, total: fmt(t), base: fmt(b), delta: dir === 'same' ? '0' : `${dv > 0 ? '+' : ''}${rmCompact(dv)}${unit}`, dir, gear: gearOnly });
    });
    const cm = this.epicCdMul(); // cycle 25: the Epic Swift Charm / Scholar Ring cooldown cuts (rows only while one is worn, so the old table is unchanged)
    [['dash', 'dashCd', 'Dash cooldown cut', 'b19:swift'], ['skill', 'skillCd', 'Skill cooldown cut', 'ui_affix_swift']].forEach(([c, k, label, ico]) => {
      if (!(cm[c] < 1)) return; const v = Math.round((1 - cm[c]) * 1000) / 10;
      out.push({ key: k, label, ico, total: `${v}%`, base: '0%', delta: `+${v}%`, dir: 'up', gear: true });
    });
    return out;
  }
  _statsOpen() {
    if (typeof this._bpStatsOpen === 'boolean') return this._bpStatsOpen;
    let v = false; try { v = sessionStorage.getItem('pixeltown-bp-stats-open') === '1'; } catch (e) { v = false; }
    return (this._bpStatsOpen = v);
  }
  setStatsOpen(on) {
    this._bpStatsOpen = !!on;
    if (on && this.bpTab() !== 'stats') this.bpTab('stats'); // BP8: the table lives on the Stats tab
    try { sessionStorage.setItem('pixeltown-bp-stats-open', on ? '1' : '0'); } catch (e) { /* blocked storage: remembered for this page only */ }
    const btn = document.getElementById('realm-bp-stats-toggle'); const box = document.getElementById('realm-bp-stats-box');
    if (btn) { btn.setAttribute('aria-expanded', on ? 'true' : 'false'); const ar = btn.querySelector('.ar'); if (ar) ar.textContent = on ? '▾' : '▸'; }
    if (box) { box.hidden = !on; box.innerHTML = on ? this._statsBoxHtml() : ''; if (on) { this._fixIcons(box); box.querySelectorAll('img.rm-gear-ico').forEach((img) => { if (img.complete && !img.naturalWidth) img.remove(); else img.addEventListener('error', () => img.remove(), { once: true }); }); } }
    return this._bpStatsOpen;
  }
  _statIco(id) {
    if (!id) return '';
    if (id.indexOf('b19:') === 0) {
      const k = id.slice(4); if (!RM_UI_ART || rmFlagOff('art') || !/^[a-z]+$/.test(k) || !/^[A-Za-z0-9_.:\/%-]+$/.test(RM_UI_ART)) return '';
      return `<img class="rm-gear-ico mm-ico" src="${RM_UI_ART}ui_stat_${k}.png" alt="" aria-hidden="true" width="16" height="16" style="vertical-align:-3px;margin-right:2px;image-rendering:pixelated">`;
    }
    return this._gearIco(id);
  }
  _statsDropHtml() {
    const on = this._statsOpen();
    return `<div class="rm-bp-statsdrop" style="margin:4px 0;max-width:100%"><button type="button" id="realm-bp-stats-toggle" class="eq" aria-expanded="${on ? 'true' : 'false'}" aria-controls="realm-bp-stats-box" style="min-height:44px;min-width:44px;width:100%;text-align:left;box-sizing:border-box;padding:6px 10px;border-radius:10px;border:2px solid rgba(255,255,255,.45);background:rgba(255,255,255,.1);color:#fff;font:700 13px var(--px-font,monospace);cursor:pointer"><span class="ar" aria-hidden="true">${on ? '▾' : '▸'}</span> 📊 Stats</button>`
      + `<div id="realm-bp-stats-box" role="region" aria-label="Stats"${on ? '' : ' hidden'} style="max-height:min(45vh,360px);overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;margin-top:4px;padding-right:2px;box-sizing:border-box;max-width:100%">${on ? this._statsBoxHtml() : ''}</div></div>`;
  }
  _statsBoxHtml() {
    const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const td = 'padding:3px 4px;border-bottom:1px solid rgba(255,255,255,.08);overflow-wrap:anywhere';
    let h = `<table class="rm-stats-tbl" style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:12px;line-height:1.3"><thead><tr style="color:#8b949e;text-align:right"><th scope="col" style="text-align:left;width:40%;${td}">Stat</th><th scope="col" style="${td}">Total</th><th scope="col" style="${td}">Base</th><th scope="col" style="${td}">Gear</th></tr></thead><tbody>`;
    this.statsRows().forEach((r) => {
      const col = r.dir === 'up' ? '#7ee787' : r.dir === 'down' ? '#ff7b72' : '#8b949e'; const ar = r.dir === 'up' ? '▲' : r.dir === 'down' ? '▼' : '–';
      const lab = `${r.label} ${r.dir === 'same' ? 'no change from gear' : `${r.dir} ${r.delta.replace(/^[+-]/, '')} from gear`}`;
      h += `<tr data-stat="${r.key}"${r.gear ? ' data-gear="1"' : ''}><th scope="row" style="text-align:left;font-weight:600;${td}">${this._statIco(r.ico)}${esc(r.label)}</th><td class="tt" style="text-align:right;${td}">${esc(r.total)}</td><td class="bs" style="text-align:right;color:#8b949e;${td}">${esc(r.base)}</td><td class="gd ${r.dir}" style="text-align:right;color:${col};${td}" aria-label="${esc(lab)}"><span aria-hidden="true">${ar}</span> ${esc(r.delta)}</td></tr>`;
    });
    h += '</tbody></table>';
    h += this._gearTotHtml('realm-bp-stats-gear-total');
    const sets = this.activeSets();
    if (sets.length) h += `<div class="rm-stats-sets" style="margin-top:6px;font-size:12px"><div style="color:#8b949e;margin-bottom:2px">Sets</div>${sets.map((x) => `<div data-set="${esc(x.id)}" style="padding:2px 0;color:#7ee787;overflow-wrap:anywhere">${esc(x.text)}</div>`).join('')}</div>`;
    h += '<div class="rm-stats-eq" style="margin-top:6px;font-size:12px"><div style="color:#8b949e;margin-bottom:2px">Equipped</div><ul style="list-style:none;margin:0;padding:0">';
    const sv = this.save;
    RM_SLOTS.forEach((slot) => {
      const it = sv.items.find((x) => x.n === sv.eq[slot]); const def = it && RM_ITEM_BY_ID[it.id];
      h += def ? `<li data-eq-slot="${slot}" style="padding:2px 0;overflow-wrap:anywhere"><span style="color:${RM_RARITIES[it.r].color}">${this._icon(def)} ${this._tierTag(it)}${esc(def.name)}</span> <span class="dim">${esc(this._itemText(it))}</span></li>` : `<li data-eq-slot="${slot}" class="dim" style="padding:2px 0">${esc(slot === 'armor' ? 'armour' : slot)}: empty</li>`;
    });
    return h + '</ul></div>';
  }
  // GB / GW: the active gear sets of what is worn now ([{ id, name, text, bonus }]; [] with gear off, in duels or without MMGearSets).
  activeSets(eqOverride) {
    if (!this.save || (this.team && this.team.isPvp)) return [];
    let st = null; try { st = this._calcStats({ eqOverride: eqOverride && typeof eqOverride === 'object' ? eqOverride : {} }); } catch (e) { st = null; }
    return st && Array.isArray(st.sets) ? st.sets : [];
  }
  // ---------- RE3: the T12 chase + relic book (MMEndgame), ?chase=0 hides all three ----------
  // A calm pity line at the top of the Stats box ("12 of 60 toward a sure T12", MMEndgame.chase on this save; gear on only), a "Relic book"
  // section at the end of the backpack (the six godland relics, found or "not yet", MMEndgame.relicBook) and a gentle "New best tier" toast when a
  // picked-up item beats the best tier held this visit. Read-only on the save (no new keys). DOM built with textContent only. No countdowns.
  chaseOn() { return !rmFlagOff('chase') && typeof MMEndgame !== 'undefined' && !!MMEndgame && typeof MMEndgame.chase === 'function' && !(this.team && this.team.isPvp); }
  // The godland boss pity (gp.b) lives in the Realm World save (pixeltown-realm-v1, realm-world.js giveBag); the crypt counter (gp.d) in this save
  // (dungeon.js). Read-only: hostile or missing storage counts as 0.
  chaseGp() {
    const own = rmGpOf(this.save && this.save.gp); let wb = 0;
    try { const o = JSON.parse(localStorage.getItem('pixeltown-realm-v1') || 'null'); const b = o && typeof o === 'object' && o.gp && typeof o.gp === 'object' ? o.gp.b : 0; wb = typeof b === 'number' && Number.isFinite(b) ? Math.max(0, Math.min(9999, Math.floor(b))) : 0; } catch (e) { wb = 0; }
    return { b: wb, d: own.d };
  }
  chaseInfo() { if (!this.chaseOn() || !this.save) return null; try { return MMEndgame.chase({ gp: this.chaseGp(), items: this.save.items }); } catch (e) { return null; } }
  relicInfo() { if (!this.chaseOn() || !this.save) return null; try { return MMEndgame.relicBook({ items: this.save.items }); } catch (e) { return null; } }
  _chaseDom(box, after) {
    if (!box || !RM_GEAR_ON) return;
    const c = this.chaseInfo(); if (!c) return;
    const d = document.createElement('div'); d.id = 'realm-bp-chase'; d.className = 'rm-chase-line';
    d.style.cssText = 'margin:2px 0 6px;padding:4px 6px;border-radius:8px;background:rgba(255,215,90,.08);color:#f2e3b3;font-size:12px;line-height:1.35;overflow-wrap:anywhere';
    const a = document.createElement('div'); a.className = 'pity'; a.textContent = '🌟 ' + c.text;
    const b = document.createElement('div'); b.className = 'luck'; b.style.color = '#8b949e'; b.textContent = c.luckText + (c.bestTier ? ' · best tier T' + c.bestTier : '');
    d.append(a, b); const old = document.getElementById('realm-bp-chase'); if (old) old.remove(); box.insertBefore(d, after ? after.nextSibling : box.firstChild);
  }
  _relicDom(root) {
    if (!root) return;
    const rb = this.relicInfo(); if (!rb) return;
    const open = !!this._relicOpen;
    const wrap = document.createElement('div'); wrap.className = 'rm-relic-book'; wrap.style.cssText = 'margin:8px 0 4px;max-width:100%';
    const btn = document.createElement('button'); btn.type = 'button'; btn.id = 'realm-bp-relic-toggle'; btn.className = 'eq';
    btn.setAttribute('aria-expanded', open ? 'true' : 'false'); btn.setAttribute('aria-controls', 'realm-bp-relic-box');
    btn.style.cssText = 'min-height:44px;min-width:44px;width:100%;text-align:left;box-sizing:border-box;padding:6px 10px;border-radius:10px;border:2px solid rgba(255,255,255,.45);background:rgba(255,255,255,.1);color:#fff;font:700 13px var(--px-font,monospace);cursor:pointer';
    btn.textContent = (open ? '▾' : '▸') + ' 📖 Relic book · ' + rb.text;
    const box = document.createElement('div'); box.id = 'realm-bp-relic-box'; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Relic book'); box.hidden = !open;
    box.style.cssText = 'margin-top:4px;font-size:12px;line-height:1.35;box-sizing:border-box;max-width:100%';
    const ul = document.createElement('ul'); ul.className = 'rm-relic-list'; ul.style.cssText = 'list-style:none;margin:0;padding:0';
    rb.entries.forEach((e) => {
      const li = document.createElement('li'); li.dataset.relic = e.id; li.dataset.found = e.found ? '1' : '0';
      li.style.cssText = 'padding:3px 4px;border-bottom:1px solid rgba(255,255,255,.08);overflow-wrap:anywhere;color:' + (e.found ? '#ffd25a' : '#8b949e');
      li.textContent = (e.found ? '✓ ' : '· ') + e.text; ul.appendChild(li);
    });
    const hint = document.createElement('div'); hint.className = 'hint'; hint.style.cssText = 'color:#8b949e;margin-top:4px'; hint.textContent = rb.hint;
    box.append(ul, hint); wrap.append(btn, box); root.appendChild(wrap);
    btn.addEventListener('click', () => {
      this._relicOpen = !this._relicOpen; box.hidden = !this._relicOpen; btn.setAttribute('aria-expanded', this._relicOpen ? 'true' : 'false');
      btn.textContent = (this._relicOpen ? '▾' : '▸') + ' 📖 Relic book · ' + rb.text;
    });
  }
  // the best item tier held this visit (lazy: from the backpack the first time it is asked)
  _bestTierHeld() {
    if (typeof this._chaseBestT !== 'number') { let b = 0; (this.save && Array.isArray(this.save.items) ? this.save.items : []).forEach((it) => { if (it && it.t > b) b = it.t; }); this._chaseBestT = b; }
    return this._chaseBestT;
  }
  _chaseNewItem(ent, prevBest) {
    if (!ent || !ent.t || !RM_GEAR_ON || !this.chaseOn()) return;
    if (ent.t > prevBest) { this._chaseBestT = ent.t; this.chaseToast('New best tier: T' + ent.t + ' ' + ((RM_ITEM_BY_ID[ent.id] || {}).name || '')); }
  }
  chaseToast(text, icon) {
    const host = this.container || document.body; if (!host || typeof document === 'undefined') return;
    let el = document.getElementById('realm-chase-toast');
    if (!el) {
      el = document.createElement('div'); el.id = 'realm-chase-toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      el.style.cssText = 'position:absolute;left:50%;top:12%;transform:translateX(-50%);z-index:30;width:max-content;display:flex;align-items:center;gap:6px;max-width:calc(100% - 32px);box-sizing:border-box;padding:4px 4px 4px 12px;border-radius:12px;background:rgba(20,24,32,.88);border:2px solid rgba(255,210,90,.6);color:#ffe9a8;font:600 13px var(--px-font,monospace)';
      const t = document.createElement('span'); t.className = 'txt'; t.style.overflowWrap = 'anywhere';
      const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = '✖'; x.setAttribute('aria-label', 'Dismiss');
      x.style.cssText = 'min-width:44px;min-height:44px;border:0;background:transparent;color:#ffe9a8;font-size:14px;cursor:pointer';
      x.addEventListener('click', () => { el.hidden = true; });
      el.append(t, x);
      if (host !== document.body && getComputedStyle(host).position === 'static') host.style.position = 'relative';
      host.appendChild(el);
    }
    el.querySelector('.txt').textContent = (icon || '✨') + ' ' + text; el.hidden = false; this.lastChaseToast = text; // test hook
    clearTimeout(this._chaseToastT); this._chaseToastT = setTimeout(() => { el.hidden = true; }, 4500);
  }
  _bindStatsDrop(root) {
    if (!root || root.dataset.statsBound) return;
    root.dataset.statsBound = '1';
    root.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#realm-bp-stats-toggle')) this.setStatsOpen(!this._statsOpen()); });
  }

  // G7: a small "T7" tier label (tier colour + text, never colour alone) in front of a tiered item's name; '' for T0 or with gear off.
  _tierTag(it) {
    if (!RM_GEAR_ON || !it || !it.t) return '';
    const c = MMGear.TIER_COLORS[it.t - 1] || '#c9d1d9';
    return `${this._gearIco('ui_tier_badge_' + it.t)}<span class="rm-tier" style="color:${c};font-weight:700;font-size:11px;margin-right:3px">T${it.t}</span>${MMGear.soulbound(it.t) ? '🔗 ' : ''}`;
  }
  // The disabled equip button of a tiered item the hero cannot wear: another armor family ("🔒 Heavy", the _wpnHint pattern) or a level gate ("🔒 Lv 16").
  _gearLockHtml(it, def, why) {
    if (why === 'level') { const lv = MMGear.gate(it.t); return `<button type="button" class="eq" disabled data-gear-lock="level" aria-label="Needs level ${lv}" title="Needs level ${lv}">🔒 Lv ${lv}</button>`; }
    const fam = def.family || ''; const F = fam ? fam.charAt(0).toUpperCase() + fam.slice(1) : 'Armour';
    const cls = Object.keys(MMGear.CLASS_ARMOR).filter((k) => MMGear.CLASS_ARMOR[k] === fam).map((k) => k.charAt(0).toUpperCase() + k.slice(1)).join(', ');
    const hint = cls ? `${F}: ${cls}` : F;
    return `<button type="button" class="eq" disabled data-gear-lock="class" aria-label="${hint} only" title="${hint}">🔒 ${F}</button>`;
  }

  // ---------- backpack weapon compare (S14) ----------
  // A weapon's numbers for the compare line. it = a save item, or null for the hero's class weapon with nothing equipped.
  // With an active hero and MMWeapons the pattern comes from MMWeapons.resolve (the style the item would really fire), else today's plain bolt.
  _wpnSummary(it) {
    const def = it ? RM_ITEM_BY_ID[it.id] : null; const r = it ? it.r : 0;
    const cls = this.heroClass(); let spec = null; let locked = false;
    if (typeof MMWeapons !== 'undefined' && cls) {
      try {
        if (def && def.wpn && !this._wpnCanEquip(def)) { locked = true; spec = MMWeapons.get(def.style); }
        else spec = MMWeapons.resolve(cls, def && def.wpn ? def.style : 'base', r);
      } catch (e) { spec = null; }
    }
    const hp = this.heroProfile;
    const tb = RM_GEAR_ON && it && it.t && def && !def.inert && def.stat === 'dmg' ? MMGear.weaponBonus(def.amount, it.t, r) : null; // G8: a tiered weapon compares with its tier bonus
    const v = def && !def.inert ? (tb !== null ? tb : def.amount * RM_RARITIES[r].mult) : 0;
    const shots = spec ? Math.max(1, spec.count) * Math.max(1, spec.burst ? spec.burst.n : 1) : (hp ? hp.shots : 1);
    const shotDmg = (RM_PLAYER.dmg + (def && def.stat === 'dmg' ? v : 0)) * (spec ? spec.dmg : (hp ? hp.shotDmg : 1));
    const rate = (RM_PLAYER.fireRate + (def && def.stat === 'rate' ? v : 0)) * (spec && !spec.base ? spec.rate : 1);
    const range = spec ? Math.round(spec.range || (spec.spd || 1) * RM_PLAYER.bulletSpeed * (spec.life || RM_PLAYER.bulletLife)) : Math.round(RM_PLAYER.bulletSpeed * RM_PLAYER.bulletLife);
    let pattern = '';
    try { pattern = spec ? MMWeapons.describe(spec) : ''; } catch (e) { pattern = ''; }
    if (!pattern) pattern = `${shots} bolt${shots === 1 ? '' : 's'}, range ${range} px`;
    const splash = RM_SPLASH_ON && spec && spec.splash && spec.splash.r > 0 ? Math.round(spec.splash.r) : 0;
    // cycle 27 fix A (F2): the damage/s of the compare line is the REAL proxy (the forge panel's Damage/s: _gearDps of the stats with this weapon worn), so forged
    // perks, perk levels and affixes count. The old base formula is kept only as a fallback when the stats cannot be computed.
    let dps = shotDmg * shots * rate; let real = 0;
    try { real = it ? this._dpsWith(it.n, null) : this._gearDps(this._calcStats({ eqOverride: { weapon: 0 } })); } catch (e) { real = 0; }
    if (Number.isFinite(real) && real > 0) dps = real;
    return { pattern, shots, pierce: spec ? spec.pierce || 0 : (hp ? hp.pierce : 0), range, dps, locked, splash };
  }
  // Compare a backpack weapon with what is equipped now (or the class weapon): {pattern, deltas: [{text, up}], equipped, locked}.
  weaponCompare(uid) {
    const it = this.save.items.find((x) => x.n === uid); const def = it && RM_ITEM_BY_ID[it.id];
    if (!def || def.slot !== 'weapon') return null;
    const eqUid = this.save.eq.weapon; const cur = eqUid ? this.save.items.find((x) => x.n === eqUid) : null;
    const a = this._wpnSummary(it); const b = this._wpnSummary(cur || null);
    const out = { pattern: a.pattern, deltas: [], equipped: eqUid === uid, locked: a.locked };
    if (out.equipped || a.locked) return out;
    const sgn = (d) => (d > 0 ? '+' : '');
    const add = (d, text, min, ico) => { if (Math.abs(d) >= (min || 1)) out.deltas.push(ico ? { text, up: d > 0, ico } : { text, up: d > 0 }); };
    const ds = a.shots - b.shots, dp = a.pierce - b.pierce, dr = a.range - b.range, dsp = a.splash - b.splash;
    add(ds, `${sgn(ds)}${ds} shot${Math.abs(ds) === 1 ? '' : 's'}`);
    add(dp, `${sgn(dp)}${dp} pierce`, 1, 'ui_affix_pierce');
    const pct = b.dps > 0 ? Math.round((a.dps / b.dps - 1) * 100) : 0;
    add(pct, `${sgn(pct)}${rmCompact(pct)}% damage/s`); // cycle 24: compact for huge gains
    add(dr, `${sgn(dr)}${dr} px range`, 10, 'ui_stat_range');
    add(dsp, `${sgn(dsp)}${dsp} px splash`, 1, 'ui_stat_splash'); // G11: only the splash styles have one
    const sNow = this.activeSets(), sNew = this.activeSets({ weapon: uid }); // GB / GW: a set this swap makes or breaks
    sNew.forEach((x) => { if (!sNow.some((y) => y.id === x.id)) out.deltas.push({ text: `+ ${x.text}`, up: true, set: x.id }); });
    sNow.forEach((x) => { if (!sNew.some((y) => y.id === x.id)) out.deltas.push({ text: `loses ${x.name}`, up: false, set: x.id }); });
    return out;
  }
  _cmpHtml(it, on) {
    let c = null; try { c = this.weaponCompare(it.n); } catch (e) { c = null; }
    if (!c) return '';
    const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    let d = '';
    if (on || c.equipped) d = '<span class="dl eqd">equipped</span>';
    else if (c.locked) d = '<span class="dl eqd">another class family</span>';
    else if (!c.deltas.length) d = '<span class="dl eqd">same as equipped</span>';
    else d = c.deltas.map((x) => `<span class="dl ${x.up ? 'up' : 'dn'}">${x.ico ? this._gearIco(x.ico) : ''}${esc(x.text)}</span>`).join('');
    let fp = ''; // cycle 19: every forged perk of the looked-at weapon (gear stacking on only)
    if (RM_STACK_ON) { const fl = this._forgedListOf(it, true); let tx = []; try { tx = fl.map((x) => ((MMGearAffix.describe([x]) || [])[0] || x.id) + (x.l > 1 ? ` Lv ${x.l}` : '')); } catch (e) { tx = []; } if (tx.length) fp = `<span class="dl fgd" data-forged-n="${tx.length}">⚒ ${tx.map((t, k) => (fl[k] ? this._perkIco(fl[k].id, fl[k].l) : '') + esc(t)).join(' · ')}</span>`; } // cycle 24: + the forge level
    return `<span class="rm-cmp" data-cmp="${it.n}"><span class="pat">${esc(c.pattern)}</span>${d}${fp}</span>`;
  }
  // Long-press (touch) toggles a row's compare line; hover / keyboard focus show it on desktop (realm-ui.css). Bound once per element.
  _bindCmp(root) {
    if (!root || root.dataset.cmpBound) return;
    root.dataset.cmpBound = '1';
    let timer = 0; let li = null;
    const clear = () => { clearTimeout(timer); timer = 0; li = null; };
    root.addEventListener('pointerdown', (e) => {
      const row = e.target.closest && e.target.closest('#realm-bp-list li');
      if (!row || !row.querySelector('.rm-cmp') || e.target.closest('button')) return;
      clear(); li = row.dataset.uid; // by uid, not element: a re-render mid-press (item art arriving) replaces the row
      timer = setTimeout(() => {
        const u = li; clear();
        const r = u ? root.querySelector(`#realm-bp-list li[data-uid="${u}"]`) : null;
        if (!r) return;
        const was = r.classList.contains('cmp-on');
        root.querySelectorAll('li.cmp-on').forEach((x) => x.classList.remove('cmp-on'));
        if (!was) r.classList.add('cmp-on');
        this._cmpOnUid = was ? '' : u; // kept across re-renders (renderBackpack re-applies it)
      }, 420);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => root.addEventListener(t, clear));
    root.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('#realm-bp-list li .nm')) e.preventDefault(); }); // a long-press shows the compare line, not the menu
  }
  // The hero's class weapon name (MMWeapons base style, e.g. "Ranger Bolt"), or '' with no hero / module / in a duel.
  _classWeaponName() {
    const cls = this.heroClass();
    if (!cls || typeof MMWeapons === 'undefined' || (this.team && this.team.isPvp)) return '';
    try { const b = MMWeapons.resolve(cls, 'base', 0); return b && b.name ? String(b.name).replace(/[<>&"]/g, '').slice(0, 32) : ''; } catch (e) { return ''; }
  }
  // b19 slot art in front of the class weapon name (decorative; removed if it fails to load).
  _slotIcon(slot) {
    if (!RM_UI_ART || !/^[a-z]+$/.test(slot) || !/^[A-Za-z0-9_.:\/%-]+$/.test(RM_UI_ART)) return '';
    return `<img class="rm-slot-ico mm-ico" src="${RM_UI_ART}ui_slot_${slot}.png" alt="" width="20" height="20">`;
  }

  // ---------- drawing ----------

  _draw() {
    const g = this.ctx; const s = this.scale;
    g.setTransform(s, 0, 0, s, 0, 0);
    g.imageSmoothingEnabled = false;
    const sh = this.shakeAmt();
    const sx = sh > 0 ? (this.rng() - 0.5) * sh : 0;
    const sy = sh > 0 ? (this.rng() - 0.5) * sh : 0;
    g.save();
    g.translate(sx, sy);
    const wd = this.world; const cam = this.camera;
    const vx0 = wd ? cam.x - 72 : -1e9; const vy0 = wd ? cam.y - 72 : -1e9; const vx1 = wd ? cam.x + this.W + 72 : 1e9; const vy1 = wd ? cam.y + this.H + 72 : 1e9; // world: draw only what is near the view
    if (wd) { // one translate per frame: everything below is in world px; the HUD / menus are DOM (screen space)
      g.translate(-cam.x, -cam.y);
      if (wd.drawUnder) wd.drawUnder(g, cam); else { g.fillStyle = '#10202a'; g.fillRect(cam.x - 10, cam.y - 10, this.W + 20, this.H + 20); }
    } else {
      if (this._dv) g.translate(-cam.x, 0); // dungeon view: the room slice around the hero
      this._floorPatterns = this._floorPatterns || [];
      if (!this._floorPatterns[this.biome]) this._floorPatterns[this.biome] = g.createPattern(this.sprites.floors[this.biome], 'repeat');
      g.fillStyle = this._floorPatterns[this.biome]; g.fillRect(-10, -10, this.W + 20, this.H + 20);
      g.strokeStyle = RM_BIOMES[this.biome].border; g.lineWidth = 4; g.strokeRect(2, 2, this.W - 4, this.H - 4);
    }
    if (this.walls) { const w = this.walls; for (let r = 0; r < w.rows; r++) for (let c = 0; c < w.cols; c++) if (w.cells[r][c] === 1) { g.fillStyle = '#1b1430'; g.fillRect(c * RM_TILE, r * RM_TILE, RM_TILE, RM_TILE); g.fillStyle = RM_BIOMES[this.biome].border; g.fillRect(c * RM_TILE, r * RM_TILE, RM_TILE, 3); g.fillRect(c * RM_TILE, r * RM_TILE, 3, RM_TILE); } }
    if (this.dungeon) this.dungeon.drawUnder(g);
    for (let i = 0; i < this.hazards.length; i++) { const h = this.hazards[i]; if (h.active) { g.globalAlpha = h.kind === 'lava' ? 0.85 + Math.sin(this.clock * 4 + i) * 0.1 : 0.9; g.drawImage(this.sprites.hazard[h.kind], h.x - 48, h.y - 48); g.globalAlpha = 1; } }
    for (let i = 0; i < this.drifters.length; i++) { const d = this.drifters[i]; if (d.active && !(this._enemyArt && this._drawDrifterArt(g, d))) g.drawImage(this.sprites.drifter[d.kind], d.x - 12, d.y - 12 + Math.sin(d.t * 3) * 3); }

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active || e.x < vx0 || e.x > vx1 || e.y < vy0 || e.y > vy1) continue;
      if (wd && wd.drawEnemy && wd.drawEnemy(g, e)) continue; // B7: the world drew this one (a creature)
      const spr = this.sprites[e.type];
      const bob = e.type === 'boss' ? 0 : Math.sin(e.t * 4) * 2;
      const art = e.type === 'boss' ? !!(this._bossArt && this._drawBossArt(g, e)) : !!(this._enemyArt && this._drawEnemyArt(g, e, RM_ENEMIES[e.type]));
      if (!art) g.drawImage(spr, e.x - spr.width / 2, e.y - spr.height / 2 + bob);
      if (e.flash > 0 && this._flashesOn()) { g.globalAlpha = e.flash * 0.7; g.fillStyle = '#fff'; g.beginPath(); g.arc(e.x, e.y + (art ? 0 : bob), this._er(e), 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; }
      if (e.type === 'boss' && e.invuln > 0) { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(e.x, e.y, 40 + Math.sin(e.t * 20) * 2, 0, Math.PI * 2); g.stroke(); }
      if (e.hp < e.maxHp && e.type !== 'boss') { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(e.x - 14, e.y - spr.height / 2 - 6, 28, 4); g.fillStyle = RM_ENEMIES[e.type].color; g.fillRect(e.x - 14, e.y - spr.height / 2 - 6, 28 * (e.hp / e.maxHp), 4); }
      if (e.status) this._drawEnemyPips(g, e, e.y - (e.type === 'boss' ? RM_ENEMIES.boss.r + 10 : spr.height / 2 + 13));
    }
    this._drawTelegraphs(g, vx0, vy0, vx1, vy1);
    if (this._edGhosts) this._drawEnemyGhosts(g);
    if (this._bossGhost) this._drawBossGhost(g);
    for (let i = 0; i < this.bags.length; i++) { const b = this.bags[i]; if (b.active && b.x > vx0 && b.x < vx1 && b.y > vy0 && b.y < vy1) { const by = b.y - 13 + Math.sin(b.t * 5) * 2; g.drawImage(this.sprites.worldBag[b.tier] || this.sprites.bag[b.r], b.x - 13, by); if (this._itemArt) { const ic = this._lootIcon(b.id, b.r); if (ic) { const iy = by - 18 + Math.sin(b.t * 5 + 1) * 1.5; g.drawImage(ic, b.x - 10, iy); if (b.r === 3 && typeof MMUiIcons !== 'undefined') MMUiIcons.drawGlint(g, b.x + 9, iy + 2, b.t, this._reduced); } } } }
    let ebn = 0; const ebs = this.sprites.eBullet; const cb = this._ebCB; // cb: colour-blind palette sprites (they replace hues and bolt art)
    const trail = !this._hitFxOff && !this._lowGfx(); // cyc6: slow shots get a 2-dot motion trail (their own sprite, scaled down, behind them)
    for (let i = 0; i < this.eBullets.length && ebn < RM_EB_DRAW; i++) { const b = this.eBullets[i]; if (b.active && b.x > vx0 && b.x < vx1 && b.y > vy0 && b.y < vy1) { const slow = trail && this._drawEBTrail(g, b, cb ? (cb[b.kind] || cb[0]) : (ebs[b.kind] || ebs[0])); if (cb) g.drawImage(cb[b.kind] || cb[0], b.x - 8, b.y - 8); else if (!(b.ea && this._drawEBoltArt(g, b))) g.drawImage(ebs[b.kind] || ebs[0], b.x - 8, b.y - 8); else if (slow) g.drawImage(this.sprites.ebCore, b.x - 4, b.y - 4); ebn++; } }
    this._ebDrawn = ebn;
    for (let i = 0; i < this.pBullets.length; i++) { const b = this.pBullets[i]; if (b.active && b.x > vx0 && b.x < vx1 && b.y > vy0 && b.y < vy1) { if (b.ws) this._drawWpnBolt(g, b); else if (!(this._boltArt && this._drawBoltArt(g, b))) g.drawImage(this.sprites.pBullet, b.x - 10, b.y - 10); } }
    if (this._sparks) this._drawSparks(g);
    if (this.weapon) this._drawWpnOrbs(g);

    // Your partner: a tinted villager with a name tag, a small HP bar, and a revive ring while they are down.
    const tm = this.team;
    if (tm) {
      const list = tm.drawList();
      for (let li = 0; li < list.length; li++) {
        const q = list[li]; const col = q.foe ? '255,111,145' : '126,231,135'; const hex = q.foe ? '#ff6f91' : '#7ee787';
        g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(q.x, q.y + 14, 13, 5, 0, 0, Math.PI * 2); g.fill();
        g.save(); g.translate(q.x, q.y); g.globalAlpha = q.down ? 0.45 : 1;
        g.drawImage(this.sprites.playerFallback, -16, -20, 32, 32); g.restore(); g.globalAlpha = 1;
        g.strokeStyle = `rgba(${col},0.85)`; g.lineWidth = 2; g.beginPath(); g.arc(q.x, q.y - 4, 19, 0, Math.PI * 2); g.stroke();
        g.font = 'bold 11px ui-monospace, Menlo, Consolas, monospace'; g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(q.name, q.x + 1, q.y - 27); g.fillStyle = hex; g.fillText(q.name, q.x, q.y - 28);
        if (q.down && !tm.isPvp) { g.strokeStyle = '#7ee787'; g.lineWidth = 3; g.beginPath(); g.arc(q.x, q.y, RT_REVIVE_RANGE, -Math.PI / 2, -Math.PI / 2 + q.revive * Math.PI * 2); g.stroke(); g.strokeStyle = 'rgba(126,231,135,0.35)'; g.lineWidth = 1; g.beginPath(); g.arc(q.x, q.y, RT_REVIVE_RANGE, 0, Math.PI * 2); g.stroke(); }
      }
    }
    if (wd && wd.drawMid) wd.drawMid(g, cam); // B7: under the hero (a mount)
    // Player: the villager sprite (flickers while invulnerable), with a soft shadow and aim marker.
    const p = this.player;
    const lift0 = wd && wd.heroLift ? Number(wd.heroLift()) : 0; const lift = lift0 > 0 ? Math.min(96, lift0) : 0; // B7: hero drawn raised (riding)
    if (this.state !== 'dead' && (p.iframes <= 0 || this._reduced || Math.floor(p.iframes * 20) % 2 === 0)) {
      if (this.down) { g.globalAlpha = 0.45; g.strokeStyle = '#7ee787'; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, RT_REVIVE_RANGE, -Math.PI / 2, -Math.PI / 2 + Math.min(1, this.reviveT / RT_REVIVE_TIME) * Math.PI * 2); g.stroke(); }
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(p.x, p.y + 14, 13, 5, 0, 0, Math.PI * 2); g.fill();
      let heroDrawn = false; if (lift) { g.save(); g.translate(0, -lift); }
      if (this._heroArt) { const ga = g.globalAlpha; if (this._reduced && p.iframes > 0) g.globalAlpha = 0.6; heroDrawn = this._drawHero(g, p); g.globalAlpha = ga; }
      if (!heroDrawn) {
      const spr = this._avatar || this.sprites.playerFallback;
      const size = this._avatar ? 48 : 32;
      g.save(); g.translate(p.x, p.y - Math.abs(Math.sin(p.bob)) * 3);
      g.scale(p.facing, 1);
      if (this._reduced && p.iframes > 0) g.globalAlpha = 0.6; // reduced motion: a steady tint instead of the 10 Hz blink (restored by g.restore)
      g.drawImage(spr, -size / 2, -size / 2 - 4, size, size);
      g.restore();
      }
      if (lift) g.restore();
      if (this.shield.hits > 0) { g.strokeStyle = `rgba(143,233,255,${0.5 + 0.1 * this.shield.hits})`; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, 26, 0, Math.PI * 2); g.stroke(); }
      if (this.overdriveT > 0) { g.strokeStyle = 'rgba(255,170,60,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(p.x, p.y, 21 + Math.sin(performance.now() / 60) * 2, 0, Math.PI * 2); g.stroke(); }
      g.strokeStyle = 'rgba(143,233,255,0.7)'; g.lineWidth = 2; g.beginPath();
      g.moveTo(p.x + Math.cos(p.aim) * 26, p.y + Math.sin(p.aim) * 26); g.lineTo(p.x + Math.cos(p.aim) * 34, p.y + Math.sin(p.aim) * 34); g.stroke();
      g.globalAlpha = 1;
      g.drawImage(this.sprites.hitDot, p.x - 4, p.y - 4);
    }

    if (this.state === 'dead' && this._heroArt) { // the hero falls and lies down (only with hero art attached)
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(p.x, p.y + 14, 13, 5, 0, 0, Math.PI * 2); g.fill();
      this._drawHero(g, p);
    }
    if (this._fxPool) this._fxDraw(g);
    if (this._spRings) this._drawSplashRings(g);
    if (this.sig) this._drawSignature(g);
    if (this.dungeon) this.dungeon.drawOver(g);
    if (wd && wd.drawOver) wd.drawOver(g, cam);
    if (this._hitDbg) this._drawHitDbg(g, vx0, vy0, vx1, vy1); // cyc25: ?hitdbg=1 hit circles (draw-only, off by default)
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active || pt.x < vx0 || pt.x > vx1 || pt.y < vy0 || pt.y > vy1) continue;
      g.globalAlpha = Math.max(0, pt.life / pt.max); g.fillStyle = pt.color; g.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
    }
    g.globalAlpha = 1;
    g.font = this._txtFont; g.textAlign = 'center'; // AR: follows the HUD size pref (a cached string; 14 px by default)
    const hs = this._stAnchorAt(); const ox = wd || this._dv ? cam.x : 0; const oy = wd ? cam.y : 0; // floating numbers never sit under the top-right HUD buttons
    for (let i = 0; i < this.texts.length; i++) {
      const t = this.texts[i];
      if (!t.active) continue;
      const ty0 = t.y; if (hs.bB > 0 && t.y - oy < hs.bB + 10 && t.x - ox > hs.bL - 40) t.y = oy + hs.bB + 10; // drawn just below them (restored after)
      g.globalAlpha = Math.min(1, t.life * 2.5);
      const ic = t.ico && this._itemArt ? this._lootIcon(t.ico, t.ir) : null;
      if (ic) { // icon + name: the icon replaces the emoji
        const w = g.measureText(t.plain).width; const x0 = t.x - (w + 22) / 2;
        g.drawImage(ic, x0, t.y - 15); if (t.ir === 3 && typeof MMUiIcons !== 'undefined') MMUiIcons.drawGlint(g, x0 + 18, t.y - 13, t.life * 3, this._reduced); g.textAlign = 'left'; // cycle 25 G: Epic twinkle
        g.fillStyle = '#000'; g.fillText(t.plain, x0 + 23, t.y + 1); g.fillStyle = t.color; g.fillText(t.plain, x0 + 22, t.y);
        g.textAlign = 'center';
      } else {
        if (t.outline) { g.lineWidth = 4; g.strokeStyle = t.outline; g.strokeText(t.text, t.x, t.y); } // G-04: a dark outline (full-pack sale text on grass)
        g.fillStyle = '#000'; g.fillText(t.text, t.x + 1, t.y + 1); g.fillStyle = t.color; g.fillText(t.text, t.x, t.y);
      }
      t.y = ty0;
    }
    g.globalAlpha = 1;
    g.restore();
    this._drawStatusIcons(g); // screen space, above the world and the floating numbers
    if (this.flash > 0 && this._flashesOn()) this._drawHitFlash(g); // hit vignette (off with the `flashes: false` access pref) (reduced motion: a steady tint while it lasts, no fade or blink)
  }

  // ---------- HUD (plain DOM, only touched when a value changes) ----------

  _worldCopy() { return this.mode === 'world' && !this.dungeon && !(this.team && this.team.isPvp); } // world mode: zone / level wording, never 'wave'

  // The zone the hero is in, for world-mode copy: an optional hook (zoneLabel), else the zone HUD the world draws (#rw-zone / #realm-wave).
  _zoneLabel() {
    try {
      if (typeof this.zoneLabel === 'function') { const z = String(this.zoneLabel() || '').slice(0, 40); if (z) return z; }
      const zn = document.querySelector('#rw-zone .rw-zname'); const t = zn ? zn.textContent.split(' · ')[0].trim() : '';
      if (t) return t.slice(0, 40);
      const w = document.getElementById('realm-wave'); const wt = w ? w.textContent.trim() : '';
      if (wt && !/wave|get ready/i.test(wt)) return wt.slice(0, 40);
    } catch (e) { /* no DOM */ }
    return 'the Realm';
  }

  // The shard counter text alone (it ticks toward save.shards over a few frames, see _update). Returns the element.
  _syncShards() {
    const shards = document.getElementById('realm-shards');
    if (shards) { const t = `💎 ${rmCompact(Math.floor(this.displayShards))}`; if (shards.textContent !== t) shards.textContent = t; }
    if (shards) this._syncPinHud(shards);
    return shards;
  }

  // ID-56 HUD: > 300 px wide, `#realm-pin` after the shards reads " · ★ 6 💎 to go" (" · ★ ready"), dropping " to go" when #realm-info
  // would overflow its one line. <= 300 px (75 px HUD box, measured by U): no text; the shard count turns yellow and #realm-info gets an
  // aria-label. Recomputed only when the pin, the shards, the width or the stock inputs change (this runs on the shard tick).
  _syncPinHud(shards) {
    const pid = rmShopPinGet(); const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const key = `${pid}|${this.save.shards}|${vw}|${this.save.level}|${this.save.bestWave}|${this.heroClass ? this.heroClass() : ''}`;
    if (key === this._pinKey) return; this._pinKey = key;
    const pin = pid ? this._shopPin() : null;
    const info = document.getElementById('realm-info');
    let el = document.getElementById('realm-pin');
    const narrow = vw <= 300;
    shards.classList.toggle('rm-pin-on', !!pin);
    if (!pin || narrow) { if (el) el.remove(); }
    else {
      if (!el) { el = document.createElement('span'); el.id = 'realm-pin'; shards.insertAdjacentElement('afterend', el); }
      el.textContent = pin.need > 0 ? ` · ★ ${pin.need} 💎 to go` : ' · ★ ready';
      if (info && pin.need > 0 && info.scrollWidth > info.clientWidth + 1) el.textContent = ` · ★ ${pin.need} 💎`;
    }
    if (info) {
      if (pin && narrow) info.setAttribute('aria-label', `${info.textContent.trim()} · ${Math.min(this.save.shards, pin.price)} of ${pin.price} shards saved for ${pin.def.name}`);
      else info.removeAttribute('aria-label');
    }
  }

  // ---------- ID-65 (cyc14 S, spec U cycle 13): persistent "Not saved" chip ----------
  // Shown while this.saveOk is false (the last write did not land), removed by the first write that lands. No timer, no toast, no sound,
  // no save key. > 300 px: a flex item of the HUD row just left of #realm-info; <= 300 px: fixed under the Leave button, pushed down past
  // any HUD control or bar it would cover. A tap opens a short note (✕ 44 px, Esc closes, captured) and retries the save once.
  _syncSaveWarn(now) {
    if (typeof document === 'undefined') return;
    const hud = document.getElementById('realm-hud');
    if (!hud) return;
    let chip = document.getElementById('realm-save-warn');
    const show = this.saveOk === false && this.active !== false;
    if (!chip) {
      if (!show) return;
      const wrap = document.createElement('span'); wrap.id = 'realm-save-warn-wrap'; wrap.setAttribute('role', 'status'); wrap.className = 'rm-save-warn-wrap';
      chip = document.createElement('button'); chip.type = 'button'; chip.id = 'realm-save-warn'; chip.className = 'save-warn rm-save-warn'; chip.hidden = true;
      chip.textContent = '⚠ Not saved';
      chip.setAttribute('aria-label', 'Your progress is not being saved: browser storage refused it. Tap for details');
      wrap.appendChild(chip);
      const info = document.getElementById('realm-info');
      if (info && info.parentNode === hud) hud.insertBefore(wrap, info); else hud.appendChild(wrap);
      const note = document.createElement('div'); note.id = 'realm-save-warn-note'; note.className = 'rm-save-warn-note hidden'; note.setAttribute('role', 'dialog'); note.setAttribute('aria-labelledby', 'realm-save-warn-note-text');
      const txt = document.createElement('span'); txt.id = 'realm-save-warn-note-text';
      txt.textContent = 'This browser refused to save (storage full or blocked, for example in a private window). Free some space or leave private mode; the game keeps trying on every change.';
      const x = document.createElement('button'); x.type = 'button'; x.id = 'realm-save-warn-note-close'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close the note');
      note.appendChild(txt); note.appendChild(x);
      (document.getElementById('realm-overlay') || document.body).appendChild(note);
      const closeNote = () => { if (note.classList.contains('hidden')) return; note.classList.add('hidden'); if (!chip.hidden) chip.focus(); };
      x.addEventListener('click', closeNote);
      chip.addEventListener('click', () => {
        this.saveWarnRetries = (this.saveWarnRetries || 0) + 1;
        note.classList.remove('hidden'); x.focus();
        try { this.onSave(this.save); } catch (e) { /* stays not saved */ }
      });
      window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || note.classList.contains('hidden')) return;
        e.preventDefault(); e.stopImmediatePropagation(); closeNote();
      }, true);
      // cyc15-ui: the <= 190 px More tray opening / closing (body class) moves the chip in / out of the tray at once
      if (typeof MutationObserver !== 'undefined') new MutationObserver(() => {
        if ((document.body.classList.contains('rw-more-open') ? 1 : 0) !== this._saveWarnTray && !chip.hidden) this._syncSaveWarn(true);
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }
    if (chip.hidden === show) chip.hidden = !show;
    if (!show) {
      const n = document.getElementById('realm-save-warn-note'); if (n) n.classList.add('hidden');
      document.body.classList.remove('rm-sw-on'); const mb = document.getElementById('rw-more-btn'); if (mb) this._moreWarn(mb, false);
      return;
    }
    const t = Date.now();
    const trayKey = document.body.classList.contains('rw-more-open') ? 1 : 0; // cyc15-ui: the tray opening / closing re-places the chip at once
    if (!now && trayKey === this._saveWarnTray && t - (this._saveWarnPlacedAt || 0) < 300) return;
    this._saveWarnTray = trayKey;
    this._saveWarnPlacedAt = t;
    this._placeSaveWarn(chip);
  }

  // cyc15-ui: the More button carries the warning while the <= 190 px tray is closed (amber ring + "!" badge, named in its label).
  _moreWarn(mb, on) {
    mb.classList.toggle('rw-more-warn', !!on);
    const base = 'More: backpack, board, settings, daily, leave';
    const want = on ? base + '. Progress not saved' : base;
    if (mb.getAttribute('aria-label') !== want) mb.setAttribute('aria-label', want);
  }

  // cyc14 S, slots re-chosen in cyc15-ui. <= 300 px the chip is a fixed 44 x 44 two-line "⚠ Not / saved" placed next to Leave:
  //   - <= 190 px (More tray): it lives in the tray. Closed: the chip is tucked and the More button shows the warning. Open: the free
  //     48 x 44 cell of the left column under the zone line, one column from Leave (it sat on the aim stick and under Daily before).
  //   - 195 px: right above Leave (body.rm-sw-on nudges Board / Menu 10 px left to free the cell; it was 166 px under Leave, between the sticks).
  //   - anything else: the old walk down from under Leave, sticks now counted as obstacles.
  _placeSaveWarn(chip) {
    const narrow = window.innerWidth <= 300;
    chip.classList.toggle('rm-save-warn-fixed', narrow);
    const mb = document.getElementById('rw-more-btn');
    const vis = (e) => { if (!e || e === chip || e.hidden || e.classList.contains('hidden')) return null; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return null; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight ? r : null; };
    const tray = narrow && vis(mb);
    if (mb) this._moreWarn(mb, !!tray && !document.body.classList.contains('rw-more-open'));
    chip.classList.toggle('rm-save-warn-tucked', !!tray && !document.body.classList.contains('rw-more-open'));
    if (!narrow) { document.body.classList.remove('rm-sw-on'); if (chip.style.left) { chip.style.left = ''; chip.style.top = ''; } return; }
    if (tray && !document.body.classList.contains('rw-more-open')) { document.body.classList.remove('rm-sw-on'); return; }
    if (!tray) document.body.classList.add('rm-sw-on'); else document.body.classList.remove('rm-sw-on');
    const leave = vis(document.getElementById('realm-leave-btn'));
    const w = chip.offsetWidth || 44, h = chip.offsetHeight || 44;
    const root = document.getElementById('realm-overlay') || document.body;
    const obstacles = [...root.querySelectorAll('button, a[href], [role=button], [role=application]:not(#realm-canvas-wrap), .realm-stick, #realm-hp, #realm-xp, #realm-info, #realm-boss, #realm-partner, #rw-minimap, #rw-zone, #mm-nav-btn, #mm-gear-btn')]
      .filter((e) => !chip.contains(e)).map(vis).filter((r) => r && r.width * r.height < 0.5 * innerWidth * innerHeight);
    for (const id of ['mm-nav-btn', 'mm-gear-btn', 'mm-daily-btn']) { const r = vis(document.getElementById(id)); if (r) obstacles.push(r); }
    const free = (l, t) => l >= 2 && t >= 2 && l + w <= innerWidth - 1 && t + h <= innerHeight - 1 && !obstacles.some((r) => r.left < l + w - 2 && r.right > l + 2 && r.top < t + h - 2 && r.bottom > t + 2);
    const put = (l, t) => { chip.style.left = Math.round(l) + 'px'; chip.style.top = Math.round(t) + 'px'; };
    const cands = [];
    if (tray) { const z = vis(document.getElementById('rw-zone')); if (z) cands.push([z.left, z.bottom]); }
    if (leave) {
      cands.push([Math.min(innerWidth - w - 2, leave.left + 4), leave.top - h - 4], [Math.min(innerWidth - w - 2, leave.left), leave.top - h - 4]); // above Leave
      cands.push([leave.left - w - 4, leave.top]); // left of Leave
    }
    for (const [l, t] of cands) if (free(l, t)) { put(l, t); return; }
    let left = leave ? Math.round(Math.max(4, Math.min(innerWidth - w - 4, leave.right - w))) : Math.max(4, innerWidth - w - 8);
    let top = leave ? Math.round(leave.bottom + 4) : 56;
    for (let k = 0; k < 16; k++) {
      const hit = obstacles.find((r) => r.left < left + w - 1 && r.right > left + 1 && r.top < top + h - 1 && r.bottom > top + 1);
      if (!hit) break;
      top = Math.round(hit.bottom + 4);
    }
    if (top + h > innerHeight) top = leave ? Math.round(leave.bottom + 4) : 56;
    put(left, top);
  }

  _syncHud(force) {
    if (this.saveOk === false || document.getElementById('realm-save-warn')) this._syncSaveWarn(false);
    const hp = document.getElementById('realm-hp-fill');
    if (hp) hp.style.width = `${Math.max(0, this.player.hp) / this.stats.maxHp * 100}%`;
    const hpText = document.getElementById('realm-hp-text');
    if (hpText) hpText.textContent = `${Math.ceil(this.player.hp)} / ${this.stats.maxHp}`;
    const wc = this._worldCopy();
    const wave = document.getElementById('realm-wave');
    if (wave && !wc) wave.textContent = this.team && this.team.isPvp ? this.team.duelLabel() : this.run.wave > 0 ? `Wave ${this.run.wave}` : 'Get ready'; // world mode: the world writes the zone here
    else if (wave && /wave|get ready/i.test(wave.textContent)) wave.textContent = '';
    const shards = this._syncShards();
    let de = shards ? document.getElementById('realm-dust') : null;
    if (shards && (de || (this.save.dust || 0) > 0) && this.forgeOn()) { // GW: forge dust, calm (no animation), only once there is some
      if (!de) { de = document.createElement('span'); de.id = 'realm-dust'; de.style.marginLeft = '6px'; shards.insertAdjacentElement('afterend', de); }
      const dt = `✨ ${rmCompact(this.save.dust || 0)}`; if (de.textContent !== dt) de.textContent = dt;
    }
    const bio = document.getElementById('realm-biome');
    if (bio && !wc) bio.textContent = this.run.wave > 0 && !(this.team && this.team.isPvp) ? RM_BIOMES[this.biome].name : '';
    const pe = document.getElementById('realm-partner');
    if (pe) {
      const t = this.team; const q = t ? t.badge() : null;
      pe.classList.toggle('hidden', !q);
      if (q) {
        const mh = q.maxHp || 100; const hpv = q.hp !== undefined ? q.hp : 100;
        const pf = document.getElementById('realm-partner-fill'); if (pf) pf.style.width = `${Math.max(0, hpv) / Math.max(1, mh) * 100}%`;
        const pn = document.getElementById('realm-partner-name'); if (pn) pn.textContent = `${q.foe ? '⚔️' : '🤝'} ${q.name}${q.down ? (t.isPvp ? ' · out' : ' · down!') : ''}`;
      }
    }
    const lv = document.getElementById('realm-level');
    if (lv) lv.textContent = `Lv ${this.save.level}`;
    const xpf = document.getElementById('realm-xp-fill');
    if (xpf) xpf.style.width = this.save.level >= RM_MAX_LEVEL ? '100%' : `${(this.save.xp / rmXpNeeded(this.save.level)) * 100}%`;
    const xpt = document.getElementById('realm-xp-text');
    if (xpt) xpt.textContent = this.save.level >= RM_MAX_LEVEL ? 'MAX' : `${this.save.xp} / ${rmXpNeeded(this.save.level)} xp`;
    this._syncAbilities(); this._focusHud(!!force);
    const best = document.getElementById('realm-best');
    if (best) best.textContent = this.save.bestWave > 0 && !wc ? `Best wave ${this.save.bestWave}${this.save.bestWaveA ? ' (Assisted)' : ''}` : '';
    if (force) this._hideBanner();
  }

  _syncAbilities() {
    for (let i = 0; i < 4; i++) {
      const el = document.getElementById(`realm-ab-${i}`);
      if (!el) continue;
      const ab = this._ab(i); const unlocked = this.abilityUnlocked(i); const cd = this.abilityCd[i];
      el.classList.toggle('locked', !unlocked);
      if (this._abIconRoot !== null || el.dataset.abImg || el.querySelector(':scope > img.realm-ab-img')) this._syncAbilityIcon(el, i);
      el.classList.toggle('cooling', unlocked && cd > 0);
      el.classList.toggle('nofocus', !!this.focus && unlocked && ((this._fMask >> i) & 1) === 1); // FO2: not enough focus for this one
      const cdEl = el.querySelector('.cd');
      if (cdEl) cdEl.textContent = !unlocked ? `Lv${ab.level}` : cd > 0 ? String(Math.ceil(cd)) : '';
      el.setAttribute('aria-label', `${ab.name} (${ab.key.toUpperCase()})${unlocked ? '' : ` — unlocks at level ${ab.level}`}`);
      if (i === 3) { // the F slot shows the class signature (icon + short name) when one is set
        const ico = el.querySelector('.ico'); if (ico && ico.textContent !== ab.icon) ico.textContent = ab.icon;
        let nm = el.querySelector('.nm');
        if (this._sigOn()) {
          if (!nm) { nm = document.createElement('span'); nm.className = 'nm'; el.appendChild(nm); }
          if (nm.textContent !== ab.short) nm.textContent = ab.short;
          el.title = ab.name; el.dataset.sig = this.sig.kind;
        } else { if (nm) nm.remove(); el.removeAttribute('title'); delete el.dataset.sig; }
      }
    }
  }

  _showBanner(text, seconds, share) {
    if (share && this.team && this.role === 'host') this.team.ev('bn', [text, seconds || 0]);
    const el = document.getElementById('realm-banner');
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    clearTimeout(this._bannerTimer);
    if (seconds) this._bannerTimer = setTimeout(() => this._hideBanner(), seconds * 1000);
  }

  _hideBanner() {
    const el = document.getElementById('realm-banner');
    if (el) el.classList.add('hidden');
  }
}
