// Run: node test.js
const A = require('node:assert'), C = require('./core.js'), B = require('./data.js');
const now = new Date(2026, 11, 26), Q = q => C.parseQuery(q, now).f;
let q = Q('left-footed CB, 2009–2010, within 50 miles of Tampa');
A.deepEqual([q.foot, q.pos, q.byMin, q.byMax, q.radius, q.origin.name, q.text], ['Left', ['CB'], 2009, 2010, 50, 'Tampa', []]);
q = Q("girls high school strikers over 5'7 near St. Petersburg"); A.deepEqual([q.g, q.level, q.pos, q.htMin, q.origin.name, q.text], ['F', 'High school', ['ST'], 67, 'St. Petersburg', []]);
q = Q('college level wingers U17'); A.deepEqual([q.est, q.level, q.pos, q.byMin], ['College', undefined, ['W'], 2009]);
q = Q('best dribblers age 15-17 semi-pro'); A.deepEqual([q.sort, q.byMin, q.byMax, q.level], ['progression', 2008, 2011, 'Semi-pro']);
A.deepEqual(Q('Rowdies attacking midfielder').text, ['rowdies']); A.deepEqual(Q('St Petersburg').pos, undefined); A.deepEqual(Q('').text, []);

const { place, localDay, LINE, CITIES } = C;
// Fictional teams, used only by these checks. The app never shows them.
function makeDemo(now = new Date()) {
  let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, N = (a, b) => a + R() * (b - a);
  const day = n => { const d = new Date(now); d.setDate(d.getDate() + n); return localDay(d); };
  const T = [['High North', 'High school', 'M', 'tampa'], ['High South', 'High school', 'M', 'brandon'], ['High East', 'High school', 'F', 'lakeland'], ['High West', 'High school', 'F', 'clearwater'], ['Youth Reds', 'Youth club', 'M', 'wesley chapel'], ['Youth Blues', 'Youth club', 'F', 'st. petersburg'], ['College Hawks', 'College', 'M', 'tampa'], ['Harbor Semi-Pro', 'Semi-pro', 'M', 'bradenton'], ['Sunday Adult FC', 'Adult amateur', 'M', 'largo']];
  const teams = T.map(([n, type, g, c], i) => ({ id: 'demo:t' + i, name: 'Demo ' + n, type, g, league: 'Made-up team', city: place(c).name, lat: CITIES[c][0], lon: CITIES[c][1], demo: true, src: 'Made up' }));
  const players = [], Y = now.getFullYear(), ages = { 'High school': [15, 18], 'Youth club': [11, 13], College: [18, 22], 'Semi-pro': [19, 28], 'Adult amateur': [20, 35] };
  teams.forEach(t => ['GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'FB', 'FB', 'FB', 'DM', 'DM', 'CM', 'CM', 'CM', 'AM', 'AM', 'W', 'W', 'W', 'ST', 'ST', 'ST'].forEach((pos, j) => {
    const games = Math.round(N(3, 16)), minutes = Math.round(games * N(30, 78)), k = minutes / 90, L = LINE[pos], att = { GK: 0, DEF: .25, MID: .6, ATT: 1 }[L], q = () => k * N(.4, 1.7), c = (a, b) => Math.round(a * q() * b), s = { games, minutes };
    if (L === 'GK') { s.saves = c(4, 1); s.goalsAgainst = c(1.4, 1); }
    else { s.shots = c(2.6, att); s.sot = Math.round(s.shots * N(.2, .6)); s.goals = Math.round(s.sot * N(.1, .6)); s.assists = c(.3, att); s.keyPasses = c(1.6, att); s.dribAtt = c(4, att + .2); s.dribCmp = Math.round(s.dribAtt * N(.3, .8)); s.tackles = c(2.5, 1.2 - att * .7); s.interceptions = c(2, 1.2 - att * .7); }
    s.passAtt = c(34, 1); s.passCmp = Math.round(s.passAtt * N(.55, .9));
    const [a, b] = ages[t.type];
    players.push({ id: `demo:p${t.id.slice(6)}-${j}`, name: `Demo Player ${players.length + 1}`, team: t.id, jersey: String(j + 1), pos, g: t.g, level: t.type, by: Y - Math.round(N(a, b)), ht: R() < .8 ? Math.round(N(t.type === 'Youth club' ? 54 : 64, t.type === 'Youth club' ? 64 : 76)) : undefined, foot: R() < .8 ? (R() < .25 ? 'Left' : R() < .1 ? 'Both' : 'Right') : undefined, s, demo: true, src: 'Made up' });
  }));
  const games = [];
  [[0, 1], [2, 3], [6, 7], [7, 8]].forEach(([a, b], n) => { for (let i = 1; i <= 6; i++) games.push({ d: day(-7 * i - n), h: teams[i % 2 ? a : b].id, a: teams[i % 2 ? b : a].id, hs: Math.floor(N(n === 0 && i % 2 ? 2 : 0, 4)), as: Math.floor(N(0, 3)), demo: true }); games.push({ d: day(3 + n * 2), t: '19:00', h: teams[a].id, a: teams[b].id, demo: true }); });
  return { teams, players, games };
}
const demo = makeDemo(now), all = [...B.players, ...demo.players], teams = [...B.teams, ...demo.teams];
A.equal(new Set(all.map(p => p.id)).size, all.length); A.equal(new Set(teams.map(t => t.id)).size, teams.length);
A.ok(all.every(p => teams.some(t => t.id === p.team))); A.ok(!JSON.stringify(B).includes('nationality'));
const ranks = C.rankPlayers(all);
A.ok(Object.values(ranks).every(r => r.score == null || (r.score >= 0 && r.score <= 100)));
const f = { origin: C.place('tampa') }, rows = C.filterPlayers(all, f, { ranks, teams });
A.equal(C.sortPlayers(rows).length, all.length, 'sorting never hides anyone');
const sorted = C.sortPlayers(rows).map(x => x.r.score); A.ok(sorted.indexOf(null) === -1 || sorted.slice(sorted.indexOf(null)).every(x => x == null), 'no-data players go last');
A.ok(C.filterPlayers(B.players, { ...f, radius: 50 }, { ranks, teams }).every(x => /Tampa Bay|Sarasota/.test(x.t.name)));

