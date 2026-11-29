# 08 — Build Spec: Playbook Creator (IFAF 5v5)

**Version 1.1 draft, 29 Nov 2026.** A server-free webpage that creates and edits the flag football playbook file, with GitHub for version control.

**Authority:** for the tool, this spec overrides other project docs where they differ. Values marked **[P]** are new proposals that the team has not confirmed. **The tool does not check whether a play is legal;** that is the coach's job.

---

## 1. Goal and scope

A coach opens the webpage, loads the playbook file, builds or changes a play in under 2 minutes, saves it to GitHub, and prints play cards, wristbands and a call sheet.

**Core requirements:** no running server; the playbook is a file that the page modifies; every saved change is versioned in GitHub.

| In version 1 | Later |
|---|---|
| Offense play designer, concept generator, digit calls | Practice drills and install planner |
| Defense call designer | Animation and defense simulation |
| GitHub load, save, history and restore | Branches and review inside the page |
| Playbook, wristband, call sheet, print/PDF | Accounts, team sync |
| Self-scout log (manual entry) | Statistics and play suggestions from the log |

**[P] Product defaults:** single user; static web app on GitHub Pages; playbook stored as JSON in GitHub; unsaved work kept as a draft in the browser; JSON export/import as fallback; desktop and tablet first, phone read-only; UI in English with all text in one language file so German can be added; A4 print.

---

## 2. Screens

1. **Designer:** field canvas; left panel formation, motion, concept or digits, tags; right panel assignments, QB read, advice.
2. **Playbook:** grid of play cards; filter by category, formation, coverage beaten; duplicate, mirror, create counter.
3. **Defense:** call builder with diagram and situation table.
4. **Wristband and call sheet:** assign numbers, arrange sections, print.
5. **Self-scout:** log results per play.
6. **Settings:** team name, route depths, hot rule, colours, GitHub connection.
7. **History:** earlier versions of the playbook, open one, restore it.

