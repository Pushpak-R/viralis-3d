// The four distractions on the staircase (founder 2026-12-13: "good real distractions"):
// REELS, GAMING, PARTY, 5 MIN AUR. Each is a little set built once and animated per frame
// around wherever the tempter is standing. All geometry is drawn in code.
import * as THREE from "three";

export const KINDS = ["reels", "gaming", "party", "snooze"] as const;
export type Kind = (typeof KINDS)[number];

export type Ctx = {
  t: number; // seconds into the reel
  age: number; // seconds since this set appeared
  x: number; // the tempter's spot on the step
  top: number; // the step's height
  scale: number; // pop-in scale
  bone: (name: string) => THREE.Vector3; // the tempter's bone, world position
};

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

const std = (color: string, roughness = 0.6, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const glow = (map: THREE.Texture) => new THREE.MeshBasicMaterial({ map, toneMapped: false });

// --- floating icons (hearts, notes, Zs) ------------------------------------------------------

function heartTexture() {
  return canvas(128, 128, (g) => {
    g.fillStyle = "#ff2d55";
    g.beginPath();
    g.moveTo(64, 110);
    g.bezierCurveTo(10, 70, 8, 22, 40, 20);
    g.bezierCurveTo(56, 19, 64, 34, 64, 40);
    g.bezierCurveTo(64, 34, 72, 19, 88, 20);
    g.bezierCurveTo(120, 22, 118, 70, 64, 110);
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = "white";
    g.stroke();
  });
}

function noteTexture(colour: string) {
  return canvas(128, 128, (g) => {
    g.fillStyle = colour;
    g.strokeStyle = colour;
    g.lineWidth = 10;
    g.beginPath();
    g.ellipse(42, 96, 22, 16, -0.4, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(62, 92);
    g.lineTo(62, 18);
    g.lineTo(100, 34);
    g.stroke();
  });
}

function letterTexture(text: string) {
  return canvas(128, 128, (g) => {
    g.font = "800 100px Poppins, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 10;
    g.strokeStyle = "#1b2a4a";
    g.strokeText(text, 64, 70);
    g.fillStyle = "white";
    g.fillText(text, 64, 70);
  });
}

function floaters(textures: THREE.Texture[], n: number, size: number) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: textures[i % textures.length], transparent: true, depthWrite: false }),
    );
    s.scale.setScalar(size);
    g.add(s);
  }
  return g;
}

/** Icons rising from a point and fading, staggered, looping. */
function rise(g: THREE.Group, from: THREE.Vector3, t: number, height: number, drift: number) {
  g.children.forEach((s, i) => {
    const p = (t * 0.7 + i / g.children.length) % 1;
    s.position.set(from.x + Math.sin(i * 2.3 + p * 4) * drift, from.y + p * height, from.z + 0.1);
    const mat = (s as THREE.Sprite).material;
    mat.opacity = p < 0.15 ? p / 0.15 : 1 - Math.max(0, (p - 0.6) / 0.4);
  });
}

// --- the sets ---------------------------------------------------------------------------------

export type Set = { group: THREE.Group; update: (c: Ctx) => void; clip: string; facing?: number; lift?: number };

