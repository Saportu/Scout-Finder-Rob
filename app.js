// Page code. Everything you add stays in this browser's storage; nothing is sent anywhere.
const KEY = 'scout-finder-v1', $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const link = (u, t) => /^https?:\/\//.test(u || '') ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t)}</a>` : '';
const blank = () => ({ v: 1, players: [], teams: [], games: [], marks: {}, weights: structuredClone(DEFAULT_WEIGHTS), imports: [] });
const STATUSES = ['New', 'Watch', 'Contacted', 'Pass'];
const SORTS = { score: 'Performance', potential: 'Potential', radar: 'Under the radar', mine: 'My ratings', distance: 'Closest', youngest: 'Youngest', passing: 'Passing', shooting: 'Shooting', progression: 'Progression', creation: 'Chance creation', defending: 'Defending' };
let S = blank(), broken = false;
try { const x = localStorage.getItem(KEY); if (x) S = { ...S, ...JSON.parse(x) }; } catch { broken = true; }
const START = { radius: 60, city: 'tampa', keep: true, sort: 'score' };
let tab = 'players', shown = 50, form = { ...START }, V = {}, live = '';

function save() {
  if (broken) return toast('Saved data could not be read, so nothing is being overwritten. Restore a backup in My data.');
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast('Not saved: this browser is out of storage or in private mode. Download a backup now.'); }
}
let tt; const toast = t => { $('#toast').textContent = t; clearTimeout(tt); tt = setTimeout(() => $('#toast').textContent = '', 5000); };
function build() {
  V.teams = [...S.teams, ...BUNDLE.teams]; V.players = [...S.players, ...BUNDLE.players]; V.games = [...S.games, ...BUNDLE.games];
  V.T = Object.fromEntries(V.teams.map(t => [t.id, t])); V.ranks = rankPlayers(V.players, S.weights, S.marks); V.forms = allForms(V.teams, V.games);
}
const update = () => { save(); build(); render(); };
const opts = (list, sel, any) => (any ? `<option value="">${any}</option>` : '') + list.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(sel ?? '') ? ' selected' : ''}>${esc(t)}</option>`; }).join('');

function drawFilters() {
  const s = (k, label, list, any = 'Any') => `<label>${label}<select name="${k}">${opts(list, form[k], any)}</select></label>`, n = (k, label, ph) => `<label>${label}<input name="${k}" value="${esc(form[k])}" placeholder="${ph}"></label>`;
  $('#filters').innerHTML = s('league', 'Pro league', Object.entries(PRO)) + s('g', 'Gender', [['M', 'Male'], ['F', 'Female']]) + s('pos', 'Position', Object.entries(POSITIONS)) + s('level', 'Plays now at', LEVELS)
    + s('est', 'Scouting for (estimated level)', LEVELS.slice(2)) + `<div class="two">${n('ageMin', 'Age from', String(MIN_AGE))}${n('ageMax', 'Age to', 'Any')}</div><div class="two">${n('htMin', 'Height from', "5'8")}${n('htMax', 'Height to', "6'4")}</div>`
    + s('foot', 'Foot', ['Left', 'Right', 'Both']) + `<div class="two">${s('radius', 'Within', [[10, '10 miles'], [25, '25 miles'], [60, '60 miles'], [150, '150 miles'], [250, 'Florida-wide']], 'Anywhere')}<label>Of<select name="city">${opts(Object.keys(CITIES).map(c => [c, place(c).name]), form.city)}</select></label></div>`
    + s('status', 'My status', STATUSES) + `<label class="ck"><input type="checkbox" name="keep"${form.keep ? ' checked' : ''}> Keep players with missing info</label><button type="button" data-act="reset">Clear filters</button>`;
}
function filters() {
  const { f, chips } = parseQuery($('#q').value), Y = new Date().getFullYear(), num = v => v === '' || v == null || isNaN(v) ? undefined : +v;
  const o = { origin: place(form.city), radius: num(form.radius) };
  for (const k of ['league', 'g', 'level', 'est', 'foot', 'status']) if (form[k]) o[k] = form[k];
  if (form.pos) o.pos = [form.pos];
  if (num(form.ageMin)) o.byMax = Y - form.ageMin; if (num(form.ageMax)) o.byMin = Y - form.ageMax - 1;
  if (toInches(form.htMin)) o.htMin = toInches(form.htMin); if (toInches(form.htMax)) o.htMax = toInches(form.htMax);
  $('#chips').innerHTML = chips.map(c => `<span>${esc(c)}</span>`).join('');
  return { ...o, ...f }; // what you type wins over the filter panel
}

function render() {
  document.querySelectorAll('nav button').forEach(b => b.dataset.tab === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('.layout').classList.toggle('wide', tab === 'data');
  $('#notice').innerHTML = broken ? '<div class="n">Your saved data could not be read. Restore a backup in My data, or delete everything there to start again.</div>' : '';
  $('#title').textContent = { players: 'Who should you watch next?', places: 'Where should you scout?', games: 'Which game is worth the trip?', data: 'My data' }[tab];
  const f = filters(); ({ players: drawPlayers, places: drawPlaces, games: drawGames, data: drawData })[tab](f);
}
const age = p => p.by ? `about ${new Date().getFullYear() - p.by}` : null;
const meta = (p, t) => [POSITIONS[p.pos], age(p), showHeight(p.ht), p.foot && (p.foot === 'Both' ? 'two-footed' : p.foot.toLowerCase() + ' foot')].filter(Boolean).join(', ');
// Small pitch, attacking left to right, with a dot where the player lines up.
const SPOT = { GK: [7, 31], CB: [21, 31], FB: [27, 11], DM: [36, 31], CM: [48, 31], AM: [62, 31], W: [74, 11], ST: [83, 31] };
const pitch = p => `<svg class="pitch" viewBox="0 0 96 62" role="img" aria-label="${POSITIONS[p.pos] || 'Position unknown'}"><path d="M48 1v60M1 1h94v60H1zM1 17h14v28H1M95 17H81v28h14"/><circle cx="48" cy="31" r="9"/>${SPOT[p.pos] ? `<circle class="dot" cx="${SPOT[p.pos][0]}" cy="${SPOT[p.pos][1]}" r="7"/>` : ''}</svg>`;
const bar = v => `<span class="track">${v == null ? '' : `<i class="${v >= 70 ? 'hi' : ''}" style="width:${v}%"></i>`}</span>`;
const dist = d => d == null ? '' : `${Math.round(d)} mi`;

function drawPlayers(f) {
  const sort = f.sort || form.sort, rows = sortPlayers(filterPlayers(V.players, f, { ranks: V.ranks, teams: V.teams, marks: S.marks, keepUnknown: form.keep }), sort);
  const near = place(form.city).name, scopes = [[60, 'Near ' + near], [250, 'Florida'], ['', 'All US']];
  $('#main').innerHTML = `<div class="seg scope">${scopes.map(([v, t]) => `<button data-act="scope" data-v="${v}" aria-pressed="${String(form.radius) === String(v)}">${t}</button>`).join('')}</div>
    <div class="top"><div><h2>${rows.length.toLocaleString()} player${rows.length === 1 ? '' : 's'}</h2><div class="mute small" id="live">${esc(live)}</div></div>
    <div class="acts"><label>Sort by <select id="sort">${opts(Object.entries(SORTS), sort)}</select></label><button class="main" data-act="addPlayer">Add player</button></div></div>`
    + (rows.length ? `<ul class="list">${rows.slice(0, shown).map(({ p, t, r, m, dist: d, unknown }) => `<li>${pitch(p)}
      <div class="who"><button data-act="open" data-id="${esc(p.id)}">${esc(p.name)}</button>${m.status && m.status !== 'New' ? ` <span class="st">${esc(m.status)}</span>` : ''}
        <div class="small mute">${esc(meta(p))}</div><div class="small mute">${esc([t.name, dist(d)].filter(Boolean).join(', '))}</div>${r.standouts.length ? `<div class="tag">Stands out: ${r.standouts.map(k => INDICATORS[k].name.toLowerCase()).join(', ')}</div>` : ''}${unknown.length ? `<div class="unk">Unknown ${esc(unknown.join(', '))}</div>` : ''}</div>
      <div class="bars">${(p.pos === 'GK' ? ['goalkeeping', 'passing'] : ['passing', 'shooting', 'progression', 'creation', 'defending']).map(k => `<div><span>${INDICATORS[k].short}</span><b>${r.ind[k]?.pct ?? 'n/a'}</b>${bar(r.ind[k]?.pct)}</div>`).join('')}</div>
      <div class="nums"><div><b>${r.score ?? 'n/a'}</b>Performance</div><div class="pot"><b>${r.potential ?? 'n/a'}</b>Potential</div></div></li>`).join('')}</ul>`
      + (rows.length > shown ? `<p><button data-act="more">Show more (${(rows.length - shown).toLocaleString()} left)</button></p>` : '')
      : `<div class="empty"><h2>No players match</h2><p>${f.level && f.level !== 'Pro' ? `No source allows free, automatic use of ${f.level.toLowerCase()} player stats, so these come from you. Import a coach file or add players you watch.` : 'Widen the distance, clear a filter, or add players from games you attend.'}</p><div class="acts"><button data-act="reset">Clear filters</button><button data-act="import">Import file</button></div></div>`);
}

const maps = t => t.lat != null ? link(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([/approximate|several|see league/i.test(t.venue || '') ? '' : t.venue, t.name, t.city].filter(Boolean).join(', '))}`, 'Map') : '';
const mp = t => t.type === 'High school' ? link('https://www.maxpreps.com/search/?q=' + encodeURIComponent(t.name.replace(/ School.*/, '')), 'Look up on MaxPreps') : '';
const recordText = r => r.gp ? `${r.w} won, ${r.d} drawn, ${r.l} lost` : 'No results added yet';
function signals(r) {
  return [r.streak >= 3 && `${r.streak} wins in a row`, r.unbeaten >= 5 && r.unbeaten > r.streak && `Unbeaten in ${r.unbeaten}`, r.gp >= 5 && r.ppg >= 2 && 'Strong record', r.gp >= 5 && r.ga / r.gp < .8 && 'Hard to score against', r.gp >= 5 && r.gf / r.gp >= 2.2 && 'High scoring'].filter(Boolean);
}
const leads = id => V.players.filter(p => p.team === id && S.marks[p.id]?.status !== 'Pass' && (S.marks[p.id]?.status === 'Watch' || V.ranks[p.id].score >= 65 || V.ranks[p.id].standouts.length));
function drawPlaces(f) {
  const rows = V.teams.map(t => ({ t, r: V.forms[t.id], d: miles(f.origin, t) })).filter(({ t, d }) => (!f.level || t.type === f.level) && (!f.g || !t.g || t.g === f.g) && (!f.radius || (d == null ? form.keep : d <= f.radius)) && (f.text || []).every(x => [t.name, t.city, t.league, t.type].join(' ').toLowerCase().includes(x)));
  rows.forEach(x => x.n = leads(x.t.id).length);
  const by = form.psort || 'form'; rows.sort((a, b) => (by === 'form' ? b.r.rank - a.r.rank : by === 'leads' ? b.n - a.n : 0) || (a.d ?? 1e9) - (b.d ?? 1e9) || a.t.name.localeCompare(b.t.name));
  $('#main').innerHTML = `<div class="top"><div><h2>${rows.length} place${rows.length === 1 ? '' : 's'} to scout</h2><div class="mute small">Schools, clubs, leagues and teams. Location, gender and level filters apply here.</div></div><div class="acts"><label>Sort by <select id="psort">${opts([['form', 'Best record'], ['leads', 'Most leads'], ['near', 'Closest']], by)}</select></label><button class="main" data-act="addTeam">Add team</button></div></div>
    <div class="cards">${rows.slice(0, shown).map(({ t, r, d, n }) => `<div class="card"><div><strong>${esc(t.name)}</strong><div class="small mute">${esc([t.type, { M: 'male', F: 'female' }[t.g], t.league, t.city, t.venue].filter(Boolean).join(' · '))}</div>${signals(r).length ? `<div class="tag">${signals(r).join(', ')}</div>` : ''}</div>
      <div class="r">${dist(d)}<div class="small mute">${recordText(r)}</div>${r.sos != null ? `<div class="small mute">Goals ${r.gf} for, ${r.ga} against. Opponents ${r.sos >= 1.5 ? 'strong' : r.sos >= 1.1 ? 'average' : 'weak'}</div>` : ''}</div>
      <div class="links"><button class="link" data-act="team" data-id="${esc(t.id)}">${n ? `${n} lead${n > 1 ? 's' : ''}, see players` : 'See players'}</button>${mp(t)}${link(t.url, 'Website')}${maps(t)}<button class="link" data-act="addGame" data-id="${esc(t.id)}">Add game or result</button>${t.id.startsWith('my:') ? `<button class="link" data-act="delTeam" data-id="${esc(t.id)}">Delete</button>` : ''}</div></div>`).join('') || '<div class="empty"><h2>No places match</h2><p>Widen the distance or clear a filter.</p></div>'}</div>${rows.length > shown ? `<p><button data-act="more">Show more (${rows.length - shown} left)</button></p>` : ''}`;
}