// Missing information is flagged, not dropped; and dropped only on request.
const noFoot = [{ id: 'x', name: 'X', pos: 'CB', g: 'M', level: 'Pro', s: {} }], rk = C.rankPlayers(noFoot);
A.deepEqual(C.filterPlayers(noFoot, { foot: 'Left' }, { ranks: rk, teams: [] })[0].unknown, ['foot']);
A.equal(C.filterPlayers(noFoot, { foot: 'Left' }, { ranks: rk, teams: [], keepUnknown: false }).length, 0);

// Fairness: height, foot, name and team results do not move a score. Small samples score closer to 50.
const base = demo.players.find(p => p.pos === 'ST' && p.s.minutes > 400), twin = { ...base, id: 'twin', name: 'Zz', ht: 90, foot: 'Left', team: 'demo:t3' };
const r2 = C.rankPlayers([...all, twin]); A.equal(r2.twin.score, r2[base.id].score);
const star = s => { const p = { ...base, id: 's', s }; return C.rankPlayers([...all, p]).s; };
A.ok(star({ minutes: 90, goals: 3, sot: 4, shots: 5 }).score < star({ minutes: 1350, goals: 45, sot: 60, shots: 75 }).score);
A.ok(star({ minutes: 1350, goals: 45, sot: 60, shots: 75 }).standouts.includes('shooting'));
A.equal(C.rankPlayers([base])[base.id].score, null, 'no comparison group, no score');

// Privacy
A.throws(() => C.cleanPlayer({ name: 'Kid', by: 2019 }, now), /at least 9/);
A.equal(C.cleanPlayer({ name: 'Sam Jones', by: 2015, level: 'Youth club' }, now).name, 'S.J.');
A.equal(C.cleanPlayer({ name: 'Sam Jones', by: 2009 }, now).name, 'Sam Jones');
A.equal(C.cleanPlayer({ name: 'Sam Jones', level: 'Youth club' }, now).name, 'S.J.');
const cp = C.cleanPlayer({ name: 'A', email: 'a@b.c', nationality: 'X', s: { goals: '3', phone: 5 } }, now); A.ok(!('email' in cp) && !('nationality' in cp) && !('phone' in cp.s));
A.throws(() => C.cleanPlayer({ name: 'A', s: { goals: -1 } }, now)); A.throws(() => C.cleanPlayer({ name: 'A', ht: 'tall' }, now));

// Import: spreadsheet, and the pipe format coaches' stat apps export
let t = C.parseTable('Name,Position,DOB,Height,Goals,Email\n"Lee, Ana",Striker,05/14/2009,5\'6,"12",a@b.c\n');
A.deepEqual(t.ignored, ['Email']); let p = C.rowToPlayer(t.rows[0], { team: 't', g: 'F', level: 'High school' }, now);
A.deepEqual([p.name, p.pos, p.by, p.ht, p.s.goals], ['Lee, Ana', 'ST', 2009, 66, 12]);
t = C.parseTable('abc-123-id\r\nJersey|MinutesPlayed|Goals|Assists|Steals\r\n10|80|2|1|3\r\n7|60|0|0|1\r\n');
const list = [], imp = m => t.rows.map(o => C.mergePlayer(list, C.rowToPlayer(o, { team: 't', g: 'M', level: 'High school' }, now), m));
A.deepEqual(imp('add'), ['added', 'added']); A.deepEqual(imp('add'), ['updated', 'updated']);
A.deepEqual([list.length, list[0].name, list[0].s.goals, list[0].s.games, list[0].s.minutes], [2, '#10', 4, 2, 160]);
imp('replace'); A.equal(list[0].s.goals, 2); A.throws(() => C.parseTable('hello\nworld'));

// Team form
const g = [{ d: '2026-01-01', h: 'a', a: 'b', hs: 0, as: 1 }, { d: '2026-01-08', h: 'b', a: 'a', hs: 0, as: 2 }, { d: '2026-01-15', h: 'a', a: 'b', hs: 3, as: 1 }, { d: '2027-01-15', h: 'a', a: 'b' }];
const tf = C.teamForm('a', g); A.deepEqual([tf.w, tf.d, tf.l, tf.streak, tf.gf, tf.ga, tf.form], [2, 0, 1, 2, 5, 2, 'WWL']);
A.ok(C.miles(C.place('tampa'), C.place('lakeland')) > 25 && C.miles(C.place('tampa'), C.place('lakeland')) < 40);

// Pro players are compared inside their own league only, and nothing made up ships with the app.
const some = l => ranks[B.players.find(p => p.id.startsWith(l + ':') && p.pos === 'CB' && p.s.minutes > 900).id].pool;
A.match(some('mls'), /in MLS$/); A.match(some('mlsnp'), /in MLS Next Pro$/);
A.ok(!/demo|made.up/i.test(JSON.stringify(B))); A.ok(B.teams.filter(t => t.type === 'Pro').every(t => t.lat && t.lon), 'every pro team has a location');
A.ok(C.filterPlayers(B.players, { league: 'nwsl' }, { ranks, teams }).every(x => x.p.g === 'F'));
console.log('All checks passed');
