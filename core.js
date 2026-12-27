// Search, ranking and import logic. No page code here, so it can be tested with `node test.js`.
const LEVELS = ['Youth club', 'High school', 'College', 'Adult amateur', 'Semi-pro', 'Pro'];
const NEXT = { 'High school': 'College', College: 'Semi-pro', 'Adult amateur': 'Semi-pro', 'Semi-pro': 'Pro' };
const POSITIONS = { GK: 'Goalkeeper', CB: 'Center-back', FB: 'Full-back', DM: 'Defensive mid', CM: 'Central mid', AM: 'Attacking mid', W: 'Winger', ST: 'Striker' };
const LINE = { GK: 'GK', CB: 'DEF', FB: 'DEF', DM: 'MID', CM: 'MID', AM: 'MID', W: 'ATT', ST: 'ATT' };
const STATS = { games: 'Games', minutes: 'Minutes', goals: 'Goals', shots: 'Shots', sot: 'Shots on target', assists: 'Assists', keyPasses: 'Key passes', passAtt: 'Passes tried', passCmp: 'Passes completed', dribAtt: 'Dribbles tried', dribCmp: 'Dribbles completed', tackles: 'Tackles', interceptions: 'Interceptions', steals: 'Steals', saves: 'Saves', goalsAgainst: 'Goals against' };
// Pro players are only compared inside their own league, so MLS and MLS Next Pro numbers never mix.
const PRO = { mls: 'MLS', nwsl: 'NWSL', uslc: 'USL Championship', usls: 'USL Super League', usl1: 'USL League One', mlsnp: 'MLS Next Pro' };
const league = p => { const k = (p.team || '').split(':')[0]; return PRO[k] ? k : ''; };
const MIN_AGE = 9, MIN_POOL = 8;

const per = k => (s, m) => s[k] == null ? null : s[k] / m * 90;
const share = (a, b) => s => s[a] == null || !s[b] ? null : s[a] / s[b] * 100;
const INDICATORS = {
  passing: { name: 'Passing', short: 'Pass', m: [['Pass completion %', share('passCmp', 'passAtt')], ['Completed passes per 90', per('passCmp')], ['Passing value per 90', per('gaPass')]] },
  shooting: { name: 'Shooting', short: 'Shoot', m: [['Goals per 90', per('goals')], ['Shots on target per 90', per('sot')], ['Shooting value per 90', per('gaShoot')]] },
  progression: { name: 'Progression', short: 'Dribble', m: [['Dribbles completed per 90', per('dribCmp')], ['Dribble success %', share('dribCmp', 'dribAtt')], ['Dribbling value per 90', per('gaDrib')]] },
  creation: { name: 'Chance creation', short: 'Create', m: [['Assists per 90', per('assists')], ['Key passes per 90', per('keyPasses')], ['Expected assists per 90', per('xa')]] },
  defending: { name: 'Defending', short: 'Defend', m: [['Tackles, interceptions and steals per 90', (s, m) => [s.tackles, s.interceptions, s.steals].every(x => x == null) ? null : ((s.tackles || 0) + (s.interceptions || 0) + (s.steals || 0)) / m * 90], ['Defending value per 90', per('gaDef')]] },
  goalkeeping: { name: 'Goalkeeping', short: 'Keep', m: [['Save %', s => s.saves == null || s.goalsAgainst == null || !(s.saves + s.goalsAgainst) ? null : s.saves / (s.saves + s.goalsAgainst) * 100], ['Goals against per 90 (lower is better)', (s, m) => s.goalsAgainst == null ? null : -s.goalsAgainst / m * 90], ['Goals prevented per 90', per('xgPrevented')]] },
};
const W = (passing, shooting, progression, creation, defending, goalkeeping = 0) => ({ passing, shooting, progression, creation, defending, goalkeeping });
const DEFAULT_WEIGHTS = { GK: W(20, 0, 0, 0, 0, 80), CB: W(30, 5, 10, 0, 55), FB: W(20, 5, 20, 20, 35), DM: W(35, 5, 10, 10, 40), CM: W(30, 10, 20, 20, 20), AM: W(15, 20, 25, 35, 5), W: W(10, 25, 30, 30, 5), ST: W(10, 50, 15, 20, 5) };

