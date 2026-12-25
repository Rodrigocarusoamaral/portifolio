// 3D clay court for the hero. Bundled to js/court.js with:
//   npx esbuild js/court.src.js --bundle --minify --format=esm --outfile=js/court.js   (needs three@0.170)
import {
  WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, HemisphereLight, Mesh, PlaneGeometry, SphereGeometry,
  CylinderGeometry, BoxGeometry, TubeGeometry, CatmullRomCurve3, MeshStandardMaterial, MeshBasicMaterial, CanvasTexture,
  RepeatWrapping, SRGBColorSpace, PCFSoftShadowMap, DoubleSide, Vector3, Vector2, Raycaster, Plane, Group, Color, Fog
} from 'three';

const L = 11.885, W = 5.485, SW = 4.115, SV = 6.4; // metres: half length, doubles, singles, service line
const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
const seeded = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

function noiseField(n, cells, rnd) { // tiling value noise
  const g = Float32Array.from({ length: cells * cells }, rnd), out = new Float32Array(n * n), s = t => t * t * (3 - 2 * t);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const fx = x / n * cells, fy = y / n * cells, x0 = fx | 0, y0 = fy | 0, x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells, u = s(fx - x0), v = s(fy - y0);
    out[y * n + x] = (g[y0 * cells + x0] * (1 - u) + g[y0 * cells + x1] * u) * (1 - v) + (g[y1 * cells + x0] * (1 - u) + g[y1 * cells + x1] * u) * v;
  }
  return out;
}

