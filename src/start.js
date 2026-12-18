// Loading screen: replays a PeriLab simulation (tools/loading_screen.py) in which cracks grow around PeriHub's logo.
// How far they are follows the slowest of the last starts, which main.js passes as ?seconds=. It also changes the text.
'use strict';

const { width, height, kind, edge, gone } = window.crackData;
const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const [kinds, edges, gones] = [kind, edge, gone].map(bytes);
const NEVER = 255; // the other values in edges and gones are steps
const STEPS = 250;
const TIP_STEPS = 6;

// Drawn as: 0 nothing, 1 plate, 4 edge of a crack, 5 tip of a growing crack; the logo (2 letters, 3 point) is logo.svg on top
const COLORS = ['', '#23647a', '#ffffff', '#fce674', '#5d9db1', '#fce674'];
const RADII = [0, 0.34, 0.46, 0.46, 0.36, 0.42];

const LOGO = [80, 31, 96, 98]; // cells where tools/loading_screen.py put the logo: left, top, width, height
const logo = document.querySelector('img');
const canvas = document.querySelector('canvas');
const context = canvas.getContext('2d');
let cell, left, top_;
let drawn = -1;

function look(i, step) {
  if (!kinds[i] || gones[i] <= step) return 0;
  if (kinds[i] > 1) return 1;
  if (edges[i] === NEVER || edges[i] > step) return 1;
  return step - edges[i] < TIP_STEPS && gones[i] !== NEVER ? 5 : 4;
}

/** Draws only what changed since the last step, unless it is the first or `all` is set: all points take too long. */
function draw(step, all = drawn < 0) {
  if (all) {
    canvas.width = canvas.clientWidth * devicePixelRatio;
    canvas.height = canvas.clientHeight * devicePixelRatio;
    cell = Math.max(canvas.width / width, canvas.height / height);
    left = (canvas.width - width * cell) / 2;
    top_ = (canvas.height - height * cell) / 2;
    const [x, y, w, h] = LOGO;
    const px = (value) => `${value / devicePixelRatio}px`;
    Object.assign(logo.style, { left: px(left + x * cell), top: px(top_ + y * cell), width: px(w * cell), height: px(h * cell) });
  }
  const points = COLORS.map(() => []);
  for (let i = 0; i < kinds.length; i++) {
    const now = look(i, step);
    if (all || now !== look(i, drawn))
      points[now].push([left + (i % width) * cell, top_ + Math.floor(i / width) * cell]);
  }
  if (!all) {
    const size = Math.ceil(cell);
    for (const [x, y] of points.flat()) context.clearRect(Math.floor(x), Math.floor(y), size, size);
  }
  for (let k = 1; k < COLORS.length; k++) {
    const radius = RADII[k] * cell;
    context.fillStyle = COLORS[k];
    context.beginPath();
    for (const [x, y] of points[k]) {
      context.moveTo(x + cell / 2 + radius, y + cell / 2);
      context.arc(x + cell / 2, y + cell / 2, radius, 0, 2 * Math.PI);
    }
    context.fill();
  }
  drawn = step;
}

const slowest = Number(new URLSearchParams(location.search).get('seconds'));
document.querySelector('small').hidden = slowest > 0;
const expected = (slowest || 30) * 1000;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const bar = document.querySelector('progress');

/** 90 % after the expected time, then slower and slower: it never claims to be ready. */
function progress(time) {
  const t = time / expected;
  return t < 1 ? 0.9 * t : 1 - 0.1 * Math.exp(1 - t);
}

let begin = null; // when the window first shows something, which can be long after the page has loaded

function animate(now) {
  begin ??= now;
  const step = Math.floor(progress(now - begin) * STEPS);
  bar.value = step;
  if (!still && step !== drawn) draw(step);
  requestAnimationFrame(animate);
}

draw(0); // with reduced motion it stays so: only the bar moves
requestAnimationFrame(animate);
addEventListener('resize', () => draw(drawn, true));