// shortcut: games without minutes are assumed to be 70 played, replace when coaches supply minutes
const minutesOf = s => s.minutes || (s.games || 0) * 70;

function rankPlayers(players, weights = DEFAULT_WEIGHTS, marks = {}) {
  const refs = players.filter(p => minutesOf(p.s) >= 180 && p.pos), pools = {}, out = {};
  const poolFor = p => {
    const age = p.level === 'Youth club' ? p.by : ''; // children are only compared within a year of their own age
    const key = [league(p), p.level, p.g, p.pos, age].join('|');
    if (pools[key]) return pools[key];
    if (!p.pos || !p.g || !p.level || (p.level === 'Youth club' && !p.by)) return pools[key] = { list: [] };
    const same = refs.filter(r => league(r) === league(p) && r.level === p.level && r.g === p.g && LINE[r.pos] === LINE[p.pos] && (age === '' || Math.abs(r.by - age) <= 1));
    const exact = same.filter(r => r.pos === p.pos);
    const list = exact.length >= MIN_POOL ? exact : same;
    return pools[key] = { list, label: `${list.length} ${{ M: 'male', F: 'female' }[p.g]} ${list === exact ? POSITIONS[p.pos].toLowerCase() : { GK: 'goalkeeper', DEF: 'defender', MID: 'midfielder', ATT: 'attacker' }[LINE[p.pos]]}s ${PRO[league(p)] ? 'in ' + PRO[league(p)] : 'at ' + p.level.toLowerCase() + ' level'}${age === '' ? '' : ', within a year of age'}`, vals: {} };
  };
  for (const p of players) {
    const min = minutesOf(p.s), pool = poolFor(p), w = weights[p.pos] || {}, ind = {};
    const trust = min / (min + 450); // small samples are pulled toward average
    const enough = pool.list.length >= MIN_POOL;
    if (min && enough) for (const [k, I] of Object.entries(INDICATORS)) {
      if (!w[k]) { if (k === 'goalkeeping' || p.pos === 'GK') continue; }
      const parts = [];
      I.m.forEach(([label, f], i) => {
        const v = f(p.s, min); if (v == null) return;
        const vals = pool.vals[k + i] ||= pool.list.map(r => f(r.s, minutesOf(r.s))).filter(x => x != null);
        if (vals.length < MIN_POOL) return;
        let below = 0, eq = 0; for (const x of vals) x < v ? below++ : x === v && eq++;
        parts.push({ label, v, pct: (below + eq / 2) / vals.length * 100 });
      });
      if (parts.length) ind[k] = { pct: Math.round(50 + (parts.reduce((a, x) => a + x.pct, 0) / parts.length - 50) * trust), parts };
    }
    const used = Object.keys(ind).filter(k => w[k] > 0), sum = used.reduce((a, k) => a + w[k], 0);
    const total = Object.values(w).reduce((a, x) => a + x, 0) || 1;
    const score = sum ? Math.round(used.reduce((a, k) => a + ind[k].pct * w[k], 0) / sum) : null;
    const key = used.filter(k => w[k] / total >= .1).sort((a, b) => ind[b].pct - ind[a].pct);
    const potential = key.length ? Math.round(key.slice(0, 2).reduce((a, k) => a + ind[k].pct * w[k], 0) / key.slice(0, 2).reduce((a, k) => a + w[k], 0)) : null;
    const c = Math.min(1, min / 900) * (p.s.minutes ? 1 : .7) * .6 + sum / total * .4;
    const confidence = score == null ? 'None' : c >= .85 ? 'High' : c >= .45 ? 'Medium' : 'Low';
    const missing = Object.keys(w).filter(k => w[k] > 0 && !ind[k]);
    const guess = p.level === 'Youth club' ? null : score != null && score >= 70 && confidence !== 'Low' ? NEXT[p.level] || p.level : p.level;
    out[p.id] = { ind, score, potential, confidence, standouts: key.filter(k => ind[k].pct >= 80), missing, min, pool: enough ? pool.label : null, need: MIN_POOL - pool.list.length, est: marks[p.id]?.est || guess || null, estBy: marks[p.id]?.est ? 'you' : 'stats' };
  }
  return out;
}

