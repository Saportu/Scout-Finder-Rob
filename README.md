# Scout Finder

A free soccer scouting database and search engine. It finds players, teams and games worth a look, explains why, and leaves the decision to the scout. It starts in the Tampa area and also covers Florida and the rest of the US.

**Open the app: https://scout-finder-psi.vercel.app**

## What it does

- **Search in plain words.** Try `winger near Tampa`, `U23 strikers`, `college level center-backs over 6'0` or `Rowdies`.
- **Real players, refreshed each time you open it.** About 3,600 players from MLS, NWSL, USL Championship, USL Super League, USL League One and MLS Next Pro.
- **Five indicators:** passing, shooting, progression, chance creation and defending (plus goalkeeping). Each is 0 to 100 against players in the same position and league, and 50 is average. You can change how much each one counts in My data.
- **Performance and potential.** Potential means outstanding stats in the areas that matter for the position. It is a lead, not a prediction.
- **Filters:** league, level, estimated level, age, height, position, foot, gender, distance and your own status.
- **Places:** Tampa Bay high schools, colleges, clubs, adult leagues and pro teams, with records and winning runs where results are known.
- **Games:** fixtures you add, with the players worth watching in each.
- **Your work:** statuses, notes and ratings, players you add, and imports from spreadsheets or the files coaches export from stat apps.
- **Laptop, phone and offline.** With no signal it shows the last stats it received.

Nobody is hidden for a low score. They sort lower. Missing information is marked as unknown.

## Run it on your computer

You need [Node.js](https://nodejs.org) 20 or newer. There is nothing to install and no key or password to set.

```bash
git clone https://github.com/Saportu/Scout-Finder-Rob.git
```

```bash
cd Scout-Finder-Rob
```

```bash
node dev.mjs
```

Open http://localhost:8765. A refresh can take up to a minute when the stats source is busy. The saved copy shows while you wait.

You can also double-click `index.html`. That shows the saved copy only, without live stats.

## Put it online with Vercel

1. In Vercel, choose **Add New, Project** and import this repository.
2. Leave every setting as it is (Framework Preset: Other) and choose **Deploy**.

Each push to `main` then updates the site.

**On a phone:** open the site, then choose Share, Add to Home Screen.

## Where the data comes from

| Data | Source | Updates |
| --- | --- | --- |
| Pro players, teams and results | [American Soccer Analysis](https://www.americansocceranalysis.com) | Each time the app opens (shared for up to 10 minutes) |
| School names and locations | [NCES](https://nces.ed.gov) | When `data.js` is rebuilt |
| Local clubs and leagues | Checked by hand | By hand |
| High school, youth, college and amateur players | You: typed in or imported | When you add them |

**Why there are no automatic high school or college stats:** MaxPreps and the NCAA do not allow their sites to be collected automatically, and no free, legal source was found. The app links to MaxPreps so you can look there yourself.

## Privacy and fairness

- Players you add, notes and ratings stay in your browser. They are never sent anywhere. Use **Download backup** and **Restore backup** in My data to move them between devices.
- The minimum age is 9. Players who may be under 13 are saved by initials only.
- Only birth year is kept, never the full date. There is no field for contact details.
- Race, nationality, religion and income are never stored or scored. Name, height, foot and team record do not change a score.
- Contact minors only through a parent, guardian, coach or school, and follow the rules of your organization.

## Files

| File | Job |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The screens |
| `core.js` | Search, ranking, import and privacy rules |
| `api/live.mjs`, `lib/pro.mjs` | Fetch and prepare fresh pro stats |
| `data.js` | Saved copy used before live stats arrive and when offline |
| `sw.js`, `manifest.webmanifest`, `icon.png` | Offline use and phone install |
| `dev.mjs` | Runs the app on your computer |
| `tools/build-data.mjs` | Rebuilds `data.js` |
| `test.js` | Checks |

Run the checks:

```bash
node test.js
```

Rebuild the saved copy (also needs `curl`):

```bash
node tools/build-data.mjs
```

After changing any app file, raise the number at the top of `sw.js` so phones pick up the new version.

## Credit and license

Pro stats are from American Soccer Analysis under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), reduced and combined for this app. If you share `data.js` or the live data, keep this credit and the same license.

Scout Finder is an independent project. It is not connected to MaxPreps, the NCAA, the PFSA or any league.
