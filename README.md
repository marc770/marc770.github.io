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
  js/main.js          loads the questions, starts the quiz and the loop; SWE/ENG buttons, /llm
  js/i18n.js          the page's words in Swedish (default) and English
  js/quiz/quiz.js     the quiz: 60-second timer, answering, skipping
  js/quiz/blanks.js   the answer as blanks (_ A _ _ _), with letters shown as time runs out
  js/quiz/npc.js      NPC players: characters, scripted lines, the no-spoilers check
  js/quiz/llm.js      optional in-browser language model for the NPCs (WebLLM, /llm)
  js/quiz/translate.js  English → Swedish for the model's NPC lines (Transformers.js)
  js/quiz/questions.js  loads questions, picks random topics, checks answers
  js/quiz/segments.js the seven-segment timer digits (SVG)
  js/quiz/stats.js    records every question's result; the /stats panel
  js/ui.js            helper to add things to the overlay slots
  js/engine/
    loop.js           fixed 60 Hz update + render each frame
    screen.js         keeps the canvas sharp and the size of the window
    input.js          keyboard + touch/mouse for a canvas game (not used by the quiz)
  data/questions.json hand-written questions, in English and Swedish
  data/countries.min.json  country data from the npm package countries-list (MIT)
  sw.js               makes visits use the latest files (see below)
  favicon.svg
```

### The quiz

The quiz is in Swedish by default. The **SWE / ENG** buttons in the top right
corner switch language. The choice is saved in the browser, and switching starts
a new question in the other language.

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
| `/llm`   | NPCs write their own lines with a small in-browser language model (see below) |
| `/help`  | lists the commands |

### NPC players (experimental)

NPCs are characters with quirks who chat along with you. None of them is any
good at the quiz: some post wrong guesses, others post reactions and vague
hints, so they work as extra hinters. Every reply in the feed shows who sent
it: `You: Oslo`, or `Kyle 🤖: Lyon. Obviously.` for an NPC.

| NPC | Quirk |
|-----|-------|
| Kyle 🤖  | overconfident; always sure, always wrong (wrong guesses, marked ✗) |
| Saga 🤖  | cheerful and confused; guesses something related but wrong |
| Mira 🤖  | speaks in riddles; drops vague clues (vowels, first and last letter) |
| Bosse 🤖 | grumpy; complains about the question, sometimes lets a hint slip |

Two NPCs join by default; add `?npcs=0` to `?npcs=4` to the address for
fewer or more. NPCs never give the answer away: any line that contains it,
a word containing it, or a word one or two letters off ("Rudolf" for
Rudolph) is dropped (`leaks()` in `js/quiz/npc.js`).

**Scripted or language model.** By default the NPCs use scripted lines. Type
`/llm` (or add `?llm` to the address) and they write their own lines with a
small language model running in your browser:
[WebLLM](https://webllm.mlc.ai/) (Apache-2.0) with Qwen2.5 0.5B Instruct
(Apache-2.0). It needs a browser with WebGPU (recent Chrome or Edge,
Safari 26). The model is about 290 MB, downloaded once from Hugging Face and
then kept by the browser; it runs in a Web Worker (`js/quiz/llm-worker.js`).
`/llm off` goes back to scripted lines. `/llm <model id>` or `?llm=<model id>`
tries another model from WebLLM's list, for example
`Llama-3.2-1B-Instruct-q4f16_1-MLC` (bigger and a bit smarter, but under
Meta's Llama licence). Model lines that are empty, repeated or off-task are
swapped for a scripted line.

**In Swedish**, the model still writes English (it is much better at it), and
each line is translated by a second small model: Helsinki-NLP's
[opus-mt-en-sv](https://huggingface.co/Helsinki-NLP/opus-mt-en-sv)
(Apache-2.0), run by [Transformers.js](https://huggingface.co/docs/transformers.js)
(Apache-2.0) in a Web Worker (`js/quiz/translate-worker.js`). It is about
105 MB, downloaded once when `/llm` is used in Swedish, and runs on
WebAssembly, so it needs no WebGPU. A line takes 30–150 ms. The no-spoilers
check runs on the English line and on its translation, against the answer in
both languages. Short fragments such as names are translated inside a
sentence ("It is Lindberg."), because on their own the model invents words.
Until the translator is ready, the NPCs use their scripted Swedish lines.

Add questions to `data/questions.json`:

```json
{ "topic": "Space", "q": "Which planet is closest to the Sun?", "a": "Mercury",
  "sv": { "q": "Vilken planet ligger närmast solen?", "a": "Merkurius" } }
```

`a` is the one answer. Players see it as blanks, so write it exactly as it
should be typed, without spaces. `sv` is the same question in Swedish; a
question without it is only asked in English. When a question doesn't work in
Swedish ("How do you say thank you in Swedish?"), ask something else and add
`"adapted": true`, so the NPC language model is given the Swedish question
instead of the English one. Topics are written in English; their Swedish
names are in `js/i18n.js`. The quiz texts are translated by hand, not by a
model, because the answers must match the blanks exactly. The Capitals and Countries topics are generated from
`data/countries.min.json`, which comes from the
[countries-list](https://www.npmjs.com/package/countries-list) npm package
(MIT, see `data/countries-list.LICENSE.txt`). Only capitals and country names
without spaces are used, and questions that give away their own answer ("the
capital of Djibouti") are skipped. In Swedish, country names come from the
browser (`Intl.DisplayNames`) and capitals from a short list of Swedish names
(Köpenhamn, Helsingfors, Moskva…) in `js/quiz/questions.js`.

The UI overlay has slots (`top-left`, `top`, `top-right`, `question`,
`center`, `bottom`) for more UI. Taps go through the overlay to the
canvas, except on links, buttons, inputs and elements with `data-interactive`.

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
