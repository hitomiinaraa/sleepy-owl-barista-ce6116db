// Brewed to Perfection: a tiny sleepy owl barista pours its first latte art.
// Revision pass: comment only, rendering unchanged.
// The whole picture is painted by hand-rolled shape routines onto a 2x
// supersampled canvas, then averaged down to 1024x1024 and encoded as PNG
// with node:zlib. No images, no libraries, no randomness without a seed:
// every run produces exactly the same file.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const OUT = 1024;          // final picture size
const SS = 2;              // supersampling factor for soft edges
const W = OUT * SS;
const buf = new Uint8Array(W * W * 3);

// ---------- colour helpers ----------
function rgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}
function blend(x, y, c, a) {
  if (x < 0 || y < 0 || x >= W || y >= W || a <= 0) return;
  const i = (y * W + x) * 3;
  buf[i]     = buf[i]     + (c[0] - buf[i])     * a;
  buf[i + 1] = buf[i + 1] + (c[1] - buf[i + 1]) * a;
  buf[i + 2] = buf[i + 2] + (c[2] - buf[i + 2]) * a;
}
function mix(c1, c2, t) {
  return [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t];
}

// palette: warm cafe cream, cocoa browns, teal apron, terracotta mug
const INK    = rgb("#5b3a24");
const CREAM  = rgb("#fff3dd");
const WALL_T = rgb("#f9e7c8");
const WALL_B = rgb("#f0cd9c");
const WOOD   = rgb("#b5763f");
const WOOD_D = rgb("#8a5527");
const WOOD_L = rgb("#d19a5c");
const FEATHER  = rgb("#a06a3b");
const FEATHER_D = rgb("#7c4f27");
const FEATHER_L = rgb("#c68d52");
const FACE   = rgb("#f6dfba");
const BELLY  = rgb("#f9e8c9");
const TEAL   = rgb("#2e7d74");
const TEAL_D = rgb("#1f5c55");
const TEAL_L = rgb("#48a294");
const AMBER  = rgb("#e79a1e");
const ORANGE = rgb("#ef7d1a");
const BLUSH  = rgb("#f2a18c");
const MUG    = rgb("#c94f38");
const MUG_D  = rgb("#a53a28");
const COFFEE = rgb("#6b3a1e");
const COFFEE_L = rgb("#8a5527");
const FOAM   = rgb("#fff6e3");
const STEEL  = rgb("#c9d2d6");
const STEEL_D = rgb("#8fa0a6");
const WHITE  = rgb("#ffffff");