function teamForm(id, games) {
  const done = games.filter(g => (g.h === id || g.a === id) && g.hs != null && g.as != null).sort((a, b) => a.d < b.d ? 1 : -1);
  const t = { gp: done.length, w: 0, d: 0, l: 0, gf: 0, ga: 0, form: '', opp: [] };
  for (const g of done) {
    const [f, a] = g.h === id ? [g.hs, g.as] : [g.as, g.hs], r = f > a ? 'W' : f < a ? 'L' : 'D';
    t[r.toLowerCase()]++; t.gf += f; t.ga += a; t.form += r; t.opp.push(g.h === id ? g.a : g.h);
  }
  t.streak = t.form.match(/^W+/)?.[0].length || 0;
  t.unbeaten = t.form.match(/^[WD]+/)?.[0].length || 0;
  t.ppg = t.gp ? (t.w * 3 + t.d) / t.gp : null;
  t.rank = t.gp ? (t.w * 3 + t.d + 4) / (t.gp + 3) : -1; // few games count for less
  return t;
}
function allForms(teams, games) {
  const f = Object.fromEntries(teams.map(t => [t.id, teamForm(t.id, games)]));
  for (const t of Object.values(f)) { const o = t.opp.map(x => f[x]?.ppg).filter(x => x != null); t.sos = o.length ? o.reduce((a, b) => a + b, 0) / o.length : null; }
  return f;
}

const miles = (a, b) => {
  if (a?.lat == null || b?.lat == null) return null;
  const R = Math.PI / 180, h = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2;
  return 7918 * Math.asin(Math.sqrt(h));
};
const CITIES = { tampa: [27.9506, -82.4572], 'st. petersburg': [27.7676, -82.6403], clearwater: [27.9659, -82.8001], brandon: [27.9378, -82.2859], riverview: [27.8661, -82.3265], 'plant city': [28.0186, -82.1129], 'wesley chapel': [28.2397, -82.3279], 'new port richey': [28.2442, -82.7193], 'spring hill': [28.4769, -82.5255], lakeland: [28.0395, -81.9498], bradenton: [27.4989, -82.5748], sarasota: [27.3364, -82.5307], largo: [27.9095, -82.7873], orlando: [28.5384, -81.3789], gainesville: [29.6516, -82.3248], jacksonville: [30.3322, -81.6557], 'fort myers': [26.6406, -81.8723], miami: [25.7617, -80.1918] };
const place = n => ({ name: n.replace(/\b[a-z]/g, c => c.toUpperCase()), lat: CITIES[n][0], lon: CITIES[n][1] });

