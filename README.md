# rodrigocarusoamaralportfolio.me

Static site served by GitHub Pages from `main`. No build step for content: edit `index.html`, styles are in `css/site.css`.

- `js/court.src.js` is the 3D clay court (three.js 0.170). It is bundled into `js/court.js`; the command is at the top of the file.
- `img/court*.jpg` and `img/line*.jpg` are stills rendered from that scene. They show before the live court loads, and instead of it when motion is reduced or WebGL is missing.
- Colors, type and voice follow the Clay Court brand guidelines.

Preview: `python3 -m http.server 8765`, then open http://localhost:8765
