// MMRealmModes (cycle 26, owner request "refine simplify the different versions of its mini game"): the ONE list of player-visible
// Realm modes and their names. Pure data + helpers (no DOM, no storage, no network); used by the Realm page menu (mad-maze.js) and
// checked against the Town gate labels by cyc26-modes.test.js. Nothing here changes a rule: every page and URL works as before.
//   Adventure = the big world (index.html?mode=world), its dungeons (?mode=dungeon) and the Daily world (?daily=1) are parts of it
//   Arena     = the one-room wave fight (index.html with no mode; also the Town gate's in-town arena)
//   Co-op     = two players in the Arena, started from the Town's Realm gate (realm-team.js)
//   Duel      = 1v1 / 2v2 with identical stats, started from the Town's Realm gate (realm-team.js)
(function (root) {
  'use strict';
  const MODES = Object.freeze([
    Object.freeze({ id: 'adventure', icon: '🌀', name: 'Adventure', hint: 'The big world: zones, dungeons and loot', solo: true, recommended: true, query: 'mode=world' }),
    Object.freeze({ id: 'arena', icon: '⚔️', name: 'Arena', hint: 'Quick waves in one room', solo: true, recommended: false, query: '' }),
    Object.freeze({ id: 'coop', icon: '🤝', name: 'Co-op', hint: 'Fight together with a friend', solo: false, recommended: false, query: null }),
    Object.freeze({ id: 'duel', icon: '🥊', name: 'Duel', hint: '1v1 or 2v2 with equal stats', solo: false, recommended: false, query: null }),
  ]);
  const byId = (id) => MODES.find((m) => m.id === id) || null;
  const KEEP = ['test', 'from']; // carried over on a mode switch, exact values only (same rule as the page's Daily link)
  function parse(search) {
    const out = Object.create(null);
    String(search || '').replace(/^\?/, '').split('&').forEach((kv) => { if (!kv) return; const i = kv.indexOf('='); const k = i < 0 ? kv : kv.slice(0, i); if (!(k in out)) out[k] = i < 0 ? '' : kv.slice(i + 1); });
    return out;
  }
  // Which mode a Mad Maze page URL is (the same rule mad-maze.js uses to pick the world / a dungeon / the arena).
  function current(search) {
    const q = parse(search);
    if (q.mode === 'dungeon') return { id: 'adventure', part: 'dungeon' };
    if (q.mode === 'world' || q.world === '1') return { id: 'adventure', part: q.daily === '1' ? 'daily' : '' };
    return { id: 'arena', part: '' };
  }
  function label(cur) {
    const m = byId(cur && cur.id); if (!m) return '';
    return m.name + (cur.part === 'dungeon' ? ': dungeon' : cur.part === 'daily' ? ': daily' : '');
  }
  // Relative link (from the Mad Maze page) that starts a solo mode; null for the modes that start at the Town's Realm gate.
  function href(id, search) {
    const m = byId(id); if (!m || !m.solo) return null;
    const q = parse(search); const parts = m.query ? [m.query] : [];
    if (q.test === '1') parts.push('test=1');
    if (q.from === 'hub') parts.push('from=hub');
    return 'index.html' + (parts.length ? '?' + parts.join('&') : '');
  }
  // The short list a menu shows: every mode once, the current one marked, the other solo mode as a link.
  function menu(search) {
    const cur = current(search);
    return MODES.map((m) => ({ id: m.id, icon: m.icon, name: m.name, hint: m.hint, recommended: m.recommended, current: m.id === cur.id && cur.part !== 'dungeon',
      href: m.solo && (m.id !== cur.id || cur.part === 'dungeon') ? href(m.id, search) : null, gate: !m.solo }));
  }
  const api = Object.freeze({ MODES, KEEP, byId, current, label, href, menu });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MMRealmModes = api;
})(typeof window !== 'undefined' ? window : null);