function drawGames(f) {
  const today = localDay(new Date()), rows = [];
  for (const g of V.games) if (g.hs == null && g.d >= today) {
    const h = V.T[g.h], a = V.T[g.a]; if (!h || !a) continue;
    rows.push({ g, d: miles(f.origin, h), place: h, title: `${h.name} v ${a.name}`, sub: [g.t, h.type, h.venue, h.city], L: [...leads(h.id), ...leads(a.id)], ok: (!f.level || h.type === f.level) && (!f.g || !h.g || h.g === f.g) });
  }
  for (const e of BUNDLE.events) if ((e.end || e.d) >= today) rows.push({ g: e, d: miles(f.origin, e), place: { ...e, city: '' }, title: e.name, sub: [e.venue], L: [], ok: true, ev: true });
  const list = rows.filter(x => x.ok && (!f.radius || x.d == null || x.d <= f.radius) && (f.text || []).every(w => (x.title + x.sub.join(' ')).toLowerCase().includes(w))), by = form.gsort || 'date';
  list.sort((a, b) => (by === 'leads' ? b.L.length - a.L.length : 0) || (a.g.d < b.g.d ? -1 : a.g.d > b.g.d ? 1 : 0));
  const day = s => new Date(s + 'T12:00').toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  $('#main').innerHTML = `<div class="top"><div><h2>Games to attend</h2><div class="mute small">Leads are players who stand out in the numbers or are on your Watch list.</div></div><div class="acts"><label>Sort by <select id="gsort">${opts([['date', 'Date'], ['leads', 'Most leads']], by)}</select></label><button class="main" data-act="addGame">Add game</button></div></div>
    <p class="small">Find real fixtures: ${link('https://www.maxpreps.com/fl/soccer/', 'Boys high school')}, ${link('https://www.maxpreps.com/fl/soccer/girls/', 'Girls high school')}, ${link('https://fhsaa.com/sports/sc', 'Florida school season (FHSAA)')}, ${link('https://www.uslleaguetwo.com/', 'USL League Two')}, ${link('https://www.rowdiessoccer.com', 'Rowdies')}, ${link('https://www.tampabaysunfc.com', 'Sun FC')}</p>
    <div class="cards">${list.map(x => `<div class="card"><div><strong>${esc(x.title)}</strong><div class="small mute">${esc(x.sub.filter(Boolean).join(' · '))}</div>${x.L.length ? `<div class="tag">${x.L.length} lead${x.L.length > 1 ? 's' : ''}: ${esc(x.L.slice(0, 4).map(p => p.name).join(', '))}${x.L.length > 4 ? '…' : ''}</div>` : ''}</div><div class="r"><strong>${day(x.g.d)}${x.g.end ? ' to ' + day(x.g.end) : ''}</strong><div class="small mute">${dist(x.d)}</div></div>
      <div class="links">${x.ev ? link(x.g.url, 'Details') : ''}${maps(x.place)}${x.g.id ? `<button class="link" data-act="score" data-id="${esc(x.g.id)}">Enter score</button><button class="link" data-act="delGame" data-id="${esc(x.g.id)}">Delete</button>` : ''}</div></div>`).join('') || '<div class="empty"><h2>No upcoming games</h2><p>Add games you find on the league sites above.</p></div>'}</div>`;
}