// ---------- shape routines (all coordinates in 1024-space) ----------
function ellipse(cx, cy, rx, ry, c, a = 1, rot = 0) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const R = Math.max(rx, ry) + 2;
  const x0 = Math.floor((cx - R) * SS), x1 = Math.ceil((cx + R) * SS);
  const y0 = Math.floor((cy - R) * SS), y1 = Math.ceil((cy + R) * SS);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x / SS - cx, dy = y / SS - cy;
    const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
    if (u * u + v * v <= 1) blend(x, y, c, a);
  }
}
function ring(cx, cy, rx, ry, width, c, a = 1, rot = 0) {
  // an ellipse outline: outer shape minus inner shape, drawn as a band
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const R = Math.max(rx, ry) + width + 2;
  const x0 = Math.floor((cx - R) * SS), x1 = Math.ceil((cx + R) * SS);
  const y0 = Math.floor((cy - R) * SS), y1 = Math.ceil((cy + R) * SS);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x / SS - cx, dy = y / SS - cy;
    const u = (dx * cos + dy * sin), v = (-dx * sin + dy * cos);
    const outer = (u / (rx + width / 2)) ** 2 + (v / (ry + width / 2)) ** 2;
    const inner = (u / Math.max(1, rx - width / 2)) ** 2 + (v / Math.max(1, ry - width / 2)) ** 2;
    if (outer <= 1 && inner >= 1) blend(x, y, c, a);
  }
}
function poly(pts, c, a = 1) {
  // scanline fill
  let minY = 1e9, maxY = -1e9;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  const y0 = Math.floor(minY * SS), y1 = Math.ceil(maxY * SS);
  for (let y = y0; y <= y1; y++) {
    const yy = y / SS, xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > yy) !== (yj > yy)) xs.push(xi + (yy - yi) / (yj - yi) * (xj - xi));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.ceil(xs[k] * SS), xb = Math.floor(xs[k + 1] * SS);
      for (let x = xa; x <= xb; x++) blend(x, y, c, a);
    }
  }
}
function rrect(x, y, w, h, r, c, a = 1) {
  const x0 = Math.floor(x * SS), x1 = Math.ceil((x + w) * SS);
  const y0 = Math.floor(y * SS), y1 = Math.ceil((y + h) * SS);
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
    const qx = px / SS, qy = py / SS;
    const dx = Math.max(x + r - qx, 0, qx - (x + w - r));
    const dy = Math.max(y + r - qy, 0, qy - (y + h - r));
    if (dx * dx + dy * dy <= r * r) blend(px, py, c, a);
  }
}
function stamp(cx, cy, r, c, a) { ellipse(cx, cy, r, r, c, a); }
function stroke(pts, width, c, a = 1, taper = 0) {
  // walk the polyline stamping round dabs; taper shrinks width to the end
  let total = 0;
  const segs = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    segs.push(d); total += d;
  }
  let done = 0;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const steps = Math.max(1, Math.ceil(segs[i] / 1.5));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, frac = total ? (done + segs[i] * t) / total : 0;
      const wdt = width * (1 - taper * frac);
      stamp(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, wdt / 2, c, a);
    }
    done += segs[i];
  }
}
function bez(p0, p1, p2, p3, n = 48) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    pts.push([
      u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0],
      u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1],
    ]);
  }
  return pts;
}
function arc(cx, cy, rx, ry, a0, a1, n = 48) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = a0 + (a1 - a0) * i / n;
    pts.push([cx + rx * Math.cos(t), cy + ry * Math.sin(t)]);
  }
  return pts;
}
// a heart outline, deliberately lopsided: one lobe swells, the other shrinks,
// the whole thing leans, and a dribble tail trails off the point
function crookedHeart(cx, cy, size, squash) {
  const pts = [], lean = -0.24;
  for (let i = 0; i <= 90; i++) {
    const t = i / 90 * Math.PI * 2;
    let x = 16 * Math.sin(t) ** 3;
    let y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    x *= (x < 0 ? 1.24 : 0.60);            // huge left lobe, tiny right lobe
    if (y < -6) x += (y + 6) * 0.38;        // point drags sideways
    const rx = x * Math.cos(lean) - y * Math.sin(lean);
    const ry = x * Math.sin(lean) + y * Math.cos(lean);
    pts.push([cx + rx * size / 16, cy - ry * size / 16 * squash]);
  }
  return pts;
}
// seeded speckle so the finish is identical on every run
let seed = 20261217;
function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }

// ---------- background: warm morning wall ----------
for (let y = 0; y < W; y++) {
  const c = mix(WALL_T, WALL_B, y / W);
  for (let x = 0; x < W; x++) { const i = (y * W + x) * 3; buf[i] = c[0]; buf[i+1] = c[1]; buf[i+2] = c[2]; }
}
ellipse(512, 430, 620, 520, rgb("#fff8e6"), 0.35);           // soft morning glow

// round window, top right, sun just up
ellipse(838, 196, 138, 138, rgb("#ffe9b8"));
ellipse(838, 196, 124, 124, rgb("#bfe3e8"));
ellipse(796, 160, 44, 44, rgb("#ffd94d"));
ellipse(796, 160, 58, 58, rgb("#ffe98a"), 0.45);
ellipse(884, 238, 62, 26, WHITE, 0.85);
ellipse(858, 222, 44, 22, WHITE, 0.85);
ring(838, 196, 130, 130, 15, WOOD_D);
stroke([[838, 72], [838, 320]], 9, WOOD_D);
stroke([[714, 196], [962, 196]], 9, WOOD_D);

// little shelf with jars, top left
rrect(56, 196, 252, 16, 7, WOOD_D);
rrect(78, 128, 52, 68, 10, TEAL);  rrect(78, 118, 52, 16, 7, TEAL_D);
rrect(150, 140, 44, 56, 9, MUG);   ellipse(172, 140, 22, 8, MUG_D);
rrect(212, 120, 58, 76, 11, rgb("#e8b04b")); rrect(212, 110, 58, 16, 7, WOOD_D);
ellipse(104, 162, 13, 13, CREAM, 0.8); ellipse(241, 158, 15, 15, CREAM, 0.8);

// bunting across the top
stroke(bez([30, 46], [330, 118], [690, 118], [994, 40]), 4, INK, 0.55);
{
  const cols = [MUG, TEAL, rgb("#e8b04b"), BLUSH, TEAL_L];
  const line = bez([30, 46], [330, 118], [690, 118], [994, 40], 100);
  for (let k = 0; k < 9; k++) {
    const p = line[4 + k * 10], q = line[11 + k * 10];
    poly([[p[0], p[1]], [q[0], q[1]], [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 52]], cols[k % cols.length], 0.92);
  }
}
// hanging lamp
stroke([[596, 0], [596, 92]], 5, INK, 0.7);
poly([[548, 150], [644, 150], [618, 92], [574, 92]], TEAL_D);
ellipse(596, 150, 48, 10, TEAL);
ellipse(596, 162, 20, 14, rgb("#ffe98a"));
ellipse(596, 190, 90, 60, rgb("#ffedb0"), 0.30);

