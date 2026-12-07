# LINGUO
browser-based historical linguistics simulator built with plain html, css, javascript modules, svg, and indexeddb

![LINGUO overview screen](screenshots/overview.png)
lets you generate a parent language from phonology and syllable rules, split regional dialects, step sound and meaning changes across generations, trace word lineages on an svg family tree, and save full histories locally.
> if you just want to run the engine tests or inspect a saved json envelope, jump to the end


# Motive
- wanted to see how phonetic context matching, semantic drift, and lexical replacement behave over dozens of generations when every random draw is deterministic
- stores full generation snapshots and ancestor pointers in indexeddb so splits, borrowings, and divergence calculations come from actual recorded history
- runs completely in the browser with vanilla es modules and zero build step or backend server


# How to Run/Test
## Run & Build locally
1. clone the repository and enter the folder
```
git clone https://github.com/sparsh101sparsh/linguo.git
cd linguo
```
2. start any static file server from the repo root (needed so es modules load properly)
```
python3 -m http.server 8000
```
3. open http://localhost:8000 in your browser
4. run the engine and serialization regression tests with node (tested on node v24)
```
node --test tests/engine.test.mjs
```
### Note
- opening index.html directly over `file://` fails because browsers block es module imports outside http
- projects, summary catalog entries, and the active project pointer live inside browser indexeddb under the `linguo` database (version 1), while light/dark theme preference lives in localstorage under `linguo.theme`
> to wipe all saved language projects cleanly in devtools, clear site data for localhost or delete the `linguo` indexeddb database
## Flow
1. click Load example project in Overview to create Proto-Mavira with two forked regions (North Valley and Coast) already simulated through generation 6
2. open Simulation to add ordered phonetic sound rules, tweak semantic drift and replacement percentages, or fork more regional populations
![LINGUO simulation panel](screenshots/simulation.png)
3. open Family Tree or Language Comparison to zoom/pan the svg ancestry graph, inspect milestones, or compare shared roots between any two snapshots
![LINGUO svg family tree](screenshots/family.png)
![LINGUO language comparison](screenshots/comparison.png)


