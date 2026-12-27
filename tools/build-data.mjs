// Rebuilds data.js, the copy used before live stats arrive and when offline, from free, reusable sources. Run: node tools/build-data.mjs
// Sources: American Soccer Analysis API (CC BY-SA 4.0), NCES school locations (US public domain), clubs' own sites.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFileSync } from 'node:fs';
import { buildLeague, LEAGUES } from '../lib/pro.mjs';
const run = promisify(execFile);
const get = async (url, params = []) => {
  const { stdout } = await run('curl', ['-sSf', '-m', '60', '-G', url, ...params.flatMap(p => ['--data-urlencode', p])], { maxBuffer: 1e8 });
  const j = JSON.parse(stdout);
  if (j.error) throw new Error(url + ' ' + JSON.stringify(j.error));
  return j;
};
const r = (x, d = 2) => x == null ? undefined : +(+x).toFixed(d);
const pro = await Promise.all(Object.keys(LEAGUES).map(k => buildLeague(k, get)));
const teams = pro.flatMap(l => l.teams), players = pro.flatMap(l => l.players), games = pro.flatMap(l => l.games);

const N = 'https://nces.ed.gov/opengis/rest/services/K12_School_Locations/';
const COUNTIES = ['Hillsborough', 'Pinellas', 'Pasco', 'Polk', 'Manatee', 'Hernando', 'Sarasota'].map(c => `'${c} County'`).join(',');
const PRIVATE = /JESUIT HIGH|BERKELEY PREP|TAMPA PREP|HOLY NAMES|TAMPA CATHOLIC|CARROLLWOOD DAY|SHORECREST|PETERSBURG CATHOLIC|CLEARWATER CENTRAL|CALVARY CHRISTIAN|CAMBRIDGE CHRISTIAN|NORTHSIDE CHRISTIAN|MCLAUGHLIN|CANTERBURY SCHOOL|LAKELAND CHRISTIAN|SEFFNER CHRISTIAN|KESWICK|STEPHEN'?S EPISCOPAL|CARDINAL MOONEY|OUT-OF-DOOR|SANTA FE CATHOLIC|INDIAN ROCKS CHRISTIAN|FARRAGUT|ACADEMY AT THE LAKES/;
const [pub, prv] = await Promise.all([
  get(N + 'EDGE_ADMINDATA_PUBLICSCH_2425/MapServer/1/query', [`where=LSTATE LIKE 'FL%' AND NMCNTY IN (${COUNTIES}) AND SCHOOL_LEVEL='High' AND SCHOOL_TYPE_TEXT='Regular School' AND SY_STATUS_TEXT='Open' AND G11>200`, 'outFields=NCESSCH,SCH_NAME,LCITY,LATCOD,LONCOD', 'returnGeometry=false', 'f=json']),
  get(N + 'EDGE_GEOCODE_PRIVATESCH_2324/MapServer/0/query', [`where=STATE='FL' AND NMCNTY IN (${COUNTIES})`, 'outFields=PPIN,NAME,CITY,LAT,LON', 'returnGeometry=false', 'f=json'])]);