// ---------- counter ----------
rrect(-10, 792, 1044, 242, 0, WOOD_D);
rrect(-10, 752, 1044, 58, 18, WOOD_L);
stroke([[0, 810], [1024, 810]], 5, WOOD_D, 0.6);
for (const px of [120, 330, 540, 750, 940]) stroke([[px, 830], [px, 1010]], 4, rgb("#74431d"), 0.55);
for (let i = 0; i < 46; i++) ellipse(rnd() * 1024, 762 + rnd() * 38, 14 + rnd() * 30, 2.5, WOOD, 0.35);

// a croissant and scattered beans on the left of the counter
ellipse(118, 772, 62, 30, rgb("#d98e3f"), 1, -0.15);
ellipse(92, 764, 34, 24, rgb("#e8a856"), 1, -0.4);
ellipse(146, 764, 34, 24, rgb("#e8a856"), 1, 0.25);
stroke(arc(118, 774, 40, 20, Math.PI * 1.05, Math.PI * 1.95), 5, WOOD_D, 0.7);
for (const [bx, by, br] of [[196, 786, 0.4], [224, 798, 1.1], [560, 792, 0.8], [592, 802, 0.2]]) {
  ellipse(bx, by, 13, 9, COFFEE, 1, br);
  stroke([[bx - 9 * Math.cos(br), by - 9 * Math.sin(br)], [bx + 9 * Math.cos(br), by + 9 * Math.sin(br)]], 3, COFFEE_L);
}

// ---------- the owl ----------
ellipse(372, 818, 250, 34, rgb("#6e421c"), 0.35);            // counter shadow
// ruffled tufts sticking up before the body covers their roots
for (const [tx, ty, lean] of [[262, 308, -0.9], [326, 284, -0.35], [396, 278, 0.15], [460, 296, 0.7], [508, 336, 1.15]]) {
  poly([[tx - 30, ty + 48], [tx + lean * 52, ty - 40], [tx + 34, ty + 42]], FEATHER_D);
  poly([[tx - 16, ty + 42], [tx + lean * 40, ty - 20], [tx + 18, ty + 36]], FEATHER);
}
// body: one big round tiny owl
ellipse(372, 572, 238, 262, FEATHER_D);
ellipse(372, 562, 228, 252, FEATHER);
ellipse(300, 430, 130, 150, FEATHER_L, 0.45, -0.4);         // light on one side
// speckled feather flecks
for (let i = 0; i < 90; i++) {
  const ang = rnd() * Math.PI * 2, rr = 0.55 + rnd() * 0.42;
  const fx = 372 + Math.cos(ang) * 228 * rr, fy = 562 + Math.sin(ang) * 252 * rr;
  if (fy > 640) ellipse(fx, fy, 9, 4.5, FEATHER_D, 0.35, ang + 1.2);
}
// face disc: two overlapping cream lobes
ellipse(300, 448, 118, 122, FACE);
ellipse(448, 448, 118, 122, FACE);
ellipse(374, 520, 128, 96, FACE);
ring(300, 448, 118, 122, 5, FEATHER_D, 0.35);
ring(448, 448, 118, 122, 5, FEATHER_D, 0.35);

// belly, mostly hidden by the apron
ellipse(372, 690, 152, 150, BELLY);

// ---- apron: teal, with straps, pocket and a heart badge ----
stroke(bez([296, 592], [330, 562], [418, 562], [452, 592]), 13, TEAL_D);   // collar trim under the beak
poly([[282, 580], [466, 580], [512, 812], [236, 812]], TEAL_D);
poly([[292, 588], [456, 588], [498, 804], [250, 804]], TEAL);
stroke([[292, 588], [456, 588]], 7, TEAL_L);
rrect(322, 706, 104, 78, 14, TEAL_D);                                       // pocket
rrect(330, 714, 88, 62, 10, TEAL_L, 0.55);
stroke([[330, 714], [418, 714]], 6, TEAL_D);
poly(crookedHeart(374, 648, 30, 1), CREAM, 0.95);                           // tiny badge
ellipse(306, 606, 10, 10, rgb("#e8b04b")); ellipse(442, 606, 10, 10, rgb("#e8b04b"));

