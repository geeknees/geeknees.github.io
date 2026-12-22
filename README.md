# geeknees.github.io

Entry page for <https://geeknees.com/>. Static files, published with GitHub Pages from `main`. There is no build step.

The page is a WebGL2 landscape that moves from dawn to night as you scroll. Each place stands for one site:

- The lanterns on the mountain trail are the posts of [Web日記](https://nikki.geeknees.com/), one lantern per post, oldest at the bottom.
- The colors of the terraced fields are the subjects of まなびコモンズ.
- The three rivers are the three fields of study in experimental commons.

## Files

- `assets/world.js` generates the terrain and places objects. `assets/worker.js` runs it off the main thread.
- `assets/shaders.js` holds the GLSL, and `assets/main.js` handles rendering, the camera, and labels.
- `assets/posts.json` is the saved post list. The page adds newer posts from the diary's `llms.txt` when it can.
- `assets/mincho.woff2` is a subset of Shippori Mincho with only the characters used on the page (`assets/mincho-OFL.txt`). Rebuild it after adding headings with new characters.

Without WebGL2 the page shows the same text and links on a plain background. With reduced motion turned on, the scene stays still.

## Preview

```sh
python3 -m http.server 4199 --bind 127.0.0.1
```