function drawData() {
  const w = S.weights;
  $('#main').innerHTML = `<p>Players you add are stored only in this browser. To move between laptop and phone, download a backup on one and restore it on the other.</p>
  <h3>Bring in a spreadsheet or coach file</h3><p>Accepts CSV files, and the text files that coaches' stat apps export for MaxPreps. Ask the coach for the file. Email, phone, address and nationality columns are never read in.</p>
  <div class="acts"><button class="main" data-act="import">Import file</button><button data-act="template">Download blank spreadsheet</button></div>
  <h3>Backup</h3><div class="acts"><button data-act="backup">Download backup</button><button data-act="restore">Restore backup</button></div>
  <h3>What matters by position</h3><p>These are draft weights. Change any number, higher means it counts more. Zero means ignore.</p>
  <table class="weights"><thead><tr><th scope="col">Position</th>${Object.values(INDICATORS).map(i => `<th scope="col">${i.name}</th>`).join('')}</tr></thead><tbody>${Object.entries(POSITIONS).map(([p, n]) => `<tr><td>${n}</td>${Object.entries(INDICATORS).map(([k, i]) => `<td data-l="${i.short}">${(p === 'GK') === (k === 'goalkeeping') || k === 'passing' ? `<input type="number" min="0" max="100" inputmode="numeric" data-w="${p}.${k}" value="${w[p][k]}" aria-label="${n}, ${i.name}">` : '<span class="mute">–</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <p><button data-act="weightsReset">Use the draft weights again</button></p>
  <h3>How ranking works</h3><ul><li><strong>Performance</strong> combines the five indicators using your weights for the position.</li><li><strong>Potential</strong> averages a player's two best indicators that matter for the position, using your weights. It means outstanding numbers, not a prediction.</li><li><strong>Confidence</strong> depends on minutes played and how many indicators have data. Few minutes pull a score toward 50.</li><li>Names, height, foot, team results and location never change a score. Race and nationality are not stored.</li><li>A score needs at least ${MIN_POOL} comparable players. Until then it shows n/a and the player stays listed.</li><li>Pro players are compared only inside their own league.</li><li>Opponent strength is shown on Places, not mixed into player scores.</li><li><strong>Estimated level</strong> moves up one step when performance is 70 or more with medium or high confidence. You can overrule it. Youth club players are never estimated.</li></ul>
  <h3>Rules to follow</h3><ul><li><strong>MaxPreps:</strong> its ${link('https://www.maxpreps.com/terms-of-use/', 'terms')} allow personal, non-commercial viewing and forbid copying data by hand or by software. This app links to it and never copies it. Record what you see at games, or use a file the coach gives you.</li><li><strong>Contact with minors:</strong> include a parent, guardian or another responsible adult in every message. That is the ${link('https://uscenterforsafesport.org/how-to-safely-communicate-with-minor-athletes/', 'SafeSport')} standard in US soccer.</li><li><strong>College recruiting:</strong> Division I coaches generally cannot start recruiting conversations until June 15 after a player's sophomore year. Check ${link('https://www.ncaa.org/eligibility-center/recruiting/', 'NCAA rules')} if you scout for a college.</li><li><strong>Under 13:</strong> the app keeps initials and birth year only. Don't put this app's data on a public page.</li><li>If a player or parent asks you to delete their information, open the player and choose Delete.</li></ul><p class="small mute">General information, not legal advice.</p>
  <h3>Sources</h3><p class="small">Pro stats and results: ${link('https://www.americansocceranalysis.com', 'American Soccer Analysis')}, ${link('https://creativecommons.org/licenses/by-sa/4.0/', 'CC BY-SA 4.0')}, reduced and combined for this app and refreshed each time you open it. ${esc(live)}. School locations: National Center for Education Statistics. Clubs and leagues: their public websites. A listed school may not have a soccer team.</p>
  <h3>Delete</h3><div class="acts"><button class="danger" data-act="wipe">Delete everything I added</button></div>`;
}

function openDialog(title, body, sub = '') { $('#dlg').innerHTML = `<div class="dh"><div><h2 id="dlgTitle">${esc(title)}</h2><div class="small mute">${esc(sub)}</div></div><button data-act="close">Close</button></div><div class="db">${body}</div>`; if (!$('#dlg').open) $('#dlg').showModal(); $('#dlg').scrollTop = 0; }
function openPlayer(id) {
  const p = V.players.find(x => x.id === id); if (!p) return;
  const r = V.ranks[id], t = V.T[p.team] || {}, m = S.marks[id] || {}, own = p.id.startsWith('my:'), f = V.forms[p.team], w = S.weights[p.pos] || {};
  const why = [r.score == null ? (!r.min ? 'No playing time recorded, so there is no score yet.' : !p.pos || !p.g ? 'Add position and gender to compare this player.' : !r.pool ? `Not enough similar players to compare fairly yet (needs ${Math.max(1, r.need)} more).` : 'No stats recorded for this position yet.') : `Compared with ${r.pool}.`,
    r.min && `${Math.round(r.min)} minutes${p.s.minutes ? '' : ' (estimated from games)'}${r.min < 450 ? '. Small sample, so the score is held close to average' : ''}.`, r.missing.length && r.score != null && `No data on ${r.missing.map(k => INDICATORS[k].name.toLowerCase()).join(', ')}. Needs live viewing.`, r.est && `Estimated level: ${r.est} (${r.estBy === 'you' ? 'your choice' : 'from stats'}).`, f?.gp && `Team record: ${recordText(f)}. This does not affect the score.`].filter(Boolean);
  openDialog(p.name, `${isMinor(p) ? '<div class="rule"><strong>May be under 18.</strong> Contact only with a parent, guardian or another responsible adult included.</div>' : ''}
    ${pitch(p)}<h3>Your status</h3><div class="seg">${STATUSES.map(s => `<button data-act="status" data-id="${esc(id)}" data-v="${s}" aria-pressed="${(m.status || 'New') === s}">${s}</button>`).join('')}</div>
    <h3>Performance ${r.score ?? 'n/a'}, potential ${r.potential ?? 'n/a'}, confidence ${r.confidence.toLowerCase()}</h3><ul>${why.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    ${Object.entries(INDICATORS).filter(([k]) => r.ind[k]).map(([k, i]) => `<div class="ind"><span>${i.name}</span>${bar(r.ind[k].pct)}<b>${r.ind[k].pct}</b></div><div class="small mute">${r.ind[k].parts.map(x => `${x.label}: ${Math.abs(x.v).toFixed(/%/.test(x.label) ? 0 : 2).replace(/^/, x.v < 0 && !/lower/.test(x.label) ? '−' : '')}`).join(' · ')}${w[k] ? '' : ' · not counted for this position'}</div>`).join('')}
    <h3>Stats</h3><p>${Object.entries(STATS).filter(([k]) => p.s[k] != null).map(([k, n]) => `${n} ${esc(p.s[k])}`).join(', ') || 'None yet.'}</p><p class="small mute">Source: ${esc(own ? p.src : 'American Soccer Analysis')}</p>
    <h3>Your ratings</h3>${Object.entries(INDICATORS).filter(([k]) => p.pos === 'GK' ? /goalk|passing/.test(k) : k !== 'goalkeeping').map(([k, i]) => `<label class="rate">${i.name}<select data-rate="${k}" data-id="${esc(id)}">${opts([[1, '1 weak'], [2, '2'], [3, '3 average'], [4, '4'], [5, '5 excellent']], m.ratings?.[k], 'Not seen')}</select></label>`).join('')}
    <label class="rate">Level you think fits<select data-est="${esc(id)}">${opts(LEVELS.slice(1), m.est, 'Use estimate')}</select></label>
    <h3>Notes</h3>${(m.notes || []).map((n, i) => `<p>${esc(n.text)} <span class="small mute">${esc(n.d)}</span> <button class="link small" data-act="delNote" data-id="${esc(id)}" data-v="${i}">Delete note</button></p>`).join('')}
    <label class="sr" for="note">New note</label><textarea id="note" rows="3" maxlength="2000" placeholder="What you saw on the field. Leave out contact details, health and family matters."></textarea><div class="acts" style="margin-top:8px"><button class="main" data-act="note" data-id="${esc(id)}">Save note</button>${own ? `<button data-act="editPlayer" data-id="${esc(id)}">Edit player</button><button class="danger" data-act="delPlayer" data-id="${esc(id)}">Delete player</button>` : ''}</div>`,
    [meta(p), t.name, t.type === 'Pro' ? t.league : p.level].filter(Boolean).join(' · '));
}
const teamOpts = sel => { const g = {}; V.teams.forEach(t => (g[t.type] ||= []).push(t)); return '<option value="">Choose a team</option>' + LEVELS.filter(l => g[l]).map(l => `<optgroup label="${l}">${opts(g[l].sort((a, b) => a.name.localeCompare(b.name)).map(t => [t.id, `${t.name}${t.city ? ', ' + t.city : ''}`]), sel)}</optgroup>`).join(''); };
const fld = (n, label, attr = '') => `<label>${label}<input name="${n}" ${attr}></label>`, sel = (n, label, o, any = 'Unknown', v) => `<label>${label}<select name="${n}">${opts(o, v, any)}</select></label>`;
const GENDER = [['M', 'Male'], ['F', 'Female']];
function playerForm(p) {
  const e = p || { s: {} };
  openDialog(p ? 'Edit player' : 'Add player', `<form data-form="player" data-id="${esc(e.id)}"><div class="f">${fld('name', 'Name', `value="${esc(e.name)}" maxlength="60"`)}${fld('jersey', 'Jersey number', `value="${esc(e.jersey)}" inputmode="numeric"`)}<label class="all">Team<select name="team">${teamOpts(e.team)}</select></label>${sel('level', 'Plays now at', LEVELS, 'Same as team', e.level)}${sel('g', 'Gender', GENDER, 'Unknown', e.g)}${sel('pos', 'Position', Object.entries(POSITIONS), 'Unknown', e.pos)}${fld('by', `Birth year (must be ${MIN_AGE} or older)`, `value="${esc(e.by)}" inputmode="numeric"`)}${fld('ht', 'Height', `value="${esc(showHeight(e.ht))}" placeholder="5'11 or 180 cm"`)}${sel('foot', 'Foot', ['Left', 'Right', 'Both'], 'Unknown', e.foot)}${fld('src', 'Where the info came from', `value="${esc(e.src)}" placeholder="Watched in person"`)}</div>
    <p class="small mute">For anyone who may be under 13, only initials are kept.</p><h3>Season totals (leave blank if unknown)</h3><div class="f">${Object.entries(STATS).map(([k, n]) => fld('s.' + k, n, `value="${esc(e.s[k])}" inputmode="decimal"`)).join('')}</div><p class="err" role="alert"></p><button class="main">Save player</button></form>`);
}
const ACT = {
  close: () => $('#dlg').close(), more: () => { shown += 100; render(); }, reset: () => { form = { ...START }; $('#q').value = ''; shown = 50; drawFilters(); render(); },
  open: openPlayer, addPlayer: () => playerForm(), editPlayer: id => playerForm(S.players.find(p => p.id === id)),
  status: (id, v) => { (S.marks[id] ||= {}).status = v; update(); openPlayer(id); },
  note: id => { const t = $('#note').value.trim(); if (!t) return; ((S.marks[id] ||= {}).notes ||= []).push({ d: localDay(new Date()), text: t }); update(); openPlayer(id); },
  delNote: (id, v) => { S.marks[id].notes.splice(v, 1); update(); openPlayer(id); },
  delPlayer: id => { if (!confirm('Delete this player and your notes about them? This cannot be undone.')) return; S.players = S.players.filter(p => p.id !== id); delete S.marks[id]; $('#dlg').close(); update(); },
  team: id => { form = { radius: '', city: form.city, keep: true, sort: 'score' }; tab = 'players'; shown = 50; $('#q').value = V.T[id].name; drawFilters(); render(); $('#main').focus(); scrollTo(0, 0); },
  addTeam: () => openDialog('Add team', `<form data-form="team"><div class="f">${fld('name', 'Team name', 'required maxlength="60"')}${sel('type', 'Level', LEVELS, null)}${sel('g', 'Gender', GENDER, 'Both')}<label>Nearest city<select name="city">${opts(Object.keys(CITIES).map(c => [c, place(c).name]))}</select></label>${fld('venue', 'Field', 'maxlength="80"')}${fld('url', 'Website', 'type="url" placeholder="https://"')}</div><p class="err" role="alert"></p><button class="main">Save team</button></form>`),
  delTeam: id => { if (S.players.some(p => p.team === id)) return toast('Move or delete this team\'s players first.'); if (!confirm('Delete this team and its games?')) return; S.teams = S.teams.filter(t => t.id !== id); S.games = S.games.filter(g => g.h !== id && g.a !== id); update(); },
  addGame: id => openDialog('Add game or result', `<form data-form="game"><div class="f"><label class="all">Home team<select name="h" required>${teamOpts(id)}</select></label><label class="all">Away team<select name="a" required>${teamOpts()}</select></label>${fld('d', 'Date', 'type="date" required')}${fld('t', 'Kick-off', 'type="time"')}${fld('hs', 'Home goals (if played)', 'inputmode="numeric"')}${fld('as', 'Away goals (if played)', 'inputmode="numeric"')}</div><p class="small mute">Results build each team's record and win streak. Schools can have boys' and girls' teams, so add a separate team if you follow both.</p><p class="err" role="alert"></p><button class="main">Save game</button></form>`),
  score: id => { const g = S.games.find(x => x.id === id); openDialog('Enter score', `<form data-form="score" data-id="${esc(id)}"><div class="f">${fld('hs', esc(V.T[g.h].name), 'inputmode="numeric" required')}${fld('as', esc(V.T[g.a].name), 'inputmode="numeric" required')}</div><p class="err" role="alert"></p><button class="main">Save score</button></form>`); },
  delGame: id => { if (confirm('Delete this game?')) { S.games = S.games.filter(g => g.id !== id); update(); } },
  scope: (id, v) => { form.radius = v; shown = 50; drawFilters(); render(); },
  weightsReset: () => { S.weights = structuredClone(DEFAULT_WEIGHTS); update(); },
  import: () => openDialog('Import file', `<form data-form="import"><div class="f"><label class="all">File<input type="file" name="file" accept=".csv,.txt,.tsv,text/plain,text/csv" required></label><label class="all">Team these players belong to<select name="team" required>${teamOpts()}</select></label>${sel('g', 'Gender', GENDER, 'Choose')}${fld('by', 'Birth year, if the same for all', 'inputmode="numeric"')}<label class="all">The numbers in this file are<select name="mode"><option value="replace">Season totals (replace old numbers)</option><option value="add">One game (add to old numbers)</option></select></label>${fld('src', 'Who gave you the file', 'placeholder="Coach, by email" required')}<label class="ck all"><input type="checkbox" name="ok" required> I have permission to use this file, and it was not copied from MaxPreps</label></div><p class="err" role="alert"></p><button class="main">Import</button></form>`),
  template: () => download('scout-finder-template.csv', 'Name,Jersey,Position,Birth Year,Gender,Height,Foot,' + Object.values(STATS).map(x => x.replace('Passes tried', 'Passes').replace('Dribbles tried', 'Dribbles')).join(',') + '\n'),
  backup: () => { if (broken) return toast('Saved data could not be read, so a backup would be empty.'); download(`scout-finder-backup-${localDay(new Date())}.json`, JSON.stringify(S, null, 1)); toast('Backup downloaded. It holds your player notes, so keep it private.'); },
  restore: () => openDialog('Restore backup', '<form data-form="restore"><p>This replaces everything you added on this device with the backup.</p><label>Backup file<input type="file" name="file" accept=".json,application/json" required></label><p class="err" role="alert"></p><button class="main">Restore</button></form>'),
  wipe: () => { if (!confirm('Delete every player, team, game, note and rating you added on this device? This cannot be undone.')) return; S = blank(); broken = false; update(); toast('Everything you added was deleted.'); },
};
function download(name, text) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const newId = () => 'my:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const goals = (v, need) => { if (v === '' || v == null) { if (need) throw new Error('Enter both scores'); return; } if (!/^\d{1,2}$/.test(v)) throw new Error('Goals must be whole numbers'); return +v; };
const FORM = {
  player(d, id) {
    const s = {}; for (const k of Object.keys(STATS)) s[k] = d['s.' + k]; const t = V.T[d.team];
    const p = cleanPlayer({ ...d, id, level: d.level || t?.type, g: d.g || t?.g, s }), i = S.players.findIndex(x => x.id === id);
    if (i >= 0) S.players[i] = p; else S.players.push(p); return () => openPlayer(p.id);
  },
  team(d) { if (!d.name.trim()) throw new Error('Enter a team name'); if (d.url && !/^https?:\/\//.test(d.url)) throw new Error('Website must start with https://'); const c = place(d.city); S.teams.push({ id: newId(), name: d.name.trim(), type: d.type, g: d.g, city: c.name, lat: c.lat, lon: c.lon, venue: d.venue, url: d.url, src: 'Added by you' }); },
  game(d) { if (d.h === d.a) throw new Error('Choose two different teams'); const hs = goals(d.hs), as = goals(d.as); if ((hs == null) !== (as == null)) throw new Error('Enter both scores, or neither'); S.games.push({ id: newId(), h: d.h, a: d.a, d: d.d, t: d.t, hs, as }); },
  score(d, id) { Object.assign(S.games.find(g => g.id === id), { hs: goals(d.hs, 1), as: goals(d.as, 1) }); },
  async import(d) {
    if (d.file.size > 2e6) throw new Error('That file is too big. The limit is 2 MB'); const text = await d.file.text(), t = V.T[d.team], g = d.g || t.g, table = parseTable(text);
    const mark = d.team + ':' + g + ':' + text.length + ':' + [...text].reduce((h, c) => (h * 31 + c.charCodeAt()) | 0, 7);
    if (d.mode === 'add' && S.imports.includes(mark) && !confirm('You already added this exact file to this team. Adding it again would double the numbers. Continue?')) return false;
    const list = structuredClone(S.players), n = { added: 0, updated: 0 }, bad = [];
    table.rows.forEach((o, i) => { try { n[mergePlayer(list, rowToPlayer(o, { team: d.team, g, by: d.by, level: t.type, src: d.src }), d.mode)]++; } catch (e) { bad.push(`Row ${i + 1}: ${e.message}`); } });
    if (!n.added && !n.updated) throw new Error('Nothing imported. ' + (bad[0] || 'The file has no players.'));
    S.players = list; S.imports.push(mark); tab = 'players';
    return () => openDialog('Import finished', `<p>${n.added} players added, ${n.updated} updated.</p>${bad.length ? `<p class="err">${bad.length} rows skipped</p><ul>${bad.slice(0, 20).map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}${table.ignored.length ? `<p class="mute">Columns not used: ${esc(table.ignored.join(', '))}</p>` : ''}`);
  },
  async restore(d) {
    let x; try { x = JSON.parse(await d.file.text()); } catch { throw new Error('That is not a Scout Finder backup'); }
    if (x?.v !== 1 || !['players', 'teams', 'games', 'imports'].every(k => Array.isArray(x[k])) || typeof x.marks !== 'object' || !x.marks) throw new Error('That is not a Scout Finder backup');
    const w = structuredClone(DEFAULT_WEIGHTS); for (const p in w) for (const k in w[p]) { const v = +x.weights?.[p]?.[k]; if (v >= 0 && v <= 100) w[p][k] = v; }
    const next = { ...blank(), players: x.players.map(p => cleanPlayer(p)), teams: x.teams, games: x.games, marks: x.marks, imports: x.imports, weights: w };
    if (S.players.length + Object.keys(S.marks).length && !confirm('Replace what is on this device with the backup?')) return false;
    S = next; broken = false; toast('Backup restored.');
  },
};

document.addEventListener('click', e => { const b = e.target.closest('[data-act],[data-tab]'); if (!b) return; if (b.dataset.tab) { tab = b.dataset.tab; shown = 50; render(); scrollTo(0, 0); } else ACT[b.dataset.act](b.dataset.id, b.dataset.v); });
document.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target, k = f.dataset.form; if (!k) return;
  try { const then = await FORM[k](Object.fromEntries(new FormData(f)), f.dataset.id); if (then === false) return; $('#dlg').close(); update(); if (then) then(); else toast('Saved.'); } catch (x) { f.querySelector('.err').textContent = x.message; }
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset;
  if (['sort', 'psort', 'gsort'].includes(t.id)) { form[t.id] = t.value; render(); }
  else if (d.w) { const [p, k] = d.w.split('.'), v = Math.min(100, Math.max(0, +t.value || 0)); t.value = v; S.weights[p][k] = v; save(); build(); }
  else if (d.rate) { const r = (S.marks[d.id] ||= {}).ratings ||= {}; if (t.value) r[d.rate] = +t.value; else delete r[d.rate]; update(); }
  else if (d.est) { (S.marks[d.est] ||= {}).est = t.value || undefined; update(); }
});
$('#filters').addEventListener('input', e => { form[e.target.name] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; shown = 50; render(); });
let qt; $('#q').addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(() => { shown = 50; if (tab === 'data') tab = 'players'; render(); }, 120); });
$('#filterBtn').addEventListener('click', e => { const o = $('#filters').classList.toggle('open'); e.target.setAttribute('aria-expanded', o); });
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { S = { ...blank(), ...JSON.parse(e.newValue) }; build(); render(); } }); // second tab open
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {}); // without it the app still works, only not offline

// Fresh pro stats on every visit. Until they arrive, or with no signal, the saved copy is shown.
let lastLive = 0;
async function refresh() {
  lastLive = Date.now();
  const say = t => { live = t; if ($('#live')) $('#live').textContent = t; }, keys = Object.keys(PRO), when = d => new Date(d).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  let done = 0;
  say('Getting the latest stats');
  const got = (await Promise.allSettled(keys.map(async k => {
    const r = await fetch('api/live?league=' + k, { signal: AbortSignal.timeout(120000) }), x = r.ok && await r.json();
    if (x?.league !== k || ![x.teams, x.players, x.games].every(Array.isArray)) throw new Error(k);
    say(`Getting the latest stats, ${++done} of ${keys.length} leagues`);
    return x;
  }))).filter(x => x.status === 'fulfilled').map(x => x.value);
  for (const x of got) {
    const other = id => !id.startsWith(x.league + ':');
    BUNDLE.teams = [...BUNDLE.teams.filter(t => other(t.id)), ...x.teams]; BUNDLE.players = [...BUNDLE.players.filter(p => other(p.id)), ...x.players]; BUNDLE.games = [...BUNDLE.games.filter(g => other(g.h)), ...x.games];
  }
  say(!got.length ? `Live stats not reachable. Showing the copy saved ${new Date(BUNDLE.built + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}` : `Stats updated ${when(got.map(x => x.built).sort()[0])}${got.length < keys.length ? `, ${got.length} of ${keys.length} leagues` : ''}`);
  if (got.length) { build(); if (tab !== 'data') render(); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastLive > 6e5) refresh(); });
build(); drawFilters(); render(); refresh();