# Features
### Implementation of Simulation Engine
- Phonology & Vocabulary : generates 1 to 3 syllable forms per word from space-separated vowel, consonant, and optional diphthong inventories plus allowed syllable templates (`CV`, `CVC`, `V`, `VC`, `CCV`, `CVCC`) and comma-separated `CC` consonant cluster pairs
- Sound Change : ordered phonetic rules (`replace`, `final-vowel`, `cluster`, `unstressed`) with context checks (`any`, `intervocalic`, `initial`, `final`, `coda`), start generation filters, and per-step rule probabilities
- Semantic Drift & Coinage : shifts word meanings along configurable transitions (`Broadening`, `Narrowing`, `Metaphor`, `Association`, `Replacement`) while preserving original meanings and issuing fresh root ids on lexical replacement
- Dialects & Contact : splits up to 16 regions from any snapshot, computes borrowings from a partner region's previous generation scaled by `contact * (1 - isolation)`, and flags a snapshot as a daughter language once form or root divergence hits 35 percent
- SVG Family Tree : filters milestones (root, split parents/children, first daughter milestone, current tips, selected node), lays them out on an interactive svg canvas with zoom and drag pan, and links directly to simulation and comparison
- Word History & Comparison : follows stable word ids backwards through ancestor snapshots to inspect pronunciation, root ids, sound changes since the lowest common ancestor, and shared cognates
- Experiments : holds the parent root vocabulary fixed while sweeping seed, generations (1 to 150), populations (1 to 8), isolation, contact, and change rates up to 12 saved trials
- Project Transfer & Storage : serializes complete histories into version 1 json (`format: "linguo", version: 1`, 128 MiB limit) and persists projects sequentially in indexeddb
## Simulation Bounds & Rules
- population size : up to 2000 words per generation, max 16 regions, max 300 generations, max 360000 stored word snapshots, max 240000 recorded change events
- sound tokens : 1 to 8 unicode letters/combining marks or ipa length/aspiration modifiers (`ː ˑ ʰ ʲ ʷ ʼ`), separated by dots across up to 12 syllables
- experiment sweep : saved runs reproduce identically when replayed because draws hash `(seed, phase, generation, regionId, wordId)`
## Routes
- `#overview` -> inspect summary stats, active regional snapshots, or load the Proto-Mavira example
- `#generator` -> configure phonology inventory, seed, word order (`SOV`, `SVO`, `VSO`), plural marker (`suffix`, `prefix`, `particle`), and edit root words before simulation begins
- `#simulation/<snapshotId>` -> advance 1 or 10 generations, toggle automatic ticking, adjust global rates, and add phonetic, semantic, or regional dialect rules
- `#family/<snapshotId>` -> pan and zoom the svg ancestry tree and inspect recorded parent/daughter links
- `#words/<snapshotId~wordId>` -> trace a single word id from generation 0 through every sound, meaning, coinage, and borrowing event
- `#comparison/<snapshotId>` -> compare any two snapshots side by side for pronunciation match, shared roots, common ancestor, and recent sound shifts
- `#experiments` -> run and compare reproducible parameter sweeps without overwriting the main timeline
- `#history` -> filter recorded change events by kind (`Sound`, `Meaning`, `Coinage`, `Split`, `Borrowing`, `Divergence`) and region
- `#settings` -> switch dark/light theme, manage saved indexeddb projects, or validate and import/export `.json` histories
## Project Files
- index.html -> shell layout and stylesheet links
- css/style.css, css/layout.css, css/components.css, css/tree.css -> dark/light theme tokens, sidebar shell, controls, and svg tree viewport
- js/app.js -> central state loop, hash router, debounced indexeddb write queue, and automatic run timer
- js/utilities.js -> dom builders, seeded 32-bit prng (`xmur3`/`mulberry32`), form helpers, and paginated tables
- js/phonology.js, js/vocabulary.js, js/language-generator.js -> token validation, syllable generator, root lexicon editor, and generator form
- js/sound-change.js, js/semantic-drift.js, js/dialect-engine.js -> phonetic rules, semantic transitions, lexical replacement, and borrowing/divergence checks
- js/generation-engine.js, js/simulation.js, js/experiment-engine.js -> snapshot step advance, simulation controls, and reproducible trial runner
- js/family-tree.js, js/word-history.js, js/language-comparison.js, js/history-manager.js -> svg ancestry tree, word tracer, cognate comparator, and event log filter
- js/storage.js, js/project-format.js, js/settings.js, js/overview.js -> indexeddb store, strict json schema validator, settings/import ui, and Proto-Mavira loader
- tests/engine.test.mjs -> 6 regression tests covering thousand-word generation, syllable-boundary rules, meaning preservation, dialect splits/borrowing, seeded experiments, and json validation


# Future Versions
- custom phonetic feature classes (such as voiced stops or back vowels) so one sound rule can target natural classes instead of single tokens
- custom export view for printable etymological dictionaries alongside the full json archive
- side-by-side timeline chart showing lexical divergence percentages across regions over generations


## Resources
https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
https://developer.mozilla.org/en-US/docs/Web/SVG
https://nodejs.org/api/test.html


# AI Use
- used to learn and simplify seeded deterministic hashing, svg pan/zoom matrix transforms, and indexeddb write queuing
- used some code snippets here and there in code, mainly for strict recursive schema checks in project-format.js and boundary assertions in engine.test.mjs


# Some Example Data & Tests
minimal valid export header (`format: "linguo", version: 1`) verified by the project loader
```
{
  "format": "linguo",
  "version": 1,
  "project": {
    "id": "proto-demo",
    "createdAt": 1700000000000,
    "config": {
      "name": "Proto-Mavira",
      "seed": "mavira-demo",
      "size": 24,
      "years": 25,
      "order": "SOV",
      "plural": "suffix"
    },
    "rates": { "sound": 1, "semantic": 0.15, "replacement": 0.025, "intensity": 1 }
  }
}
```

# Running the regression tests
```
node --test tests/engine.test.mjs
# pass 6, fail 0
```