// feet peeking under the apron hem
for (const fx of [300, 448]) {
  ellipse(fx, 828, 42, 17, ORANGE);
  stroke([[fx - 24, 824], [fx - 30, 838]], 5, rgb("#c85f0d"));
  stroke([[fx, 826], [fx, 842]], 5, rgb("#c85f0d"));
  stroke([[fx + 24, 824], [fx + 30, 838]], 5, rgb("#c85f0d"));
}
// left wing resting on the counter
ellipse(176, 644, 54, 118, FEATHER_D, 1, 0.38);
ellipse(186, 638, 41, 104, FEATHER, 1, 0.38);
stroke(arc(198, 696, 32, 62, 0.4, 2.2), 5, FEATHER_D, 0.6);
stroke(bez([196, 566], [176, 640], [178, 706], [206, 748]), 4, FEATHER_D, 0.45);
stroke(bez([220, 584], [206, 650], [210, 704], [232, 736]), 4, FEATHER_D, 0.4);

// ---- face: one wide eye, one half-shut ----
// wide eye (viewer left), pupil drifting toward the mug
ellipse(298, 452, 64, 68, WHITE);
ring(298, 452, 64, 68, 6, INK, 0.85);
ellipse(318, 464, 40, 42, AMBER);
ellipse(321, 466, 21, 22, INK);
ellipse(310, 450, 10, 10, WHITE);
ellipse(332, 480, 5, 5, WHITE, 0.9);
stroke(arc(298, 448, 70, 74, Math.PI * 1.12, Math.PI * 1.72), 9, INK);      // upper lash
// half-shut eye (viewer right): a heavy droopy lid over a sliver of amber
ellipse(452, 452, 64, 68, WHITE);
ring(452, 452, 64, 68, 6, INK, 0.85);
ellipse(462, 470, 38, 40, AMBER);
ellipse(464, 474, 20, 21, INK);
ellipse(456, 488, 6, 6, WHITE, 0.95);
// the lid itself: feather-coloured cap sagging to just past halfway, so a
// clear lower half of amber and pupil still shows underneath it
poly([...arc(452, 452, 66, 70, Math.PI, Math.PI * 2), [518, 456], [486, 474], [452, 478], [418, 472], [386, 454]], FEATHER_L);
stroke(bez([386, 454], [420, 480], [486, 480], [518, 456]), 11, INK);       // droopy lid edge
stroke(bez([398, 436], [432, 458], [476, 458], [506, 436]), 5, FEATHER_D, 0.55); // lid crease
for (const [lx, ly, dx, dy] of [[404, 466, -12, 12], [452, 478, 0, 15], [500, 466, 12, 12]])
  stroke([[lx, ly], [lx + dx, ly + dy]], 6, INK);                            // sleepy lashes
// brows: one up, one sagging
stroke(bez([244, 372], [282, 350], [326, 352], [350, 372]), 10, FEATHER_D);
stroke(bez([404, 386], [442, 398], [488, 396], [512, 380]), 10, FEATHER_D);
// tiny beak, blush
poly([[352, 516], [398, 516], [375, 552]], ORANGE);
poly([[352, 516], [398, 516], [375, 534]], rgb("#ffb03a"));
ellipse(244, 532, 34, 19, BLUSH, 0.75);
ellipse(508, 532, 34, 19, BLUSH, 0.75);
// sleepy Zzz drifting from the droopy eye
function drawZ(cx, cy, s, c, a) {
  stroke([[cx - s, cy - s], [cx + s, cy - s], [cx - s, cy + s], [cx + s, cy + s]], s * 0.42, c, a);
}
drawZ(562, 356, 13, TEAL_D, 0.8);
drawZ(596, 312, 18, TEAL_D, 0.6);
drawZ(638, 258, 24, TEAL_D, 0.42);

