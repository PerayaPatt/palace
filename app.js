// Palace Rotunda: shows a Blender model on a web page.
// Files: index.html (page and controls), app.js (this file), palace.json (the model), walkmap.json (where you can walk).
// 1 unit = 1 meter.  On the web, y is up and the lagoon is toward +z.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Water } from 'three/addons/objects/Water.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const $ = id => document.getElementById(id);
const stage = $('stage'), status = $('status'), slider = $('hour'), stick = $('stick'), title = $('title'), map = $('map');
const isTouch = matchMedia('(pointer: coarse)').matches;
const lessMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ============ 1. RENDERER, SCENE, CAMERA ============
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.5 : 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;      // redraw shadows only when the sun moves
stage.append(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog('white', 150, 900);
const camera = new THREE.PerspectiveCamera(40, 1, 0.3, 3000);
camera.layers.enable(1);                    // layer 1 = things the water does not need to reflect
camera.rotation.order = 'YXZ';              // turn first, then look up or down

function resize() {
  const { clientWidth: w, clientHeight: h } = stage;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w > h ? 40 : 56;             // tall phone screens need a wider lens
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

// ============ 2. LIGHT AND SKY ============
const sun = new THREE.DirectionalLight();   // also used as the moon
sun.castShadow = true;
sun.shadow.mapSize.setScalar(isTouch ? 2048 : 4096);
sun.shadow.normalBias = 0.12;
Object.assign(sun.shadow.camera, { left: -118, right: 118, top: 118, bottom: -118, near: 1, far: 400 });
const ambient = new THREE.HemisphereLight();
const hallLamp = new THREE.PointLight('#ffd3a0', 0, 60);
hallLamp.position.set(0, 9, 0);
scene.add(sun, ambient, hallLamp);

const sky = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 24), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false,
  uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, glow: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3() }, stars: { value: 0 } },
  vertexShader: `varying vec3 dir;
    void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec3 dir; uniform vec3 top, horizon, glow, sunDir; uniform float stars;
    float random(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5); }
    void main() {
      vec3 d = normalize(dir);
      float nearSun = max(dot(d, sunDir), 0.0);
      vec3 color = mix(horizon, top, pow(clamp(d.y * 1.6, 0.0, 1.0), 0.6));
      color += glow * (pow(nearSun, 6.0) * 0.25 + pow(nearSun, 90.0) * 0.5 + smoothstep(0.99955, 0.9998, nearSun) * 3.0);
      vec3 cell = floor(d * 260.0);
      float star = step(0.9965, random(cell)) * smoothstep(0.45, 0.1, length(fract(d * 260.0) - 0.5));
      gl_FragColor = vec4(color + star * stars * smoothstep(0.02, 0.3, d.y), 1.0);
      #include <colorspace_fragment>
    }`,
}));
scene.add(sky);

// One row per moment of the day; the page blends between rows.
//  hour   sky top    horizon    sun or moon      sky light         light from below   lamps  stars
const DAY = [
  [ 5.0, '#14264d', '#4a5578', '#8fa8d8', 0.6,  '#4a5f92', 1.3, '#c79460', 1.0, 0.8 ],
  [ 6.1, '#4d7cb0', '#f7bd94', '#ffa56a', 1.0,  '#a5b4d0', 1.9, '#c08c66', 0.5, 0.1 ],
  [ 7.5, '#4f97cf', '#fbe6c8', '#ffe0b4', 3.6,  '#bcd4e8', 2.2, '#d6c3a4', 0.0, 0.0 ],
  [ 12,  '#3a8ed0', '#d3e8ee', '#fff4e2', 3.6,  '#c2dcf0', 2.3, '#d2c8b0', 0.0, 0.0 ],
  [ 16.5, '#4892c8', '#f2e2c6', '#ffe6bc', 3.5, '#bcd2e4', 2.2, '#d6c3a4', 0.0, 0.0 ],
  [ 17.9, '#51679f', '#ffb27a', '#ff9450', 2.4, '#a9abcc', 2.0, '#c98a62', 0.6, 0.0 ],
  [ 19.0, '#22366a', '#b56f86', '#8c9cd0', 0.5, '#5d6aa0', 1.6, '#c79460', 1.0, 0.3 ],
  [ 20.5, '#0b1a3c', '#2f426c', '#a8bdea', 0.9, '#4a5f98', 1.7, '#d09a62', 1.0, 1.0 ],
  [ 22.0, '#08132c', '#223358', '#a8bdea', 0.9, '#45598f', 1.7, '#d09a62', 1.0, 1.0 ],
];

