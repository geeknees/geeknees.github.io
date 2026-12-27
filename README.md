# geeknees.github.io

Entry page for <https://geeknees.com/>. Static files, published with GitHub Pages from `main`. GitHub Pages serves the committed files as they are.

The page is a WebGL2 landscape that moves from dawn to night as you scroll. Each place stands for one site:

- The lanterns on the mountain trail are the posts of [Web日記](https://nikki.geeknees.com/), one lantern per post, oldest at the bottom.
- The colors of the terraced fields are the subjects of まなびコモンズ.
- The three rivers are the three fields of study in experimental commons.

## Files

- `assets/world.js` generates the terrain and places objects. `assets/worker.js` runs it off the main thread.
- `assets/shaders.js` holds the GLSL, and `assets/main.js` handles rendering, the camera, and labels.
- `assets/posts-*.json` are the saved post lists, one per language. The page adds newer posts from the diary's `llms.txt` when it can.
- `assets/score.js` composes the music in the browser, and `assets/sound.js` is its switch. Music is off by default.
- `assets/analytics.js` loads Google Analytics on geeknees.com only. `privacy/index.html` explains what it collects.
- `tools/pages.mjs` writes the English (`/`), Japanese (`/ja/`), and Chinese (`/zh/`) pages and `sitemap.xml`. Edit text there, then run `node tools/pages.mjs`.
- `assets/fonts/` holds subsets with only the characters in use: Gloock, Kaisei Tokumin, Noto Serif SC, Instrument Sans, and Zen Kaku Gothic New, all under the SIL Open Font License (`assets/fonts/OFL-*.txt`). New characters fall back to system fonts until the subsets are rebuilt.

Without WebGL2 the page shows the same text and links on a plain background. With reduced motion turned on, the scene stays still.

## Preview

```sh
python3 -m http.server 4199 --bind 127.0.0.1
```