function reels(): Set {
  const group = new THREE.Group();
  const phone = new THREE.Group();
  phone.add(mesh(new THREE.BoxGeometry(0.11, 0.21, 0.014), std("#111", 0.3)));
  const screen = canvas(220, 420, (g) => {
    const grad = g.createLinearGradient(0, 0, 220, 420);
    grad.addColorStop(0, "#ff5f6d");
    grad.addColorStop(1, "#7f00ff");
    g.fillStyle = grad;
    g.fillRect(0, 0, 220, 420);
    g.fillStyle = "#ffd60a";
    g.beginPath();
    g.arc(110, 170, 60, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1b1b1b";
    g.beginPath();
    g.arc(90, 155, 8, 0, Math.PI * 2);
    g.arc(130, 155, 8, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 7;
    g.strokeStyle = "#1b1b1b";
    g.beginPath();
    g.arc(110, 178, 30, 0.15 * Math.PI, 0.85 * Math.PI);
    g.stroke();
    g.fillStyle = "white";
    for (let i = 0; i < 3; i++) g.fillRect(24, 300 + i * 30, 172 - i * 50, 14);
  });
  const glass = mesh(new THREE.PlaneGeometry(0.1, 0.19), glow(screen), 0, 0, 0.008);
  phone.add(glass);
  const light = new THREE.PointLight("#ff6fb0", 0, 1.6);
  phone.add(light);
  const hearts = floaters([heartTexture()], 7, 0.32);
  group.add(phone, hearts);
  return {
    group,
    clip: "texting",
    facing: -0.6,
    update: (c) => {
      // in his right hand, screen turned to his face and a little to the camera
      const hand = c.bone("hand_r");
      const head = c.bone("head");
      phone.position.copy(hand).add(new THREE.Vector3(0.03, 0.06, 0.05));
      phone.lookAt(head.x - 0.6, head.y + 0.1, head.z + 1.2);
      phone.scale.setScalar(1.5 * c.scale);
      light.intensity = 3 * c.scale;
      rise(hearts, new THREE.Vector3(phone.position.x, phone.position.y + 0.15, phone.position.z), c.t, 1.5, 0.35);
      hearts.visible = c.age > 0.4;
    },
  };
}

function gaming(): Set {
  const group = new THREE.Group();
  const bag = mesh(new THREE.SphereGeometry(0.5, 28, 18), std("#2e86de", 0.9), 0, 0.22, 0);
  bag.scale.set(1.15, 0.5, 1.05);
  const tv = new THREE.Group();
  tv.add(mesh(new THREE.BoxGeometry(1.35, 0.8, 0.06), std("#111", 0.4)));
  const game = canvas(640, 380, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 380);
    sky.addColorStop(0, "#2b1055");
    sky.addColorStop(1, "#d53369");
    g.fillStyle = sky;
    g.fillRect(0, 0, 640, 380);
    g.fillStyle = "#16a085";
    g.beginPath();
    g.moveTo(0, 260);
    g.quadraticCurveTo(160, 200, 320, 250);
    g.quadraticCurveTo(480, 300, 640, 230);
    g.lineTo(640, 380);
    g.lineTo(0, 380);
    g.fill();
    g.fillStyle = "#333";
    g.beginPath();
    g.moveTo(250, 380);
    g.lineTo(300, 250);
    g.lineTo(340, 250);
    g.lineTo(390, 380);
    g.fill();
    g.fillStyle = "#ff3b30";
    g.fillRect(290, 300, 60, 34);
    g.fillStyle = "#ffd60a";
    g.font = "800 44px Poppins, sans-serif";
    g.fillText("LEVEL 99", 20, 56);
    g.fillText("x3 ♥", 470, 56);
  });
  tv.add(mesh(new THREE.PlaneGeometry(1.27, 0.72), glow(game), 0, 0, 0.032));
  tv.add(mesh(new THREE.BoxGeometry(0.08, 0.7, 0.08), std("#222"), 0, -0.72, 0));
  tv.add(mesh(new THREE.BoxGeometry(0.6, 0.04, 0.35), std("#222"), 0, -1.07, 0));
  const tvLight = new THREE.PointLight("#c86dd7", 0, 3);
  tvLight.position.set(0, 0, 0.6);
  tv.add(tvLight);
  const pad = new THREE.Group();
  pad.add(mesh(new THREE.BoxGeometry(0.2, 0.05, 0.1), std("#1a1a1a", 0.4)));
  pad.add(mesh(new THREE.SphereGeometry(0.05, 12, 8), std("#1a1a1a", 0.4), -0.09, 0, 0.03));
  pad.add(mesh(new THREE.SphereGeometry(0.05, 12, 8), std("#1a1a1a", 0.4), 0.09, 0, 0.03));
  group.add(bag, tv, pad);
  return {
    group,
    clip: "sitting-idle",
    facing: -2.97, // facing the TV behind him: we watch over his shoulder
    update: (c) => {
      bag.position.set(c.x, c.top + 0.22, 0.3);
      tv.position.set(c.x - 0.25, c.top + 1.12, -1.05);
      tv.rotation.y = 0.45; // screen towards him and the camera
      tv.scale.setScalar(c.scale);
      tvLight.intensity = (2 + Math.sin(c.t * 13) * 0.8) * c.scale;
      const l = c.bone("hand_l");
      const r = c.bone("hand_r");
      pad.position.copy(l).add(r).multiplyScalar(0.5);
      pad.lookAt(c.bone("head"));
      pad.scale.setScalar(c.scale);
    },
  };
}