export function mountCourt(el, { still = false, shot = 'hero', onReady } = {}) {
  const rnd = seeded(71);
  const renderer = new WebGLRenderer({ canvas: el, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: still });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  const scene = new Scene();
  scene.background = new Color('#9c4a2e');
  scene.fog = new Fog('#9c4a2e', 30, 62);
  const cam = new PerspectiveCamera(32, 1, .1, 120);

  // Light: low sun from the far right, so everything throws a long shadow toward the reader
  const sun = new DirectionalLight('#fff0dc', 3.7);
  sun.position.set(19, 7, -13);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 60 });
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; sun.shadow.radius = 3;
  scene.add(sun, new HemisphereLight('#ffe9dc', '#7a3420', 1.2));

  // Clay
  const N = 1024, a = noiseField(N, 5, rnd), b = noiseField(N, 17, rnd), c = noiseField(N, 90, rnd);
  const clayMap = new CanvasTexture(canvas(N, N, (x) => {
    const im = x.createImageData(N, N);
    for (let i = 0; i < N * N; i++) {
      const v = .84 + a[i] * .16 + b[i] * .1 + c[i] * .07 + (rnd() - .5) * .1;
      im.data[i * 4] = 176 * v; im.data[i * 4 + 1] = 92 * v; im.data[i * 4 + 2] = 62 * v; im.data[i * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    x.lineWidth = 1; // drag-net strokes
    for (let i = 0; i < 260; i++) { x.strokeStyle = rnd() > .5 ? 'rgba(255,205,170,.05)' : 'rgba(70,20,5,.05)'; const y = rnd() * N; x.beginPath(); x.moveTo(0, y); x.bezierCurveTo(N * .3, y + rnd() * 14, N * .6, y - rnd() * 14, N, y); x.stroke(); }
  }));
  clayMap.colorSpace = SRGBColorSpace; clayMap.wrapS = clayMap.wrapT = RepeatWrapping; clayMap.repeat.set(6, 6); clayMap.anisotropy = 8;
  const grain = new CanvasTexture(canvas(512, 512, (x) => {
    const im = x.createImageData(512, 512);
    for (let i = 0; i < 512 * 512; i++) { const v = 128 + (rnd() - .5) * 150; im.data.set([v, v, v, 255], i * 4); }
    x.putImageData(im, 0, 0);
  }));
  grain.wrapS = grain.wrapT = RepeatWrapping; grain.repeat.set(46, 46); grain.anisotropy = 8;
  const ground = new Mesh(new PlaneGeometry(110, 110), new MeshStandardMaterial({ map: clayMap, bumpMap: grain, bumpScale: 1.6, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

  // Chalk lines, slightly worn
  const worn = new CanvasTexture(canvas(1024, 32, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { const g = 70 + rnd() * 110; x.fillStyle = `rgba(${g},${g},${g},${.25 + rnd() * .5})`; const s = 1 + rnd() * 3.4; x.fillRect(rnd() * w, rnd() < .5 ? rnd() * 6 : rnd() * h, s * 1.8, s); }
  }));
  worn.wrapS = RepeatWrapping;
  const chalk = new MeshStandardMaterial({ color: '#ffffff', emissive: '#f4eee2', emissiveIntensity: .16, alphaMap: worn, transparent: true, roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const line = (x, z, len, along, w = .06) => {
    const m = new Mesh(new PlaneGeometry(len, w), chalk);
    const uv = m.geometry.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * len / 3);
    m.rotation.x = -Math.PI / 2; if (along === 'z') m.rotation.z = Math.PI / 2;
    m.position.set(x, .006, z); m.receiveShadow = true; scene.add(m);
  };
  [-W, W, -SW, SW].forEach(x => line(x, 0, L * 2, 'z'));
  [-L, L].forEach(z => { line(0, z, W * 2 + .06, 'x', .11); line(0, z - Math.sign(z) * .12, .24, 'z'); });
  [-SV, SV].forEach(z => line(0, z, SW * 2, 'x'));
  line(0, 0, SV * 2, 'z');

  // Net
  const netTex = new CanvasTexture(canvas(64, 64, (x) => { x.clearRect(0, 0, 64, 64); x.strokeStyle = '#fff'; x.lineWidth = 9; x.strokeRect(0, 0, 64, 64); }));
  netTex.wrapS = netTex.wrapT = RepeatWrapping; netTex.repeat.set(150, 11); netTex.anisotropy = 8;
  const NW = 6.4, top = x => .914 + .156 * Math.pow(Math.abs(x) / NW, 1.4);
  const netG = new PlaneGeometry(NW * 2, 1, 60, 1), p = netG.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) > 0 ? top(p.getX(i)) : .02);
  const net = new Mesh(netG, new MeshStandardMaterial({ color: '#211a16', alphaMap: netTex, alphaTest: .32, side: DoubleSide, roughness: 1 }));
  net.castShadow = true; scene.add(net);
  const white = new MeshStandardMaterial({ color: '#fdf8ee', roughness: .8, side: DoubleSide });
  const tapeG = new BoxGeometry(NW * 2, .065, .03, 60, 1, 1), q = tapeG.attributes.position;
  for (let i = 0; i < q.count; i++) q.setY(i, q.getY(i) + top(q.getX(i)));
  const tape = new Mesh(tapeG, white); tape.castShadow = true; scene.add(tape);
  const strap = new Mesh(new BoxGeometry(.055, .9, .035), white); strap.position.y = .45; strap.castShadow = true; scene.add(strap);
  const post = new MeshStandardMaterial({ color: '#2c3a2c', roughness: .5, metalness: .3 });
  [-NW, NW].forEach(x => { const m = new Mesh(new CylinderGeometry(.045, .045, 1.12, 20), post); m.position.set(x, .56, 0); m.castShadow = true; scene.add(m); });

  // Balls. Real radius is 3.3 cm; drawn larger so it reads from the stands
  const R = .1;
  const felt = new CanvasTexture(canvas(512, 256, (x, w, h) => {
    x.fillStyle = '#d3e04a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { x.fillStyle = rnd() > .5 ? 'rgba(255,255,200,.16)' : 'rgba(90,110,10,.14)'; x.fillRect(rnd() * w, rnd() * h, 3, 1); }
    x.strokeStyle = '#f7f6e6'; x.lineWidth = 9; x.beginPath();
    for (let i = 0; i <= w; i += 4) { const y = h / 2 + Math.sin(i / w * Math.PI * 4) * h * .26; i ? x.lineTo(i, y) : x.moveTo(i, y); } x.stroke();
  }));
  felt.colorSpace = SRGBColorSpace;
  const ballM = new MeshStandardMaterial({ map: felt, roughness: 1, emissive: '#5d6a10', emissiveIntensity: .35 }), ballG = new SphereGeometry(R, 40, 28);
  const ball = new Mesh(ballG, ballM); ball.castShadow = true; scene.add(ball);

  // Racket, resting on the clay with two spare balls
  const racket = new Group(), frameM = new MeshStandardMaterial({ color: '#231d19', roughness: .35, metalness: .25 }), stringM = new MeshStandardMaterial({ color: '#f1ead8', roughness: .7 });
  const tube = (pts, r, m, closed) => { const t = new Mesh(new TubeGeometry(new CatmullRomCurve3(pts.map(v => new Vector3(...v)), closed), closed ? 90 : 24, r, 10, closed), m); t.castShadow = true; racket.add(t); };
  const A = .34, B = .44;
  tube(Array.from({ length: 28 }, (_, i) => { const t = i / 28 * Math.PI * 2; return [Math.sin(t) * A, 0, -Math.cos(t) * B]; }), .024, frameM, true);
  tube([[-.24, 0, .31], [-.13, 0, .58], [-.03, 0, .76]], .022, frameM); tube([[.24, 0, .31], [.13, 0, .58], [.03, 0, .76]], .022, frameM);
  for (let i = -7; i <= 7; i++) { const x = i * .042, z = B * Math.sqrt(1 - (x / A) ** 2); tube([[x, 0, -z], [x, 0, 0], [x, 0, z]], .0032, stringM); }
  for (let i = -9; i <= 9; i++) { const z = i * .043, x = A * Math.sqrt(1 - (z / B) ** 2); tube([[-x, .002, z], [0, .002, z], [x, .002, z]], .0032, stringM); }
  const grip = new Mesh(new CylinderGeometry(.034, .038, .66, 8), new MeshStandardMaterial({ color: '#f4eee2', roughness: .9 })); grip.rotation.x = Math.PI / 2; grip.position.z = 1.06; grip.castShadow = true; racket.add(grip);
  racket.scale.setScalar(1.55); racket.position.set(1.5, .06, 7.7); racket.rotation.y = -.72; scene.add(racket);
  const props = [racket]; // hidden on phones, where the headline sits over them
  [[2.35, 7.0], [.55, 7.9]].forEach(([x, z], i) => { const m = new Mesh(ballG, ballM); m.position.set(x, R, z); m.rotation.set(i + 1, i * 2, .6); m.castShadow = true; scene.add(m); props.push(m); });

  // Ball marks: clay remembers where every shot landed
  const markT = new CanvasTexture(canvas(128, 128, (x) => {
    const g = x.createRadialGradient(64, 64, 6, 64, 64, 62); g.addColorStop(0, 'rgba(92,34,16,.85)'); g.addColorStop(.62, 'rgba(98,38,18,.6)'); g.addColorStop(.8, 'rgba(236,170,132,.4)'); g.addColorStop(1, 'rgba(236,170,132,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  })); markT.colorSpace = SRGBColorSpace;
  const markG = new PlaneGeometry(.26, .42), marks = [];
  const mark = (x, z, ang) => {
    const old = marks.length >= 36 ? marks.shift() : new Mesh(markG, new MeshBasicMaterial({ map: markT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    old.position.set(x, .009, z); old.rotation.set(-Math.PI / 2, 0, ang); scene.add(old); marks.push(old);
  };
  for (let i = 0; i < 13; i++) mark((rnd() - .5) * 7.6, (rnd() > .5 ? 1 : -1) * (4.5 + rnd() * 6.6), (rnd() - .5) * .8);

  // Dust
  const dustT = new CanvasTexture(canvas(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(240,180,146,.55)'); g.addColorStop(1, 'rgba(240,180,146,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }));
  dustT.colorSpace = SRGBColorSpace;
  const dust = Array.from({ length: 24 }, () => { const m = new Mesh(new PlaneGeometry(.3, .3), new MeshBasicMaterial({ map: dustT, transparent: true, depthWrite: false, opacity: 0 })); m.userData = { t: 1, v: new Vector3() }; scene.add(m); return m; });
  let di = 0;
  const puff = (x, z) => { for (let i = 0; i < 8; i++) { const d = dust[di++ % dust.length]; d.position.set(x, .05, z); const an = Math.random() * 6.28; d.userData.t = 0; d.userData.v.set(Math.cos(an) * .7, .5 + Math.random() * .6, Math.sin(an) * .7); } };

  // Rally: hit -> bounce -> hit
  const shotS = { from: new Vector3(1, 1, L + .3), to: new Vector3(-2.2, R, -8), k: 1.5, d: 1.15, t: 0, leg: 0 }, dir = new Vector3();
  const aim = (from, to, leg) => {
    shotS.from.copy(from); shotS.to.copy(to); shotS.leg = leg; shotS.t = 0;
    const dist = from.distanceTo(to), cross = from.z * to.z < 0;
    shotS.k = leg ? .32 : cross ? 1.55 : .8; shotS.d = Math.max(.42, dist / (leg ? 9.5 : 17)) * (leg ? 1 : 1.05);
  };
  const landed = () => {
    if (shotS.leg === 0) {
      dir.subVectors(shotS.to, shotS.from); mark(shotS.to.x, shotS.to.z, Math.atan2(dir.x, dir.z)); puff(shotS.to.x, shotS.to.z);
      const s = Math.sign(shotS.to.z) || 1; aim(shotS.to.clone(), new Vector3(shotS.to.x + dir.x * .16, 1, s * Math.max(L + .4, Math.abs(shotS.to.z) + 1.5)), 1);
    } else { const s = -Math.sign(shotS.to.z); aim(shotS.to.clone(), new Vector3((Math.random() - .5) * 7.4, R, s * (6.8 + Math.random() * 4.4)), 0); }
  };
  aim(shotS.from.clone(), shotS.to.clone(), 0);
  const placeBall = () => { const { from, to, t, k } = shotS; ball.position.lerpVectors(from, to, t); ball.position.y += 4 * k * t * (1 - t); };

  // Framing
  const shots = {
    hero: { wide: [[-6.2, 7.4, 18.6], [-4.3, 0, 1.9], 33], tall: [[-3.6, 13.5, 23], [.3, 0, 5.4], 38] },
    line: { wide: [[-1.9, 1.25, 14.2], [-1.0, .28, 11.2], 32], tall: [[-1.9, 1.5, 13.9], [-.1, .35, 11], 40] }
  };
  const tall = () => still ? cam.aspect < 1 : innerWidth <= 700;
  let scroll = 0, px = 0, py = 0, sx = 0, sy = 0;
  const pos = new Vector3(), look = new Vector3();
  const frame = () => {
    const s = shots[shot][tall() ? 'tall' : 'wide']; pos.set(...s[0]); look.set(...s[1]);
    // Past the still's own shape, crop top and bottom the way background-size: cover does, so the two line up
    for (const m of props) m.visible = !(shot === 'hero' && tall());
    const base = tall() ? .5 : 16 / 9; cam.fov = 2 * Math.atan(Math.tan(s[2] * Math.PI / 360) * Math.min(1, base / cam.aspect)) * 180 / Math.PI;
    pos.x += sx * .55; pos.y += scroll * 5 - sy * .3; pos.z -= scroll * 6; look.z -= scroll * 3;
    cam.position.copy(pos); cam.lookAt(look); cam.updateProjectionMatrix();
  };
  const size = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, still ? 2 : 1.75)); renderer.setSize(w, h, false); cam.aspect = w / h; frame(); renderer.render(scene, cam); };

  if (still) {
    if (shot === 'line') { ball.position.set(-.1, R, L - .02); ball.rotation.set(.5, .4, .5); mark(.45, L - .75, .3); props[0].position.y = -9; }
    else { shotS.t = .42; placeBall(); ball.position.set(.6, 1.7, 4.6); }
    size(); onReady?.(); return { destroy() { renderer.dispose(); } };
  }

  let run = true, last = 0, raf = 0;
  const tick = now => {
    raf = run ? requestAnimationFrame(tick) : 0;
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
    shotS.t += dt / shotS.d; if (shotS.t >= 1) { shotS.t = 1; placeBall(); landed(); } else placeBall();
    ball.rotation.x += dt * 9; ball.rotation.z += dt * 3;
    for (const d of dust) { const u = d.userData; if (u.t < 1) { u.t += dt * 1.5; d.position.addScaledVector(u.v, dt * (1 - u.t * .7)); d.scale.setScalar(1 + u.t * 2.4); d.material.opacity = Math.max(0, .75 * (1 - u.t)); d.quaternion.copy(cam.quaternion); } }
    sx += (px - sx) * .04; sy += (py - sy) * .04;
    frame(); renderer.render(scene, cam);
  };
  const ray = new Raycaster(), floor = new Plane(new Vector3(0, 1, 0), 0), hit = new Vector3(), v2 = new Vector2();
  const ro = new ResizeObserver(size); ro.observe(el);
  el.addEventListener('webglcontextlost', () => { run = false; el.style.opacity = 0; });
  raf = requestAnimationFrame(tick); onReady?.();
  return {
    play(on) { if (on && !run) { run = true; last = performance.now(); raf = requestAnimationFrame(tick); } else if (!on) { run = false; cancelAnimationFrame(raf); } },
    scroll(v) { scroll = v; },
    point(x, y) { px = x; py = y; },
    hit(x, y) { // x, y in -1..1
      ray.setFromCamera(v2.set(x, y), cam); if (!ray.ray.intersectPlane(floor, hit) || Math.abs(hit.x) > 14 || Math.abs(hit.z) > 20) return false;
      aim(ball.position.clone(), new Vector3(hit.x, R, hit.z), 0); return true;
    }
  };
}
