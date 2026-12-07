# marc770.github.io

A web game, not written yet, published at **https://marc770.github.io/**.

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
  index.html          the game window: a canvas + an HTML UI overlay with slots
  css/game.css
  js/main.js          sets up the screen, input, UI and loop
  js/game.js          the game: TODO (an empty update/render)
  js/ui.js            helper to add things to the overlay slots
  js/engine/
    loop.js           fixed 60 Hz update + render each frame
    screen.js         keeps the canvas sharp and the size of the window
    input.js          keyboard + touch/mouse; add actions in BINDINGS
  qr/                 helper page: makes a Christmas QR code that links to the game
  lib/qrcode.js       QR code encoder (no dependencies)
  lib/vendor/         jsQR, used by the helper page to check that codes scan
  sw.js               removes the old site's service worker (see below)
  favicon.svg
```

### Making the game

The page is an empty window (full screen on phones, framed on big screens)
with a UI overlay on top. Draw the game in `js/game.js`: `update(dt)` runs
60 times a second and `render(ctx)` draws in CSS pixels
(`view.width` × `view.height`). Read input with `input.isDown('left')`,
`input.wasPressed('action')` and `input.pointer` (`x`, `y`, `down`).

Add UI in the overlay slots in `index.html` (`top-left`, `top-right`,
`center`, `bottom-left`, `bottom-right`), or from code with
`ui.add('top-left', '<span>Score: 0</span>')`. Taps go through the overlay
to the canvas, except on links, buttons, inputs and elements with
`data-interactive`. Remove the TODO box in the `center` slot when the game
exists.

### The QR helper (`/qr/`)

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

That site was an installable app with a service worker at `/sw.js` that cached
its pages. The new `docs/sw.js` replaces that worker in browsers that still
have it: it deletes the old caches, unregisters itself and reloads the page.
Keep the file. If the game ever needs its own service worker, register it at
`/sw.js` too, so it takes over from the old one.