function setHour(hour) {
  const next = Math.max(1, DAY.findIndex(row => row[0] >= hour));
  const a = DAY[next - 1], b = DAY[next], t = (hour - a[0]) / (b[0] - a[0]);
  const color = i => new THREE.Color(a[i]).lerp(new THREE.Color(b[i]), t);
  const number = i => a[i] + (b[i] - a[i]) * t;

  // The sun rises over the lagoon, passes high on the left, and sets behind the building.
  const angle = (hour - 6) / 12 * Math.PI, isDay = hour > 5.9 && hour < 18.1;
  const dir = isDay ? new THREE.Vector3(-Math.sin(angle) * 0.7, Math.sin(angle) * 0.8 + 0.06, Math.cos(angle))
                    : new THREE.Vector3(0.75, 0.8, 0.9);      // the moon
  dir.normalize();
  sun.position.copy(dir).multiplyScalar(180);
  sun.color = color(3);
  sun.intensity = number(4);
  ambient.color = color(5);
  ambient.intensity = number(6);
  ambient.groundColor = color(7);
  hallLamp.intensity = 420 * number(8);
  sky.material.uniforms.top.value = color(1);
  sky.material.uniforms.horizon.value = scene.fog.color = color(2);
  sky.material.uniforms.glow.value = color(3).multiplyScalar(isDay ? 1 : 0.35);
  sky.material.uniforms.sunDir.value.copy(dir);
  sky.material.uniforms.stars.value = number(9);
  water.material.uniforms.sunDirection.value.copy(dir);
  water.material.uniforms.sunColor.value.copy(sun.color).multiplyScalar(isDay ? 0.6 : 0.15);
  water.material.uniforms.waterColor.value.copy(color(1)).lerp(new THREE.Color('#3f7f78'), isDay ? 0.5 : 0).multiplyScalar(1.3);
  renderer.shadowMap.needsUpdate = true;

  document.body.classList.toggle('dark-sky', hour < 6 || hour > 18.05);
  const minutes = Math.round(hour * 60), h = Math.floor(minutes / 60);
  $('clock').textContent = `${(h + 11) % 12 + 1}:${String(minutes % 60).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
  slider.setAttribute('aria-valuetext', $('clock').textContent);
}

// ============ 3. WATER ============
// A small repeating ripple pattern, made from a few sine waves.
function rippleTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const waves = Array.from({ length: 40 }, (_, i) => {   // [direction x, direction y, phase]
    const a = i * 2.4, f = 3 + i * 0.6;
    return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), i * i * 1.7];
  });
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let dx = 0, dy = 0;
    for (const [u, v, phase] of waves) {
      const c = Math.cos((u * x + v * y) / size * 2 * Math.PI + phase) / Math.hypot(u, v);
      dx += u * c * 0.07; dy += v * c * 0.07;
    }
    const n = new THREE.Vector3(-dx, -dy, 1).normalize();
    data.set([n.x * 127 + 128, n.y * 127 + 128, n.z * 127 + 128, 255], (y * size + x) * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
const water = new Water(new THREE.CircleGeometry(1500, 64), {
  textureWidth: isTouch ? 512 : 1024, textureHeight: isTouch ? 512 : 1024,
  waterNormals: rippleTexture(), distortionScale: 1.6, fog: true,
});
water.material.uniforms.size.value = 6;
water.rotation.x = -Math.PI / 2;
water.position.y = -0.9;
scene.add(water);

// ============ 4. MODEL ============
let walkMap;
const free = (x, z) => {                    // true if a visitor can stand at this point
  const { cell, rows } = walkMap, half = rows.length / 2;
  return rows[Math.floor(z / cell + half)]?.[Math.floor(x / cell + half)] === '.';
};

async function loadModel() {
  walkMap = await (await fetch('walkmap.json')).json();
  // The model is stored as text (base64), because shared pages can load text files but not .glb files.
  const file = await new THREE.FileLoader().setResponseType('json').loadAsync('palace.json', e => {
    status.textContent = `Loading the model, ${(e.loaded / 1e6).toFixed(1)} MB`;
  });
  // New browsers turn the text into bytes at once. Older ones need the slow way, about a second.
  const bytes = Uint8Array.fromBase64?.(file.glb) ?? Uint8Array.from(atob(file.glb), c => c.charCodeAt(0));
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes.buffer, '');
  gltf.scene.traverse(part => {
    if (!part.isMesh) return;
    part.castShadow = part.receiveShadow = true;
    part.material.side = THREE.FrontSide;
    if (/^(Pilaster|Inner_|Floor|Small_|Paths|Walks|Plaza|Urn_Post)/.test(part.name)) part.layers.set(1);
  });
  const grass = gltf.scene.getObjectByName('Lawn').material;
  grass.color.multiplyScalar(0.72);         // daylight here is stronger than in Blender
  scene.add(gltf.scene, farShore(grass));
  renderer.shadowMap.needsUpdate = true;
  drawMap();
  showView('lagoon', true);
}

// The Blender lawn stops 135 m from the center.  This continues it to the horizon and leaves the lagoon open in front.
function farShore(material) {
  const outline = [], point = (r, degrees) => {
    const a = THREE.MathUtils.degToRad(degrees);
    outline.push(new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)));
  };
  for (let a = -31; a <= 211; a += 4) point(134.8, a);
  for (let r = 134.8; r < 1500; r *= 1.1) point(r, 211 + 5 * Math.sin(r / 45) - r / 90);
  for (let a = 200; a >= -20; a -= 10) point(1500, a);
  for (let r = 1500; r > 134.8; r /= 1.1) point(r, -31 + 5 * Math.sin(r / 38) + r / 90);
  const land = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(outline)).rotateX(-Math.PI / 2), material.clone());
  land.material.vertexColors = false;
  land.position.y = -0.055;                 // 5 mm above the lawn: its dark side edge would show as a thin line
  land.receiveShadow = true;
  return land;
}

// ============ 5. VIEWS ============
const orbit = new OrbitControls(camera, renderer.domElement);
Object.assign(orbit, { enableDamping: true, enablePan: false, minDistance: 48, maxDistance: 260, rotateSpeed: 0.6 });

orbit.addEventListener('start', () => title.classList.add('away'));

const VIEWS = {
  lagoon: { from: [26, 5, 134], to: [0, 21, 0], hint: 'Drag to look around, scroll to zoom' },
  above:  { from: [42, 98, 170], to: [0, 6, 0], hint: 'Drag to look around, scroll to zoom' },
  walk:   { from: [0, 1.7, 40], to: [0, 9, 0],  hint: 'W A S D or arrow keys to walk, drag to look, scroll to zoom' },
};
const TOUCH_HINT = { lagoon: 'Drag to look around, pinch to zoom', above: 'Drag to look around, pinch to zoom', walk: 'Use the pad to walk, drag to look, pinch to zoom' };
let view = 'lagoon', flight = null;

function showView(name, jump = lessMotion) {
  view = name;
  const { from, to, hint } = VIEWS[name];
  const wide = Math.max(1, 0.62 / camera.aspect);        // step back on narrow screens
  const end = new THREE.Vector3(...from), target = new THREE.Vector3(...to);
  if (name !== 'walk') end.sub(target).multiplyScalar(wide).add(target);
  end.y = Math.max(end.y, 1.7);
  flight = { start: camera.position.clone(), end, look: orbit.target.clone(), target, t: jump ? 1 : 0 };
  orbit.enabled = false;
  camera.near = name === 'walk' ? 0.2 : 4;               // a far near-plane keeps thin floor layers from flickering
  setZoom(1);
  title.classList.toggle('away', name !== 'lagoon');
  stick.hidden = name !== 'walk' || !isTouch;
  map.hidden = name !== 'walk';
  status.textContent = isTouch ? TOUCH_HINT[name] : hint;
  for (const b of $('views').children) b.setAttribute('aria-pressed', b.dataset.view === name);
}

function fly(dt) {                          // move smoothly from the old view to the new one
  flight.t = Math.min(1, flight.t + dt / 1.8);
  const s = flight.t * flight.t * (3 - 2 * flight.t);
  camera.position.lerpVectors(flight.start, flight.end, s);
  orbit.target.lerpVectors(flight.look, flight.target, s);
  camera.lookAt(orbit.target);
  if (flight.t < 1) return;
  flight = null;
  orbit.enabled = view !== 'walk';
}

// ============ 6. WALKING ============
const keys = new Set(), pad = { x: 0, y: 0 };
const KEY = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
addEventListener('keydown', e => {
  if (view !== 'walk' || !KEY[e.code] || e.target === slider || e.ctrlKey || e.metaKey) return;
  keys.add(KEY[e.code]);
  e.preventDefault();
});
addEventListener('keyup', e => keys.delete(KEY[e.code]));
addEventListener('blur', () => keys.clear());

function setZoom(zoom) {                    // works like binoculars: the visitor stays in place
  camera.zoom = THREE.MathUtils.clamp(zoom, 0.6, 4);
  camera.updateProjectionMatrix();
}
renderer.domElement.addEventListener('wheel', e => {
  if (view !== 'walk' || flight) return;
  e.preventDefault();
  setZoom(camera.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));     // ctrlKey = pinch on a touchpad
}, { passive: false });

const pointers = new Map();                 // the mouse, or the fingers on the picture: one looks around, two zoom
renderer.domElement.addEventListener('pointerdown', e => {
  if (view === 'walk') { pointers.set(e.pointerId, e); renderer.domElement.setPointerCapture(e.pointerId); }
});
renderer.domElement.addEventListener('pointermove', e => {
  const last = pointers.get(e.pointerId);
  if (!last) return;
  pointers.set(e.pointerId, e);
  if (flight) return;
  if (pointers.size > 1) {
    const other = [...pointers.values()].find(p => p !== e);
    const gap = p => Math.hypot(p.clientX - other.clientX, p.clientY - other.clientY) || 1;
    setZoom(camera.zoom * gap(e) / gap(last));
  } else {
    // Like in games, drag right to look right. Fingers turn faster than the mouse; both turn slower when zoomed in.
    const turn = (e.pointerType === 'touch' ? 0.007 : 0.004) / camera.zoom;
    camera.rotation.y -= (e.clientX - last.clientX) * turn;
    camera.rotation.x = THREE.MathUtils.clamp(camera.rotation.x - (e.clientY - last.clientY) * turn, -1.2, 1.5);
  }
});
for (const type of ['pointerup', 'pointercancel']) renderer.domElement.addEventListener(type, e => pointers.delete(e.pointerId));

function movePad(e) {
  const box = stick.getBoundingClientRect();
  pad.x = (e.clientX - box.x) / box.width * 2 - 1;
  pad.y = (e.clientY - box.y) / box.height * 2 - 1;
  const length = Math.max(1, Math.hypot(pad.x, pad.y));
  setPad(pad.x / length, pad.y / length);
}
function setPad(x, y) {
  Object.assign(pad, { x, y });
  stick.style.setProperty('--x', x);
  stick.style.setProperty('--y', y);
}
stick.addEventListener('pointerdown', e => { stick.setPointerCapture(e.pointerId); movePad(e); });
stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) movePad(e); });
stick.addEventListener('lostpointercapture', () => setPad(0, 0));

function walk(dt) {
  const side = pad.x + keys.has('right') - keys.has('left');
  const ahead = -pad.y + keys.has('up') - keys.has('down');
  const speed = 12 * dt, yaw = camera.rotation.y, { x, z } = camera.position;
  const nx = x + (side * Math.cos(yaw) - ahead * Math.sin(yaw)) * speed;
  const nz = z - (side * Math.sin(yaw) + ahead * Math.cos(yaw)) * speed;
  if (free(nx, z)) camera.position.x = nx;  // test each direction alone, so you slide along walls
  if (free(camera.position.x, nz)) camera.position.z = nz;
}

// The map is a pair of pictures of the model from straight above, taken once: the hall with its floor, and on top of it
// the building with its dome. They reach 48 m past the places where visitors can walk, so the round frame is always full.
const MAP = { left: -168, right: 168, back: -168, front: 120 };
const mapPictures = map.firstElementChild, [hallPicture, domePicture] = mapPictures.children;
function drawMap() {
  const eye = new THREE.OrthographicCamera(MAP.left, MAP.right, -MAP.back, -MAP.front, 0, 80);
  const { width, height } = domePicture, ratio = renderer.getPixelRatio();
  eye.rotation.x = -Math.PI / 2;
  eye.layers.enable(1);
  water.visible = false;
  renderer.setClearColor('#5b93a8');        // plain blue instead of the moving water
  renderer.setSize(width / ratio, height / ratio, false);
  sun.intensity = hallLamp.intensity = 0;   // even light without shadows, the same at every hour
  ambient.intensity = 4;
  ambient.color.set('#fff6e6');
  ambient.groundColor.set('#d2c8b0');
  for (const [picture, top] of [[hallPicture, 23], [domePicture, 60]]) {    // parts higher than the eye are left out
    eye.position.y = top;
    renderer.render(scene, eye);
    picture.getContext('2d').drawImage(renderer.domElement, 0, 0, width, height);
  }
  water.visible = true;
  setHour(+slider.value);
  resize();
}
function moveMap() {                        // the visitor stays in the middle, and up is always straight ahead
  const { x, z } = camera.position;         // 1 meter = 2 pixels
  mapPictures.style.transform = `rotate(${camera.rotation.y}rad) translate(${(MAP.left - x) * 2}px, ${(MAP.back - z) * 2}px)`;
  domePicture.style.opacity = Math.hypot(x, z) < 21 ? 0 : 1;               // under the dome: show the floor of the hall
}

// ============ 7. START ============
let average = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last ?? now)) / 1000);
  frame.last = now;
  if (flight) fly(dt);
  else if (view === 'walk') { walk(dt / 2); walk(dt / 2); }     // two short steps, so slow computers can't jump over thin walls
  else {
    // Stay 2 m above the ground, or above the colonnade and trees when the camera is beside or behind the rotunda and close to it.
    const { smoothstep } = THREE.MathUtils, distance = orbit.getDistance();
    const overColonnade = smoothstep(Math.abs(orbit.getAzimuthalAngle()), 0.7, 1.1) * (1 - smoothstep(distance, 122, 134));
    orbit.maxPolarAngle = Math.acos((2 + 31 * overColonnade - orbit.target.y) / distance);
    orbit.update();
  }
  if (view === 'walk') moveMap();
  if (!lessMotion) water.material.uniforms.time.value += dt * 0.5;
  renderer.render(scene, camera);

  average = average * 0.96 + dt * 0.04;     // if the page runs below about 30 frames per second, draw fewer pixels
  if (average > 0.033 && renderer.getPixelRatio() > 1) {
    renderer.setPixelRatio(1);
    resize();
  }
}

slider.style.setProperty('--track', `linear-gradient(90deg, ${DAY.map(row => `${row[row[0] > 7 && row[0] < 17 ? 1 : 2]} ${(row[0] - 5) / 17 * 100}%`)})`);
slider.addEventListener('input', () => setHour(+slider.value));
$('views').addEventListener('click', e => {
  if (!e.target.dataset.view || !walkMap) return;
  showView(e.target.dataset.view);
  e.target.blur();
});

resize();
setHour(+slider.value);
loadModel()
  .then(() => renderer.setAnimationLoop(frame))
  .catch(error => {
    console.error(error);
    status.textContent = 'The model did not load. Check your connection, then reload the page.';
  });
