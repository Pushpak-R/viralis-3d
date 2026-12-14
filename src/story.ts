// "Har seedhi pe ek comfort zone" (founder 2026-12-13: it's comfort, not shortcuts; the top
// is AZAADI, freedom, not just "success"): the hero climbs five steps; on each of the first four a
// white tempter lounges with an easier option (sofa, phone, burger, bed). The hero looks,
// says no, hops on. At the top the tempter blocks the way and gets shoved off.
// Pure timing and layout, so the scene and the camera agree on where everyone is.

export const FPS = 30;
export const W = 1080;
export const H = 1920;

export const START = 1.0; // first hop
export const HOP = 0.6;
export const BEAT = 1.5; // the hero's look + "no" on each step
export const STEP = HOP + BEAT;
export const TOP_LAND = START + STEP * 4 + HOP;
export const PUSH = TOP_LAND + 0.7;
export const HIT = PUSH + 0.45; // the push lands
export const FALL = 1.1;
export const LAND = HIT + 0.25 + FALL;
export const TOTAL = LAND + 2.6;
export const FRAMES = Math.round(TOTAL * FPS);

// steps in metres: x is where each column starts, top is its height
export const RUN = 2.6;
export const RISE = 1.4;
export const LABELS = ["REELS", "GAMING", "PARTY", "5 MIN AUR", "AZAADI"];
export const PROPS = ["reels", "gaming", "party", "snooze"] as const;
export const STEPS = LABELS.map((label, i) => ({
  label,
  x: i * RUN,
  top: RISE * (i + 1),
  width: i === 4 ? 3.4 : RUN,
}));
export const GROUND_START = -1.6; // the hero starts on the ground left of the first step

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (p: number) => {
  const q = clamp(p);
  return q * q * (3 - 2 * q);
};
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

export function spot(i: number, frac: number): [number, number] {
  if (i < 0) return [GROUND_START, 0];
  const s = STEPS[i];
  return [s.x + s.width * frac, s.top];
}

export type Segment = { clip: string; start: number; loop?: boolean; speed?: number; fit?: number };

/** Hero position (feet) and facing at time t. */
export function hero(t: number): { x: number; y: number; face: number } {
  const k = (t - START) / STEP;
  if (k < 0) return { x: spot(-1, 0)[0], y: 0, face: 1 };
  const i = Math.min(Math.floor(k), 4);
  const into = t - START - i * STEP;
  const [x1, y1] = spot(i, 0.2);
  if (into < HOP) {
    const [x0, y0] = spot(i - 1, 0.2);
    const p = into / HOP;
    return { x: lerp(x0, x1, p), y: lerp(y0, y1, p) + 1.0 * 4 * p * (1 - p), face: 1 };
  }
  let x = x1;
  if (i === 4 && t > PUSH) x += 0.35 * ease((t - PUSH) / 0.45); // steps into the shove
  return { x, y: y1, face: i === 4 ? 1 : 0.4 };
}

export function heroClips(): Segment[] {
  const s: Segment[] = [{ clip: "idle-a", start: 0, loop: true }];
  for (let i = 0; i < 5; i++) {
    const hop = START + i * STEP;
    s.push({ clip: "jump-2", start: hop - 0.2, fit: HOP + 0.45 });
    if (i < 4) {
      s.push({ clip: "idle-a", start: hop + HOP + 0.25, loop: true });
      s.push({ clip: "reject", start: hop + HOP + 0.55, speed: 1.6 });
    } else {
      s.push({ clip: "idle-a", start: hop + HOP + 0.25, loop: true });
    }
  }
  s.push({ clip: "push", start: PUSH - 0.1, speed: 1.8 });
  s.push({ clip: "cheer-two-arms", start: LAND + 0.3, loop: true });
  return s;
}

