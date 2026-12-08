# marc770.github.io

A quick quiz (prototype), published at **https://marc770.github.io/**.

GitHub Pages serves the `docs/` folder of `main`. There is no build step:
plain HTML, CSS and JavaScript modules. Push to `main` and the site updates
within a minute or two.

## Run it locally

```sh
python3 -m http.server 8000 --directory docs
```

Then open http://localhost:8000. Use a local server, not `file://`, because
browsers block JavaScript modules from files.

## What's where

```
docs/
  index.html          the quiz window: a background canvas + an HTML UI overlay with slots
  css/game.css
  js/main.js          loads the questions, starts the quiz and the loop
  js/quiz/quiz.js     the quiz: 60-second timer, answering, skipping
  js/quiz/blanks.js   the answer as blanks (_ A _ _ _), with letters shown as time runs out
  js/quiz/npc.js      NPC players (bots) that guess along with you
  js/quiz/questions.js  loads questions, picks random topics, checks answers
  js/quiz/segments.js the seven-segment timer digits (SVG)
  js/quiz/stats.js    records every question's result; the /stats panel
  js/ui.js            helper to add things to the overlay slots
  js/engine/
    loop.js           fixed 60 Hz update + render each frame
    screen.js         keeps the canvas sharp and the size of the window
    input.js          keyboard + touch/mouse for a canvas game (not used by the quiz)
  data/questions.json hand-written questions
  data/countries.min.json  country data from the npm package countries-list (MIT)
  qr/                 helper page: makes a Christmas QR code that links to the game
  lib/qrcode.js       QR code encoder (no dependencies)
  lib/vendor/         jsQR, used by the helper page to check that codes scan
  sw.js               makes visits use the latest files (see below)
  favicon.svg
```

### The quiz

The page opens straight into a question. A digital-style timer at the top
counts down from 60, with the question in a bar under it. Under the question,
the answer is shown as blanks, one per letter, with its length the way
crosswords write it: `_ _ _ _ _ (5)`, or `_ _ _ _ - _ _ - _ _ _ _ _ _ (4-2-6)`
for Port-au-Prince. Hyphens and apostrophes are shown from the start. With
30, 20 and 10 seconds left, one random letter is filled in (`_ A _ _ _`), but
never more than a third of the letters, so answers of 1 or 2 letters get no
help. When the question ends, the whole answer fills in. Replies are posted
to a feed with an `hh:mm:ss:mmm` timestamp: the newest at the bottom, older
ones moving up and fading out just before they reach the question. Type the answer
and press Enter, or skip. When time runs out, the quiz shows the answer and
moves on.

Each new question comes from a random topic, never the same topic twice in a
row. Within a topic, every question is used before any repeats. Each question
has exactly one answer, mostly a single word, and you must spell it the way the
blanks show. Case, accents, spaces and punctuation are ignored, for example
"brasilia" and "portauprince" count. Typos do not, but a guess that is one
letter off (one letter wrong, missing or extra) is marked "close" in yellow.
Answers under 3 characters never show "close".

Every finished question is recorded: topic, result (correct, skipped or
time's up), seconds used, wrong guesses (and how many were close) and letters revealed. The record is saved in the
browser's localStorage, so all-time stats survive reloads. Nothing is shown
on screen until you ask. Type these commands in the answer box:

| Command  | What it does |
|----------|--------------|
| `/stats` | shows this session and all-time stats (the quiz pauses; Esc closes) |
| `/reset` | clears the recorded stats |
| `/name Alex` | sets the name shown on your replies (saved in the browser; "You" until set) |
| `/npc`   | sends the NPCs away, or brings them back |
| `/qr`    | opens the Christmas QR helper page |
| `/help`  | lists the commands |

### NPC players (experimental)

NPCs are bots with made-up names that guess along with you. Every reply in the
feed shows who sent it: `You: Oslo`, or `Kyle 🤖: Bergen` for an NPC. Wrong
NPC guesses are shown as they are. Right and close ones are hidden ("got it",
or dots marked close), so they don't give the answer away. If an NPC gets
there first, your "Correct!" line says so. There is one NPC by default; add
`?npcs=0` to `?npcs=4` to the address for none or more.

An NPC's brain is any object with `guess({ topic, q, pattern, timeLeft, tried })`
that returns a guess, or a Promise of one. `pattern` is the blanks as the
player sees them, such as `_ A _ _ _`. The brain for now is a scripted stand-in
(`scriptedBrain` in `js/quiz/npc.js`) that peeks at the answer. A small
language model running in the browser can take its place with the same shape.

Add questions to `data/questions.json`:

```json
{ "topic": "Space", "q": "Which planet is closest to the Sun?", "a": "Mercury" }
```

`a` is the one answer. Players see it as blanks, so write it exactly as it
should be typed, without spaces. The Capitals and Countries topics are generated from
`data/countries.min.json`, which comes from the
[countries-list](https://www.npmjs.com/package/countries-list) npm package
(MIT, see `data/countries-list.LICENSE.txt`). Only capitals and country names
without spaces are used.

The UI overlay has slots (`top-left`, `top`, `top-right`, `question`,
`center`, `bottom`) for more UI. Taps go through the overlay to the
canvas, except on links, buttons, inputs and elements with `data-interactive`.

### The QR helper (`/qr/`)

It isn't linked from the quiz. Open https://marc770.github.io/qr/ or type `/qr` in the answer box.

The helper page makes festive codes with colour themes, baubles in the corners,
a picture in the middle, a card or gift-tag frame, and a caption. You can
download them as PNG or SVG, or print 1, 4 or 9 per A4 page. It defaults to the
game's address. Every design reads its own code back in the browser, using the
built-in `BarcodeDetector` or jsQR as a fallback, so you can see that it scans
before you print. A code with a centre picture always uses error correction
level H.

## The old site

The previous site (Vite + Lit audio viewer, KLIRR/Inräknad demos) is kept at
the tag **`klirr-final`**:

```sh
git checkout klirr-final   # look around; `git checkout main` to come back
```

## Fresh files after a deploy

GitHub Pages lets browsers reuse files for 10 minutes, so right after a deploy
a visitor could see the old version, or new HTML with old CSS and JS.
`docs/sw.js` is a small service worker, registered by `js/main.js`, that asks
the server for every file again on each visit. Unchanged files only cost a
quick "not modified" answer. The first visit after this was added can still be
stale once; after that, the next visit or reload shows the latest deploy.

The old site was an installable app with its own service worker at `/sw.js`
that kept its pages in a cache. The new `sw.js` replaces it in browsers that
still have it, deletes the old caches and reloads the page. Keep the file at
that path.
