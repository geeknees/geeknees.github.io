# geeknees.github.io

Entry page for <https://geeknees.com/>. Static files, published with GitHub Pages from `main`. GitHub Pages serves the committed files as they are.

The page is a WebGL2 landscape that moves from dawn to night as you scroll. Each place stands for one site:

- The lanterns on the mountain trail are the posts of [Web日記](https://nikki.geeknees.com/), one lantern per post, oldest at the bottom.
- The colors of the terraced fields are the subjects of まなびコモンズ. Each of the nine subjects has its own fields.
- The three rivers are the three fields of study in experimental commons.

## The landscape

- **Terraces.** Long, curved plots follow the contours of the slope, after the terraces of Yamakoshi in Nagaoka, Niigata. Rice, flooded fields, and koi ponds are mixed. Ponds and flooded fields mirror the sky, so the subject color also grows along their shores. In the first scene the valley of the terraces is full of cloud, which climbs the slope behind them (`SWELL` in `assets/world.js`) and parts around one rock in front, so the terraces stay out of sight. What lies deep inside that cloud (`BURIED`) is drawn in one color and with a coarser mesh.
- **Mountain.** The diary mountain is where a tengu lives. It has bare rock, snow on its top, a great cedar, a shrine near the top, and one small figure on a crag. None of them hides a lantern.
- **Trees.** Plain, rounded shapes, like those of a picture book. The forest is mostly deep green: cedars and evergreen oaks, with a few red-brown trunks of stewartia, moss on the ground and rocks, fallen trunks, and thin mist. Conifers, red pine on ridges, willow by water, and persimmon near houses complete the seven kinds. A few very old cedars with thick trunks and spreading roots stand near the cameras. Only trees in view are drawn, and close ones have a rounder mesh of the same outline.
- **Lake.** Three rivers meet in a round lake. Its water is still and mirrors the hills and the sky. Where a gust passes, the image breaks for a moment.
- **Animals.** Herons, a fox, tanuki, deer, rabbits, and ducks rest, look around, and walk a little. One Japanese wolf stands on a ledge on the diary mountain and looks into the distance. At night it is a small shape on the ridge. One wooden boat drifts on the lake.
- **Wind.** One direction and one field of slow gusts (`WIND` in `assets/world.js`, `gust` in `assets/shaders.js`) move the trees, rice, grass, water, and clouds.
- **Night sky.** North is 27.8 degrees to the left of the -z axis (`NORTH` in `assets/sky.js`), which makes the dawn sun rise almost due east. The pole star belongs at 37 degrees, the latitude of Niigata and Kanto. The last scene cannot show that height, so the star stands at the nearest height that fits the screen. The other stars, Cassiopeia among them, turn around it very slowly. The moon stands about 51 degrees east of north, low over the ridge, and the lake reflects it from the same direction.

## Files

- `assets/world.js` generates the terrain and places objects. `assets/worker.js` runs it off the main thread, in one builder and two or three helpers. The builder does not wait for the diary: only the lanterns and the forest depend on the number of posts, so they come last. A post that arrives later still gets its lantern, and the others move up slowly to make room.
- `assets/models.js` builds the meshes, and `assets/life.js` moves the animals and the boat.
- `assets/camera.js` holds the camera path, and `assets/sky.js` the pole, the stars, and the moon.
- `assets/shaders.js` holds the GLSL, and `assets/main.js` handles rendering and labels.
- `assets/posts-*.json` are the saved post lists, one per language. The page adds newer posts from the diary's `llms.txt` when it can.
- `assets/score.js` composes the music in the browser, and `assets/sound.js` is its switch. Music is off by default.
- `assets/analytics.js` loads Google Analytics on geeknees.com only. `privacy/index.html` explains what it collects.
- `tools/pages.mjs` writes the English (`/`), Japanese (`/ja/`), and Chinese (`/zh/`) pages and `sitemap.xml`. Edit text there, then run `node tools/pages.mjs`. It also lists the modules that the browser should fetch at once.
- `tools/world.test.mjs` checks the generated landscape. Run `node --test tools/world.test.mjs`.
- `assets/fonts/` holds subsets with only the characters in use: Gloock, Kaisei Tokumin, Noto Serif SC, Instrument Sans, and Zen Kaku Gothic New, all under the SIL Open Font License (`assets/fonts/OFL-*.txt`). New characters fall back to system fonts until the subsets are rebuilt.

Without WebGL2 the page shows the same text and links on a plain background. With reduced motion turned on, the scene stays still.

## Preview

```sh
python3 -m http.server 4199 --bind 127.0.0.1
```
