import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, continueRender, delayRender, useCurrentFrame } from "remotion";
import { loadFont } from "@remotion/google-fonts/Poppins";
import { Assets, Character, loadAssets } from "./rig";
import { buildSets, Set as Distraction } from "./distractions";
import * as S from "./story";

const { fontFamily } = loadFont("normal", { weights: ["700", "800"], subsets: ["latin"] });

const SAND = "#c9a06b";
const STONE = "#d8b98c";

function labelTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "rgba(0,0,0,0)";
  g.fillRect(0, 0, c.width, c.height);
  g.font = "800 150px Poppins, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillStyle = "#6b4a2b";
  g.fillText(text, 512, 138);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function box(w: number, h: number, d: number, colour: string, x = 0, y = 0, z = 0, emissive?: string) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({
      color: colour,
      roughness: 0.7,
      emissive: emissive ?? "#000000",
      emissiveIntensity: emissive ? 1.5 : 0,
    }),
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeTrophy(): THREE.Group {
  const gold = new THREE.MeshStandardMaterial({ color: "#ffc61a", roughness: 0.25, metalness: 0.35, emissive: "#7a5200", emissiveIntensity: 0.5 });
  const g = new THREE.Group();
  g.name = "trophy";
  const pts = [[0, 0], [0.16, 0], [0.16, 0.04], [0.05, 0.08], [0.04, 0.22], [0.08, 0.27], [0.2, 0.36], [0.24, 0.6], [0.22, 0.62]].map(
    ([x, y]) => new THREE.Vector2(x, y),
  );
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), gold);
  cup.castShadow = true;
  g.add(cup);
  for (const side of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 10, 20, Math.PI), gold);
    handle.position.set(side * 0.24, 0.48, 0);
    handle.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    g.add(handle);
  }
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), new THREE.MeshStandardMaterial({ color: "#3b2a1a", roughness: 0.6 }));
  plinth.name = "plinth";
  plinth.castShadow = true;
  const shine = new THREE.PointLight("#ffd34d", 6, 3.5);
  shine.position.set(0, 0.5, 0.5);
  g.add(shine);
  const root = new THREE.Group();
  root.add(g, plinth);
  return root;
}

type World = {
  scene: THREE.Group;
  hero: Character;
  tempter: Character;
  props: Record<string, Distraction>;
  dust: THREE.Mesh[];
  gamchha: THREE.Mesh;
};

function buildWorld(assets: Assets): World {
  const scene = new THREE.Group();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(200, 200),
    new THREE.MeshStandardMaterial({ color: SAND, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  for (const s of S.STEPS) {
    const col = box(s.width, s.top, 3, STONE, s.x + s.width / 2, s.top / 2, 0);
    scene.add(col);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.min(s.width * 0.92, 2.6), Math.min(s.width * 0.92, 2.6) / 4),
      new THREE.MeshStandardMaterial({ map: labelTexture(s.label), transparent: true, roughness: 0.9 }),
    );
    label.position.set(s.x + s.width / 2, s.top - 0.42, 1.505);
    scene.add(label);
  }
  scene.add(makeTrophy());
  // hero: near-black with an orange gamchha; tempter: white
  const hero = new Character(assets, "#1c1c22", 0.55, S.heroClips());
  const gamchha = new THREE.Mesh(
    new THREE.TorusGeometry(0.1, 0.045, 12, 32),
    new THREE.MeshStandardMaterial({ color: "#ff7a10", roughness: 0.7 }),
  );
  gamchha.name = "gamchha";
  scene.add(gamchha); // placed at the neck each frame (world space: bone scales vary)
  const tempter = new Character(assets, "#f1efe9", 0.5, S.tempterClips());
  scene.add(hero.root, tempter.root);
  const props = buildSets();
  for (const p of S.PROPS) scene.add(props[p].group);
  const dust: THREE.Mesh[] = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 12, 8),
      new THREE.MeshStandardMaterial({ color: "#e3cfa8", roughness: 1 }),
    );
    scene.add(m);
    dust.push(m);
  }
  return { scene, hero, tempter, props, dust, gamchha };
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
function at(c: Character, bone: string, out = new THREE.Vector3()) {
  return c.bone(bone).getWorldPosition(out);
}