function party(): Set {
  const group = new THREE.Group();
  const speaker = new THREE.Group();
  speaker.add(mesh(new THREE.BoxGeometry(0.6, 1.0, 0.5), std("#151515", 0.5)));
  const cone = std("#3a3a3a", 0.3, 0.4);
  const woofer = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 28), cone, 0, -0.18, 0.26);
  woofer.rotation.x = Math.PI / 2;
  const tweeter = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.04, 20), cone, 0, 0.27, 0.26);
  tweeter.rotation.x = Math.PI / 2;
  speaker.add(woofer, tweeter);
  const ball = mesh(new THREE.IcosahedronGeometry(0.28, 1), std("#e8e8f0", 0.15, 1), 0, 0, 0);
  (ball.material as THREE.MeshStandardMaterial).flatShading = true;
  (ball.material as THREE.MeshStandardMaterial).emissive = new THREE.Color("#666");
  const string = mesh(new THREE.CylinderGeometry(0.008, 0.008, 3, 6), std("#444"), 0, 1.6, 0);
  const lamps = [new THREE.PointLight("#ff2bd6", 0, 5), new THREE.PointLight("#18e0ff", 0, 5), new THREE.PointLight("#ffe600", 0, 5)];
  const notes = floaters([noteTexture("#ff2bd6"), noteTexture("#18e0ff"), noteTexture("#ffe600")], 6, 0.34);
  group.add(speaker, ball, string, notes, ...lamps);
  return {
    group,
    clip: "dance-arm-pump",
    facing: -0.5,
    update: (c) => {
      speaker.position.set(c.x + 0.55, c.top + 0.5, -0.75);
      speaker.rotation.y = -0.5;
      speaker.scale.setScalar(c.scale);
      const thump = 1 + 0.08 * Math.max(0, Math.sin(c.t * Math.PI * 4));
      woofer.scale.set(thump, 1, thump);
      ball.position.set(c.x - 0.3, c.top + 2.5, -0.2);
      ball.rotation.y = c.t * 1.5;
      ball.scale.setScalar(c.scale);
      string.position.set(ball.position.x, ball.position.y + 1.6, ball.position.z);
      lamps.forEach((l, i) => {
        const a = c.t * 2.2 + (i * Math.PI * 2) / 3;
        l.position.set(c.x + Math.cos(a) * 1.3, c.top + 1.6, 0.35 + Math.sin(a) * 1.0);
        l.intensity = 9 * c.scale * (0.6 + 0.4 * Math.sin(c.t * 9 + i * 2));
      });
      rise(notes, new THREE.Vector3(speaker.position.x, speaker.position.y + 0.45, speaker.position.z + 0.3), c.t, 1.6, 0.4);
      notes.visible = c.age > 0.3;
    },
  };
}

function snooze(): Set {
  const group = new THREE.Group();
  const bed = new THREE.Group();
  bed.add(mesh(new THREE.BoxGeometry(1.0, 0.35, 2.0), std("#7a4a24", 0.7), 0, 0.17, 0));
  bed.add(mesh(new THREE.BoxGeometry(0.96, 0.16, 1.96), std("#f2f2f5", 0.9), 0, 0.42, 0));
  bed.add(mesh(new THREE.BoxGeometry(0.6, 0.12, 0.35), std("#ffffff", 0.9), 0, 0.56, -0.75));
  bed.add(mesh(new THREE.BoxGeometry(0.98, 0.06, 1.1), std("#5b7cfa", 0.9), 0, 0.52, 0.42)); // blanket
  const clock = new THREE.Group();
  const face = canvas(256, 256, (g) => {
    g.fillStyle = "white";
    g.beginPath();
    g.arc(128, 128, 120, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#111";
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(128, 128);
    g.lineTo(128, 50);
    g.moveTo(128, 128);
    g.lineTo(185, 150);
    g.stroke();
  });
  const body = mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 28), std("#e63946", 0.4), 0, 0, 0);
  body.rotation.x = Math.PI / 2;
  const dial = mesh(new THREE.CircleGeometry(0.14, 28), glow(face), 0, 0, 0.051);
  const bellL = mesh(new THREE.SphereGeometry(0.07, 12, 8), std("#ffd166", 0.3, 0.6), -0.11, 0.17, 0);
  const bellR = mesh(new THREE.SphereGeometry(0.07, 12, 8), std("#ffd166", 0.3, 0.6), 0.11, 0.17, 0);
  clock.add(body, dial, bellL, bellR);
  const zs = floaters([letterTexture("Z"), letterTexture("z")], 5, 0.36);
  group.add(bed, clock, zs);
  return {
    group,
    clip: "sleeping",
    lift: 0.5, // on the mattress
    update: (c) => {
      // the bed goes under the body: between head and feet, lengthwise along it
      const head = c.bone("head");
      const foot = c.bone("foot_l");
      bed.position.set((head.x + foot.x) / 2, c.top, (head.z + foot.z) / 2);
      bed.rotation.y = Math.atan2(head.x - foot.x, head.z - foot.z);
      bed.scale.setScalar(c.scale);
      const ring = c.age > 0.5 ? Math.sin(c.t * 55) * 0.2 : 0; // ringing, ignored
      clock.position.set(c.x - 1.05, c.top + 0.2 + Math.abs(ring) * 0.15, 0.95);
      clock.rotation.set(0, 0.6, ring);
      clock.scale.setScalar(c.scale * 1.3);
      rise(zs, new THREE.Vector3(head.x, head.y + 0.3, head.z), c.t * 0.8, 1.3, 0.25);
      zs.visible = c.age > 0.4;
    },
  };
}

export function buildSets(): Record<Kind, Set> {
  return { reels: reels(), gaming: gaming(), party: party(), snooze: snooze() };
}