/** The tempter: which step, where, and what he's doing. scale 0 = not there yet. */
export function tempter(t: number): { x: number; y: number; face: number; scale: number; step: number; spin: number } {
  const k = (t - START) / STEP;
  const i = clamp(Math.floor(k + 0.15), 0, 4);
  const appear = START + i * STEP - 0.3;
  const pop = clamp((t - appear) / 0.3);
  const scale = pop * (1 + 0.15 * Math.sin(Math.PI * pop) * (1 - pop));
  const [x, y] = spot(i, 0.74);
  if (i < 4 || t < HIT) return { x, y, face: -1, scale, step: i, spin: 0 };
  // shoved: knocked back, then off the edge and down to the ground past the staircase
  const back = clamp((t - HIT) / 0.25);
  const f = clamp((t - HIT - 0.25) / FALL);
  const edge = STEPS[4].x + STEPS[4].width + 0.2;
  const gx = edge + 1.6;
  const x0 = x + 0.6 * back;
  return {
    x: f > 0 ? lerp(x0, gx, f) : x0,
    y: f > 0 ? Math.max(0, y + 0.6 * 4 * f * (1 - f) * 0.5 - y * f * f) : y,
    face: -1,
    scale: 1,
    step: 4,
    spin: f > 0 && f < 1 ? f * Math.PI * 1.5 : 0,
  };
}

const PROP_CLIP: Record<string, string> = {
  reels: "texting",
  gaming: "sitting-idle",
  party: "dance-arm-pump",
  snooze: "sleeping",
};

export function tempterClips(): Segment[] {
  const s: Segment[] = [];
  PROPS.forEach((p, i) => s.push({ clip: PROP_CLIP[p], start: START + i * STEP - 0.3, loop: true }));
  s.push({ clip: "insult", start: START + 4 * STEP - 0.3, loop: true });
  s.push({ clip: "hit-knockback", start: HIT - 0.05, fit: 0.4 });
  s.push({ clip: "freefall", start: HIT + 0.3, loop: true });
  s.push({ clip: "dizzy", start: LAND, loop: true });
  return s;
}

/** Camera: a medium shot of the step (hero + tempter + the next riser), slightly above;
 * pulls wide for the fall so the top and the ground are both in frame; ends close on the
 * hero cheering. Returns position and look-at target (three.js, y up). */
export function camera(t: number): { pos: [number, number, number]; look: [number, number, number] } {
  // founder 2026-12-13: zoom out and show more stairs. A three-quarter angle (az) makes the
  // staircase recede diagonally, so a tall 9:16 frame holds the step he is on plus the
  // ones still ahead; slightly above so the treads read.
  const h = hero(t);
  const out = ease((t - HIT) / 0.6);
  const back = ease((t - LAND - 0.5) / 0.9);
  const w = out * (1 - back);
  const near = { x: h.x + 1.9, y: h.y + 1.6, d: 19, up: 3.4, az: 0.6 };
  // he and the raised trophy sit mid-frame: the closing line above, the follow card below
  const close = { x: h.x + 0.6, y: h.y + 0.9, d: 12.5, up: 2.0, az: 0.45 };
  const top = STEPS[4];
  // swings round to the far side for the fall, so the top step doesn't hide the crash
  const wide = { x: top.x + 3.0, y: 3.6, d: 24, up: 3.0, az: -0.4 };
  type Shot = typeof near;
  const blend = (a: Shot, b: Shot, p: number): Shot => ({
    x: lerp(a.x, b.x, p),
    y: lerp(a.y, b.y, p),
    d: lerp(a.d, b.d, p),
    up: lerp(a.up, b.up, p),
    az: lerp(a.az, b.az, p),
  });
  const c = blend(blend(near, close, back), wide, w);
  return {
    pos: [c.x - Math.sin(c.az) * c.d, c.y + c.up, Math.cos(c.az) * c.d],
    look: [c.x, c.y, 0],
  };
}

// text cards (seconds); the follow card is the page's ask over the last 1.6 s (D73)
export const CARDS = [
  { text: "HAR SEEDHI PE", from: 0, to: 2.0, y: 230 },
  { text: "EK COMFORT ZONE.", from: 0.5, to: 2.0, y: 350 },
  { text: "COMFORT KO NA.", from: LAND - 0.1, to: TOTAL, y: 130 },
  { text: "AZAADI KO HAAN.", from: LAND + 0.4, to: TOTAL, y: 245 },
];
// the trophy on the top step: the goal he climbs to, lifted overhead once the way is clear
export const TROPHY_AT: [number, number] = [STEPS[4].x + STEPS[4].width - 0.6, STEPS[4].top];
export const LIFT = LAND + 0.3;
export const FOLLOW = { label: "FOLLOW KARO", handle: "@kalyugkekirdaar", from: TOTAL - 1.6 };
