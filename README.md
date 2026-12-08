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
  js/quiz/npc.js      the Npc class: when an NPC speaks, its prompt
  js/quiz/hint.js     the hint button: ready-made hints, then the model's
  js/quiz/banter.js   NPCs answering your posts: is it an answer or chat, who replies
  js/quiz/characters.js  the NPC cast: one character sheet per NPC
  js/quiz/llm.js      the in-browser language model for NPCs and hints (WebLLM, /llm)
  js/quiz/loading.js  the loading screen: the NPCs wake up while the model loads
  js/quiz/translate.js  English → Swedish for the model's NPC lines (Transformers.js)
  js/quiz/questions.js  loads questions, picks random topics, checks answers, the no-spoilers check
  js/quiz/segments.js the seven-segment timer digits (SVG)
  js/quiz/stats.js    records every question's result; the /stats panel
  js/quiz/topic-menu.js  the topic menu that opens from the topic panel
  js/ui.js            helper to add things to the overlay slots
  js/engine/
    loop.js           fixed 60 Hz update + render each frame
    screen.js         keeps the canvas sharp and the size of the window
    input.js          keyboard + touch/mouse for a canvas game (not used by the quiz)
  data/questions.json hand-written questions with hints, in English and Swedish
  data/countries.min.json  country data from the npm package countries-list (MIT)
  data/country-facts.json  facts for the country questions' hints, from Wikidata (CC0)
  sw.js               makes visits use the latest files (see below)
  favicon.svg
