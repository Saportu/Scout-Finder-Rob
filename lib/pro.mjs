// Turns American Soccer Analysis data (CC BY-SA 4.0) into Scout Finder teams, players and games.
// Used by api/live.mjs on every visit and by tools/build-data.mjs for the offline copy.
export const LEAGUES = {
  mls: { name: 'MLS', g: 'M' }, nwsl: { name: 'NWSL', g: 'F' }, uslc: { name: 'USL Championship', g: 'M' },
  usls: { name: 'USL Super League', g: 'F' }, usl1: { name: 'USL League One', g: 'M' }, mlsnp: { name: 'MLS Next Pro', g: 'M' },
};
const ASA = 'https://app.americansocceranalysis.com/api/v1/';
const last = x => Array.isArray(x) ? x.at(-1) : x;
const r = (x, d = 2) => x == null ? undefined : +(+x).toFixed(d);
// City-level positions for home grounds the source gives no coordinates for.
const CITY = {
  'Lexington SC': ['Lexington', 38.04, -84.5], 'Rhode Island FC': ['Pawtucket', 41.88, -71.38], 'Oakland Roots SC': ['Oakland', 37.8, -122.27], 'Fort Lauderdale United FC': ['Fort Lauderdale', 26.0805, -80.2419], 'Dallas Trinity FC': ['Dallas', 32.78, -96.76],
  'Athletic Club Boise': ['Boise', 43.62, -116.2], 'Forward Madison FC': ['Madison', 43.08, -89.37], 'Union Omaha': ['Omaha', 41.26, -95.94], 'AV Alta FC': ['Lancaster', 34.7, -118.14], 'Sarasota Paradise': ['Lakewood Ranch', 27.44, -82.39], 'Fort Wayne FC': ['Fort Wayne', 41.08, -85.14],
  'FC Naples': ['Naples', 26.19, -81.7], 'Richmond Kickers': ['Richmond', 37.56, -77.48], 'Portland Hearts of Pine': ['Portland', 43.66, -70.28], 'New York Cosmos': ['Paterson', 40.92, -74.18], 'Spokane Velocity FC': ['Spokane', 47.66, -117.42], 'Westchester SC': ['Mount Vernon', 40.91, -73.84],
  'Greenville Triumph SC': ['Greenville', 34.85, -82.4], 'One Knoxville SC': ['Knoxville', 35.97, -83.91], 'Corpus Christi FC': ['Corpus Christi', 27.8, -97.4], 'Chattanooga Red Wolves SC': ['East Ridge', 34.99, -85.23],
  'Chattanooga FC': ['Chattanooga', 35.04, -85.31], 'Ventura County FC': ['Thousand Oaks', 34.22, -118.88], 'Austin FC II': ['Austin', 30.39, -97.72], 'Crown Legacy FC': ['Matthews', 35.12, -80.71], 'Houston Dynamo FC 2': ['Houston', 29.75, -95.35], 'Atlanta United 2': ['Athens', 33.96, -83.38],
  'San Jose Earthquakes II': ['San Jose', 37.32, -121.87], 'Minnesota United FC 2': ['Blaine', 45.12, -93.23], 'Tacoma Defiance': ['Tukwila', 47.47, -122.26], 'Colorado Rapids 2': ['Denver', 39.68, -104.96], 'Real Monarchs': ['Herriman', 40.51, -112.03], 'Vancouver Whitecaps FC 2': ['Burnaby', 49.23, -123.02],
  'Connecticut United FC': ['New Haven', 41.31, -72.93], 'Toronto FC II': ['Toronto', 43.77, -79.5], 'FC Cincinnati 2': ['Highland Heights', 39.03, -84.46], 'Orlando City B': ['Kissimmee', 28.3, -81.37], 'North Texas SC': ['Mansfield', 32.56, -97.14], 'Sporting Kansas City II': ['Kansas City', 39.1, -94.6],
  'New York City FC II': ['New York', 40.73, -73.79], 'Huntsville City FC': ['Huntsville', 34.71, -86.59], 'Los Angeles FC 2': ['Fullerton', 33.88, -117.89], 'Carolina Core': ['High Point', 35.96, -80.01], 'New England Revolution II': ['Smithfield', 41.92, -71.54],
  'Kansas City Current': ['Kansas City', 39.12, -94.57], 'North Carolina Courage': ['Cary', 35.79, -78.75], 'Denver Summit FC': ['Denver', 39.6, -104.85], 'Chicago Stars FC': ['Evanston', 42.06, -87.67],
};
const HOME = {
  'Tampa Bay Rowdies': { city: 'St. Petersburg', venue: 'Al Lang Stadium', lat: 27.7691, lon: -82.6339, url: 'https://www.rowdiessoccer.com' },
  'Tampa Bay Sun FC': { city: 'Tampa', venue: 'Suncoast Credit Union Field', lat: 27.9577, lon: -82.4686, url: 'https://www.tampabaysunfc.com' },
};