const FACE = (f: number) => (f * Math.PI) / 2 * 0.8; // 1 = facing right, -1 = left (3/4 to camera)

function Scene({ world, t }: { world: World; t: number }) {
  const { camera } = useThree();
  const { hero, tempter, props, dust } = world;

  const h = S.hero(t);
  hero.root.position.set(h.x, h.y, 0.35);
  hero.root.rotation.y = FACE(h.face);
  hero.pose(t);
  hero.root.updateMatrixWorld(true);
  const neck = at(hero, "neck_01", _v);
  world.gamchha.position.copy(neck).add(new THREE.Vector3(0, -0.02, 0));
  world.gamchha.rotation.set(Math.PI / 2 - 0.25, 0, 0);

  const m = S.tempter(t);
  tempter.root.visible = m.scale > 0.02;
  const set = m.step < 4 && m.scale > 0.02 ? props[S.PROPS[m.step]] : null;
  tempter.root.position.set(m.x, m.y + (set?.lift ?? 0), 0.35);
  tempter.root.rotation.set(0, set?.facing ?? FACE(m.face), m.spin);
  tempter.root.scale.setScalar(Math.max(0.001, m.scale));
  tempter.pose(t);
  tempter.root.updateMatrixWorld(true);

  S.PROPS.forEach((p, i) => {
    const show = m.step === i && m.scale > 0.02;
    props[p].group.visible = show;
    if (!show) return;
    props[p].update({
      t,
      age: t - (S.START + i * S.STEP - 0.3),
      x: m.x,
      top: S.STEPS[i].top,
      scale: m.scale,
      bone: (name) => at(tempter, name),
    });
  });

  // the trophy: on its plinth at the top until he lifts it over his head
  const trophyRoot = world.scene.getObjectByName("plinth")!.parent!;
  const cupG = trophyRoot.getObjectByName("trophy")!;
  const plinth = trophyRoot.getObjectByName("plinth")!;
  // at the back of the step (z), clear of the tempter and his fall path: 2026-12-14 render
  // had him standing inside the cup and shoved through it
  const TZ = -1.0;
  plinth.position.set(S.TROPHY_AT[0], S.TROPHY_AT[1] + 0.25, TZ);
  const FLY = 0.5; // the cup arcs from its plinth into his raised hands
  const fly = S.ease((t - (S.LIFT - FLY)) / FLY);
  const rest = new THREE.Vector3(S.TROPHY_AT[0], S.TROPHY_AT[1] + 0.5, TZ);
  if (fly <= 0) {
    cupG.position.copy(rest);
    cupG.rotation.set(0, t * 0.8, 0);
    cupG.scale.setScalar(1.6);
  } else {
    const l = at(hero, "hand_l", _v);
    const r = at(hero, "hand_r", _w);
    const hands = l.clone().add(r).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.02, 0));
    cupG.position.lerpVectors(rest, hands, fly);
    cupG.position.y += 1.2 * 4 * fly * (1 - fly);
    cupG.rotation.set(0, S.lerp(t * 0.8, 0.5, fly), 0);
    cupG.scale.setScalar(S.lerp(1.6, 1.2, fly));
  }

  const burst = (t - S.LAND) / 0.8;
  const edge = S.STEPS[4].x + S.STEPS[4].width + 0.2 + 1.6;
  dust.forEach((d, i) => {
    d.visible = burst >= 0 && burst <= 1;
    if (!d.visible) return;
    const a = (i / dust.length) * Math.PI * 2;
    d.position.set(edge + Math.cos(a) * 1.1 * burst, 0.15 + 0.6 * burst * Math.abs(Math.sin(a * 2)), 0.35 + Math.sin(a) * 0.5);
    d.scale.setScalar(1.2 - burst + 0.1);
  });

  const c = S.camera(t);
  camera.position.set(...c.pos);
  camera.lookAt(...c.look);
  (camera as THREE.PerspectiveCamera).updateProjectionMatrix();

  return (
    <>
      <color attach="background" args={["#8fc3ff"]} />
      <fog attach="fog" args={["#bfdcff", 30, 90]} />
      <hemisphereLight args={["#dbeaff", "#b08a5a", 0.9]} />
      <directionalLight
        position={[c.look[0] + 6, c.look[1] + 12, 9]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
        shadow-bias={-0.0004}
        target-position={[c.look[0], c.look[1], 0]}
      />
      <primitive object={world.scene} />
    </>
  );
}