```

### The quiz

The quiz is in Swedish by default. The **SWE / ENG** buttons in the top right
corner switch language. The choice is saved in the browser, and switching starts
a new question in the other language (the game goes on).

**A game is one topic, and 5 correct answers win it.** Each game draws a
topic at random (never the last game's). The topic panel in the top left
corner shows the topic and five dots, one filled for each correct answer. The
score panel under the language buttons shows the game's wrong guesses (**Fel**)
and the average time of the correct answers (**Snitt**). After the fifth
correct answer, a summary shows the time played, wrong guesses, average and
fastest answer (and missed questions, if any); **Nytt ämne** (New topic), the
button next to the answer box or Enter starts the next game. The timer waits
while the summary is open.

**To choose the topic**, click the topic panel (it has a small ▾) or **Välj
ämne** (Choose topic) in the summary. A short list opens with **Slumpa ämne**
(Random topic) and every topic; the current one has a ✓. Picking one starts a
new game with that topic. If you already have correct answers in the game, the
list says it starts over. Esc or a click outside closes the list; the arrow
keys move in it. Within a game, a question you answered correctly
does not come back; missed ones come back once the topic's other questions are
used. Every topic has 10 to 12 questions (Capitals and Countries have
hundreds).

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

**Hints.** The 💡 **Tips** (Hint) button next to **Skicka** posts a hint to
the feed in yellow; so does typing `?` or `/tips` (`/hint`) in the answer
box. A hint is not a wrong guess, but the summary counts them. Up to 3 per
question, from vague to nearly there. A hint is a clue about the meaning,
never about the answer's letters or length: the blanks show those.

Most hints are ready-made, so they come at once and need no model:

- Each hand-written question has three in each language (`hints` in
  `data/questions.json`), such as "It sailed from Plymouth in England." for
  the Mayflower, or "Start from 7 × 7 = 49 and add one more 7." for 7 × 8.
- The country questions get theirs from data (`data/country-facts.json`):
  for a capital its population, height above the sea, the river or sea it
  lies by, or what its name means ("Its name means 'eastern capital'."); for
  a country its continent, a language and some neighbours. Some have fewer
  than three.

When a question's ready-made hints run out, the language model (see below)
writes the next one while "…" shows: Gemma in Swedish itself, a Qwen model
in English for the translator. A written hint is dropped if it gives the
answer away (the same check as the NPCs, plus number words: "five" for 5),
talks about letters, mostly repeats the question, or has a sum that is
wrong ("7 × 8 = 54"). Without the model, a question has only its
ready-made hints. Ready-made hints go through the same no-spoilers check.

Each question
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
| `/tips`, `/hint` or `?` | a hint (the same as the 💡 button) |
| `/llm`   | NPCs write their own lines with a small in-browser language model (see below); `/llm off` stops it |
| `/help`  | lists the commands |

### NPC players (experimental)

NPCs are characters with quirks who chat along with you. None of them is any
good at the quiz: some post wrong guesses, others post reactions and vague
hints, so they work as extra hinters. Every reply in the feed shows who sent
it: `You: Oslo`, or `Kyle 🤖: Lyon. Obviously.` for an NPC.

| NPC | Quirk |
|-----|-------|
| Kyle 🤖  | overconfident; always sure, always wrong (wrong guesses, marked ✗), brags about quiz titles he made up |
| Saga 🤖  | cheerful and scatterbrained; guesses something related but wrong, thinks about snacks and her cat |
| Mira 🤖  | fortune teller; speaks in riddles, reads the stars, drops vague clues (vowels, first and last letter) |
| Bosse 🤖 | grumpy old man; complains about the question, young people and technology, sometimes lets a hint slip |
| Nils 🤖  | long-winded retired professor; fun facts and anecdotes about old colleagues, never the answer |
| Pixel 🤖 | polite robot; computes out loud, gives a (low) confidence score, takes idioms literally |

Two random NPCs join by default; add `?npcs=0` to `?npcs=6` to the address
for fewer or more. Each NPC has its own colour in the feed.

**They answer you** (`js/quiz/banter.js`). A post that is not the right answer
is either an answer (wrong: marked ✗ and counted) or chat: a greeting or
"no idea" ("hej", "lol", "ingen aning"), keyboard mashing ("asdfgh"), only
emoji, a sentence much longer than the answer, or a question to the chat.
Chat is shown without ✗ and does not count as a wrong guess. When you chat,
an NPC always answers and tries to get you back to the quiz; after three chat
posts in a row on one question, they tell you off. Name an NPC ("Kyle du är
dum") and that NPC answers. After a wrong answer an NPC answers about one time
in three, after a close one more often, and after a right one half the time
(at most one such reply per 6 seconds). With the language model on, the NPC
writes its reply (it is not told the answer, and the reply goes through the
same no-spoilers check); without it, and after right or close answers, it
picks a reply from its sheet.

**Adding a character.** Each NPC is an `Npc` (`js/quiz/npc.js`) made from a
character sheet in `js/quiz/characters.js`: a name, a colour, a style (`guess`,
`hint`, `react` or `fact`), a personality, per language two example lines in
the character's voice and two example replies to the player, WebLLM chat
settings (such as `temperature`) and scripted lines and replies in Swedish and
English. Add a sheet and the character joins the cast;
nothing else changes. This follows the idea of
[WebLLM Chat](https://chat.webllm.ai/)'s templates (a name plus context
messages). With the language model on, each line is one chat request: a system
message with the personality, the two example questions with the character's
example replies, and then the real question with its secret answer. Small
models copy a voice from examples much better than from a description.

NPCs never give the answer away: any line that contains it, a word containing
it, or a word one or two letters off ("Rudolf" for Rudolph) is dropped
(`leaks()` in `js/quiz/questions.js`).

**Language model.** In a browser with WebGPU (recent Chrome or Edge,
Safari 26), the NPCs write their own lines and replies, and the hint button
the hints a question has no ready-made ones for, with a small language model that runs in the browser:
[WebLLM](https://webllm.mlc.ai/) (Apache-2.0), in a Web Worker
(`js/quiz/llm-worker.js`). The model depends on the device
(`modelChoices()` in `js/quiz/llm.js`):

- Computers with 8 GB of memory or more: Gemma 4 E2B (Apache-2.0), about
  2.8 GB to download and 3.4 GB of graphics memory. It writes good Swedish
  itself, so it needs no translator.
- Computers with less memory (`navigator.deviceMemory`, which only Chrome and
  Edge report), or when Gemma does not load (too little graphics memory, say):
  Qwen3 1.7B (Apache-2.0), about 1 GB and 2 GB of graphics memory.
- Phones and tablets: Qwen3 0.6B (Apache-2.0), about 350 MB.

Without WebGPU, the NPCs use scripted lines. Model lines that are empty,
repeated or off-task are swapped for a scripted line.

The model starts loading as soon as the page opens, with a **loading screen**
(`js/quiz/loading.js`). It shows no technical details: the NPCs of the game
sleep as small robot faces, a ring in each NPC's colour fills as the model
loads, and they wake up one by one ("NPC:erna vaknar" … "NPC:erna är vakna!").
Below are the percentage, on the first visit "Första gången tar det en stund."
("The first time takes a while."), and **Spela direkt** (Play now), which
closes the screen while loading goes on (the NPCs use scripted lines until the
model is ready, and the feed says "NPC:erna vaknar… 42 %"). The question waits
while the screen is open. With `prefers-reduced-motion`, nothing moves but the
rings. Errors go to the browser console, not the feed.

The first time, the model is downloaded from Hugging Face (Gemma 4 E2B: about
2.8 GB; Qwen3 1.7B: about 1 GB, plus the 105 MB translator in Swedish; 0.6B:
about 350 MB, plus the translator). WebLLM then keeps it in the
browser's Cache Storage, so later visits load it from there in a few seconds.
`/llm off` turns the model off for good (localStorage `quiz:llm`), also during
a download, and `/llm` turns it on again (a stopped download picks up where it
stopped). `?llm=<model id>` loads another model, `?llm=off` skips it.

**Does it fit?** Before downloading, the page checks the browser's storage
quota (`navigator.storage.estimate()`). Chrome and Edge give a site a large
share of the disk, and Safari up to 60% of it, but some browsers give only
1 GB. The page loads the first model of the device's list that fits; if none
fits, the NPCs use scripted lines and the feed says so.
Once loaded, the page asks the browser to keep the model when space runs low
(`navigator.storage.persist()`). Browsers may still clear it, for example
Safari after some weeks without a visit; then it is downloaded again.

`/llm <model id>` or `?llm=<model id>` tries another model from WebLLM's list.
Bigger models write better lines but take longer to download. These models
were tried on the six characters (4 questions × 6 characters, English, Chrome
on an Apple M-series Mac, one run each); a line is usable when it is on-task
and gives nothing away:

| Model id | Licence | Download | Time per line | Usable lines |
|----------|---------|----------|---------------|--------------|
| `Qwen2.5-0.5B-Instruct-q4f16_1-MLC` | Apache-2.0 | 290 MB | 0.3 s | 13 of 24 |
| `Qwen3-0.6B-q4f16_1-MLC` (phones, tablets) | Apache-2.0 | 350 MB | 0.4 s | 18 of 24 |
| `gemma3-1b-it-q4f16_1-MLC` | Gemma Terms of Use | 600 MB | 0.5 s | 22 of 24 |
| `Llama-3.2-1B-Instruct-q4f16_1-MLC` | Llama 3.2 Community License | 710 MB | 0.5 s | 20 of 24 |
| `Qwen2.5-1.5B-Instruct-q4f16_1-MLC` | Apache-2.0 | 880 MB | 0.7 s | 22 of 24 |
| `SmolLM2-1.7B-Instruct-q4f16_1-MLC` | Apache-2.0 | 970 MB | 0.7 s | 21 of 24 |
| `Qwen3-1.7B-q4f16_1-MLC` (default) | Apache-2.0 | 980 MB | 0.7 s | 23 of 24 |

The 0.5B model often names the answer, so many of its lines are dropped. The
bigger models stay in character and their hints are mostly useful. Gemma 3 and
Llama come with their makers' own terms (a use policy to follow; Llama also
asks for "Built with Llama" to be shown), so the site only uses Apache-2.0
models by default; Gemma 4 is Apache-2.0. Qwen3 models are run with thinking
turned off; Gemma 4 does not think unless asked.

A second round compared bigger Apache-2.0 models for hints and Swedish:
12 questions with a hint in English and one written directly in Swedish, and
24 Swedish replies to player posts ("hej hej", "asdfghjk", "Kyle du är dum",
a wrong answer; 4 characters). A leak is a line that names the answer; the
game drops it, so a leak costs a line, not the answer.

| Model id | Download | Leaks: hints in English, in Swedish, replies | Time per line | Swedish written by the model |
|----------|----------|-------|---------------|---------|
| `Qwen3-1.7B-q4f16_1-MLC` | 980 MB | 2 of 12, 6 of 12, 5 of 24 | 0.9 s | poor: broken words and grammar |
| `Qwen3.5-2B-q4f16_1-MLC` | 1.1 GB | 4 of 12, 3 of 12, 3 of 24 | 1.3 s | poor, sometimes Chinese characters |
| `Qwen3.5-4B-q4f16_1-MLC` | 2.4 GB | 1 of 12, 1 of 12, 7 of 24 | 2.5 s | understandable, many grammar errors |
| `gemma-4-E2B-it-q4f16_1-MLC` (computers) | 2.8 GB | 1 of 12, 2 of 12, 0 of 24 | 1.9 s | good, few errors |

Qwen3.5 4B and Gemma 4 E2B get most facts in their hints right; Qwen3 1.7B
often makes them up ("an Austrian general" for Napoleon). Gemma's Swedish is
good enough to skip the translator, so it is the model for computers.

**In Swedish**, Gemma 4 E2B writes Swedish itself. The Qwen models write
English (they are much better at it than at Swedish), and each line is
translated by a second small model: Helsinki-NLP's
[opus-mt-en-sv](https://huggingface.co/Helsinki-NLP/opus-mt-en-sv)
(Apache-2.0), run by [Transformers.js](https://huggingface.co/docs/transformers.js)
(Apache-2.0) in a Web Worker (`js/quiz/translate-worker.js`). It is about
105 MB, downloaded together with a Qwen model in Swedish, and runs on
WebAssembly, so it needs no WebGPU. A line takes 30–150 ms. The no-spoilers
check runs on the English line and on its translation, against the answer in
both languages. Until the translator is ready, the NPCs use their scripted
Swedish lines.

The translator needs some help (`translateLine()` in `js/quiz/translate.js`):

- Lines are translated one sentence at a time; whole lines lost short
  sentences ("Venus. Easy." → "Venus.").
- The NPCs' catchphrases and labels come from a small phrase list, because the
  model gets them wrong: "Easy" → "Lätt", "Beep" → "Pip", "Fun fact:" →
  "Kul fakta:", "Confidence:" → "Säkerhet:" (not "Förtroende"), and leading
  words such as "Wait, …" → "Vänta, …", which it drops.
- Short fragments are translated inside a sentence ("It is Lindberg."),
  because on their own the model invents words ("Sushi? Jag är inte här.").
  A capitalized word that comes back untranslated is tried in lower case
  ("Bees" → "bin"), unless that only garbles it, as for names.
- "?!" is translated as "?" and put back; "2%" becomes "2 %".

Some wrong words remain ("hive" → "havet"), but rarely.

Add questions to `data/questions.json`:

```json
{ "topic": "Space", "q": "Which planet is closest to the Sun?", "a": "Mercury",
  "hints": ["It is the smallest planet in the solar system.", "A year there lasts only 88 Earth days.", "…"],
  "sv": { "q": "Vilken planet ligger närmast solen?", "a": "Merkurius",
    "hints": ["Det är den minsta planeten i solsystemet.", "Ett år där varar bara 88 jorddygn.", "…"] } }