const seasonYear = now => now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
const toInches = t => {
  const s = String(t ?? '').trim(); let m;
  if (m = s.match(/^(\d)\s*(?:'|’|ft|-)\s*(\d{1,2})?\s*(?:"|”|in)?$/i)) return +m[1] * 12 + +(m[2] || 0);
  if (m = s.match(/^(\d{3})\s*(?:cm)?$/i)) return Math.round(+m[1] / 2.54);
  return /^\d{2}$/.test(s) ? +s : null;
};

// Turns "left-footed CB 2009-2010 within 50 miles of Tampa" into filters. Leftover words search names.
function parseQuery(q, now = new Date()) {
  const f = {}, chips = []; let s = ' ' + q.replace(/[–—]/g, '-').replace(/[’]/g, "'").replace(/,/g, ' ') + ' ';
  const take = (re, fn) => { const m = s.match(re); if (m && fn(m) !== false) s = s.replace(m[0], ' '); return !!m; };
  const set = (o, chip) => { Object.assign(f, o); chips.push(chip); };
  const city = '(' + Object.keys(CITIES).map(c => c.replace('.', '\\.?')).join('|') + '|st\\.? pete)';
  const find = c => { c = c.toLowerCase(); return place(/^st\.? pete/.test(c) ? 'st. petersburg' : c); };
  const Y = now.getFullYear();
  take(new RegExp(`\\b(?:within )?(\\d+) ?(mi|miles?|km)\\b(?: (?:of|from|around) ${city})?`, 'i'), m => { const r = /km/i.test(m[2]) ? Math.round(m[1] / 1.609) : +m[1], o = m[3] ? find(m[3]) : null; set(o ? { radius: r, origin: o } : { radius: r }, `Within ${r} miles${o ? ' of ' + o.name : ''}`); });
  take(new RegExp(`\\b(?:near|around) ${city}`, 'i'), m => { const o = find(m[1]); set({ radius: 25, origin: o }, `Within 25 miles of ${o.name}`); });
  take(/\b(over|above|taller than|at least|min|under|below|shorter than) (\d ?' ?\d{0,2}"?|\d ?ft ?\d{0,2}|\d{3} ?cm)/i, m => { const h = toInches(m[2].replace(/ /g, '')); if (!h) return false; const lo = !/under|below|shorter/i.test(m[1]); set(lo ? { htMin: h } : { htMax: h }, `${lo ? 'At least' : 'Up to'} ${showHeight(h)}`); });
  take(/\bu-?(\d{1,2})s?\b/i, m => { const y = seasonYear(now) - m[1]; set({ byMin: y }, `U${m[1]} (born ${y} or later)`); });
  take(/\b(?:born )?((?:19|20)\d\d) ?(?:-|to) ?((?:19|20)\d\d)\b/i, m => set({ byMin: Math.min(m[1], m[2]), byMax: Math.max(m[1], m[2]) }, `Born ${m[1]} to ${m[2]}`)) ||
    take(/\b(?:born )?((?:19|20)\d\d)\b/i, m => set({ byMin: +m[1], byMax: +m[1] }, `Born ${m[1]}`));
  take(/\b(?:ages? |aged )(\d{1,2})(?: ?(?:-|to) ?(\d{1,2}))?\b|\b(\d{1,2})(?: ?(?:-|to) ?(\d{1,2}))?[ -]years?[ -]olds?\b/i, m => { const a = +(m[1] || m[3]), b = +(m[2] || m[4] || a); set({ byMin: Y - b - 1, byMax: Y - a }, `Age ${a}${b > a ? ' to ' + b : ''}`); });
  take(/\b(left|right|both|two)[- ]foot(ed)?\b/i, m => { const v = { l: 'Left', r: 'Right' }[m[1][0].toLowerCase()] || 'Both'; set({ foot: v }, v === 'Both' ? 'Two-footed' : v + '-footed'); });
  take(/\b(high school|college|semi-?pro|adult|pro)[- ](?:level|ready|prospects?|potential)\b|\bfor (college|semi-?pro|pro)\b/i, m => { const v = level(m[1] || m[2]); set({ est: v }, `Estimated level: ${v}`); });
  take(/\b(high school|hs|college|university|semi-?pro(?:fessional)?|professionals?|pro|adult(?: amateur)?|amateur|youth|academy)\b/i, m => { const v = level(m[1]); set({ level: v }, `Plays: ${v}`); });
  take(/\b(girls?|women'?s?|woman|female)\b/i, () => set({ g: 'F' }, 'Female')) || take(/\b(boys?|men'?s?|male)\b/i, () => set({ g: 'M' }, 'Male'));
  const P = [[/\b(goal ?keepers?|keepers?|goalies?|gk)\b/i, ['GK'], 'Goalkeeper'], [/\b(cent(?:er|re)[- ]?backs?|cbs?)\b/i, ['CB'], 'Center-back'], [/\b(full[- ]?backs?|(?:left|right|wing)[- ]?backs?|fb|lb|rb)\b/i, ['FB'], 'Full-back'],
    [/\b(defensive mid(?:fielder)?s?|holding mid(?:fielder)?s?|dm|cdm)\b/i, ['DM'], 'Defensive mid'], [/\b(attacking mid(?:fielder)?s?|cam|number 10)\b|\bAM\b/, ['AM'], 'Attacking mid'], [/\b(central mid(?:fielder)?s?|cm)\b/i, ['CM'], 'Central mid'],
    [/\b(wingers?|lw|rw)\b/i, ['W'], 'Winger'], [/\b(strikers?|cf|cent(?:er|re)[- ]forwards?)\b/i, ['ST'], 'Striker'], [/\bST\b(?!\.| Pete)/, ['ST'], 'Striker'],
    [/\b(defenders?)\b/i, ['CB', 'FB'], 'Defender'], [/\b(midfielders?|mids?)\b/i, ['DM', 'CM', 'AM'], 'Midfielder'], [/\b(forwards?|attackers?)\b/i, ['W', 'ST'], 'Attacker']];
  const pos = new Set(), names = [];
  for (const [re, v, n] of P) take(re, () => { v.forEach(x => pos.add(x)); names.push(n); });
  if (pos.size) set({ pos: [...pos] }, names.join(' or '));
  const S = { passing: /\b(passing|passers?)\b/i, shooting: /\b(shooting|finishing|finishers?|shooters?|goal ?scorers?)\b/i, progression: /\b(progression|dribbling|dribblers?)\b/i, creation: /\b(chance creation|creators?|playmakers?|creative)\b/i, defending: /\b(defending|tacklers?|tackling)\b/i };
  for (const [k, re] of Object.entries(S)) if (take(re, () => set({ sort: k }, `Sorted by ${INDICATORS[k].name.toLowerCase()}`))) break;
  f.text = s.toLowerCase().split(/\s+/).filter(x => x && !/^(in|with|and|or|the|a|an|at|of|from|near|who|good|best|strong|top|great|players?|teams?|level|scouting|for|find|me|born|is|are|soccer|football)$/.test(x));
  if (f.text.length) chips.push(`Text: ${f.text.join(' ')}`);
  return { f, chips };
}
const level = t => { t = t.toLowerCase(); return /^h/.test(t) ? 'High school' : /^(c|u)/.test(t) ? 'College' : /^semi/.test(t) ? 'Semi-pro' : /^pro/.test(t) ? 'Pro' : /^(adult|amateur)/.test(t) ? 'Adult amateur' : 'Youth club'; };
const showHeight = h => h ? `${Math.floor(h / 12)}'${h % 12}"` : null;

// Returns matches; `unknown` lists the filters that could not be checked because the info is missing.
function filterPlayers(players, f, { ranks, teams, marks = {}, keepUnknown = true }) {
  const T = Object.fromEntries(teams.map(t => [t.id, t])), out = [];
  for (const p of players) {
    const t = T[p.team] || {}, m = marks[p.id] || {}, unknown = [], r = ranks[p.id];
    const test = (label, on, v, ok) => { if (!on) return true; if (v == null || v === '') { unknown.push(label); return keepUnknown; } return ok(v); };
    const dist = miles(f.origin, t);
    if (!(test('position', f.pos?.length, p.pos, v => f.pos.includes(v)) && test('gender', f.g, p.g, v => v === f.g) && test('birth year', f.byMin || f.byMax, p.by, v => v >= (f.byMin || 0) && v <= (f.byMax || 9999))
      && test('height', f.htMin || f.htMax, p.ht, v => v >= (f.htMin || 0) && v <= (f.htMax || 999)) && test('foot', f.foot, p.foot, v => v === f.foot || v === 'Both') && test('level', f.level, p.level, v => v === f.level)
      && test('estimated level', f.est, r.est, v => v === f.est) && (!f.league || league(p) === f.league) && test('distance', f.radius, dist, v => v <= f.radius) && (!f.status || (m.status || 'New') === f.status))) continue;
    const hay = [p.name, p.jersey && '#' + p.jersey, t.name, t.city, t.league, ...(m.notes || []).map(n => n.text)].join(' ').toLowerCase();
    if (f.text?.length && !f.text.every(x => hay.includes(x))) continue;
    out.push({ p, t, r, m, dist, unknown });
  }
  return out;
}
// Sorting never removes anyone. Players without enough data go last, not away.
function sortPlayers(rows, by = 'score') {
  const val = { score: x => x.r.score, potential: x => x.r.potential, distance: x => x.dist == null ? null : -x.dist, youngest: x => x.p.by, mine: x => { const v = Object.values(x.m.ratings || {}); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }, radar: x => ({ None: 3, Low: 2, Medium: 1, High: 0 }[x.r.confidence]) * 1000 + (x.r.potential ?? 0) }[by] || (x => x.r.ind[by]?.pct);
  return rows.map(x => [val(x) ?? -Infinity, x]).sort((a, b) => (b[0] === a[0] ? 0 : b[0] - a[0]) || a[1].unknown.length - b[1].unknown.length || a[1].p.name.localeCompare(b[1].p.name)).map(x => x[1]);
}

// ---- Privacy: what may be stored about a player ----
const isYoung = (by, lvl, now = new Date()) => by ? now.getFullYear() - by <= 13 : lvl === 'Youth club'; // may be under 13
const isMinor = (p, now = new Date()) => p.by ? now.getFullYear() - p.by <= 18 : p.level === 'Youth club' || p.level === 'High school';
const initials = n => n.startsWith('#') || /^([A-Z]\.)+$/.test(n) ? n : n.split(/\s+/).filter(Boolean).map(w => w[0].toUpperCase() + '.').join('');
function cleanPlayer(x, now = new Date()) {
  const Y = now.getFullYear(), txt = (v, n = 60) => String(v ?? '').trim().slice(0, n), pick = (v, a) => a.includes(v) ? v : undefined;
  const p = { id: txt(x.id) || 'my:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), team: txt(x.team), jersey: txt(x.jersey, 4).replace(/[^\d]/g, '') || undefined, pos: pick(x.pos, Object.keys(POSITIONS)), g: pick(x.g, ['M', 'F']), level: pick(x.level, LEVELS), foot: pick(x.foot, ['Left', 'Right', 'Both']), src: txt(x.src, 80) || 'Added by you', s: {} };
  if (x.by !== '' && x.by != null) { p.by = +x.by; if (!Number.isInteger(p.by) || p.by < 1950 || p.by > Y) throw new Error('Birth year is not valid'); if (Y - p.by < MIN_AGE) throw new Error(`Players must be at least ${MIN_AGE}`); }
  if (x.ht !== '' && x.ht != null) { p.ht = typeof x.ht === 'number' ? x.ht : toInches(x.ht); if (!(p.ht >= 36 && p.ht <= 90)) throw new Error("Height not understood. Use 5'11 or 180 cm"); }
  for (const k of Object.keys(STATS)) if (x.s?.[k] !== '' && x.s?.[k] != null) { const v = +x.s[k]; if (!(v >= 0 && v < 100000)) throw new Error(`${STATS[k]} must be a positive number`); p.s[k] = v; }
  if (p.s.passCmp > p.s.passAtt || p.s.dribCmp > p.s.dribAtt || p.s.sot > p.s.shots) throw new Error('A "completed" or "on target" number is bigger than its total');
  const name = txt(x.name) || (p.jersey ? '#' + p.jersey : ''); if (!name) throw new Error('Needs a name or jersey number');
  p.name = isYoung(p.by, p.level, now) ? initials(name) : name;
  return p;
}

// ---- Spreadsheet and coach-file import (CSV, tab, or the | format stat apps export) ----
const ALIAS = { name: 'name player playername fullname athlete athletename', first: 'firstname first', last: 'lastname last', jersey: 'jersey jerseynumber number no shirt', team: 'team school club teamname', pos: 'position pos', by: 'birthyear yearofbirth born dob dateofbirth birthdate', g: 'gender sex', level: 'level', foot: 'foot preferredfoot strongfoot', ht: 'height ht',
  games: 'games gamesplayed gp matches appearances', minutes: 'minutes minutesplayed min mins', goals: 'goals g', shots: 'shots sh', sot: 'shotsontarget shotsongoal sog sot', assists: 'assists a', keyPasses: 'keypasses kp chancescreated', passAtt: 'passes passattempts passesattempted', passCmp: 'passescompleted completedpasses', dribAtt: 'dribbles dribbleattempts dribblesattempted', dribCmp: 'dribblescompleted successfuldribbles', tackles: 'tackles tackleswon', interceptions: 'interceptions int', steals: 'steals', saves: 'saves', goalsAgainst: 'goalsagainst ga goalsallowed goalsconceded' };
const FIELD = Object.fromEntries(Object.entries(ALIAS).flatMap(([k, v]) => v.split(' ').map(a => [a, k])));
function parseTable(text) {
  text = text.replace(/^\uFEFF/, '');
  const delim = ['|', '\t', ';', ','].map(d => [d, text.split('\n').filter(l => l.split(d).length > 2).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [[]]; let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && !cell.trim() && delim !== '|') { quoted = true; cell = ''; }
    else if (c === delim) { rows.at(-1).push(cell.trim()); cell = ''; }
    else if (c === '\n') { rows.at(-1).push(cell.trim()); cell = ''; rows.push([]); }
    else if (c !== '\r') cell += c;
  }
  rows.at(-1).push(cell.trim());
  const h = rows.findIndex(r => r.filter(c => FIELD[norm(c)]).length >= 2); // coach files start with an ID line
  if (h < 0) throw new Error('No column titles recognised. The first row needs titles such as Name, Position, Goals');
  const cols = rows[h].map(c => FIELD[norm(c)]);
  return { ignored: rows[h].filter((c, i) => c && !cols[i]), rows: rows.slice(h + 1).filter(r => r.some(Boolean)).map(r => { const o = {}; cols.forEach((k, i) => { if (k && r[i] && o[k] == null) o[k] = r[i]; }); return o; }) };
}
const norm = c => c.toLowerCase().replace(/[^a-z]/g, '');
function toPos(t) { if (!t) return; const u = t.trim().toUpperCase().split(/[\/, ]/)[0]; if (POSITIONS[u]) return u; return parseQuery(t).f.pos?.[0] || { D: 'CB', DF: 'CB', M: 'CM', MF: 'CM', F: 'ST', FW: 'ST', G: 'GK' }[u]; }
function rowToPlayer(o, d, now) {
  const year = o.by && (o.by.match(/(19|20)\d\d/)?.[0] || (o.by.match(/^\d{1,2}[\/-]\d{1,2}[\/-](\d\d)$/) || [])[1]?.replace(/^/, '20'));
  if (o.by && !year) throw new Error('Birth year is not valid');
  const s = {}; for (const k of Object.keys(STATS)) if (o[k] != null) s[k] = o[k].replace(/,/g, '');
  const lv = o.level && LEVELS.find(l => norm(l) === norm(o.level)) || d.level;
  return cleanPlayer({ name: o.name || [o.first, o.last].filter(Boolean).join(' '), jersey: o.jersey, team: d.team, pos: toPos(o.pos), by: year ?? d.by, g: /^(m|b)/i.test(o.g || '') ? 'M' : /^(f|w|g)/i.test(o.g || '') ? 'F' : d.g, level: lv, foot: o.foot && { l: 'Left', r: 'Right', b: 'Both' }[o.foot[0].toLowerCase()], ht: o.ht, src: d.src, s }, now);
}
// Same team plus same shirt number (or name) is the same player. mode 'add' sums a game, 'replace' overwrites totals.
function mergePlayer(list, p, mode) {
  const old = list.find(x => x.team === p.team && x.g === p.g && (p.jersey && x.jersey ? x.jersey === p.jersey : x.name === p.name));
  if (!old) { if (mode === 'add' && !p.s.games) p.s.games = 1; list.push(p); return 'added'; }
  const s = { ...old.s };
  for (const [k, v] of Object.entries(p.s)) s[k] = mode === 'add' ? (s[k] || 0) + v : v;
  if (mode === 'add' && !p.s.games) s.games = (s.games || 0) + 1;
  for (const [k, v] of Object.entries(p)) if (v !== undefined && !['id', 's'].includes(k) && !(k === 'name' && v.startsWith('#'))) old[k] = v;
  old.s = s; return 'updated';
}

const localDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

if (typeof module !== 'undefined') module.exports = { rankPlayers, teamForm, allForms, miles, parseQuery, filterPlayers, sortPlayers, cleanPlayer, parseTable, rowToPlayer, mergePlayer, isMinor, isYoung, place, toInches, localDay, DEFAULT_WEIGHTS, INDICATORS, POSITIONS, LINE, CITIES };