function Card({ text, y, age }: { text: string; y: number; age: number }) {
  const k = Math.min(1, age / 0.18);
  return (
    <div
      style={{
        position: "absolute",
        top: y,
        width: "100%",
        textAlign: "center",
        fontFamily,
        fontWeight: 800,
        fontSize: 96,
        color: "white",
        WebkitTextStroke: "8px black",
        paintOrder: "stroke fill",
        transform: `scale(${0.8 + 0.2 * k})`,
        opacity: k,
      }}
    >
      {text}
    </div>
  );
}

function Follow({ age }: { age: number }) {
  // at the bottom, just above the strip Instagram covers with the handle and caption, with
  // an arrow down-left to Instagram's own (tappable) Follow button by the handle
  const pop = Math.min(1, age / 0.3);
  const k = (0.55 + 0.53 * pop - (pop > 0.7 ? (0.08 * (pop - 0.7)) / 0.3 : 0)) * (age > 0.3 ? 1 + 0.04 * Math.sin((age - 0.3) * 7) : 1);
  const nudge = age > 0.3 ? 10 * Math.abs(Math.sin((age - 0.3) * 6)) : 0;
  return (
    <div style={{ position: "absolute", top: 1290, width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", transform: `scale(${k})` }}>
        <div
          style={{
            fontFamily, fontWeight: 800, fontSize: 76, color: "#141414", background: "#ffd60a",
            border: "6px solid black", borderRadius: 70, padding: "14px 60px", boxShadow: "6px 10px 0 rgba(0,0,0,0.45)",
          }}
        >
          {S.FOLLOW.label}
        </div>
        <div style={{ fontFamily, fontWeight: 700, fontSize: 46, color: "white", WebkitTextStroke: "4px black", paintOrder: "stroke fill", marginTop: 14 }}>
          {S.FOLLOW.handle}
        </div>
      </div>
      <svg width="150" height="130" viewBox="0 0 150 130" style={{ position: "absolute", left: 150 - nudge, top: 150 + nudge, opacity: pop }}>
        <path d="M130 10 Q 90 70 30 100" stroke="black" strokeWidth="22" fill="none" strokeLinecap="round" />
        <path d="M30 60 L 22 108 L 70 112" stroke="black" strokeWidth="22" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M130 10 Q 90 70 30 100" stroke="#ffd60a" strokeWidth="11" fill="none" strokeLinecap="round" />
        <path d="M30 60 L 22 108 L 70 112" stroke="#ffd60a" strokeWidth="11" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

export const Staircase: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / S.FPS;
  const [handle] = useState(() => delayRender("loading the CC0 characters"));
  const [assets, setAssets] = useState<Assets | null>(null);
  useEffect(() => {
    loadAssets().then((a) => {
      setAssets(a);
      continueRender(handle);
    });
  }, [handle]);
  const world = useMemo(() => (assets ? buildWorld(assets) : null), [assets]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#8fc3ff" }}>
      {world ? ( // mount only once the characters exist: the canvas draws on mount and on frame change
        <ThreeCanvas
          width={S.W}
          height={S.H}
          shadows
          camera={{ fov: 30, near: 0.1, far: 200, position: [0, 3, 12] }}
          gl={{ antialias: true, preserveDrawingBuffer: true }}
        >
          <Scene world={world} t={t} />
        </ThreeCanvas>
      ) : null}
      {S.CARDS.filter((c) => t >= c.from && t < c.to).map((c) => (
        <Card key={c.text} text={c.text} y={c.y} age={t - c.from} />
      ))}
      {t >= S.FOLLOW.from ? <Follow age={t - S.FOLLOW.from} /> : null}
    </AbsoluteFill>
  );
};