const title = s => s.toLowerCase().replace(/(^|[\s.'-])([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(/'S\b/g, "'s").replace(/\bOf\b/g, 'of').replace(/\bThe\b/g, 'the').replace(/^the/, 'The').replace(/Mclaughlin/, 'McLaughlin').replace(/Mckeel/, 'McKeel').replace(/^St Pet/, 'St. Pet');
const school = (id, n, c, lat, lon) => {
  const near = t => t.type === 'High school' && title(n).replace(/^The /, '').slice(0, 14) === t.name.replace(/^The /, '').slice(0, 14) && Math.abs(t.lat - lat) + Math.abs(t.lon - lon) < 0.15;
  if (teams.some(near)) return; // campuses listed twice
  teams.push({ id: 'sch:' + id, name: title(n), type: 'High school', g: '', league: 'Soccer team not confirmed', city: title(c), lat: r(lat, 4), lon: r(lon, 4), src: 'NCES' });
};
pub.features.map(f => f.attributes).forEach(a => school(a.NCESSCH, a.SCH_NAME.replace(/ HIGH SCHOOL$/i, ' High'), /Winthrop/.test(a.SCH_NAME) ? 'Riverview' : a.LCITY, a.LATCOD, a.LONCOD));
prv.features.map(f => f.attributes).filter(a => PRIVATE.test(a.NAME)).forEach(a => school(a.PPIN, a.NAME, a.CITY, a.LAT, a.LON));

// Clubs, colleges and leagues checked against their own sites or league sites, December 2026.
const C = (id, name, type, g, league, city, venue, lat, lon, url) => teams.push({ id: 'dir:' + id, name, type, g, league, city, venue, lat, lon, url, src: 'Public website' });
C('tbu', 'Tampa Bay United', 'Youth club', '', 'MLS NEXT, ECNL, NAL', 'Tampa', 'Ed Radice Soccer Complex', 28.0820, -82.6093, 'https://tbusc.com');
C('wff', 'West Florida Flames', 'Youth club', '', 'MLS NEXT, Girls Academy', 'Brandon', 'JC Handly Sports Complex', 27.8980, -82.2940, 'https://fcflames.com');
C('fpfc', 'Florida Premier FC', 'Youth club', '', 'ECNL, UPSL', 'New Port Richey', 'Several campuses (location approximate)', 28.2442, -82.7193, 'https://floridapremierfc.com');
C('charg', 'Chargers Soccer Club', 'Youth club', '', 'Youth competitive', 'Clearwater', 'Several campuses (location approximate)', 27.9659, -82.8001, 'https://www.chargerssoccer.com');
C('celtic', 'Florida Celtic', 'Youth club', '', 'ECNL RL, N1', 'Largo', 'Several campuses (location approximate)', 27.9095, -82.7873, 'https://www.floridaceltic.com');
C('fcsar', 'FC Sarasota', 'Youth club', '', 'DPL', 'Sarasota', 'Location approximate', 27.3364, -82.5307, 'https://www.fcsarasota.com');
C('img', 'IMG Academy', 'Youth club', '', 'MLS NEXT, Girls Academy', 'Bradenton', 'IMG Academy campus', 27.4442, -82.6082, 'https://www.imgacademy.com');
C('usf', 'University of South Florida', 'College', '', 'NCAA', 'Tampa', 'USF campus', 28.0545, -82.4142, 'https://gousfbulls.com');
C('ut', 'University of Tampa', 'College', '', 'NCAA', 'Tampa', 'UT campus', 27.9456, -82.4639, 'https://tampaspartans.com');
C('sleo', 'Saint Leo University', 'College', '', 'NCAA', 'Saint Leo', 'Saint Leo campus', 28.3356, -82.2540, 'https://saintleolions.com');
C('eck', 'Eckerd College', 'College', '', 'NCAA', 'St. Petersburg', 'Eckerd campus', 27.7190, -82.6867, 'https://eckerdtritons.com');
C('fsc', 'Florida Southern College', 'College', '', 'NCAA', 'Lakeland', 'Florida Southern campus', 28.0291, -81.9470, 'https://fscmocs.com');
C('lkl', 'Lakeland United FC', 'Semi-pro', 'M', 'USL League Two', 'Lakeland', 'Location approximate', 28.0395, -81.9498, 'https://www.lakelandunitedfc.com');
C('swarm', 'Swarm FC', 'Semi-pro', 'M', 'USL League Two', undefined, 'See league site', undefined, undefined, 'https://www.uslleaguetwo.com/league-teams');
C('fssl', 'Florida Suncoast Soccer League', 'Adult amateur', '', 'Adult league, 11v11', 'Tampa', '11111 N 30th St (one of several fields)', 28.0475, -82.4261, 'https://suncoastsoccer.com');
C('tbcs', 'Tampa Bay Club Sport soccer', 'Adult amateur', '', 'Adult recreational leagues', 'St. Petersburg', 'Several fields (location approximate)', 27.8717, -82.6388, 'https://www.tampabayclubsport.com/sport/soccer');

const events = [
  { d: '2027-01-08', end: '2027-01-10', name: 'Gasparilla Cup (youth tournament)', venue: 'Ed Radice Soccer Complex, Tampa', lat: 28.0820, lon: -82.6093, url: 'https://tbusc.com/tournaments' },
  { d: '2027-01-22', name: 'Girls high school regular season must finish by this date', venue: 'Florida, statewide', url: 'https://fhsaa.com/news/2026/8/13/soccer.aspx' },
  { d: '2027-01-29', name: 'Boys high school regular season must finish by this date', venue: 'Florida, statewide', url: 'https://fhsaa.com/news/2026/8/13/soccer.aspx' },
];
if (players.length < 2000 || teams.filter(t => t.type === 'High school').length < 50) throw new Error('Source returned too little data; data.js left unchanged');
writeFileSync(new URL('../data.js', import.meta.url), '// Generated by tools/build-data.mjs. Player and match stats: American Soccer Analysis, CC BY-SA 4.0 (adapted).\nconst BUNDLE = ' + JSON.stringify({ built: new Date().toLocaleDateString('en-CA'), teams, players, games, events }) + ';\nif (typeof module !== "undefined") module.exports = BUNDLE;\n');
console.log({ teams: teams.length, players: players.length, games: games.length });