**Designer flow** (from the system's new-play workflow): problem → concept or digits → formation → motion and tags → rusher check → card, wristband number, counter play → save to GitHub.

**Manual editing:** drag a player or a route point. An edited play is marked *custom*; "reset" restores generated geometry.

---

## 3. Data model

```ts
type Id = 'Q'|'C'|'X'|'Y'|'Z';
type Pt = { x: number; y: number };   // yards. x: 0 = ball, + = right. y: 0 = line of scrimmage, + = downfield
type Side = 'R'|'L';

interface Formation { name: string; players: Record<Id, Pt>; modifiers: string[] }
interface Route { id: string; digit?: number; path: [number, number][]; end: 'arrow'|'stop'; depthEditable: boolean }
interface Assignment { player: Id; routeId?: string; depth?: number; custom?: Pt[]; note?: string }
interface Exchange { type: 'handoff'|'fake'|'backward'|'forward'; from: Id; to: Id|null; at: Pt; order: number }

interface Play {
  id: string; wristband?: number; name: string;
  tempo?: 'Go'|'Normal'|'Freeze'; cadence?: string;
  formation: string; modifier?: 'Tight'|'Wide'; strength: Side;
  motion?: { type: string; player: Id };
  source: { kind: 'concept'; id: string } | { kind: 'digits'; x: number; y: number; z: number } | { kind: 'run'; id: string } | { kind: 'custom' };
  tags: { player: Id; routeId: string }[];
  assignments: Assignment[]; exchanges: Exchange[];
  launch: 'Quick'|'Drop'|'Sprint'|'Boot'; launchSide?: Side;
  read: { preSnap: string; progression: Id[]; hot?: Id; escape?: Side };
  category: string; situations: string[]; beats: string[]; weakVs: string[];
  killPairId?: string; counterId?: string; coachingPoints: string;
}
interface DefenseCall { rush: 'Hold'|'Solo'|'Duo'; coverage: string; tags: string[]; players: DefPlayer[]; situations: string[] }
interface DefPlayer { label: string; at: Pt; job: 'blitz'|'man'|'zone'|'spy'; manTarget?: Id; zone?: [Pt, Pt] }
interface ScoutEntry { playId: string; down: number; distance: number; result: 'complete'|'incomplete'|'int'|'sack'|'run'; yards: number; coverage?: string }
interface Settings { teamName: string; routeDepths: Record<string, number>; hotAt: 1|2; colours: Record<Id, string> }
interface Playbook { schemaVersion: 1; settings: Settings; plays: Play[]; defense: DefenseCall[]; log: ScoutEntry[] }
```

---

## 4. Field and diagram

- Field 25 yd wide (x −12.5 to +12.5), 50 yd long, 10 yd end zones. Safety area 3 yd (AFVD 2026 uses 5 yd).
- Ball is in the middle by default. A **ball spot** control sets distance to the goal line and updates midfield, no-run zones and end zone on the canvas.
- No-run zones: the 5 yd in front of each goal line. Shade the one being attacked.
- Route points are clipped to x = ±12 **[P]** and to 0.5 yd inside the back of the end zone.
- Offense circles with letters: Q black, C grey, X red, Z blue, Y green. Defense triangles.
- Solid line = route; dashed = motion; zig-zag = ball carrier; arrow = keep running; T-bar = stop. Numbered stars = QB progression.
- Always show letters, so diagrams still work in black and white.

---

## 5. Formations

Default splits: wide x = ±11 (1.5 yd inside the sideline), slot ±5, tight ±2. Table shows **Right**; **Left** multiplies every x by −1. All coordinates are **[P]** refinements of the system doc. Y values: 0 = on the line.

```json formations
{
 "Deuce":  {"Q":[0,-4],"C":[0,0],"X":[-11,0],"Y":[5,0],"Z":[11,0]},
 "Trips":  {"Q":[0,-4],"C":[0,0],"X":[3.5,0],"Y":[7,0],"Z":[11,0]},
 "Bunch":  {"Q":[0,-4],"C":[0,0],"X":[-2,0],"Y":[2,0],"Z":[4,-1]},
 "Crunch": {"Q":[0,-4],"C":[0,0],"X":[3,-1.5],"Y":[2,0],"Z":[4.5,-0.5]},
 "Stack":  {"Q":[0,-4],"C":[0,0],"X":[-11,0],"Y":[5,0],"Z":[5,-1.5]},
 "Gun":    {"Q":[0,-4],"C":[0,0],"X":[-11,0],"Y":[2,-4],"Z":[11,0]}
}
```

| Modifier | Allowed on | Effect |
|---|---|---|
| Tight | Deuce, Trips | Deuce: Y to x=2. Trips: X to x=2 |
| Wide | Deuce, Trips, Stack | Players at x=±11 move to ±11.75 |

Disable modifiers where they are not allowed. Default under-center is off; Q depth is editable from 3 to 5 yd.

### Numbering (#1, #2, #3)

1. Split X, Y, Z into left and right of the ball. C and Q are never numbered.
2. **Strength** = side with more receivers. **S** = strong, **B** = backside.
3. On each side, number by |x| from largest to smallest. Tie: the player on the line is first **[P]** (Stack: Y = #1, Z = #2).
4. A backfield player counts on the side of his x (Gun Right: Z = S1, Y = S2) **[P]**.
5. Motion does not change numbers: they come from the set alignment before motion. A **shift** ("to") renumbers from the new formation **[P]**.

---

## 6. Motion

One player only; default Y.

| Word | Path from set position (x0, y0) **[P]** | Route then starts at |
|---|---|---|
| Jet | Across at y = −3, in front of Q, through the ball | (0, −3), continuing away from x0 |
| Zip | 3 yd toward the ball, flat | End point |
| Zoom | 3 yd away from the ball, flat | End point |
| Orbit | Loop behind Q at y = −6, back to the original side | Last point, moving sideways |
| Return | 3 yd toward the ball, stop, back | Set position |
| to (shift) | Move to a new formation; all still 1 s | New formation |

---

## 7. Routes

Path points are `[inside, depth]` in yards: inside is an offset from the start. **Inside** = toward the middle; negative = toward the sideline. To convert: `x = x0 − s·inside`, `y = depth`. **Depth is measured from the line of scrimmage**, not from the player, so Stack, Bunch and backfield players break at the right depth. In the formula, s = sign(x0). For x0 = 0 (C), s = −1 toward strength by default, so "inside" points to strength; tags can flip it. For backfield or motion starts, the first segment continues to the current side. All shapes are **[P]**; digit depths follow the system doc.

```json routes
{
 "hitch":     {"digit":0, "end":"stop",  "path":[[0,5],[0.4,4]]},
 "flat":      {"digit":1, "end":"arrow", "path":[[-1,1.5],[-6,2.5]]},
 "slant":     {"digit":2, "end":"arrow", "path":[[0,2.5],[5,7.5]]},
 "out":       {"digit":3, "end":"arrow", "path":[[0,6],[-5,6]]},
 "curl":      {"digit":4, "end":"stop",  "path":[[0,8],[1,7]]},
 "comeback":  {"digit":5, "end":"stop",  "path":[[0,10],[-1.5,8.5]]},
 "dig":       {"digit":6, "end":"arrow", "path":[[0,8],[7,8]]},
 "corner":    {"digit":7, "end":"arrow", "path":[[0,8],[-5,13]]},
 "post":      {"digit":8, "end":"arrow", "path":[[0,8],[4,14]]},
 "go":        {"digit":9, "end":"arrow", "path":[[0,18]]},
 "fade":      {"end":"arrow", "path":[[-1,3],[-1.5,18]]},
 "drag":      {"end":"arrow", "path":[[1,2],[12,2]]},
 "shallow":   {"end":"arrow", "path":[[1.5,3.5],[12,3.5]]},
 "sit":       {"end":"stop",  "path":[[0,3]]},
 "stick":     {"end":"stop",  "path":[[0,5],[-1,5]]},
 "snag":      {"end":"stop",  "path":[[0,3],[2,5]]},
 "seam":      {"end":"arrow", "path":[[0,8],[-1,18]]},
 "wheel":     {"end":"arrow", "path":[[-4,1],[-6,3],[-6,15]]},
 "swing":     {"end":"arrow", "path":[[-2,-1],[-5,-1],[-6,0.5]]},
 "bubble":    {"end":"stop",  "path":[[-2,-1.5],[-4,-1]]},
 "arrow":     {"end":"arrow", "path":[[-5,3]]},
 "whip":      {"end":"arrow", "path":[[0,2.5],[2.5,4],[-3,4]]},
 "pivot":     {"end":"arrow", "path":[[0,2],[3,4],[0,4]]},
 "angle":     {"end":"arrow", "path":[[-3,1],[1,5]]},
 "choice":    {"end":"stop",  "path":[[0,5]]},
 "sluggo":    {"end":"arrow", "path":[[0,2.5],[2,4.5],[1.5,18]]},
 "outnup":    {"end":"arrow", "path":[[0,6],[-2,6],[-2.5,18]]},
 "stuttergo": {"end":"arrow", "path":[[0,5],[0,4.5],[0,18]]},
 "hitchgo":   {"end":"arrow", "path":[[0,5],[0.4,4],[-0.7,18]]},
 "postcorner":{"end":"arrow", "path":[[0,8],[1.5,10],[-4,15]]}
}
```

- **Depth override:** scale depth points so the break lands at the chosen depth (e.g. Out at 9, In at 4 = `dig` at 4).
- **Choice** draws two dashed branches: man = break away from leverage, zone = stop.
- **Seam** bends away from the safety; the user can flip it.
- **Digit calls:** three digits = X, Y, Z in that order. C = `sit` unless tagged.

---

## 8. Pass concepts

Keys: S1–S3 strong side, B1 backside, C center. `S3|C` = S3 runs it if he exists (C keeps `sit`); otherwise C runs it.

```json concepts
[
 {"id":"slant",   "a":{"S1":"slant","S2":"flat","B1":"hitch","C":"sit"},            "read":"Flat defender: widens = slant, sits = flat", "beats":["man","c2","blitz"]},
 {"id":"stick",   "a":{"S1":"go","S2":"stick","S3|C":"flat","B1":"slant"},          "read":"Flat, then stick, then backside slant", "beats":["zone","c3"]},
 {"id":"smash",   "a":{"S1":"hitch","S2":"corner","B1":"dig","C":"sit"},            "read":"Corner defender: sinks = hitch, sits = corner", "beats":["c2","redzone"]},
 {"id":"mesh",    "a":{"S1":"corner","S2":"drag","B1":"drag@3","C":"seam"},
                  "noBackside":{"S1":"corner","S2":"drag","S3":"seam","C":"drag@3"},   "read":"Corner, then the open crosser, then C", "beats":["man","c1"]},
 {"id":"flood",   "a":{"S1":"go","S2":"out@9","S3|C":"flat","B1":"dig"},            "read":"High, mid, low", "beats":["c3","1-3-1","zone"], "launch":"Sprint"},
 {"id":"levels",  "a":{"S1":"dig@8","S2":"dig@4","C":"sit","B1":"go"},              "read":"Hook defender: high-low", "beats":["zone","box"]},
 {"id":"snag",    "a":{"S1":"corner","S2":"snag","S3|C":"flat","B1":"slant"},       "read":"Corner, flat, snag", "beats":["c3","zone"]},
 {"id":"scissors","a":{"S1":"post","S2":"corner","C":"sit","B1":"dig"},             "read":"Deep defender: post or corner", "beats":["c2","c4"], "launch":"Drop"},
 {"id":"dagger",  "a":{"S1":"dig@10","S2":"seam","C":"sit","B1":"slant"},           "read":"Seam, dig, C", "beats":["c1","c3","norush"], "launch":"Drop"},
 {"id":"verts",   "a":{"S1":"go","S2":"seam","S3":"seam","C":"sit","B1":"go"},      "read":"Throw away from the safety; C checkdown", "beats":["c1","c2"], "launch":"Drop"},
 {"id":"drive",   "a":{"S1":"dig@8","S2":"shallow","B1":"go","C":"flat"},           "read":"Shallow (hot), then dig", "beats":["man","zone"]},
 {"id":"curl",    "a":{"S1":"curl","S2":"flat","B1":"hitch","C":"sit"},             "read":"Flat defender: high-low", "beats":["c3","zone"]}
]
```

**Resolver rules**
1. Any receiver without an assignment runs `hitch`.
2. A key with no matching player is skipped (Trips and Crunch have no B1).
3. Mesh uses `noBackside` when B1 is missing.
4. Drive: C's flat goes to the backside.
5. If two crossers end up within 0.5 yd in depth, offset one by 1 yd.
6. Tags are applied last and replace one player's route.

---

## 9. Run family

| Id | Needs | Exchanges in order | Variants |
|---|---|---|---|
| jet | Jet motion | Q→Y handoff at (0,−3); Y runs to the edge | Jet Pass (Y throws), Jet Fake (fake, then concept) |
| toss | Gun | Q→Y backward pass; Y runs toward strength | Toss Pass |
| draw | Gun | Delayed Q→Y handoff; Y runs through the rusher's vacated lane | — |
| reverse | Jet motion | Q→Y handoff; Y→X or Z handoff going back | Reverse Pass |
| qbreturn | Y near Q | Q→Y handoff; Y→Q backward pass; Q runs | Flea Flicker (Q throws) |
| throwback | After handoff or pitch | Runner throws forward to the released Q | — |
| double | Z or X behind the line | Q→Z backward pass; Z throws forward | — |

In run plays, receivers without a job run `go` to clear space.

---

## 10. Call builder

Grammar: `[Tempo] – [Formation] [Modifier] [Strength] – [Motion] – [Play] – [Tags]`

- Unspoken defaults: C Sit, launch Quick, snap on first sound.
- Examples: `Deuce Right – Mesh`, `Trips Left – Jet – Flood – C Wheel`, `Bunch Right – 6-2-9`.
- The tool generates the call text and parses typed calls back into a play.
- **Kill pair:** two plays from the same formation, strength and motion. First = man beater, second = zone beater. QB says "Kill" to switch.
- **Flip** mirrors a play, including letters' positions and launch side.
- Length hint: warn above 6 spoken words **[P]**.

**Hot rule** (setting `hotAt`: 2 by default, 1 optional)
- When the number of signalled blitzers reaches `hotAt`: C `sit` is the hot route, and every receiver on the blitz side with a route deeper than 5 yd converts to `slant`, or the QB kills to the formation's hot play.
- The designer has a "show blitz" toggle (left, right, both) that previews the converted routes.

**Scramble rules** (printed on cards): short receivers work toward the roll side, deep receivers go deep on that side, C comes back at 3–5 yd.

---

## 11. GitHub and the playbook file

### Repositories **[P]**

| Repository | Visibility | Contents |
|---|---|---|
| `team3-playbook-app` | Public | Source code, tests, this spec; published with GitHub Pages |
| `team3-playbook-data` | Private | `playbook.json`, README |

This keeps the plays private on a free account. GitHub Pages on GitHub Free needs a public repository, and restricting who can open the site requires GitHub Enterprise Cloud. So the page is public but contains none of the team's saved plays. The general concept library, formations and routes in the app code are visible to anyone.

> **Project decision (29 Nov 2026):** the app is for everyone. The app repo is `playbook-creator` (public); each user keeps their own private data repo and connects it in Settings. Repo names in the table above are examples only.

### Connection without a server
- The page calls the GitHub REST API directly from the browser.
- Sign-in uses a **fine-grained personal access token** limited to the data repository, with Contents read and write and an expiry date. GitHub's sign-in flows need a server or proxy for a browser app, so they are not used.
- The user pastes the token once in Settings, with owner, repository and branch. Stored in the browser only if "remember on this device" is ticked; a "disconnect" button deletes it. It is never written into the playbook, a URL or a log.
- All project sites of one account share a browser origin. Do not publish untrusted pages under the same account, and load no third-party scripts.

### Load, edit, save
1. **Load:** get `playbook.json`; keep its `sha`. Use the raw media type so files over 1 MB still load.
2. **Edit:** changes stay in memory and in a browser draft. Show "unsaved changes".
3. **Save:** an explicit button writes the file with the stored `sha`, creating one commit. Suggested message, editable: `Add play 21 Deuce Right – Mesh`.
4. **Conflict** (the file changed since loading): never overwrite. Reload, merge by play `id`, and ask the user to choose where the same play changed on both sides. Deletions need confirmation.
5. **Offline or token expired:** keep the draft, offer export, save later.

### Version control

| Need | How |
|---|---|
| See changes | History screen lists commits that touched `playbook.json` |
| Undo | Open an old version and restore it as a new commit; history is never rewritten |
| Game-day version | "Tag version" button, e.g. `game-2027-05-08` |
| Experiments | Optional branch such as `draft`, chosen in Settings; merge on GitHub |
| Change the app | Feature branch → pull request → GitHub Actions runs tests → merge to `main` deploys to Pages |

### File format
- One file, `playbook.json`, UTF-8, with `schemaVersion`.
- Stable output so diffs stay readable: 2-space indent, fixed key order, plays sorted by `id`, coordinates rounded to 0.1 yd.
- `id` never changes; wristband numbers may.
- Validate the structure on load. If it is invalid or from a newer version, open read-only and do not save.
- Upgrade older versions in memory; write the new version only on save.

---

## 12. Defense designer

Call = `[Rush] [Coverage] [Tags]`. Show the digits (rushers-under-deep) next to the words. Rush: Hold = 0, Solo = 1, Duo = 2.

| Coverage | Hold | Solo | Duo |
|---|---|---|---|
| Man | 0-5-0 | 1-4-0 | 2-3-0 |
| 1 | 0-4-1 | 1-3-1 | 2-2-1 |
| 2 | 0-3-2 | 1-2-2 | 2-1-2 |
| 3 | 0-2-3 | 1-1-3 | 2-0-3 |
| 4 | 0-1-4 | 1-0-4 | — |
| Box | — | 1-2-2 | — |
| Tri | — | 1-3-1 | 2-2-1 **[P]** |

Tags: `Spy` (rusher mirrors QB or C and counts as underneath), `Mug` (show blitz, drop), `Swap` (show one coverage, rotate to another; draw both).

**Alignments [P]** as `(x, depth)`; zones are generated around these landmarks.
- Rushers: Solo (3, 7.5); Duo (±6, 7.5).
- Man: each defender 5 yd off his receiver (press option 1.5 yd), taken in order X, Y, Z, C. With fewer than 4 cover players, warn which receiver is open. The free safety sits at (0, 12).
- Deep: one at (0,12); two at (±6,12); three at (−8.5,10), (0,12), (8.5,10); four at x = −9.4, −3.1, 3.1, 9.4, depth 10.
- Underneath: one at (0,5); two at (±7,5); three at (−8,4), (0,5), (8,4); four at x = ±3, ±9, depth 4.
- Box: unders (±6,4), deeps (±6,11). Tri: unders (−8,4), (0,5), (8,4), safety (0,13).
- Labels: R or B rusher, M middle, CB-L, CB-R, S (S1/S2).

**Pressure presets:** Mike, Edge, Double Dog, Green Dog (defender on C starts 7+ yd, rushes unsignalled if C stays in), Sim (three show depth, one rushes).

**Situation presets:** opponent at own 5 → Man or 1; 3rd/4th short → Duo Man or Duo 2; 3rd/4th long → 3 or Tri; no-run zone and 1-pt try → 4 or Man with a robber; 2-pt try → contain plus match zone; end of half → 3 or 4; overtime → pressure early, zone when close.

---

## 13. Advice panel

| Defense shows | Suggest | Weak spot |
|---|---|---|
| Man / Cover 0 | mesh, slant, drive, bunch or stack, double moves | No help, little time |
| Cover 1 | mesh, drive, outs, double moves away from safety | Crossers, 1-on-1 outside |
| Cover 2 | smash, scissors, verts, flood | Sideline hole at 12–15 yd, deep middle |
| Cover 3 / 1-3-1 / no rush | flood, snag, stick, dagger, curl | Flats, seams |
| Cover 4 | stick, levels, jet or toss | Underneath |
| 2-2 Box | levels, drive, verts | Middle |
| Tri (3-1) | spread formations, verts | Deep outside |
| 2 blitzers | slant, hitch, jet, sprint away, C hot | Space behind the rush |

Also show: motion test (a defender follows = man; defenders bump over = zone), and the QB checklist (count deep, count hands, check leverage, check motion, confirm on the key defender, throw or throw away).

---

## 14. Outputs

**Play card (A5 or 2 per A4):** number, full call, family, situation, built to beat, weak against, diagram, assignment per player, QB pre-snap read and progression, hot, escape, counter play, coaching points, self-scout totals.

**Wristband numbers** (editable): 10s openers/base, 20s man beaters, 30s zone beaters, 40s runs, 50s no-run/red zone/1-pt, 60s 2-pt and goal line, 70s hurry-up, 80s tricks, 90s hot plays (one per formation). Assign the next free number; warn when a range is full or a number repeats.

**Wristband print:** QB band with full calls; optional receiver bands with only that player's route; optional Blue/Red/White columns with shuffled numbers for the same plays; default 3 columns × 8 rows; physical size set in mm.

**Call sheet:** script (6–8), own 5 to midfield, 4th at midfield, score phase, no-run zone / 1-pt, 2-pt, hurry-up, tricks, hot sheet, by coverage, overtime (4-play series + 3 tries), defense calls.

**Files:** playbook JSON export/import (format in section 11); PNG/SVG per diagram. Print output is generated in the browser.

---

## 15. Technical approach [P]

- TypeScript, built with Vite into static files; SVG field (sharp in print, easy to drag); no server and no database.
- App repository layout: `src/`, `src/data/`, `tests/`, `docs/`, `.github/workflows/deploy.yml`.
- Formations, routes and concepts live in data files copied from the JSON blocks above, not in UI code.
- Pure functions with tests: `resolveFormation`, `numberReceivers`, `resolveConcept`, `buildPaths`, `formatCall`, `parseCall`, `serializePlaybook`, `mergePlaybooks`.

## 16. Build milestones

0. Both repositories, test and deploy workflow, empty page live on GitHub Pages.
1. Field, formations, mirroring, modifiers, numbering.
2. Playbook file: format, export/import, GitHub connect, load, save, conflict handling.
3. Routes, digit calls, the 12 concepts, motion, tags, manual editing.
4. Playbook screen, play cards, wristband, call sheet, print, history and restore.
5. Runs and exchanges, defense designer, advice panel, self-scout.

---

## 17. Acceptance tests

1. `Deuce Right – Mesh`: Z corner, Y drag at 2, X drag at 3, C seam.
2. `Trips Right – Mesh`: Z corner, Y drag, X seam, C drag at 3.
3. `Deuce Right – Stick`: C runs flat. `Trips Right – Stick`: X runs flat, C sits.
4. `Bunch Right – 6-2-9`: X dig, Y slant, Z go, C sit.
5. `Stack Right` numbering: Y = S1, Z = S2, X = B1.
6. Mirroring twice returns the original play.
7. Saving the same playbook twice without changes produces identical text.
8. Changing one play and saving creates one commit whose diff touches only that play.
9. Every concept resolves in all 6 formations, both sides, with no player lacking a job.
10. `Gun Right – Drive`: Y's shallow crosses 3.5 yd beyond the line, not behind it.
11. If the file changed on GitHub after loading, saving loses neither side's changes.
12. Restoring an old version adds a commit and keeps the history.
13. The token appears in no file, URL or export.

## 18. Open points (defaults apply until changed)

| Question | Default |
|---|---|
| GitHub account or organization, and repository names? | This repo: `playbook-creator`; users bring their own data repo |
| Ball always in the middle? | Yes; no field/boundary calls |
| UI language | English |
| One coach or shared editing? | One editor; others need their own GitHub access and token |
| Hot rule from 1 or 2 blitzers? | 2 |
| Coordinates and route shapes | As above; review on screen after milestone 3 |