```

`hints` are up to three clues for the hint button, from vague to nearly there.
Leave them out and the model writes the hints instead, when it is loaded.

`a` is the one answer. Players see it as blanks, so write it exactly as it
should be typed, without spaces. `sv` is the same question in Swedish; a
question without it is only asked in English. When a question doesn't work in
Swedish ("How do you say thank you in Swedish?"), ask something else and add
`"adapted": true`, so the NPC language model is given the Swedish question
instead of the English one. Topics are written in English; their Swedish
names are in `js/i18n.js`. A topic needs at least 10 questions in a language
to be drawn for a game (`GOAL * 2` in `js/quiz/quiz.js`). The quiz texts are translated by hand, not by a
model, because the answers must match the blanks exactly. The Capitals and Countries topics are generated from
`data/countries.min.json`, which comes from the
[countries-list](https://www.npmjs.com/package/countries-list) npm package
(MIT, see `data/countries-list.LICENSE.txt`). Only capitals and country names
without spaces are used, and questions that give away their own answer ("the
capital of Djibouti") are skipped. In Swedish, country names come from the
browser (`Intl.DisplayNames`) and capitals from a short list of Swedish names
(Köpenhamn, Helsingfors, Moskva…) in `js/quiz/questions.js`. Their hints
come from `data/country-facts.json`: the capitals' population, height, river
or sea, and neighbouring countries, from [Wikidata](https://www.wikidata.org/)
(CC0), queried once by ISO code. River and sea names that give the capital
away ("Gulf of Riga") were dropped, neighbours are only those on the same
continent (France's border with Brazil is in French Guiana), and what a few
capitals' names mean was written by hand.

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
