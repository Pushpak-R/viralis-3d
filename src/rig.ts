// Loads the CC0 Mesh2Motion mannequin and its clips, and poses a character for any time t
// from a list of clip segments (with short crossfades), frame-exactly: no clocks.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { staticFile } from "remotion";
import type { Segment } from "./story";

export type Assets = { model: THREE.Object3D; clips: Record<string, THREE.AnimationClip> };

const CLIPS = [
  "idle-a", "jump-2", "reject", "push", "hit-knockback", "freefall", "dizzy",
  "cheer-two-arms", "victory", "idle-talkingphone", "consume", "sitting-idle", "sleeping", "insult",
  "dance-arm-pump", "texting-walk",
];

// upper body from one clip, legs from another (e.g. texting while standing, not walking)
const UPPER = /^(spine|neck|head|clavicle|upperarm|lowerarm|hand|thumb|index|middle|ring|pinky)/;
function splice(name: string, top: THREE.AnimationClip, legs: THREE.AnimationClip) {
  const bone = (tr: THREE.KeyframeTrack) => tr.name.split(".")[0];
  const tracks = [
    ...top.tracks.filter((tr) => UPPER.test(bone(tr))),
    ...legs.tracks.filter((tr) => !UPPER.test(bone(tr))),
  ];
  return new THREE.AnimationClip(name, top.duration, tracks);
}

export async function loadAssets(): Promise<Assets> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // the clips are meshopt-compressed
  const model = await loader.loadAsync(staticFile("human/model.glb"));
  const clips: Record<string, THREE.AnimationClip> = {};
  await Promise.all(
    CLIPS.map(async (name) => {
      const g = await loader.loadAsync(staticFile(`human/anim/${name}.glb`));
      clips[name] = g.animations[0];
    }),
  );
  clips["texting"] = splice("texting", clips["texting-walk"], clips["idle-a"]);
  return { model: model.scene, clips };
}

export class Character {
  root: THREE.Group;
  body: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Record<string, THREE.AnimationAction> = {};

  constructor(assets: Assets, colour: string, roughness: number, private segments: Segment[]) {
    this.root = new THREE.Group();
    this.body = SkeletonUtils.clone(assets.model);
    const mat = new THREE.MeshStandardMaterial({ color: colour, roughness, metalness: 0 });
    this.body.traverse((o: any) => {
      if (o.isMesh) {
        o.material = mat;
        o.castShadow = true;
        o.receiveShadow = true;
        o.frustumCulled = false;
      }
    });
    this.root.add(this.body);
    this.mixer = new THREE.AnimationMixer(this.body);
    for (const [name, clip] of Object.entries(assets.clips)) {
      const a = this.mixer.clipAction(clip);
      a.play();
      a.paused = true;
      a.setEffectiveWeight(0);
      this.actions[name] = a;
    }
  }

  bone(name: string): THREE.Object3D {
    return this.body.getObjectByName(name)!;
  }

  private local(seg: Segment, t: number): number {
    const clip = this.actions[seg.clip].getClip();
    const dt = Math.max(0, t - seg.start);
    const speed = seg.fit ? clip.duration / seg.fit : seg.speed ?? 1;
    const time = dt * speed;
    return seg.loop ? time % clip.duration : Math.min(time, clip.duration - 1e-3);
  }

  /** Pose for time t: the active segment, faded in over 0.18 s from the one before. */
  pose(t: number) {
    let cur = 0;
    for (let i = 0; i < this.segments.length; i++) if (this.segments[i].start <= t) cur = i;
    const fade = 0.18;
    const seg = this.segments[cur];
    const p = cur > 0 ? Math.min(1, (t - seg.start) / fade) : 1;
    for (const a of Object.values(this.actions)) a.setEffectiveWeight(0);
    const on = (s: Segment, w: number) => {
      const a = this.actions[s.clip];
      a.time = this.local(s, t);
      a.setEffectiveWeight(a.getEffectiveWeight() + w);
    };
    if (p < 1) on(this.segments[cur - 1], 1 - p);
    on(seg, p);
    this.mixer.update(0);
  }
}