export async function buildLeague(k, get, now = new Date()) {
  const L = LEAGUES[k], G = '/players/goals-added', id = t => k + ':' + t;
  // The newest season counts once enough players have real minutes; until then last season is more useful.
  let year = now.getUTCFullYear(), ga = await get(`${ASA}${k}${G}?season_name=${year}`);
  if (ga.filter(p => p.minutes_played >= 180).length < 60) ga = await get(`${ASA}${k}${G}?season_name=${--year}`);
  const s = `?season_name=${year}`;
  const [tm, st, info, gm, xg, xp, gk] = await Promise.all(['/teams', '/stadia', '/players', '/games' + s, '/players/xgoals' + s, '/players/xpass' + s, '/goalkeepers/xgoals' + s].map(u => get(ASA + k + u)));
  const by = (a, f) => Object.fromEntries(a.map(x => [x[f], x]));
  const I = by(info, 'player_id'), X = by(xg, 'player_id'), P = by(xp, 'player_id'), S = by(st, 'stadium_id'), teams = [], players = new Map();
  const active = new Set(gm.flatMap(g => [g.home_team_id, g.away_team_id]));
  for (const t of tm) if (active.has(t.team_id)) {
    const n = {}; for (const g of gm) if (g.home_team_id === t.team_id) n[g.stadium_id] = (n[g.stadium_id] || 0) + 1;
    const v = S[Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]] || {}, c = v.latitude ? null : CITY[t.team_name];
    teams.push({ id: id(t.team_id), name: t.team_name, type: 'Pro', g: L.g, league: L.name, city: c?.[0] || v.city || undefined, venue: v.stadium_name, lat: c ? c[1] : r(v.latitude ?? undefined, 4), lon: c ? c[2] : r(v.longitude ?? undefined, 4), src: 'American Soccer Analysis', ...HOME[t.team_name] });
  }
  const games = gm.filter(g => g.status === 'FullTime').map(g => ({ d: g.date_time_utc.slice(0, 10), h: id(g.home_team_id), a: id(g.away_team_id), hs: g.home_score, as: g.away_score }));
  const add = (row, pos, stats) => {
    const p = I[row.player_id], q = P[row.player_id] || {}; if (!p || players.has(row.player_id)) return;
    players.set(row.player_id, { id: id(row.player_id), name: p.player_name, g: L.g, team: id(last(row.team_id)), level: 'Pro', pos,
      by: p.birth_date ? +p.birth_date.slice(0, 4) : undefined, // year only; nationality is deliberately left out
      ht: p.height_ft ? p.height_ft * 12 + (p.height_in || 0) : undefined,
      s: { minutes: row.minutes_played, games: q.count_games, passAtt: q.attempted_passes, passCmp: q.attempted_passes ? Math.round(q.attempted_passes * q.pass_completion_percentage) : undefined, ...stats } });
  };
  for (const row of ga) {
    if (row.general_position === 'GK' || row.minutes_played < 1) continue;
    const A = Object.fromEntries(row.data.map(d => [d.action_type, d.goals_added_raw])), x = X[row.player_id] || {};
    add(row, row.general_position, { goals: x.goals, shots: x.shots, sot: x.shots_on_target, assists: x.primary_assists, keyPasses: x.key_passes, xa: r(x.xassists), gaPass: r(A.Passing, 3), gaShoot: r(A.Shooting, 3), gaDrib: r(A.Dribbling, 3), gaDef: r(A.Interrupting, 3) });
  }
  for (const row of gk) if (row.minutes_played > 0) add(row, 'GK', { saves: row.saves, goalsAgainst: row.goals_conceded, xgPrevented: r(-row.goals_minus_xgoals_gk) }); // outfielders who briefly kept goal stay outfielders
  if (teams.length < 5 || players.size < 60) throw new Error(`${L.name}: the source returned too little data`);
  return { league: k, season: year, built: now.toISOString(), teams, players: [...players.values()], games };
}