// ---------- mug with the crooked heart (lower right) ----------
ellipse(798, 884, 218, 36, rgb("#6e421c"), 0.35);            // shadow
ellipse(798, 866, 206, 40, rgb("#f3e2c2"));                  // saucer
ellipse(798, 858, 206, 40, CREAM);
ring(798, 858, 206, 40, 5, rgb("#d9bd8f"));
// handle behind the body of the mug
stroke(arc(958, 782, 62, 72, -Math.PI * 0.45, Math.PI * 0.5), 30, MUG_D);
stroke(arc(958, 782, 62, 72, -Math.PI * 0.45, Math.PI * 0.5), 18, MUG);
// mug body, seen slightly from above
poly([[640, 716], [956, 716], [930, 852], [666, 852]], MUG);
ellipse(798, 852, 132, 26, MUG);
ellipse(720, 786, 34, 58, rgb("#e0715a"), 0.7, 0.12);        // glaze highlight
stroke([[670, 800], [926, 800]], 8, CREAM, 0.85);            // painted stripe
ellipse(798, 712, 160, 64, MUG_D);                           // rim, tipped toward us
ellipse(798, 710, 148, 57, COFFEE);                          // coffee surface
ellipse(756, 698, 94, 34, COFFEE_L, 0.55);
// THE crooked heart: huge lobe, tiny lobe, leaning, with a dribble tail
poly(crookedHeart(782, 710, 100, 0.58), FOAM);
stroke(bez([694, 740], [674, 746], [662, 742], [656, 734]), 11, FOAM, 1, 0.75); // dribble
ellipse(654, 732, 7, 5, FOAM);
ellipse(892, 692, 12, 6, FOAM, 0.9);                          // stray foam blobs
ellipse(700, 682, 10, 5, FOAM, 0.85);
ring(798, 710, 148, 57, 4, rgb("#4e2a12"), 0.8);

// ---------- pitcher, pouring wing and the milk stream ----------
// right wing reaching out, carefully
poly([...bez([516, 610], [574, 556], [620, 534], [652, 542]), ...bez([668, 584], [622, 636], [578, 668], [548, 682])], FEATHER_D);
poly([...bez([526, 616], [580, 566], [620, 548], [646, 554]), ...bez([656, 584], [616, 628], [580, 656], [556, 668])], FEATHER);
for (let i = 0; i < 3; i++)
  stroke(bez([556 + i * 8, 640 - i * 6], [600, 600 - i * 8], [630, 574 - i * 6], [652, 560 - i * 4]), 4, FEATHER_D, 0.5);
// steel pitcher, tilted toward the mug
stroke(arc(640, 548, 44, 52, Math.PI * 0.55, Math.PI * 1.5), 17, STEEL_D);  // handle
poly([[636, 478], [742, 512], [716, 640], [624, 612]], STEEL_D);
poly([[644, 488], [732, 518], [710, 630], [634, 604]], STEEL);
poly([[716, 500], [772, 540], [742, 512]], STEEL_D);                          // spout
poly([[720, 508], [764, 540], [740, 518]], STEEL);
ellipse(688, 500, 56, 17, STEEL_D, 1, 0.32);                                  // open top
ellipse(688, 500, 46, 12, FOAM, 1, 0.32);                                     // milk inside
ellipse(668, 560, 15, 44, WHITE, 0.65, 0.25);                                 // steel shine
// wing-tip feathers gripping the handle
for (const [gx, gy, gr] of [[626, 522, 0.6], [616, 552, 0.9], [624, 582, 1.2]])
  ellipse(gx, gy, 24, 12, FEATHER_L, 1, gr);
// the milk stream arcing from spout to coffee
stroke(bez([762, 544], [798, 600], [806, 656], [800, 706]), 15, rgb("#e8dcc4"));
stroke(bez([762, 544], [798, 600], [806, 656], [800, 706]), 9, WHITE);
ellipse(800, 710, 17, 7, WHITE);
for (const [sx, sy] of [[778, 694], [824, 690], [812, 676]]) ellipse(sx, sy, 5, 4, WHITE, 0.9);
// steam curls, kept clear of the pitcher
stroke(bez([846, 650], [828, 614], [856, 590], [844, 556]), 8, WHITE, 0.45);
stroke(bez([892, 656], [916, 608], [876, 576], [898, 528]), 9, WHITE, 0.5);

// gentle vignette to finish
for (let i = 0; i < 26; i++) ring(512, 512, 700 + i * 14, 700 + i * 14, 16, rgb("#8a5527"), 0.016);

// ---------- downsample and write the PNG ----------
const raw = Buffer.alloc(OUT * (OUT * 3 + 1));
for (let y = 0; y < OUT; y++) {
  raw[y * (OUT * 3 + 1)] = 0;
  for (let x = 0; x < OUT; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let sum = 0;
      for (let dy = 0; dy < SS; dy++) for (let dx = 0; dx < SS; dx++)
        sum += buf[((y * SS + dy) * W + x * SS + dx) * 3 + ch];
      raw[y * (OUT * 3 + 1) + 1 + x * 3 + ch] = Math.round(sum / (SS * SS));
    }
  }
}
const crcTable = [];
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  let crc = 0xffffffff;
  for (const b of body) crc = crcTable[(crc ^ b) & 0xff] ^ (crc >>> 8);
  const tail = Buffer.alloc(4); tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([len, body, tail]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(OUT, 0); ihdr.writeUInt32BE(OUT, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png ${png.length} bytes`);
