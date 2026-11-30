/* 방을 3D로 그리고, 걸어 다니기와 책장 가까이 보기를 맡는다.
   기록과 창은 app.js가 맡고, 여기서는 window.BookRoom으로 읽기만 한다. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const B = window.BookRoom;
const wrap = document.getElementById('room');
const canvas = document.getElementById('view');
const tip = document.getElementById('tip');
const stick = document.getElementById('stick');

const EYE = 1.55;       // 눈높이(m)
const ROOM_D = 5.4;
const ROOM_H = 2.6;
const C = { innerW: 0.74, side: 0.03, depth: 0.27, plinth: 0.1, board: 0.024, clear: 0.27, gap: 0.05 };
C.outerW = C.innerW + C.side * 2;
C.h = C.plinth + B.ROWS * (C.clear + C.board) + C.board;
const DESK = { w: 1.3, d: 0.62, h: 0.74 };

const FONT = '"Pretendard Variable", Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
const FONT_SERIF = '"Nanum Myeongjo", AppleMyungjo, Batang, serif';
const PAPER = '#fbfaf4';
const INK = '#26221d';
const STAMP = '#4b3aa0';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (a, x, b) => Math.min(b, Math.max(a, x));
const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
} catch (e) {
  document.getElementById('nogl').hidden = false;
}
if (renderer) start();

function start() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, 1, 0.05, 200);
  camera.rotation.order = 'YXZ';

  const roomG = new THREE.Group();
  const furnG = new THREE.Group();
  scene.add(roomG, furnG);

  // 방 안에서 빛이 번지는 걸 흉내 낸다. 나무와 종이에 은은한 윤이 생긴다.
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(renderer), 0.04).texture;
  let envI = 0.5;

  /* ---------- 받아 온 모델 (Kenney, CC0. 출처는 models/CREDITS.md) ---------- */

  const MODEL_FILES = {
    desk: 'furn/desk', chair: 'furn/chairDesk', lampTable: 'furn/lampRoundTable', plant1: 'furn/plantSmall1', plant2: 'furn/plantSmall2',
    houseA: 'town/building-type-a', houseB: 'town/building-type-b', houseC: 'town/building-type-c',
    houseD: 'town/building-type-d', houseE: 'town/building-type-e', planter: 'town/planter',
    tree1: 'nature/tree_default', tree2: 'nature/tree_oak', tree3: 'nature/tree_fat', tree4: 'nature/tree_detailed',
    flowerR: 'nature/flower_redA', flowerY: 'nature/flower_yellowA', flowerP: 'nature/flower_purpleA',
    bush: 'nature/plant_bush', bushL: 'nature/plant_bushLarge',
  };
  // 받아 온 가구와 나무의 재질 이름별 색. 이 방의 나무색과 빛에 맞춰 다시 정했다.
  const KIT_COLORS = {
    wood: '#b47d4c', woodDark: '#7a4f30', metal: '#4b4e54', metalMedium: '#6c7077', metalDark: '#34363a', metalLight: '#b9bcc2',
    carpet: '#6f9483', carpetDarker: '#557565', carpetWhite: '#e8e2d6', plant: '#4f9a52', lamp: '#f4e7c6', _defaultMat: '#ddd6c9',
    grass: '#5aa24f', leafsGreen: '#4f9a52', woodBark: '#7a5a3c',
  };
  const models = {};      // 이름 -> 불러온 모델. 없으면 코드로 그린 것을 쓴다
  const lampMats = [];    // 스탠드 갓(밤에 밝힌다)
  const kitMats = new Set(); // 받아 온 모델의 재질 전부(빛이 바뀔 때 같이 맞춘다)
  let modelsDone = false;
  const gltf = new GLTFLoader();
  // 이 묶음의 색은 아주 밝게 잡혀 있어서 이 방의 빛에서는 하얗게 날아간다. 색을 이 방에 맞춘다.
  function tune(root) {
    const seen = new Set();
    root.traverse(o => {
      if (!o.isMesh || seen.has(o.material)) return;
      seen.add(o.material);
      kitMats.add(o.material);
      o.material.roughness = 0.9;
      const own = KIT_COLORS[o.material.name];
      if (own) o.material.color.set(own);
      else if (!o.material.map) o.material.color.multiplyScalar(0.7);
      if (o.material.name === 'lamp') { o.material.emissive = new THREE.Color('#ffd9a0'); lampMats.push(o.material); }
    });
    return root;
  }
  const modelsReady = Promise.allSettled(Object.entries(MODEL_FILES).map(([key, file]) =>
    gltf.loadAsync(`models/${file}.glb`).then(g => { models[key] = tune(g.scene); })));

  // 들일 수 있는 가구(목록은 app.js의 CATALOG). 쓰이는 것만 그때 불러온다.
  const KIT = 1.9;             // 가구 묶음을 이 방의 크기로 키우는 배율
  const KIND = {};
  B.CATALOG.forEach(c => { KIND[c.k] = c; });
  const KFOOT = {};            // 종류 -> 바닥에서 차지하는 가로, 세로
  const kindLoads = {};
  function loadKind(k) {
    if (!KIND[k]) return Promise.resolve();
    if (!kindLoads[k]) {
      kindLoads[k] = gltf.loadAsync(`models/furn/${k}.glb`).then(g => {
        const size = new THREE.Box3().setFromObject(g.scene).getSize(new THREE.Vector3());
        KFOOT[k] = [Math.max(0.2, size.x * KIT), Math.max(0.2, size.z * KIT)];
        models['k:' + k] = tune(g.scene);
      }, () => {});
    }
    return kindLoads[k];
  }
  const ensureKinds = ks => Promise.race([Promise.all([...new Set(ks)].map(loadKind)), new Promise(r => setTimeout(r, 3000))]);

  // 집 색을 바꿔 주는 그림 석 장(같은 묶음에 들어 있다)
  const houseSkins = ['variation-a', 'variation-b', 'variation-c'].map(n => {
    const t = new THREE.TextureLoader().load(`models/town/Textures/${n}.png`);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
  const HOUSE_TURN = 0;   // 집 모델의 정면이 카메라 쪽(+z)을 보게 돌리는 각도

  // 모델을 복사해 정해 준 크기로 맞춘다. 돌려주는 묶음의 원점은 모델의 바닥 가운데다.
  // fit: { h } 높이에 맞춤, { w } 너비에 맞춤, { box: [w, h, d] } 상자에 딱 맞춤(비율이 조금 달라진다)
  function fitted(key, fit) {
    const src = models[key];
    if (!src) return null;
    const obj = src.clone(true);
    const bb = new THREE.Box3().setFromObject(obj);
    const size = bb.getSize(new THREE.Vector3());
    let sx, sy, sz;
    if (fit.box) { sx = fit.box[0] / size.x; sy = fit.box[1] / size.y; sz = fit.box[2] / size.z; }
    else sx = sy = sz = fit.s || (fit.h ? fit.h / size.y : fit.w / size.x);
    obj.position.set(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
    const scaled = new THREE.Group();
    scaled.add(obj);
    scaled.scale.set(sx, sy, sz);
    const out = new THREE.Group();
    out.add(scaled);
    out.userData.size = [size.x * sx, size.y * sy, size.z * sz];
    out.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.envMapIntensity = envI; });
    });
    return out;
  }

  // 모델을 놓는다. tag와 list를 주면 누를 수 있는 것이 된다. 모델이 없으면 null.
  function put(parent, key, fit, x, y, z, ry = 0, tag, list) {
    const m = fitted(key, fit);
    if (!m) return null;
    m.position.set(x, y, z);
    m.rotation.y = ry;
    if (tag) m.traverse(o => { if (o.isMesh) { o.userData = { ...tag }; list.push(o); } });
    parent.add(m);
    return m;
  }
  let roomPicks = [];   // 방에 붙어 있어 누를 수 있는 것(문)
  let clock = null;     // 벽시계 바늘

  /* ---------- 빛 ---------- */

  const hemi = new THREE.HemisphereLight(0xfff6e6, 0x8d7a66, 2.2);
  const sun = new THREE.DirectionalLight(0xfff1dc, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  const lampLight = new THREE.PointLight(0xffd9a0, 6, 6, 2);
  const ceilLight = new THREE.PointLight(0xffe2b8, 0, 12, 2);
  const floorLight = new THREE.PointLight(0xffdcae, 1.2, 7, 2);
  scene.add(hemi, sun, sun.target, lampLight, ceilLight, floorLight);

  /* ---------- 재질 ---------- */

  function seeded(seed) {
    let s = seed >>> 0;
    return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  }

  function tone(hex, k) {
    const c = new THREE.Color(hex);
    c.lerp(new THREE.Color(k >= 0 ? '#ffffff' : '#000000'), Math.abs(k));
    return '#' + c.getHexString();
  }

  // 나무결. 널 여러 장(바닥)이나 한 장(가구)을 그린다. 위아래가 이어지게 그려서 반복해도 티가 안 난다.
  function woodTexture(base, planks, seed) {
    const S = 1024;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    const r = seeded(seed);
    const pw = S / planks;
    for (let i = 0; i < planks; i++) {
      g.fillStyle = tone(base, (r() - 0.5) * 0.2);
      g.fillRect(i * pw, 0, pw + 1, S);
      for (let k = 0; k < 44; k++) {
        const x = i * pw + r() * pw;
        const drift = (r() - 0.5) * 12;
        g.strokeStyle = `rgba(58,32,12,${(0.035 + r() * 0.085).toFixed(3)})`;
        g.lineWidth = 0.6 + r() * 1.8;
        g.beginPath();
        g.moveTo(x, 0);
        g.bezierCurveTo(x + drift, S * 0.33, x - drift, S * 0.66, x, S);
        g.stroke();
      }
      if (planks > 1) {
        g.fillStyle = 'rgba(38,20,8,0.5)';
        g.fillRect(i * pw, 0, 2, S);
        g.fillRect(i * pw, Math.floor(r() * S), pw, 2);
      }
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    return t;
  }

  const floorTex = woodTexture('#c0915f', 8, 7);
  const woodTex = woodTexture('#73492e', 1, 21);
  const woodDarkTex = woodTexture('#4d301e', 1, 33);

  const M = {
    floor: new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.58 }),
    wood: new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.66 }),
    woodDark: new THREE.MeshStandardMaterial({ map: woodDarkTex, roughness: 0.8 }),
    wall: new THREE.MeshStandardMaterial({ color: '#cfe2d9', roughness: 0.95 }),
    white: new THREE.MeshStandardMaterial({ color: '#f1eee8', roughness: 0.7 }),
    ceil: new THREE.MeshStandardMaterial({ color: '#f4f1eb', roughness: 1 }),
    rug: new THREE.MeshStandardMaterial({ color: '#5f8576', roughness: 1 }),
    rugEdge: new THREE.MeshStandardMaterial({ color: '#4c6b5e', roughness: 1 }),
    page: new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.95 }),
    metal: new THREE.MeshStandardMaterial({ color: '#3a3936', roughness: 0.45, metalness: 0.6 }),
    crt: new THREE.MeshStandardMaterial({ color: '#d8d0bc', roughness: 0.6 }), // 옛날 모니터의 누런 플라스틱
    ghost: new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false, roughness: 1 }), // 목표까지 남은 빈 칸
    ribbon: new THREE.MeshStandardMaterial({ color: '#b43a2e', roughness: 0.7 }),
    shade: new THREE.MeshStandardMaterial({ color: '#2f6b57', roughness: 0.5, side: THREE.DoubleSide, emissive: '#ffcf8a', emissiveIntensity: 0.25 }),
    bulb: new THREE.MeshBasicMaterial({ color: '#fff0cf' }),
    pane: new THREE.MeshBasicMaterial({ color: '#e4f0ff' }),
    ceilLamp: new THREE.MeshStandardMaterial({ color: '#f1eee8', roughness: 0.7, emissive: '#ffe2b8', emissiveIntensity: 0 }),
    cream: new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: 0.7, side: THREE.DoubleSide, emissive: '#ffcf8a', emissiveIntensity: 0.2 }),
    ghost: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.1, depthWrite: false }),
    dash: new THREE.LineDashedMaterial({ color: '#4a463f', dashSize: 0.05, gapSize: 0.035 }),
  };
  const clothMats = new Map();
  const clothMat = hex => {
    if (!clothMats.has(hex)) clothMats.set(hex, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.85, envMapIntensity: envI }));
    return clothMats.get(hex);
  };

  function box(w, h, d, mat, x, y, z, cast = true) {
    // 가구 모서리는 살짝 둥글린다. 아주 얇은 것만 각지게 둔다.
    const thin = Math.min(w, h, d);
    const geo = thin >= 0.02 ? new RoundedBoxGeometry(w, h, d, 2, Math.min(0.006, thin * 0.2)) : new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  }

  function clearGroup(g) {
    g.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.userData.own) o.userData.own.forEach(x => x.dispose());
    });
    g.clear();
  }

  /* ---------- 글자가 든 그림(책등, 번호판) ---------- */

  async function ensureFonts(text) {
    if (!document.fonts || !document.fonts.load) return;
    const jobs = [
      document.fonts.load(`700 32px ${FONT}`, text),
      document.fonts.load(`800 32px ${FONT_SERIF}`, text),
    ];
    await Promise.race([Promise.allSettled(jobs), new Promise(r => setTimeout(r, 1800))]);
  }

  const texCache = new Map(); // 열쇠 -> { tex, used }
  function cached(key, make) {
    let e = texCache.get(key);
    if (!e) {
      const t = new THREE.CanvasTexture(make());
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = maxAniso;
      e = { tex: t, used: true };
      texCache.set(key, e);
    }
    e.used = true;
    return e.tex;
  }

  const WIDE = /[ᄀ-ᇿ⺀-鿿가-힯豈-﫿　-〿＀-￯]/;

  // 세워 꽂힌 책등: 제목은 세로로, 한글은 똑바로, 로마자와 숫자는 눕혀서
  function drawSpine(b, s, W, H) {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = s.c;
    g.fillRect(0, 0, W, H);
    const sh = g.createLinearGradient(0, 0, W, 0);
    sh.addColorStop(0, 'rgba(0,0,0,0.2)');
    sh.addColorStop(0.28, 'rgba(255,255,255,0.07)');
    sh.addColorStop(0.7, 'rgba(255,255,255,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.24)');
    g.fillStyle = sh;
    g.fillRect(0, 0, W, H);

    const rules = y => { g.fillStyle = s.ink; g.globalAlpha = 0.75; g.fillRect(W * 0.12, y, W * 0.76, 2); g.fillRect(W * 0.12, y + 7, W * 0.76, 2); g.globalAlpha = 1; };
    let top = H * 0.05;
    if (s.variant === 2) {
      g.fillStyle = 'rgba(0,0,0,0.26)';
      g.fillRect(0, 0, W, H * 0.11);
      g.fillStyle = s.ink;
      g.fillRect(0, H * 0.11, W, 2);
      top = H * 0.14;
    } else if (s.variant === 1 || s.variant === 3) {
      rules(H * 0.04);
      top = H * 0.075;
    }

    const labelH = Math.round(clamp(30, W * 0.62, 46));
    const labelY = H - labelH - Math.round(H * 0.035);
    let limit = labelY - H * 0.025;
    if (s.variant === 3) { rules(labelY - 22); limit = labelY - 34; }

    // 별점을 매긴 책은 번호 라벨 위에 별과 숫자를 찍는다. 제목은 그 위에서 끝난다.
    const rate = b.rating || 0;
    let mark = null;
    if (rate && W >= 34) {
      const wide = W >= 62; // 넓은 책등은 별과 숫자를 나란히, 좁으면 위아래로
      const R = wide ? Math.min(W * 0.17, 17) : Math.min(W * 0.26, 14);
      const fsN = wide ? Math.min(W * 0.36, 34) : Math.min(W * 0.5, 26);
      const h = wide ? Math.max(R * 2, fsN) : R * 2 + fsN * 1.05;
      mark = { wide, R, fsN, h, y: limit - h / 2 - 2 };
      limit = mark.y - h / 2 - H * 0.02;
    }

    const fs = Math.min(W * 0.6, 46);
    g.font = `${s.serif ? 800 : 700} ${fs}px ${s.serif ? FONT_SERIF : FONT}`;
    g.fillStyle = s.ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const chars = [...b.title];
    let cur = top;
    let cut = false;
    for (let i = 0; i < chars.length && !cut; i++) {
      const ch = chars[i];
      if (ch === ' ') { cur += fs * 0.36; continue; }
      if (WIDE.test(ch)) {
        if (cur + fs * 1.02 > limit) { cut = true; break; }
        g.fillText(ch, W / 2, cur + fs * 0.53);
        cur += fs * 1.05;
      } else {
        let run = ch;
        while (i + 1 < chars.length && chars[i + 1] !== ' ' && !WIDE.test(chars[i + 1])) run += chars[++i];
        const m = g.measureText(run).width;
        if (cur + m > limit) { cut = true; break; }
        g.save();
        g.translate(W / 2, cur + m / 2);
        g.rotate(Math.PI / 2);
        g.fillText(run, 0, 0);
        g.restore();
        cur += m + fs * 0.14;
      }
    }
    if (cut) for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.arc(W / 2, Math.min(cur, limit - fs * 0.5) + fs * 0.12 + k * fs * 0.2, fs * 0.055, 0, Math.PI * 2);
      g.fill();
    }

    if (mark) {
      const star = (cx, cy, R) => {
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? R * 0.46 : R;
          g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
        }
        g.closePath();
        g.fill();
      };
      g.fillStyle = s.ink;
      g.font = `700 ${mark.fsN}px ${FONT}`;
      if (mark.wide) {
        const gap = mark.R * 0.4, wN = g.measureText(String(rate)).width;
        const x0 = W / 2 - (mark.R * 2 + gap + wN) / 2;
        star(x0 + mark.R, mark.y, mark.R);
        g.textAlign = 'left';
        g.fillText(String(rate), x0 + mark.R * 2 + gap, mark.y + 1);
        g.textAlign = 'center';
      } else {
        star(W / 2, mark.y - mark.h / 2 + mark.R, mark.R);
        g.fillText(String(rate), W / 2, mark.y + mark.h / 2 - mark.fsN * 0.48);
      }
    }

    // 번호 라벨: 흰 종이에 읽은 해 색 띠
    g.fillStyle = PAPER;
    g.fillRect(2, labelY, W - 4, labelH);
    g.fillStyle = s.band;
    g.fillRect(2, labelY, W - 4, 7);
    if (W >= 44) {
      g.fillStyle = INK;
      g.font = `700 ${Math.min(W * 0.34, 25)}px ${FONT}`;
      g.fillText(B.pad3(b.n), W / 2, labelY + 7 + (labelH - 7) / 2 + 1);
    }
    return cv;
  }

  // 책상에 눕혀 쌓인 책등: 제목은 가로로
  function drawFlat(b, s, W, H) {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = s.c;
    g.fillRect(0, 0, W, H);
    const sh = g.createLinearGradient(0, 0, 0, H);
    sh.addColorStop(0, 'rgba(255,255,255,0.1)');
    sh.addColorStop(0.5, 'rgba(255,255,255,0)');
    sh.addColorStop(1, 'rgba(0,0,0,0.22)');
    g.fillStyle = sh;
    g.fillRect(0, 0, W, H);

    const labelW = Math.round(H * 1.5);
    const labelX = W - labelW - 22;
    g.fillStyle = PAPER;
    g.fillRect(labelX, 4, labelW, H - 8);
    g.fillStyle = s.band;
    g.fillRect(labelX, 4, 7, H - 8);
    g.fillStyle = INK;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = `700 ${Math.min(H * 0.44, 26)}px ${FONT}`;
    g.fillText(B.pad3(b.n), labelX + 7 + (labelW - 7) / 2, H / 2 + 1);

    const fs = Math.min(H * 0.5, 34);
    g.font = `${s.serif ? 800 : 700} ${fs}px ${s.serif ? FONT_SERIF : FONT}`;
    g.fillStyle = s.ink;
    g.textAlign = 'left';
    const max = labelX - 44;
    let text = b.title;
    if (g.measureText(text).width > max) {
      while (text.length > 1 && g.measureText(text + '…').width > max) text = text.slice(0, -1);
      text += '…';
    }
    g.fillText(text, 24, H / 2 + 1);
    return cv;
  }

  // 폭에 맞게 줄을 나눈다. 띄어쓰기에서 먼저 끊고, 그래도 길면 글자에서. 넘치면 마지막 줄 끝에 …
  function wrapLines(g, text, max, n) {
    const out = [];
    let rest = String(text || '').trim();
    while (rest && out.length < n) {
      let i = rest.length;
      while (i > 1 && g.measureText(rest.slice(0, i)).width > max) i--;
      if (i < rest.length) { const sp = rest.lastIndexOf(' ', i); if (sp > 0) i = sp; }
      out.push(rest.slice(0, i).trim());
      rest = rest.slice(i).trim();
    }
    if (rest && out.length) {
      let t = out[out.length - 1];
      while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1);
      out[out.length - 1] = t + '…';
    }
    return out;
  }

  // 받침대에 세운 책의 앞표지. 그림 없이 천 색, 띠, 제목, 지은이만
  function drawCover(b, s, W, H) {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = s.c;
    g.fillRect(0, 0, W, H);
    const sh = g.createLinearGradient(0, 0, W, 0); // 왼쪽 접히는 곳은 조금 어둡게
    sh.addColorStop(0, 'rgba(0,0,0,0.2)');
    sh.addColorStop(0.07, 'rgba(0,0,0,0)');
    sh.addColorStop(1, 'rgba(255,255,255,0.05)');
    g.fillStyle = sh;
    g.fillRect(0, 0, W, H);
    g.fillStyle = s.band;
    g.fillRect(0, Math.round(H * 0.72), W, Math.max(6, Math.round(H * 0.03)));
    g.fillStyle = s.ink;
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    const max = W * 0.76, fs = W * 0.105;
    g.font = `${s.serif ? 800 : 700} ${fs}px ${s.serif ? FONT_SERIF : FONT}`;
    wrapLines(g, b.title, max, 3).forEach((t, i) => g.fillText(t, W / 2, H * 0.2 + fs + i * fs * 1.3));
    if (b.author) {
      g.font = `500 ${W * 0.06}px ${FONT}`;
      g.globalAlpha = 0.85;
      g.fillText(wrapLines(g, b.author, max, 1)[0], W / 2, H * 0.87);
    }
    return cv;
  }

  // 종이 번호판. parts: [글, 굵기, 색]
  function sign(parts, wM, hM) {
    const W = 512, H = Math.round(512 * hM / wM);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = PAPER;
    g.fillRect(0, 0, W, H);
    g.textBaseline = 'middle';
    const fs = H * 0.46;
    const widths = parts.map(([t, w]) => { g.font = `${w} ${fs}px ${FONT}`; return g.measureText(t).width; });
    const gap = fs * 0.42;
    const total = widths.reduce((a, b) => a + b, 0) + gap * (parts.length - 1);
    const k = Math.min(1, (W - 40) / total);
    let x = (W - total * k) / 2;
    parts.forEach(([t, w, color], i) => {
      g.font = `${w} ${fs * k}px ${FONT}`;
      g.fillStyle = color;
      g.fillText(t, x, H / 2 + 2);
      x += (widths[i] + gap) * k;
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mat);
    m.userData.own = [tex, mat];
    m.castShadow = true;
    return m;
  }

  /* ---------- 방 ---------- */

  let L = null;       // 지금 배치
  let lastRoom = '';

  const SIZES = { s: [7, 6], m: [9, 7], l: [12, 9] }; // 방 크기(가로, 세로 m)
  // 가구가 바닥에서 차지하는 자리(가로, 세로). 돌리면 가로와 세로가 바뀐다. kind: 'case', 'desk', 또는 가구 종류.
  const footOf = kind => (kind === 'case' ? [C.outerW, C.depth] : kind === 'desk' ? [DESK.w, DESK.d + 0.1] : KFOOT[kind] || [0.6, 0.6]);
  // 처음 방에 놓여 있는 가구의 종류
  const BASE = { rug: 'rugRectangle', lampFloor: 'lampRoundFloor', lounge: 'loungeChair', side: 'sideTable', plantBig: 'pottedPlant', coat: 'coatRackStanding' };

  // 가구가 차지하는 네모(돌린 것을 반영). pad만큼 넓힌다.
  function rectOf(kind, at, pad = 0) {
    const [w, d] = footOf(kind);
    const hw = (at.r % 2 ? d : w) / 2 + pad, hd = (at.r % 2 ? w : d) / 2 + pad;
    return [at.x - hw, at.x + hw, at.z - hd, at.z + hd];
  }

  // 가구가 바라보는 쪽(n)과, 그 가구를 마주 보고 섰을 때 화면 오른쪽(tng)
  function axes(at) {
    const a = at.r * Math.PI / 2;
    return { n: new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), tng: new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)) };
  }

  // 가구를 제자리에 제 방향으로 놓는다. inner의 원점은 가구 바닥 가운데, 앞은 +z.
  function placed(inner, at) {
    const out = new THREE.Group();
    out.position.set(at.x, 0, at.z);
    out.rotation.y = at.r * Math.PI / 2;
    out.add(inner);
    return out;
  }

  // 두 네모가 겹치나(맞닿은 것은 겹친 게 아니다)
  const hits = (a, b) => a[0] < b[1] - 0.01 && a[1] > b[0] + 0.01 && a[2] < b[3] - 0.01 && a[3] > b[2] + 0.01;
  // 책장 앞에 비워 둬야 하는 자리(사람이 서서 책을 보는 곳, 70cm)
  function frontZone(at) {
    const [x0, x1, z0, z1] = rectOf('case', at);
    const c = 0.7;
    return at.r === 0 ? [x0, x1, z1, z1 + c] : at.r === 1 ? [x1, x1 + c, z0, z1] : at.r === 2 ? [x0, x1, z0 - c, z0] : [x0 - c, x0, z0, z1];
  }

  function layout() {
    const st = B.state;
    const [W, D] = SIZES[st.room.size] || SIZES.m;
    const backZ = -D / 2;
    const doorZ = D / 2 - 1.35;
    const saved = st.room.items || {};
    const fit = (kind, at) => { // 저장된 자리가 방 밖이면 안으로 당긴다
      const a = { x: +at.x || 0, z: +at.z || 0, r: ((at.r | 0) % 4 + 4) % 4 };
      const [x0, x1, z0, z1] = rectOf(kind, a);
      const hw = (x1 - x0) / 2, hd = (z1 - z0) / 2;
      a.x = clamp(-W / 2 + hw + 0.02, a.x, W / 2 - hw - 0.02);
      a.z = clamp(-D / 2 + hd + 0.02, a.z, D / 2 - hd - 0.02);
      return a;
    };
    const dflt = {
      desk: { x: W / 2 - 1.65, z: backZ + (DESK.d + 0.1) / 2 + 0.01, r: 0 },
      rug: { x: 0, z: D / 2 - 2.1, r: 0 },
      lampFloor: { x: -W / 2 + 0.42, z: backZ + 0.42, r: 0 },
      lounge: { x: -W / 2 + 0.72, z: D / 2 - 2, r: 1 },
      side: { x: -W / 2 + 0.45, z: D / 2 - 1.15, r: 1 },
      plantBig: { x: W / 2 - 0.45, z: backZ + 0.45, r: 0 },
      coat: { x: W / 2 - 0.4, z: doorZ - 0.95, r: 0 },
    };
    // 가구: 손을 댄 적이 있으면 저장된 그대로, 없으면 처음 배치(옮긴 자리만 반영)
    const items = {};
    if (st.room.furnished) {
      Object.entries(saved).forEach(([id, it]) => {
        const k = id === 'desk' ? 'desk' : it.k;
        if (k === 'desk' || KIND[k]) items[id] = { ...fit(k, it), k, ...(it.c ? { c: it.c } : {}) };
      });
    } else {
      Object.keys(dflt).forEach(id => {
        const k = id === 'desk' ? 'desk' : BASE[id];
        items[id] = { ...fit(k, saved[id] || dflt[id]), k, ...(saved[id] && saved[id].c ? { c: saved[id].c } : {}) };
      });
    }
    if (!items.desk) items.desk = { ...fit('desk', dflt.desk), k: 'desk' }; // 책상은 늘 하나 있다
    const isSolid = it => it.k === 'desk' || !KIND[it.k].flat;

    // 책장. 자리를 따로 정하지 않은 책장은 뒤쪽 벽에 왼쪽부터 서고, 벽이 차면 방 안쪽에 줄지어 선다.
    // 이미 무언가 놓인 자리나 다른 책장 앞은 건너뛴다.
    const step = C.outerW + C.gap;
    const perRow = Math.max(1, Math.floor((W - 4.3) / step));
    const slot = i => {
      const row = Math.floor(i / perRow), col = i % perRow;
      return { x: -W / 2 + 1 + C.outerW / 2 + col * step, z: row === 0 ? backZ + C.depth / 2 + 0.01 : backZ + 1.9 + (row - 1) * 1.5, r: 0 };
    };
    const taken = Object.values(items).filter(isSolid).map(it => rectOf(it.k, it));
    st.cases.forEach(c => { if (c.at) { const at = fit('case', c.at); taken.push(rectOf('case', at), frontZone(at)); } });
    let si = 0;
    const nextSlot = () => {
      for (; si < 300; si++) {
        const at = slot(si);
        if (at.z > D / 2 - 1.3) break; // 방 앞쪽까지 다 찼다
        const r = rectOf('case', at), fr = frontZone(at);
        if (!taken.some(t => hits(r, t) || hits(fr, t))) { si++; taken.push(r, fr); return at; }
      }
      return fit('case', slot(0)); // 빈자리가 없다(겹칠 수 있다)
    };
    const cases = st.cases.map(c => ({ id: c.id, name: c.name, at: c.at ? fit('case', c.at) : nextSlot() }));
    const more = nextSlot();
    const solid = [
      ...cases.map(c => ['case:' + c.id, 'case', c.at]),
      ...Object.entries(items).filter(([, it]) => isSolid(it)).map(([id, it]) => [id, it.k, it]),
    ];
    return {
      W, D, backZ, doorZ, cases, items, more,
      // rect: 걸을 때 비켜 가는 네모(조금 넓게), raw: 가구가 실제로 차지하는 네모, front: 책장 앞에 비워 두는 자리
      obstacles: [...solid.map(([id, k, at]) => ({ id, rect: rectOf(k, at, 0.2), raw: rectOf(k, at), front: k === 'case' ? frontZone(at) : null })), ...libObstacles(W, D)],
    };
  }

  /* ---------- 끝판왕 서재(예시 집 테마 'library') ----------
     짙은 나무 벽, 천장까지 닿는 벽 책장, 2층 난간, 벽난로, 샹들리에. 2층은 보기만 하고 올라갈 수 없다.
     먼 책은 제목 없는 색 책등을 한 덩어리(InstancedMesh)로 그려 가볍게 한다. 조각 장식과 앤티크 곡선은 단순한 판과 막대로 대신한다. */
  const LIB = {
    H: 5, wall: '#3b2416', floor: '#6f4a31', ceil: '#24160d',
    shelfD: 0.32, row: 0.36, bay: 0.9, deckY: 2.55, deckD: 0.95, fireZ: 0.5,
    books: ['#5a1f1b', '#6e2a1f', '#3f2a1d', '#2f3b2a', '#1f2d3d', '#7a5a35', '#8c3b26', '#4a3326', '#a0773f', '#27324a', '#5b4636', '#3a1c1c', '#6b4f2a', '#2c2420', '#7d6a4f'],
  };
  const libMats = {
    shelf: new THREE.MeshStandardMaterial({ color: '#4a2c1a', roughness: 0.72 }),
    trim: new THREE.MeshStandardMaterial({ color: '#2e1b10', roughness: 0.6 }),
    book: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 }),
    iron: new THREE.MeshStandardMaterial({ color: '#3a332c', roughness: 0.45, metalness: 0.5 }),
    brass: new THREE.MeshStandardMaterial({ color: '#b08a4a', roughness: 0.35, metalness: 0.8 }),
    candle: new THREE.MeshStandardMaterial({ color: '#efe3c8', roughness: 0.8 }),
    flame: new THREE.MeshStandardMaterial({ color: '#ffd49a', emissive: '#ffb25a', emissiveIntensity: 2, roughness: 1 }),
    fireA: new THREE.MeshBasicMaterial({ color: '#ff7a2a' }),
    fireB: new THREE.MeshBasicMaterial({ color: '#ffc45a' }),
    stone: new THREE.MeshStandardMaterial({ color: '#2b2623', roughness: 0.55 }),
    soot: new THREE.MeshStandardMaterial({ color: '#0b0908', roughness: 1 }),
    log: new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 1 }),
    canvas: new THREE.MeshStandardMaterial({ color: '#3b3a2c', roughness: 0.95 }),
    spines: new THREE.MeshStandardMaterial({ color: '#bfae96', roughness: 0.82 }),                     // 제목 있는 책등(그림은 libSpineAtlas가 채운다)
    bookSide: new THREE.MeshStandardMaterial({ color: '#bfae96', vertexColors: true, roughness: 0.85 }), // 그 책들의 표지와 종이 면
  };
  // 받아 온 가구도 이 집에서는 짙은 나무와 가죽 색으로
  const LIB_KIT = { wood: '#7a4a2c', woodDark: '#4e2f1c', carpet: '#93392f', carpetDarker: '#6e2a24', carpetWhite: '#cdbb98', _defaultMat: '#a89478', metal: '#3a3430', metalMedium: '#6b5a3e', metalLight: '#a08a5a', plant: '#3f6b3a' };
  function themeKit(on) {
    kitMats.forEach(m => { const c = on ? LIB_KIT[m.name] : KIT_COLORS[m.name]; if (c) m.color.set(c); });
  }
  const isLib = () => B.theme === 'library' && place !== 'town';
  const isPark = () => B.theme === 'park' && place !== 'town';
  // 책 읽는 공원(예시 집 테마 'park'): 벽 대신 낮은 생울타리, 잔디, 분수, 나무, 가로등. 긴 의자에 앉아 읽는다.
  const PARK = { fountain: [0, 0.2], trees: [[-4.9, -3.4, 'tree2'], [-2.3, -3.6, 'tree1'], [2.1, -3.7, 'tree3'], [-5.0, 2.9, 'tree2'], [4.7, -1.6, 'tree4'], [-5.1, -0.3, 'tree1']] };
  const parkMats = {
    hedge: new THREE.MeshStandardMaterial({ color: '#4c7a3c', roughness: 1 }),
    sand: new THREE.MeshStandardMaterial({ color: '#cdb892', roughness: 1 }),
    stone: new THREE.MeshStandardMaterial({ color: '#b9b2a6', roughness: 0.8 }),
    water: new THREE.MeshStandardMaterial({ color: '#4f86a8', roughness: 0.12, metalness: 0.2 }),
    iron: new THREE.MeshStandardMaterial({ color: '#2b2d2f', roughness: 0.5, metalness: 0.5 }),
    lantern: new THREE.MeshStandardMaterial({ color: '#fff1cf', emissive: '#ffd58a', emissiveIntensity: 0.6, roughness: 0.6 }),
  };
  const roomH = () => (B.theme === 'library' ? LIB.H : B.theme === 'publib' ? PUB.H : ROOM_H);
  // 내 집 2층 다락(테마 'attic'): 옆벽은 무릎 높이까지, 그 위는 지붕 비탈, 가운데 용마루. 뒤와 앞은 뾰족한 박공벽
  const ATTIC = { knee: 1.4, ridge: 3.2 };
  const atticRoof = new THREE.MeshStandardMaterial({ color: '#d8bf98', roughness: 0.9 });
  const atticBeam = new THREE.MeshStandardMaterial({ color: '#8a6142', roughness: 0.8 });
  // 마을 도서관(예시 집 테마 'publib'): 밝은 공공 도서관. 줄지어 선 양면 서가와 분류 표지, 의자 딸린 열람 탁자, 천장 조명, 큰 창
  const PUB = {
    H: 3.4, stacks: [-4.3, -2.7, -1.1, 0.5, 2.1], stackZ: [-4.15, -1.0], stackH: 2.0,
    labels: ['000 총류', '100 철학', '800 문학', '900 역사', '400 자연과학'],
    tables: [[-3.6, 1.75], [-0.6, 1.75]], tableW: 2.4, tableD: 0.9, tableH: 0.76, lift: 4.2,
    books: ['#3d6e8f', '#c46a4a', '#e0b45a', '#5b8a5a', '#8a5a8f', '#d9d2c4', '#2f4b6e', '#b04a4a', '#7a9ab5', '#e6dccb', '#6b8f71', '#c98f5a'],
  };
  // 층마다 다른 모습(app.js LIB_FLOORS의 style). 벽, 바닥, 서가, 서가 끝판, 탁자, 책 색, 스탠드 갓
  const PUB_STYLE = {
    base: { wall: '#ece6dc', floor: '#ffffff', shelf: '#c9a77c', end: '#3f5f73', table: '#b98a58', shade: '#2f6b4f', books: PUB.books },
    lit: { wall: '#f1dcc0', floor: '#e2b98c', shelf: '#a8693a', end: '#7b3a2a', table: '#a8693a', shade: '#7b3a2a',
      books: ['#8c3b26', '#c46a4a', '#e0b45a', '#7a4a2c', '#b04a4a', '#d9a06b', '#5a1f1b', '#e6dccb', '#9a6a3a', '#c98f5a', '#6b8f71'] },
    hist: { wall: '#cdb796', floor: '#a9805a', shelf: '#5a3a24', end: '#2e221a', table: '#8a5a32', shade: '#2f5a3f', books: LIB.books },
    sci: { wall: '#f8f7f3', floor: '#e4e4e0', shelf: '#f1efe9', end: '#2f6f8f', table: '#dcd8cf', shade: '#2f6f8f',
      books: ['#2f6f8f', '#e05a4a', '#f2c14e', '#3a9a7a', '#5b5fb4', '#f2f0ea', '#1f2d3d', '#e88a3a', '#7ab0d8', '#c94f7c'] },
    view: { wall: '#eef1ee', floor: '#d9cbb6', shelf: '#c9a77c', end: '#3f5f73', table: '#b98a58', shade: '#2f6b4f', books: PUB.books },
  };
  const pubStyle = () => PUB_STYLE[(B.floor && B.floor.style) || 'base'] || PUB_STYLE.base;
  const pubKey = () => (B.floor && B.floor.style) || 'base';
  // 층마다 따로 짠 붙박이(2026-12-02 다시 짬: 색만 다르던 것을 층 갈래에 맞는 배치로).
  // walls: 벽 서가 [축, 벽 자리, 안쪽(+1/-1), 시작, 끝, 높이], stacks: 양면 서가 [축, 자리, 시작, 끝, 높이],
  // tables: 열람 탁자 [x, z, 길이], carrels: 왼쪽 창가 열람 칸의 z, blocks: 걸을 때 비켜 갈 것 [이름, x, z, 반폭, 반깊이]
  const PUB_LAYOUT = {
    base: { stacks: PUB.stacks.map(sx => ['z', sx, PUB.stackZ[0], PUB.stackZ[1], PUB.stackH]), tables: PUB.tables.map(([x, z]) => [x, z, PUB.tableW]), blocks: [] },
    lit: { // 2층 문학: 벽을 두른 서가와 가운데 소설 라운지, 새로 나온 소설 진열대
      walls: [['x', -4.5, 1, -6, 3.2, 2.4], ['z', 6, -1, -4.5, -0.75, 2.4]], tables: [],
      blocks: [['show', 2.1, 3.65, 0.85, 0.42]],
    },
    hist: { // 3층 인문·역사: 천장까지 닿는 벽 서가, 창가 열람 칸을 나누는 서가 둘, 긴 참나무 탁자, 유물 진열장, 목록 카드함, 흉상, 지구본
      walls: [['x', -4.5, 1, -6, 3.2, 3.25]], stacks: [['x', -1.3, -6, -3.75, 2.3], ['x', 1.3, -6, -3.75, 2.3]],
      tables: [[-0.2, 0.9, 5.0]], carrels: [-2.6, 0, 2.6],
      blocks: [['vit0', -1.8, 3.6, 0.65, 0.35], ['vit1', 0.6, 3.6, 0.65, 0.35], ['cat', 5.72, -2.6, 0.3, 0.75], ['globe', -3.2, -3.6, 0.25, 0.25], ['bust', 2.55, -3.6, 0.25, 0.25]],
    },
    sci: { // 4층 과학·예술: 낮은 벽 서가 위 그림과 주기율표, 가운데 DNA 조각, 이젤 둘과 물감 탁자, 창가 망원경, 칠판, 행성 모형
      walls: [['x', -4.5, 1, -6, 3.2, 1.2]], tables: [[1.4, 2.4, 2.4]],
      blocks: [['dna', -0.9, 0.1, 0.5, 0.5], ['easel0', -4.7, -1.3, 0.38, 0.32], ['easel1', -4.7, 1.3, 0.38, 0.32], ['paint', -3.3, 3.2, 0.55, 0.3], ['scope', -5.0, -3.4, 0.35, 0.35]],
    },
    view: { tables: [], blocks: [['bean0', 0.2, 3.55, 0.45, 0.45], ['bean1', 1.45, 3.95, 0.45, 0.45], ['bean2', 2.7, 3.45, 0.45, 0.45]] },
  };
  const pubLayout = () => PUB_LAYOUT[pubKey()] || PUB_LAYOUT.base;
  const pubTables = () => pubLayout().tables || [];
  const CARREL = { x0: -5.8, x1: -5.25, w: 1.0 }; // 창가 열람 칸 책상(의자 x -4.9에서 가장자리까지 0.35)
  // 걸을 때 비켜 갈 네모들(서가, 탁자, 열람 칸 책상, 붙박이)
  function pubRects(D) {
    const L2 = pubLayout(), out = [], sd = LIB.shelfD;
    (L2.walls || []).forEach(([ax, at, inn, a, b], i) => out.push(['wall' + i, ...(ax === 'x' ? [a, b, Math.min(at, at + inn * sd), Math.max(at, at + inn * sd)] : [Math.min(at, at + inn * sd), Math.max(at, at + inn * sd), a, b])]));
    (L2.stacks || []).forEach(([ax, at, a, b], i) => out.push(['stack' + i, ...(ax === 'x' ? [a, b, at - sd - 0.04, at + sd + 0.04] : [at - sd - 0.04, at + sd + 0.04, a, b])]));
    (L2.tables || []).forEach(([tx, tz, tw], i) => out.push(['table' + i, tx - tw / 2, tx + tw / 2, tz - PUB.tableD / 2, tz + PUB.tableD / 2]));
    (L2.carrels || []).forEach((cz, i) => out.push(['carrel' + i, CARREL.x0, CARREL.x1, cz - CARREL.w / 2, cz + CARREL.w / 2]));
    (L2.blocks || []).forEach(([id, x, z, hw, hd]) => out.push([id, x - hw, x + hw, z - hd, z + hd]));
    return out;
  }
  const viewMats = []; // 5층 창밖 풍경(낮밤에 따라 어두워진다)
  const pubMats = {
    shelf: new THREE.MeshStandardMaterial({ color: '#c9a77c', roughness: 0.7 }),
    end: new THREE.MeshStandardMaterial({ color: '#3f5f73', roughness: 0.6 }),
    table: new THREE.MeshStandardMaterial({ color: '#b98a58', roughness: 0.55 }),
    leg: new THREE.MeshStandardMaterial({ color: '#3b3b3b', roughness: 0.5, metalness: 0.4 }),
    shade: new THREE.MeshStandardMaterial({ color: '#2f6b4f', roughness: 0.4, emissive: '#ffe8b0', emissiveIntensity: 0.2 }),
    panel: new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fff6e0', emissiveIntensity: 0.9, roughness: 1 }),
  };
  const libFire = new THREE.Vector3();
  const DECK_TOP = LIB.deckY + 0.08; // 2층 바닥판 윗면(두께 0.16 판의 가운데가 deckY)
  const libStair = (W, D) => ({ x0: W / 2 - LIB.shelfD - 0.78, x1: W / 2 - LIB.shelfD - 0.02, zTop: -D / 2 + LIB.deckD, n: 14, run: 3.05 });
  // 끝판왕 서재 2층에서 걸을 수 있는 곳: 뒤 벽 따라 한 줄, 왼쪽 벽 따라 한 줄(벽 책장과 난간 사이), 계단 입구
  function libDeck() {
    const W = L.W, D = L.D, sd = LIB.shelfD, dd = LIB.deckD, m = 0.15, S = libStair(W, D);
    return { S, sx: (S.x0 + S.x1) / 2, foot: S.zTop + S.run,
      back: [-W / 2 + sd + m, W / 2 - sd - m, -D / 2 + sd + m, -D / 2 + dd - 0.17],
      left: [-W / 2 + sd + m, -W / 2 + dd - 0.17, -D / 2 + sd + m, D / 2 - 0.3],
      mouth: [S.x0 + 0.17, S.x1 - 0.17] };
  }
  const inR = (r, x, z) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3];
  const onDeck = (dk, x, z) => inR(dk.back, x, z) || inR(dk.left, x, z) || (x >= dk.mouth[0] && x <= dk.mouth[1] && z >= dk.back[2] && z <= dk.S.zTop + 0.02);
  // 2층 안에서 갈 길: 뒤 줄과 왼쪽 줄을 오갈 때는 모퉁이를 거친다
  function deckRoute(dk, x, z) {
    const cx = (dk.left[0] + dk.left[1]) / 2, cz = (dk.back[2] + dk.back[3]) / 2;
    const inLeft = (px, pz) => px <= dk.left[1] + 0.05 && pz > dk.back[3];
    return inLeft(me.x, me.z) !== inLeft(x, z) ? [{ x: cx, z: cz, raw: true }, { x, z, raw: true }] : [{ x, z, raw: true }];
  }
  // 계단으로 오르내리는 길
  // raw: 계단과 2층 위의 점이라 길찾기 없이 곧장 간다
  const upRoute = dk => [{ x: dk.sx, z: dk.foot + 0.35 }, { x: dk.sx, z: dk.S.zTop - 0.25, raw: true }];
  const downRoute = dk => [{ x: dk.sx, z: dk.S.zTop - 0.2, raw: true }, { x: dk.sx, z: dk.foot + 0.45, raw: true }];
  // 방 안에서 가구를 돌아가는 길(0.2m 칸 A*). 곧장 갈 수 있으면 곧장 간다. 1층 바닥에서만 쓴다
  function findPath(x0, z0, x1, z1) {
    const [bx0, bx1, bz0, bz1] = bounds(), S = 0.2;
    const rects = L.obstacles.map(o => o.rect);
    const blockedAt = (x, z) => rects.some(r => x > r[0] && x < r[1] && z > r[2] && z < r[3]);
    const clearLine = (ax, az, bx, bz) => {
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.08);
      for (let i = 1; i <= n; i++) { const t = i / n; if (blockedAt(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
      return true;
    };
    if (clearLine(x0, z0, x1, z1)) return [{ x: x1, z: z1 }];
    const nx = Math.floor((bx1 - bx0) / S) + 1, nz = Math.floor((bz1 - bz0) / S) + 1, N = nx * nz;
    const ix = x => clamp(0, Math.round((x - bx0) / S), nx - 1), iz = z => clamp(0, Math.round((z - bz0) / S), nz - 1);
    const block = new Uint8Array(N);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) block[j * nx + i] = blockedAt(bx0 + i * S, bz0 + j * S) ? 1 : 0;
    const start = iz(z0) * nx + ix(x0);
    let goal = iz(z1) * nx + ix(x1);
    block[start] = 0;
    if (block[goal]) { // 가구 위를 눌렀으면 그 가구 바로 옆 빈 데까지
      let best = -1, bd = Infinity;
      for (let k = 0; k < N; k++) if (!block[k]) { const d = Math.hypot(bx0 + (k % nx) * S - x1, bz0 + Math.floor(k / nx) * S - z1); if (d < bd) { bd = d; best = k; } }
      if (best < 0) return [{ x: x1, z: z1 }];
      goal = best; x1 = bx0 + (best % nx) * S; z1 = bz0 + Math.floor(best / nx) * S;
      if (clearLine(x0, z0, x1, z1)) return [{ x: x1, z: z1 }];
    }
    const g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const gi = goal % nx, gj = (goal - gi) / nx;
    const h = k => Math.hypot(k % nx - gi, Math.floor(k / nx) - gj);
    const open = [start];
    g[start] = 0;
    while (open.length) {
      let b = 0;
      for (let q = 1; q < open.length; q++) if (g[open[q]] + h(open[q]) < g[open[b]] + h(open[b])) b = q;
      const k = open.splice(b, 1)[0];
      if (k === goal) break;
      if (done[k]) continue;
      done[k] = 1;
      const i = k % nx, j = (k - i) / nx;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        const ii = i + di, jj = j + dj;
        if ((!di && !dj) || ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
        const kk = jj * nx + ii;
        if (block[kk] || done[kk] || (di && dj && (block[j * nx + ii] || block[jj * nx + i]))) continue;
        const ng = g[k] + (di && dj ? 1.4142 : 1);
        if (ng < g[kk]) { g[kk] = ng; from[kk] = k; open.push(kk); }
      }
    }
    if (from[goal] < 0) return [{ x: x1, z: z1 }];
    const pts = [];
    for (let k = goal; k !== start && k >= 0; k = from[k]) pts.push({ x: bx0 + (k % nx) * S, z: bz0 + Math.floor(k / nx) * S });
    pts.reverse();
    pts[pts.length - 1] = { x: x1, z: z1 };
    const out = []; // 곧장 보이는 점까지 건너뛰어 꺾는 곳만 남긴다
    let ax = x0, az = z0, q = 0;
    while (q < pts.length) {
      let far = q;
      for (let t = pts.length - 1; t > q; t--) if (clearLine(ax, az, pts[t].x, pts[t].z)) { far = t; break; }
      out.push(pts[far]); ax = pts[far].x; az = pts[far].z; q = far + 1;
    }
    return out;
  }
  function goRoute(list) {
    if (place !== 'town' && L && !me.lv && !me.stair) list = [...findPath(me.x, me.z, list[0].x, list[0].z).slice(0, -1), ...list];
    me.goal = list[0]; me.route = list.slice(1);
  }
  // 발밑 높이: 계단은 밟고 있는 디딤판 윗면, 2층은 바닥판 윗면(잰 값)
  function footY() {
    if (place === 'town') return onBridge(me.x, me.z) ? 0.1 : 0; // 다리 바닥판 윗면
    if (!isLib() || !L) return 0;
    if (me.stair) {
      const dk = libDeck(), rise = LIB.deckY / dk.S.n, tread = dk.S.run / dk.S.n, i = Math.floor((dk.foot - me.z) / tread);
      return i < 0 ? 0 : Math.min(dk.S.n, i + 1) * rise + 0.0245; // 디딤판(두께 0.025)이 단 위 0.012에 얹혀 있다
    }
    return me.lv ? DECK_TOP : 0;
  }
  // 2층을 받치는 기둥 자리
  const libPosts = (W, D) => {
    const zb = -D / 2 + LIB.deckD, xl = -W / 2 + LIB.deckD;
    return [[xl, zb], [-1.9, zb], [1.6, zb], [xl, LIB.fireZ - 1.35], [xl, LIB.fireZ + 1.35]];
  };
  // 걸을 때 비켜 갈 것(벽난로, 기둥)
  function libObstacles(W, D) {
    const r = (id, x0, x1, z0, z1) => ({ id, raw: [x0, x1, z0, z1], rect: [x0 - 0.2, x1 + 0.2, z0 - 0.2, z1 + 0.2], front: null });
    if (B.theme === 'park') { // 분수와 나무 밑동
      const [fx, fz] = PARK.fountain;
      return [r('park:fountain', fx - 1.05, fx + 1.05, fz - 1.05, fz + 1.05), ...PARK.trees.map(([x, z], i) => r('park:tree' + i, x - 0.25, x + 0.25, z - 0.25, z + 0.25))];
    }
    if (B.theme === 'publib') { // 엘리베이터와 그 층의 서가, 탁자, 열람 칸, 붙박이(PUB_LAYOUT)
      return [r('pub:lift', PUB.lift - 0.65, PUB.lift + 0.65, -D / 2, -D / 2 + 0.12), ...pubRects(D).map(([id, x0, x1, z0, z1]) => r('pub:' + id, x0, x1, z0, z1))];
    }
    if (B.theme !== 'library') return [];
    const st = libStair(W, D);
    return [r('lib:fire', -W / 2, -W / 2 + 0.55, LIB.fireZ - 1.05, LIB.fireZ + 1.05), r('lib:stair', st.x0, st.x1, st.zTop, st.zTop + st.run),
      r('lib:globe', 3.2, 3.6, 2.0, 2.4),
      ...libPosts(W, D).map(([x, z], i) => r('lib:post' + i, x - 0.08, x + 0.08, z - 0.08, z + 0.08))];
  }
  // 같은 모양 상자 여럿을 한 번에 그린다. list: [x, y, z, 가로, 높이, 깊이]
  function instBoxes(list, mat, colors) {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    list.forEach((b, i) => {
      im.setMatrixAt(i, m4.compose(p.set(b[0], b[1], b[2]), q, sc.set(b[3], b[4], b[5])));
      if (colors) im.setColorAt(i, colors[i]);
    });
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.frustumCulled = false;
    return im;
  }
  // 끝판왕 서재 눈높이 두 줄에 꽂는 실제 책(제목과 지은이만. 표지 그림 없이 책등 글자로 그린다)
  const LIB_TITLES = [
    ['채식주의자', '한강'], ['소년이 온다', '한강'], ['작별하지 않는다', '한강'], ['82년생 김지영', '조남주'], ['아몬드', '손원평'], ['불편한 편의점', '김호연'],
    ['밝은 밤', '최은영'], ['쇼코의 미소', '최은영'], ['파친코', '이민진'], ['토지', '박경리'], ['태백산맥', '조정래'], ['아리랑', '조정래'], ['혼불', '최명희'],
    ['난장이가 쏘아올린 작은 공', '조세희'], ['광장', '최인훈'], ['무진기행', '김승옥'], ['운수 좋은 날', '현진건'], ['메밀꽃 필 무렵', '이효석'], ['소나기', '황순원'],
    ['날개', '이상'], ['탁류', '채만식'], ['상록수', '심훈'], ['삼대', '염상섭'], ['무정', '이광수'], ['하늘과 바람과 별과 시', '윤동주'], ['진달래꽃', '김소월'],
    ['남한산성', '김훈'], ['칼의 노래', '김훈'], ['나목', '박완서'], ['그 많던 싱아는 누가 다 먹었을까', '박완서'], ['엄마를 부탁해', '신경숙'], ['외딴방', '신경숙'],
    ['고래', '천명관'], ['살인자의 기억법', '김영하'], ['빛의 제국', '김영하'], ['종의 기원', '정유정'], ['7년의 밤', '정유정'], ['아가미', '구병모'],
    ['위저드 베이커리', '구병모'], ['피프티 피플', '정세랑'], ['보건교사 안은영', '정세랑'], ['시선으로부터', '정세랑'], ['저주토끼', '정보라'], ['두근두근 내 인생', '김애란'],
    ['바깥은 여름', '김애란'], ['구의 증명', '최진영'], ['천 개의 파랑', '천선란'], ['우리가 빛의 속도로 갈 수 없다면', '김초엽'], ['지구 끝의 온실', '김초엽'], ['이토록 평범한 미래', '김연수'],
    ['죄와 벌', '도스토옙스키'], ['카라마조프 가의 형제들', '도스토옙스키'], ['백치', '도스토옙스키'], ['안나 카레니나', '톨스토이'], ['전쟁과 평화', '톨스토이'], ['부활', '톨스토이'],
    ['노인과 바다', '헤밍웨이'], ['무기여 잘 있거라', '헤밍웨이'], ['위대한 개츠비', '피츠제럴드'], ['호밀밭의 파수꾼', '샐린저'], ['앵무새 죽이기', '하퍼 리'], ['1984', '조지 오웰'],
    ['동물농장', '조지 오웰'], ['멋진 신세계', '올더스 헉슬리'], ['화씨 451', '레이 브래드버리'], ['이방인', '알베르 카뮈'], ['페스트', '알베르 카뮈'], ['변신', '카프카'],
    ['소송', '카프카'], ['데미안', '헤르만 헤세'], ['수레바퀴 아래서', '헤르만 헤세'], ['싯다르타', '헤르만 헤세'], ['황야의 이리', '헤르만 헤세'], ['젊은 베르테르의 슬픔', '괴테'],
    ['파우스트', '괴테'], ['어린 왕자', '생텍쥐페리'], ['인간 실격', '다자이 오사무'], ['설국', '가와바타 야스나리'], ['노르웨이의 숲', '무라카미 하루키'], ['해변의 카프카', '무라카미 하루키'],
    ['백년의 고독', '마르케스'], ['콜레라 시대의 사랑', '마르케스'], ['오만과 편견', '제인 오스틴'], ['제인 에어', '샬럿 브론테'], ['폭풍의 언덕', '에밀리 브론테'], ['위대한 유산', '찰스 디킨스'],
    ['두 도시 이야기', '찰스 디킨스'], ['모비 딕', '허먼 멜빌'], ['주홍 글자', '너새니얼 호손'], ['레 미제라블', '빅토르 위고'], ['노트르담 드 파리', '빅토르 위고'], ['마담 보바리', '플로베르'],
    ['적과 흑', '스탕달'], ['고리오 영감', '발자크'], ['돈키호테', '세르반테스'], ['햄릿', '셰익스피어'], ['리어 왕', '셰익스피어'], ['맥베스', '셰익스피어'],
    ['오디세이아', '호메로스'], ['일리아스', '호메로스'], ['신곡', '단테'], ['데카메론', '보카치오'], ['걸리버 여행기', '조너선 스위프트'], ['로빈슨 크루소', '대니얼 디포'],
    ['프랑켄슈타인', '메리 셸리'], ['드라큘라', '브램 스토커'], ['지킬 박사와 하이드', '스티븐슨'], ['보물섬', '스티븐슨'], ['이상한 나라의 앨리스', '루이스 캐럴'], ['작은 아씨들', '올컷'],
    ['빨간 머리 앤', '몽고메리'], ['키다리 아저씨', '진 웹스터'], ['비밀의 화원', '버넷'], ['톰 소여의 모험', '마크 트웨인'], ['허클베리 핀의 모험', '마크 트웨인'], ['분노의 포도', '존 스타인벡'],
    ['에덴의 동쪽', '존 스타인벡'], ['생쥐와 인간', '존 스타인벡'], ['등대로', '버지니아 울프'], ['댈러웨이 부인', '버지니아 울프'], ['자기만의 방', '버지니아 울프'], ['율리시스', '제임스 조이스'],
    ['더블린 사람들', '제임스 조이스'], ['잃어버린 시간을 찾아서', '프루스트'], ['마의 산', '토마스 만'], ['양철북', '귄터 그라스'], ['향수', '쥐스킨트'], ['장미의 이름', '움베르토 에코'],
    ['나를 보내지 마', '가즈오 이시구로'], ['남아 있는 나날', '가즈오 이시구로'], ['눈먼 자들의 도시', '주제 사라마구'], ['연금술사', '파울로 코엘료'], ['그리스인 조르바', '카잔차키스'], ['닥터 지바고', '파스테르나크'],
    ['롤리타', '나보코프'], ['반지의 제왕', '톨킨'], ['호빗', '톨킨'], ['나니아 연대기', 'C. S. 루이스'], ['파리대왕', '윌리엄 골딩'], ['시계태엽 오렌지', '앤서니 버지스'],
    ['캐치-22', '조지프 헬러'], ['제5도살장', '커트 보니것'], ['빌러비드', '토니 모리슨'], ['시녀 이야기', '마거릿 애트우드'], ['파이 이야기', '얀 마텔'], ['책도둑', '마커스 주삭'],
    ['우리들', '자먀찐'], ['스토너', '존 윌리엄스'], ['코스모스', '칼 세이건'], ['이기적 유전자', '리처드 도킨스'], ['총, 균, 쇠', '재레드 다이아몬드'], ['사피엔스', '유발 하라리'],
    ['침묵의 봄', '레이첼 카슨'], ['월든', '소로'], ['군주론', '마키아벨리'], ['국가', '플라톤'], ['니코마코스 윤리학', '아리스토텔레스'], ['명상록', '마르쿠스 아우렐리우스'],
    ['에세', '몽테뉴'], ['팡세', '파스칼'], ['자유론', '존 스튜어트 밀'], ['국부론', '애덤 스미스'], ['차라투스트라는 이렇게 말했다', '니체'], ['논어', '공자'],
    ['도덕경', '노자'], ['장자', '장자'], ['열하일기', '박지원'], ['목민심서', '정약용'], ['난중일기', '이순신'], ['징비록', '류성룡'],
    ['정의란 무엇인가', '마이클 샌델'], ['죽음의 수용소에서', '빅터 프랭클'], ['안네의 일기', '안네 프랑크'], ['시간의 역사', '스티븐 호킹'], ['페르마의 마지막 정리', '사이먼 싱'],
    ['홍길동전', '허균'], ['구운몽', '김만중'], ['춘향전', '작자 미상'], ['박씨전', '작자 미상'], ['금오신화', '김시습'], ['허생전', '박지원'],
    ['동백꽃', '김유정'], ['봄봄', '김유정'], ['감자', '김동인'], ['배따라기', '김동인'], ['B사감과 러브레터', '현진건'], ['벙어리 삼룡이', '나도향'],
    ['님의 침묵', '한용운'], ['사슴', '백석'], ['정지용 시집', '정지용'], ['청록집', '박목월 외'], ['서시', '윤동주'], ['향수', '정지용'],
    ['원미동 사람들', '양귀자'], ['장마', '윤흥길'], ['관촌수필', '이문구'], ['객지', '황석영'], ['손님', '황석영'], ['오래된 정원', '황석영'],
    ['인간 시장', '김홍신'], ['우리들의 일그러진 영웅', '이문열'], ['젊은 날의 초상', '이문열'], ['새의 선물', '은희경'], ['마이너 리그', '은희경'], ['모순', '양귀자'],
    ['리진', '신경숙'], ['검은 꽃', '김영하'], ['퀴즈쇼', '김영하'], ['너의 목소리가 들려', '김영하'], ['나의 라임오렌지나무', '바스콘셀로스'], ['꽃들에게 희망을', '트리나 폴러스'],
    ['갈매기의 꿈', '리처드 바크'], ['모모', '미하엘 엔데'], ['끝없는 이야기', '미하엘 엔데'], ['샬롯의 거미줄', 'E. B. 화이트'], ['마틸다', '로알드 달'], ['찰리와 초콜릿 공장', '로알드 달'],
    ['오즈의 마법사', '프랭크 바움'], ['피터 팬', '제임스 배리'], ['정글북', '키플링'], ['80일간의 세계 일주', '쥘 베른'], ['해저 2만 리', '쥘 베른'], ['삼총사', '뒤마'],
    ['몬테크리스토 백작', '뒤마'], ['셜록 홈즈의 모험', '코난 도일'], ['바스커빌가의 개', '코난 도일'], ['그리고 아무도 없었다', '애거사 크리스티'], ['오리엔트 특급 살인', '애거사 크리스티'], ['환상의 여인', '윌리엄 아이리시'],
    ['양들의 침묵', '토머스 해리스'], ['용의자 X의 헌신', '히가시노 게이고'], ['나미야 잡화점의 기적', '히가시노 게이고'], ['상실의 시대', '무라카미 하루키'], ['1Q84', '무라카미 하루키'], ['키친', '요시모토 바나나'],
    ['마음', '나쓰메 소세키'], ['나는 고양이로소이다', '나쓰메 소세키'], ['라쇼몽', '아쿠타가와'], ['금각사', '미시마 유키오'], ['아Q정전', '루쉰'], ['광인일기', '루쉰'],
    ['삼국지', '나관중'], ['수호지', '시내암'], ['서유기', '오승은'], ['홍루몽', '조설근'], ['붉은 수수밭', '모옌'], ['허삼관 매혈기', '위화'],
    ['인생', '위화'], ['고도를 기다리며', '사뮈엘 베케트'], ['인형의 집', '입센'], ['갈매기', '체호프'], ['벚꽃 동산', '체호프'], ['세일즈맨의 죽음', '아서 밀러'],
    ['욕망이라는 이름의 전차', '테네시 윌리엄스'], ['로미오와 줄리엣', '셰익스피어'], ['오셀로', '셰익스피어'], ['베니스의 상인', '셰익스피어'], ['한여름 밤의 꿈', '셰익스피어'], ['템페스트', '셰익스피어'],
    ['실낙원', '존 밀턴'], ['캔터베리 이야기', '초서'], ['돈 후안', '바이런'], ['악의 꽃', '보들레르'], ['풀잎', '월트 휘트먼'], ['기탄잘리', '타고르'],
    ['예언자', '칼릴 지브란'], ['맹자', '맹자'], ['대학·중용', '공자 문하'], ['순수이성비판', '칸트'], ['방법서설', '데카르트'],
    ['리바이어던', '홉스'], ['사회계약론', '루소'], ['에밀', '루소'], ['종의 기원', '찰스 다윈'], ['꿈의 해석', '프로이트'], ['역사란 무엇인가', 'E. H. 카'],
    ['로마인 이야기', '시오노 나나미'], ['그리스 로마 신화', '토마스 불핀치'], ['침묵의 세계', '막스 피카르트'],
  ];
  // 책등 그림을 한 장(2048px)에 모아 둔다. 한 칸 40x320px, 306칸. 같은 제목은 지은이 있는 판과 없는 판 두 가지(색이 달라진다).
  let libAtlas = null;
  function libSpineAtlas() {
    if (libAtlas) return libAtlas;
    const cw = 40, ch = 320, cols = 51, n = Math.min(LIB_TITLES.length * 2, cols * 6);
    const cv = document.createElement('canvas');
    cv.width = cv.height = 2048;
    const g = cv.getContext('2d');
    const cells = [];
    for (let i = 0; i < n; i++) {
      const [title, author] = LIB_TITLES[i % LIB_TITLES.length];
      const b = { title, author: i < LIB_TITLES.length ? author : '', n: 1 + (i * 37) % 400, color: 'auto', read: `${2010 + (i % 16)}-01-01`, rating: 0, pages: 180 + (i * 53) % 500 };
      const sp = B.spec(b);
      const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
      g.drawImage(drawSpine(b, sp, cw, ch), x, y);
      cells.push({ u0: x / 2048, u1: (x + cw) / 2048, v0: 1 - (y + ch) / 2048, v1: 1 - y / 2048, c: new THREE.Color(sp.c) });
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    libMats.spines.map = tex;
    libMats.spines.needsUpdate = true;
    libAtlas = { tex, cells };
    return libAtlas;
  }
  // 제목 있는 책 여럿을 한 덩어리로: 앞(책등)은 그림 한 장에서 제 칸을, 나머지 면은 표지 색과 종이 색
  function titledBooks(list) {
    const at = libSpineAtlas();
    const tpl = new THREE.BoxGeometry(1, 1, 1);
    const tp = tpl.attributes.position.array, tn = tpl.attributes.normal.array, tu = tpl.attributes.uv.array, ti = tpl.index.array;
    const N = list.length;
    const pos = new Float32Array(N * 72), nor = new Float32Array(N * 72), uv = new Float32Array(N * 48), col = new Float32Array(N * 72);
    const iFront = [], iRest = [];
    const m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), v = new THREE.Vector3();
    const paper = new THREE.Color('#d9ccb0');
    list.forEach((b, k) => {
      const cell = at.cells[b.cell % at.cells.length];
      m4.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e.set(0, b.ry, 0)), sc.set(b.w, b.h, b.d));
      nm.getNormalMatrix(m4);
      for (let j = 0; j < 24; j++) {
        const o3 = (k * 24 + j) * 3, o2 = (k * 24 + j) * 2, face = j >> 2;
        v.fromArray(tp, j * 3).applyMatrix4(m4).toArray(pos, o3);
        v.fromArray(tn, j * 3).applyMatrix3(nm).normalize().toArray(nor, o3);
        if (face === 4) { uv[o2] = cell.u0 + (cell.u1 - cell.u0) * tu[j * 2]; uv[o2 + 1] = cell.v0 + (cell.v1 - cell.v0) * tu[j * 2 + 1]; }
        (face === 2 || face === 3 ? paper : cell.c).toArray(col, o3);
      }
      for (let f = 0; f < 6; f++) for (let t = 0; t < 6; t++) (f === 4 ? iFront : iRest).push(k * 24 + ti[f * 6 + t]);
    });
    tpl.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex([...iFront, ...iRest]);
    geo.addGroup(0, iFront.length, 0);
    geo.addGroup(iFront.length, iRest.length, 1);
    const mesh = new THREE.Mesh(geo, [libMats.spines, libMats.bookSide]);
    mesh.frustumCulled = false;
    return mesh;
  }
  // 벽 책장 한 줄. axis 'x'면 z=at 벽을 따라 x a~b, 'z'면 x=at 벽을 따라 z a~b. inn: 방 안쪽(+1/-1). y0~y1 높이.
  function shelfRun(o, axis, at, inn, a, b, y0, y1, rnd, pal = LIB.books) {
    const len = b - a;
    if (len < 0.3 || y1 - y0 < 0.4) return;
    const n = Math.max(1, Math.round(len / LIB.bay)), bw = len / n, D0 = LIB.shelfD;
    const put = (list, u, y, v, w, h, d) => list.push(axis === 'x' ? [u, y, at + inn * v, w, h, d] : [at + inn * v, y, u, d, h, w]);
    const rows = Math.max(1, Math.floor((y1 - y0) / LIB.row)), rh = (y1 - y0) / rows;
    for (let k = 0; k <= rows; k++) put(o.wood, (a + b) / 2, y0 + k * rh, D0 / 2, len, 0.03, D0); // 선반
    for (let j = 0; j <= n; j++) put(o.wood, a + j * bw, (y0 + y1) / 2, D0 / 2, 0.04, y1 - y0, D0); // 칸막이
    put(o.trim, (a + b) / 2, y1 + 0.05, D0 / 2 + 0.02, len, 0.1, D0 + 0.04); // 위 테두리
    for (let j = 0; j < n; j++) for (let k = 0; k < rows; k++) {
      let u = a + j * bw + 0.03;
      const end = a + (j + 1) * bw - 0.03, base = y0 + k * rh + 0.015;
      while (u < end - 0.02) {
        if (rnd() < 0.035) { u += 0.05 + rnd() * 0.1; continue; } // 군데군데 빈자리
        const w = Math.min(end - u, 0.024 + rnd() * 0.032), h = Math.min(rh - 0.05, 0.19 + rnd() * 0.11), d = 0.17 + rnd() * 0.08;
        if (o.titled && base > 1.0 && base < 1.8) { // 눈높이 두 줄: 제목 있는 실제 책
          const vv = D0 - d / 2 - 0.015, cu = u + w / 2;
          o.titled.push({ x: axis === 'x' ? cu : at + inn * vv, y: base + h / 2, z: axis === 'x' ? at + inn * vv : cu, w: w - 0.002, h, d,
            ry: axis === 'x' ? (inn > 0 ? 0 : Math.PI) : (inn > 0 ? Math.PI / 2 : -Math.PI / 2), cell: (rnd() * 1e6) | 0 });
        } else {
          put(o.books, u + w / 2, base + h / 2, D0 - d / 2 - 0.015, w - 0.002, h, d);
          o.colors.push(new THREE.Color(pal[(rnd() * pal.length) | 0]).multiplyScalar(0.72 + rnd() * 0.45));
        }
        u += w;
      }
    }
  }
  // 깔개 무늬: 짙은 붉은 바탕, 금색 테, 가운데 둥근 무늬(그린 그림 없이 도형만)
  function drawRug(w, h) {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.fillStyle = '#2a110d'; g.fillRect(0, 0, w, h);
    const band = (m, col) => { g.fillStyle = col; g.fillRect(m, m, w - m * 2, h - m * 2); };
    band(h * 0.05, '#8a6a3a'); band(h * 0.06, '#3a1612'); band(h * 0.11, '#a07a40'); band(h * 0.12, '#5e1b18');
    g.strokeStyle = '#a07a40'; g.lineWidth = h * 0.012;
    const ell = (rx, ry, fill) => { g.beginPath(); g.ellipse(w / 2, h / 2, rx, ry, 0, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); g.stroke(); };
    ell(w * 0.22, h * 0.26, '#3a1612'); ell(w * 0.13, h * 0.15, '#6e2420'); ell(w * 0.05, h * 0.06, '#a07a40');
    [[0, 0], [w, 0], [0, h], [w, h]].forEach(([x, y]) => { g.beginPath(); g.ellipse(x, y, w * 0.2, h * 0.24, 0, 0, Math.PI * 2); g.fillStyle = '#3a1612'; g.save(); g.beginPath(); g.rect(h * 0.12, h * 0.12, w - h * 0.24, h - h * 0.24); g.clip(); g.beginPath(); g.ellipse(x, y, w * 0.16, h * 0.2, 0, 0, Math.PI * 2); g.fill(); g.stroke(); g.restore(); });
    return cv;
  }

  function buildLibrary(W, D, H) {
    const rnd = seeded(20261201);
    const o = { wood: [], trim: [], iron: [], stone: [], books: [], colors: [], titled: [] };
    const sd = LIB.shelfD, dy = LIB.deckY, dd = LIB.deckD, fz = LIB.fireZ, top = H - 0.14;
    // 뒤 벽(2층 아래와 위), 왼쪽 벽(아래는 벽난로 자리를 비운다), 오른쪽 벽(만지는 책장과 문 자리를 비운다)
    shelfRun(o, 'x', -D / 2, 1, -W / 2, W / 2, 0.06, dy - 0.14, rnd);
    shelfRun(o, 'x', -D / 2, 1, -W / 2, W / 2, dy + 0.14, top, rnd);
    shelfRun(o, 'z', -W / 2, 1, -D / 2 + sd, fz - 1.05, 0.06, dy - 0.14, rnd);
    shelfRun(o, 'z', -W / 2, 1, fz + 1.05, D / 2, 0.06, dy - 0.14, rnd);
    shelfRun(o, 'z', -W / 2, 1, -D / 2 + sd, D / 2, dy + 0.14, top, rnd);
    const c0 = L.cases[0] && L.cases[0].at, dz = L.doorZ;
    const cz = c0 && c0.x > W / 2 - 1 ? c0.z : null;
    if (cz != null) {
      shelfRun(o, 'z', W / 2, -1, -D / 2 + sd, cz - C.outerW / 2 - 0.05, 0.06, top, rnd);
      shelfRun(o, 'z', W / 2, -1, cz - C.outerW / 2 - 0.05, cz + C.outerW / 2 + 0.05, C.h + 0.15, top, rnd);
      shelfRun(o, 'z', W / 2, -1, cz + C.outerW / 2 + 0.05, dz - 0.6, 0.06, top, rnd);
    } else shelfRun(o, 'z', W / 2, -1, -D / 2 + sd, dz - 0.6, 0.06, top, rnd);
    shelfRun(o, 'z', W / 2, -1, dz - 0.6, D / 2, 2.3, top, rnd);
    const fr = { wood: [], trim: [], iron: [], stone: [], books: [], colors: [], titled: [] }; // 앞 벽(1인칭에서 돌아보면 보인다)
    shelfRun(fr, 'x', D / 2, -1, -W / 2 + dd + 0.02, W / 2 - sd, 0.06, top, rnd);

    // 2층 바닥판, 앞판, 난간(나무 손잡이와 쇠살), 받치는 기둥
    const deckT = 0.16, rb = dy + deckT / 2;
    o.trim.push([0, dy, -D / 2 + dd / 2, W, deckT, dd], [-W / 2 + dd / 2, dy, dd / 2, dd, deckT, D - dd]);
    o.trim.push([dd / 2, dy - 0.08, -D / 2 + dd + 0.025, W - dd, 0.3, 0.05], [-W / 2 + dd + 0.025, dy - 0.08, dd / 2, 0.05, 0.3, D - dd]);
    const rail = (axis, at, a, b) => {
      const len = b - a, mid = (a + b) / 2;
      const P = (u, y, w, h, d) => (axis === 'x' ? [u, y, at, w, h, d] : [at, y, u, d, h, w]);
      o.trim.push(P(mid, rb + 0.95, len, 0.06, 0.08));
      o.iron.push(P(mid, rb + 0.1, len, 0.03, 0.03), P(mid, rb + 0.78, len, 0.025, 0.025));
      for (let u = a + 0.07; u < b; u += 0.13) o.iron.push(P(u, rb + 0.5, 0.016, 0.86, 0.016));
    };
    rail('x', -D / 2 + dd - 0.03, -W / 2 + dd, libStair(W, D).x0 - 0.02); // 계단 올라오는 자리는 난간을 튼다
    rail('z', -W / 2 + dd - 0.03, -D / 2 + dd, D / 2);
    const posts = libPosts(W, D);
    posts.forEach(([x, z]) => o.trim.push([x, dy / 2, z, 0.16, dy - 0.02, 0.16]));

    // 벽난로(왼쪽 벽): 돌 둘레, 나무 선반, 검은 아궁이, 장작과 불
    const fx = -W / 2;
    o.stone.push([fx + 0.21, 0.66, fz, 0.42, 1.32, 1.9], [fx + 0.33, 0.02, fz, 0.66, 0.04, 2.2]);
    o.trim.push([fx + 0.28, 1.36, fz, 0.56, 0.08, 2.2]);
    const soot = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.72), libMats.soot);
    soot.position.set(fx + 0.425, 0.42, fz);
    soot.rotation.y = Math.PI / 2;
    roomG.add(soot);
    [[-0.18, 0], [0.16, 0.3]].forEach(([dz2, ry]) => {
      const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.55, 10), libMats.log);
      lg.rotation.set(Math.PI / 2, ry, 0);
      lg.position.set(fx + 0.47, 0.1, fz + dz2 * 0.4);
      roomG.add(lg);
    });
    [[-0.2, 0.26, 'fireA'], [0, 0.36, 'fireA'], [0.2, 0.24, 'fireA'], [-0.08, 0.2, 'fireB'], [0.1, 0.22, 'fireB']].forEach(([dz2, hh, k]) => {
      const f = new THREE.Mesh(new THREE.ConeGeometry(k === 'fireB' ? 0.05 : 0.08, hh, 8), libMats[k]);
      f.position.set(fx + 0.5, 0.14 + hh / 2, fz + dz2);
      roomG.add(f);
    });
    libFire.set(fx + 0.95, 0.55, fz);
    // 선반 위 촛대 둘, 그 위에 그림 없는 큰 액자
    [-0.85, 0.85].forEach(dz2 => {
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.22, 10), libMats.brass);
      st.position.set(fx + 0.3, 1.51, fz + dz2);
      const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), libMats.candle);
      cd.position.set(fx + 0.3, 1.67, fz + dz2);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), libMats.flame);
      fl.position.set(fx + 0.3, 1.74, fz + dz2);
      roomG.add(st, cd, fl);
    });
    roomG.add(box(0.05, 0.84, 1.24, libMats.brass, fx + 0.03, 1.97, fz, false));
    const cvs = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.68), libMats.canvas);
    cvs.position.set(fx + 0.06, 1.97, fz);
    cvs.rotation.y = Math.PI / 2;
    roomG.add(cvs);

    // 샹들리에: 놋쇠 고리, 초. 가운데 큰 것에서 천장 등(ceilLight)이 빛나고, 작은 둘은 초만 밝다.
    const chand = (x, cy, z, rings) => {
    const ch = new THREE.Group();
    ch.position.set(x, cy, z);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, H - cy, 6), libMats.brass);
    rod.position.y = (H - cy) / 2;
    rod.userData.cut = true;
    ch.add(rod);
    rings.forEach(([r, y, n]) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.02, 8, 48), libMats.brass);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      ch.add(ring);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
        const cd = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.1, 8), libMats.candle);
        cd.position.set(x, y + 0.06, z);
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), libMats.flame);
        fl.position.set(x, y + 0.13, z);
        ch.add(cd, fl);
      }
    });
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(rings[0][0] * 0.18, 16, 10), libMats.brass);
    bowl.position.y = -0.1;
    ch.add(bowl);
    roomG.add(ch);
    };
    const cy = H - 1.5, chz = 0.5;
    chand(0, cy, chz, [[0.6, 0, 10], [0.34, 0.34, 6]]);
    chand(-1.2, H - 1.75, 3.2, [[0.36, 0, 6], [0.2, 0.22, 4]]);
    chand(2.6, H - 1.75, -1.6, [[0.36, 0, 6], [0.2, 0.22, 4]]);
    ceilLight.position.set(0, cy - 0.1, chz);

    // 2층으로 가는 계단(오른쪽 벽 앞, 장식이라 오르지는 못한다): 막힌 계단, 쇠살 난간, 비스듬한 손잡이
    const S = libStair(W, D), rise = dy / S.n, tread = S.run / S.n, sx = (S.x0 + S.x1) / 2, sw = S.x1 - S.x0;
    for (let i = 0; i < S.n; i++) {
      const h = (i + 1) * rise, z = S.zTop + (S.n - i - 0.5) * tread;
      o.trim.push([sx, h / 2, z, sw, h, tread + 0.002]);
      o.wood.push([sx, h + 0.012, z, sw + 0.04, 0.025, tread + 0.03]); // 디딤판
      o.iron.push([S.x0 + 0.03, h + 0.47, z, 0.016, 0.9, 0.016]);
    }
    const slope = Math.atan2(dy, S.run), railLen = Math.hypot(dy, S.run);
    const hr = box(0.07, 0.06, railLen, libMats.trim, S.x0 + 0.03, dy / 2 + 0.95, S.zTop + S.run / 2, false);
    hr.rotation.x = slope; // 앞(아래)에서 뒤(위)로 올라간다
    roomG.add(hr);
    o.trim.push([S.x0 + 0.03, 0.55, S.zTop + S.run - 0.05, 0.12, 1.1, 0.12]); // 계단 첫 기둥

    // 책장에 기대 둔 사다리(뒤 벽 왼쪽)
    const lad = new THREE.Group();
    lad.position.set(-3.4, 0, -D / 2 + sd + 0.42);
    lad.rotation.x = -0.17; // 위가 벽 쪽으로 기운다
    [-0.22, 0.22].forEach(x => { const rl = box(0.045, 2.45, 0.045, libMats.trim, x, 1.22, 0, false); lad.add(rl); });
    for (let y = 0.3; y < 2.4; y += 0.3) lad.add(box(0.44, 0.03, 0.035, libMats.brass, 0, y, 0, false));
    roomG.add(lad);

    // 지구본(오른쪽 안락의자 뒤)
    const gl = new THREE.Group();
    gl.position.set(3.4, 0, 2.2);
    gl.add(box(0.4, 0.04, 0.4, libMats.trim, 0, 0.02, 0, false));
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.62, 8), libMats.trim);
    leg.position.y = 0.33;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshStandardMaterial({ color: '#5f6b4e', roughness: 0.6 }));
    ball.position.y = 0.86;
    ball.userData.own = [ball.material];
    const mer = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.012, 6, 40), libMats.brass);
    mer.position.y = 0.86;
    mer.rotation.y = 0.5;
    gl.add(leg, ball, mer);
    roomG.add(gl);

    // 천장 들보(1인칭에서 올려다보면 보인다. 3인칭에서는 천장처럼 걷어 낸다)
    const beams = [];
    for (let x = -W / 2 + 2; x < W / 2; x += 2) beams.push([x, H - 0.1, 0, 0.18, 0.2, D]);
    for (let z = -D / 2 + 1.5; z < D / 2; z += 1.5) beams.push([0, H - 0.12, z, W, 0.16, 0.14]);
    const bm = instBoxes(beams, libMats.trim);
    bm.userData.cut = true;
    roomG.add(bm);

    // 기둥마다 벽등(빛은 내지 않고 갓만 밝다)
    posts.forEach(([x, z]) => {
      const onBack = Math.abs(z - (-D / 2 + dd)) < 0.01;
      const px = onBack ? x : x + 0.1, pz = onBack ? z + 0.1 : z;
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.11, 16, 1, true), M.shade);
      shade.position.set(px, 2.02, pz);
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), libMats.flame);
      fl.position.set(px, 1.98, pz);
      roomG.add(shade, fl, box(0.05, 0.16, 0.05, libMats.brass, px, 1.9, pz, false));
    });

    // 무늬 있는 큰 깔개
    const rugTex = new THREE.CanvasTexture(drawRug(1024, 660));
    rugTex.colorSpace = THREE.SRGBColorSpace;
    rugTex.anisotropy = maxAniso;
    const rugMat = new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 });
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.46), rugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.004, 0.4);
    rug.receiveShadow = true;
    rug.userData.own = [rugTex, rugMat];
    roomG.add(rug);

    [o, fr].forEach(set => [[set.wood, libMats.shelf], [set.trim, libMats.trim], [set.books, libMats.book, set.colors], [set.iron, libMats.iron], [set.stone, libMats.stone]].forEach(([list, mat, cols]) => {
      if (!list.length) return;
      const im = instBoxes(list, mat, cols);
      if (mat === libMats.book) im.userData.noRay = true;
      if (set === fr) im.userData.cut = true; // 3인칭에서는 앞 벽처럼 걷어 낸다
      roomG.add(im);
    }));
    [o, fr].forEach(set => {
      if (!set.titled.length) return;
      const tb = titledBooks(set.titled);
      tb.userData.noRay = true;
      if (set === fr) tb.userData.cut = true;
      roomG.add(tb);
    });
  }

  // 마을 도서관 안: 양면 서가 다섯 줄(끝판에 분류 표지), 열람 탁자 둘(의자는 가구로 따로, 초록 스탠드), 천장 조명판, 왼쪽 벽 큰 창 셋, 매단 표지판
  // 캔버스에 그린 그림 한 장(액자 그림, 지도, 벽 글씨, 창밖 풍경). 코드로 그린다(남의 그림, AI 그림 아님)
  function canvasPlane(wM, hM, px, draw, opts = {}) {
    const W = px, H = Math.round(px * hM / wM);
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    draw(cv.getContext('2d'), W, H);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    const mat = opts.basic ? new THREE.MeshBasicMaterial({ map: tex, transparent: !!opts.clear }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, transparent: !!opts.clear });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mat);
    m.userData.own = [tex, mat];
    return m;
  }
  // 추상화 한 장(색면, 원과 선, 풍경, 네모 칸). seed로 정해진다
  function drawArt(g, W, H, seed) {
    const r = seeded(seed), kind = seed % 4;
    const pal = [['#e05a4a', '#f2c14e', '#2f6f8f', '#f3efe6'], ['#1f2d3d', '#e88a3a', '#7ab0d8', '#efe9dc'], ['#3a9a7a', '#c94f7c', '#f2c14e', '#f6f1e7'], ['#5b5fb4', '#e05a4a', '#e6dccb', '#2b2b2b']][seed % 4];
    g.fillStyle = pal[3]; g.fillRect(0, 0, W, H);
    if (kind === 0) { // 색면
      [[0.08, 0.1, 0.84, 0.42, pal[0]], [0.08, 0.56, 0.84, 0.34, pal[2]]].forEach(([x, y, w, h, c]) => { g.globalAlpha = 0.9; g.fillStyle = c; g.fillRect(x * W, y * H, w * W, h * H); });
      g.globalAlpha = 1;
    } else if (kind === 1) { // 원과 선
      for (let i = 0; i < 5; i++) { g.fillStyle = pal[i % 3]; g.beginPath(); g.arc(r() * W, r() * H, (0.08 + r() * 0.18) * Math.min(W, H), 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = '#26221d'; g.lineWidth = W * 0.012;
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(r() * W, r() * H); g.lineTo(r() * W, r() * H); g.stroke(); }
    } else if (kind === 2) { // 해와 언덕
      const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, pal[2]); sky.addColorStop(1, pal[3]);
      g.fillStyle = sky; g.fillRect(0, 0, W, H);
      g.fillStyle = pal[1]; g.beginPath(); g.arc(W * 0.7, H * 0.32, Math.min(W, H) * 0.12, 0, Math.PI * 2); g.fill();
      [[0.62, pal[0]], [0.75, '#3a5a3a']].forEach(([y, c]) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += W / 16) g.lineTo(x, H * y + Math.sin(x / W * 6 + y * 9) * H * 0.06); g.lineTo(W, H); g.fill(); });
    } else { // 네모 칸
      const n = 4, cw = W / n, ch = H / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = r() < 0.55 ? pal[3] : pal[Math.floor(r() * 3)]; g.fillRect(i * cw, j * ch, cw, ch); }
      g.strokeStyle = '#26221d'; g.lineWidth = W * 0.014;
      for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo(i * cw, 0); g.lineTo(i * cw, H); g.stroke(); g.beginPath(); g.moveTo(0, i * ch); g.lineTo(W, i * ch); g.stroke(); }
    }
  }
  // 액자: 테와 그림. side가 참이면 왼쪽 벽에 건다
  function framed(x, y, z, w, h, seed, side) {
    const art = canvasPlane(w, h, 256, (g, W, H) => drawArt(g, W, H, seed));
    const f = 0.05, frameMat = libMats.trim;
    const grp = new THREE.Group();
    grp.add(art, box(w + f * 2, f, 0.04, frameMat, 0, h / 2 + f / 2, -0.012, false), box(w + f * 2, f, 0.04, frameMat, 0, -h / 2 - f / 2, -0.012, false),
      box(f, h, 0.04, frameMat, -w / 2 - f / 2, 0, -0.012, false), box(f, h, 0.04, frameMat, w / 2 + f / 2, 0, -0.012, false));
    art.position.z = 0.002;
    grp.position.set(x, y, z);
    if (side) grp.rotation.y = Math.PI / 2;
    roomG.add(grp);
  }
  // 옛 지도(코드로 그린 상상의 땅): 양피지, 땅 덩어리, 위도선, 나침반
  function drawMap(g, W, H) {
    const r = seeded(1897);
    g.fillStyle = '#e8d8b0'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(120,90,50,0.25)'; g.lineWidth = 2;
    for (let i = 1; i < 8; i++) { g.beginPath(); g.moveTo(0, H * i / 8); g.lineTo(W, H * i / 8); g.stroke(); }
    for (let i = 1; i < 16; i++) { g.beginPath(); g.moveTo(W * i / 16, 0); g.lineTo(W * i / 16, H); g.stroke(); }
    [[0.2, 0.45, 0.16], [0.47, 0.38, 0.12], [0.55, 0.66, 0.1], [0.78, 0.42, 0.18], [0.86, 0.78, 0.07]].forEach(([cx, cy, rad]) => {
      g.beginPath();
      for (let a = 0; a <= 40; a++) {
        const t = a / 40 * Math.PI * 2, k = rad * (0.75 + 0.35 * Math.sin(t * 3 + cx * 9) + 0.12 * (r() - 0.5));
        const x = cx * W + Math.cos(t) * k * W * 0.55, y = cy * H + Math.sin(t) * k * H * 1.3;
        if (a) g.lineTo(x, y); else g.moveTo(x, y);
      }
      g.closePath(); g.fillStyle = '#c9b07a'; g.fill(); g.strokeStyle = '#6b4f2a'; g.lineWidth = 3; g.stroke();
    });
    const cx = W * 0.1, cy = H * 0.8, R = H * 0.12; // 나침반
    g.strokeStyle = '#5a3a24'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#8c3b26'; g.beginPath(); g.moveTo(cx, cy - R * 1.2); g.lineTo(cx + R * 0.22, cy); g.lineTo(cx, cy + R * 1.2); g.lineTo(cx - R * 0.22, cy); g.fill();
    g.fillStyle = '#5a3a24'; g.font = `700 ${H * 0.07}px ${FONT_SERIF}`; g.textAlign = 'center'; g.fillText('N', cx, cy - R * 1.35);
    g.strokeStyle = '#5a3a24'; g.lineWidth = 6; g.strokeRect(6, 6, W - 12, H - 12);
  }
  // 지구본
  function globe(x, z) {
    const gl = new THREE.Group();
    gl.position.set(x, 0, z);
    gl.add(box(0.4, 0.04, 0.4, libMats.trim, 0, 0.02, 0, false));
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.62, 8), libMats.trim);
    leg.position.y = 0.33;
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), new THREE.MeshStandardMaterial({ color: '#4f7a8a', roughness: 0.6 }));
    ball.position.y = 0.86;
    ball.userData.own = [ball.material];
    const mer = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.012, 6, 40), libMats.brass);
    mer.position.y = 0.86;
    mer.rotation.y = 0.5;
    gl.add(leg, ball, mer);
    roomG.add(gl);
  }
  // 창밖 풍경(5층 전망): 하늘, 먼 언덕, 마을 지붕, 나무
  function drawView(g, W, H, seed) {
    const r = seeded(seed);
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#8cc4e6'); sky.addColorStop(0.7, '#dcefF5'); sky.addColorStop(1, '#eef6f2');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 6; i++) { const x = r() * W, y = H * (0.1 + r() * 0.25); [0, 1, 2].forEach(k => { g.beginPath(); g.arc(x + k * 26, y + (k % 2) * 6, 18 + r() * 10, 0, Math.PI * 2); g.fill(); }); }
    [[0.55, '#9fb7a8'], [0.63, '#7f9c84']].forEach(([y, c], j) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += W / 24) g.lineTo(x, H * y + Math.sin(x / W * (5 + j * 3) + seed) * H * 0.05); g.lineTo(W, H); g.fill(); });
    const roofs = ['#d9694f', '#5b7fb4', '#6aa56a', '#9a6fb0', '#e0a03c'];
    for (let x = 0; x < W; x += 34 + r() * 30) {
      const w = 26 + r() * 22, h = 16 + r() * 16, y = H * 0.74 + r() * H * 0.06;
      g.fillStyle = '#efe6d2'; g.fillRect(x, y - h, w, h + H);
      g.fillStyle = roofs[Math.floor(r() * roofs.length)]; g.beginPath(); g.moveTo(x - 4, y - h); g.lineTo(x + w / 2, y - h - w * 0.45); g.lineTo(x + w + 4, y - h); g.fill();
    }
    g.fillStyle = '#4f8a4a';
    for (let x = 0; x < W; x += 14 + r() * 20) { g.beginPath(); g.arc(x, H * 0.86 + r() * 12, 10 + r() * 12, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = '#6fae4f'; g.fillRect(0, H * 0.9, W, H * 0.1);
  }

  // 이젤: 다리 셋, 받침, 그림판
  function easel(x, z, ry, seed) {
    const es = new THREE.Group();
    es.position.set(x, 0, z);
    es.rotation.y = ry;
    const legA = box(0.04, 1.7, 0.04, pubMats.table, -0.28, 0.82, 0.05, false); legA.rotation.z = -0.12;
    const legB = box(0.04, 1.7, 0.04, pubMats.table, 0.28, 0.82, 0.05, false); legB.rotation.z = 0.12;
    const legC = box(0.04, 1.65, 0.04, pubMats.table, 0, 0.78, -0.3, false); legC.rotation.x = -0.35;
    const art = canvasPlane(0.62, 0.78, 256, (g, cw, ch) => drawArt(g, cw, ch, seed));
    art.position.set(0, 1.25, 0.1); art.rotation.x = -0.12;
    es.add(legA, legB, legC, box(0.7, 0.04, 0.08, pubMats.table, 0, 0.84, 0.1, false), box(0.66, 0.82, 0.02, M.white, 0, 1.25, 0.09, false), art);
    roomG.add(es);
  }
  // 벽이나 서가에 붙이는 작은 분류 표지
  function plate(text, x, y, z, ry, w = 0.6) {
    const lab = sign([[text, 800, INK]], w, 0.16);
    lab.position.set(x, y, z);
    lab.rotation.y = ry;
    roomG.add(lab);
  }
  // 책 표지 한 장(코드로 그림: 바탕색, 띠, 제목, 지은이)
  function coverArt(title, author, color) {
    return canvasPlane(0.24, 0.34, 256, (g, W, H) => {
      g.fillStyle = color; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, H * 0.62, W, H * 0.06);
      g.fillStyle = '#fbfaf4'; g.textAlign = 'center';
      g.font = `700 ${W * 0.13}px ${FONT_SERIF}`; wrapLines(g, title, W * 0.82, 2).forEach((ln, i) => g.fillText(ln, W / 2, H * 0.3 + i * W * 0.16));
      g.font = `500 ${W * 0.08}px ${FONT}`; g.fillText(author, W / 2, H * 0.85);
    });
  }
  // 원소 주기율표 앞쪽 36개(1~4주기). 과학 사실이라 누구나 쓴다
  function drawElements(g, W, H) {
    const els = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr'.split(' ');
    const pos = i => (i === 0 ? [0, 0] : i === 1 ? [0, 17] : i < 4 ? [1, i - 2] : i < 10 ? [1, i + 8] : i < 12 ? [2, i - 10] : i < 18 ? [2, i] : [3, i - 18]);
    g.fillStyle = '#f7f5ef'; g.fillRect(0, 0, W, H);
    g.fillStyle = INK; g.font = `800 ${H * 0.09}px ${FONT}`; g.textAlign = 'center'; g.fillText('원소 주기율표', W / 2, H * 0.12);
    const cw = W / 19, ch = (H * 0.78) / 4.4, x0 = cw * 0.5, y0 = H * 0.2;
    const col = c => (c === 0 ? '#e88a3a' : c === 1 ? '#f2c14e' : c >= 12 ? '#7ab0d8' : '#c9a0e8');
    els.forEach((sym, i) => {
      const [r, c] = pos(i), x = x0 + c * cw, y = y0 + r * ch;
      g.fillStyle = i === 0 ? '#e05a4a' : i === 1 || i === 9 || i === 17 || i === 35 ? '#3a9a7a' : col(c);
      g.fillRect(x + 2, y + 2, cw - 4, ch - 4);
      g.fillStyle = INK; g.font = `700 ${ch * 0.42}px ${FONT}`; g.fillText(sym, x + cw / 2, y + ch * 0.62);
      g.font = `500 ${ch * 0.2}px ${FONT}`; g.fillText(String(i + 1), x + cw / 2, y + ch * 0.25);
    });
  }
  // 칠판: 짙은 초록에 분필 글씨와 도형
  function drawChalk(g, W, H) {
    g.fillStyle = '#2f4a3c'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#6b4f2a'; g.lineWidth = H * 0.05; g.strokeRect(0, 0, W, H);
    g.fillStyle = 'rgba(240,240,230,0.9)'; g.strokeStyle = 'rgba(240,240,230,0.85)'; g.lineWidth = 3;
    g.font = `600 ${H * 0.12}px ${FONT_SERIF}`; g.textAlign = 'left';
    g.fillText('E = mc²', W * 0.06, H * 0.24); g.fillText('a² + b² = c²', W * 0.06, H * 0.46); g.fillText('F = ma', W * 0.06, H * 0.68);
    g.beginPath(); g.arc(W * 0.62, H * 0.38, H * 0.2, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(W * 0.62, H * 0.38); g.lineTo(W * 0.62 + H * 0.2, H * 0.38); g.stroke();
    g.beginPath(); g.moveTo(W * 0.8, H * 0.62); g.lineTo(W * 0.95, H * 0.62); g.lineTo(W * 0.8, H * 0.28); g.closePath(); g.stroke();
    g.beginPath(); for (let i = 0; i <= 60; i++) { const x = W * 0.42 + i * W * 0.008, y = H * 0.84 + Math.sin(i / 6) * H * 0.07; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke();
  }
  // 천장에 매단 행성 모형(천천히 돈다)
  function orrery(x, y, z, H) {
    const orb = new THREE.Group();
    orb.position.set(x, y, z);
    const sunMat = new THREE.MeshStandardMaterial({ color: '#f2c14e', emissive: '#f2a83e', emissiveIntensity: 0.6, roughness: 0.6 });
    const sunB = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), sunMat);
    sunB.userData.own = [sunMat];
    orb.add(sunB);
    const spin = [];
    [[0.38, 0.04, '#b8b2a6'], [0.6, 0.06, '#e0a03c'], [0.85, 0.065, '#3a7ab8'], [1.1, 0.05, '#d9694f'], [1.42, 0.11, '#c9a57a', true]].forEach(([rad, size, col, ring], i) => {
      const arm = new THREE.Group();
      const pm2 = new THREE.MeshStandardMaterial({ color: col, roughness: 0.6 });
      const pl = new THREE.Mesh(new THREE.SphereGeometry(size, 16, 12), pm2);
      pl.userData.own = [pm2];
      pl.position.x = rad;
      arm.add(pl, box(rad, 0.008, 0.008, libMats.brass, rad / 2, 0, 0, false));
      if (ring) { const rg = new THREE.Mesh(new THREE.TorusGeometry(size * 1.7, 0.012, 6, 32), libMats.brass); rg.position.x = rad; rg.rotation.x = 1.2; arm.add(rg); }
      arm.rotation.y = i * 1.3;
      orb.add(arm);
      spin.push([arm, 0.5 / (1 + i)]);
    });
    roomG.add(orb, box(0.01, H - y, 0.01, libMats.brass, x, (H + y) / 2, z, false));
    waterAnims.push(dt => spin.forEach(([a, sp]) => { a.rotation.y += dt * sp; }));
  }

  function buildPublib(W, D, H) {
    const fl = B.floor || { n: 1 };
    const sty = pubStyle(), key = pubKey(), lay = pubLayout();
    const rnd = seeded(9105 + fl.n * 31);
    const o = { wood: [], trim: [], iron: [], stone: [], books: [], colors: [], titled: [] };
    const labels = fl.labels || PUB.labels;
    pubMats.shelf.color.set(sty.shelf);
    pubMats.end.color.set(sty.end);
    pubMats.table.color.set(sty.table);
    pubMats.shade.color.set(sty.shade);
    viewMats.length = 0;
    // 엘리베이터(뒤 벽 오른쪽): 쇠 문틀, 문 두 짝, 위에 층 표시, 옆에 부르는 단추. 누르거나 앞에 서면 층을 고른다.
    {
      const ex = PUB.lift, ez = -D / 2;
      const liftTag = { kind: 'lift' };
      const parts = [box(1.3, 2.35, 0.08, pubMats.leg, ex, 1.175, ez + 0.04), box(0.53, 2.15, 0.04, M.metal, ex - 0.27, 1.08, ez + 0.1), box(0.53, 2.15, 0.04, M.metal, ex + 0.27, 1.08, ez + 0.1),
        box(0.16, 0.26, 0.04, pubMats.leg, ex + 0.85, 1.2, ez + 0.03)];
      const ind = sign([[`${fl.n}F`, 800, INK]], 0.42, 0.18);
      ind.position.set(ex, 2.5, ez + 0.05);
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), pubMats.panel);
      btn.position.set(ex + 0.85, 1.22, ez + 0.07);
      [...parts, ind, btn].forEach(m => { m.userData = { ...m.userData, ...liftTag }; roomG.add(m); roomPicks.push(m); });
    }
    // 서가: 벽 서가와 양면 서가(분류 표지는 서가 위)
    (lay.walls || []).forEach(([ax, at, inn, a, b, h]) => shelfRun(o, ax, at, inn, a, b, 0.06, h, rnd, sty.books));
    (lay.stacks || []).forEach(([ax, at, a, b, h], i) => {
      shelfRun(o, ax, at, -1, a, b, 0.06, h, rnd, sty.books);
      shelfRun(o, ax, at, 1, a, b, 0.06, h, rnd, sty.books);
      const lab = labels[i % labels.length];
      if (ax === 'z') { // 1층처럼 뒤 벽에서 앞으로 난 서가: 앞 끝에 끝판과 표지
        o.trim.push([at, h / 2 + 0.05, b + 0.03, 0.72, h + 0.1, 0.05], [at, h / 2 + 0.05, a - 0.03, 0.72, h + 0.1, 0.05]);
        plate(lab, at, Math.min(1.72, h - 0.28), b + 0.06, 0);
      } else { // 왼쪽 벽에서 방 안으로 난 서가: 안쪽 끝에 끝판과 표지
        o.trim.push([b + 0.03, h / 2 + 0.05, at, 0.05, h + 0.1, 0.72]);
        plate(lab, b + 0.06, Math.min(1.72, h - 0.28), at, Math.PI / 2);
      }
    });
    if (lay.walls && !lay.stacks) { // 벽 서가뿐인 층: 표지를 뒤 벽 서가 위 테두리에 나란히
      const [, at, , a, b, h] = lay.walls[0];
      labels.forEach((t, i) => plate(t, a + (b - a) * (i + 0.5) / labels.length, h - 0.2, at + LIB.shelfD + 0.02, 0, 0.55));
    }
    // 열람 탁자와 스탠드(3층은 긴 참나무 탁자에 놋쇠 스탠드, 4층은 흰 탁자)
    const { tableD: td, tableH: th } = PUB;
    pubTables().forEach(([tx, tz, tw]) => {
      roomG.add(box(tw, 0.05, td, pubMats.table, tx, th - 0.025, tz));
      const legs = tw > 3 ? [-1, -1 / 3, 1 / 3, 1] : [-1, 1];
      legs.forEach(sx => [-1, 1].forEach(sz => roomG.add(box(0.06, th - 0.05, 0.06, key === 'hist' ? pubMats.table : pubMats.leg, tx + sx * (tw / 2 - 0.08), (th - 0.05) / 2, tz + sz * (td / 2 - 0.08)))));
      const lamps = tw > 3 ? [-1.95, -0.65, 0.65, 1.95] : [-0.6, 0.6];
      lamps.forEach(dx => roomG.add(box(0.14, 0.02, 0.1, libMats.brass, tx + dx, th + 0.01, tz, false), box(0.02, 0.3, 0.02, libMats.brass, tx + dx, th + 0.16, tz, false),
        box(0.32, 0.06, 0.13, pubMats.shade, tx + dx, th + 0.33, tz, false)));
    });
    // 창가 열람 칸: 창 앞 책상과 작은 스탠드(의자는 app.js의 kc1~3)
    (lay.carrels || []).forEach(cz => {
      const cx = (CARREL.x0 + CARREL.x1) / 2, cw = CARREL.x1 - CARREL.x0;
      roomG.add(box(cw, 0.05, CARREL.w, pubMats.table, cx, th - 0.025, cz), box(cw, th - 0.05, 0.05, pubMats.table, cx, (th - 0.05) / 2, cz - CARREL.w / 2 + 0.03), box(cw, th - 0.05, 0.05, pubMats.table, cx, (th - 0.05) / 2, cz + CARREL.w / 2 - 0.03),
        box(0.12, 0.02, 0.1, libMats.brass, cx - 0.12, th + 0.01, cz + 0.32, false), box(0.02, 0.28, 0.02, libMats.brass, cx - 0.12, th + 0.15, cz + 0.32, false), box(0.26, 0.06, 0.12, pubMats.shade, cx - 0.06, th + 0.31, cz + 0.32, false));
    });
    // 천장 조명판(3인칭에서는 천장처럼 걷어 낸다)
    const panels = [];
    for (let x = -4.5; x <= 4.5; x += 3) for (let z = -3; z <= 3; z += 2.5) panels.push([x, H - 0.03, z, 1.2, 0.04, 0.6]);
    const pm = instBoxes(panels, pubMats.panel);
    pm.userData.cut = true;
    roomG.add(pm);
    // 왼쪽 벽 큰 창 셋(5층은 벽 전체가 유리)
    if (key !== 'view') [-2.6, 0, 2.6].forEach(wz => {
      const wx = -W / 2 + 0.006, wy = 1.6, ww = 1.2, wh = 2.0, f = 0.06;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), M.pane);
      pane.position.set(wx, wy, wz);
      pane.rotation.y = Math.PI / 2;
      roomG.add(pane, box(0.05, f, ww + f * 2, M.white, wx + 0.02, wy + wh / 2 + f / 2, wz, false), box(0.1, f, ww + f * 2 + 0.06, M.white, wx + 0.04, wy - wh / 2 - f / 2, wz, false),
        box(0.05, wh, f, M.white, wx + 0.02, wy, wz - ww / 2 - f / 2, false), box(0.05, wh, f, M.white, wx + 0.02, wy, wz + ww / 2 + f / 2, false), box(0.035, wh, 0.035, M.white, wx + 0.015, wy, wz, false));
    });
    const blk = id => (lay.blocks || []).find(b => b[0] === id);

    if (key === 'lit') { // 2층 문학: 벽 문장, 라운지 위 매단 등 셋, 새로 나온 소설 진열대
      const q = canvasPlane(5.6, 0.62, 1400, (g, cw, ch) => {
        g.clearRect(0, 0, cw, ch);
        g.fillStyle = '#5a2e1c'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = `700 ${ch * 0.36}px ${FONT_SERIF}`; g.fillText('하루라도 책을 읽지 않으면 입안에 가시가 돋는다', cw / 2, ch * 0.38);
        g.font = `500 ${ch * 0.2}px ${FONT_SERIF}`; g.fillText('— 안중근', cw / 2, ch * 0.82);
      }, { clear: true });
      q.position.set(-1.4, 2.92, -D / 2 + 0.01); // 1910년 글이라 누구나 쓸 수 있다
      roomG.add(q);
      [[-2.2, 0.4], [-1.0, 0.4], [0.2, 0.4]].forEach(([px, pz]) => {
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.2, 24, 1, true), M.shade);
        shade.position.set(px, 2.55, pz);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), M.bulb);
        bulb.position.set(px, 2.49, pz);
        roomG.add(box(0.01, H - 2.64, 0.01, M.metal, px, (H + 2.64) / 2, pz, false), shade, bulb);
      });
      const [, sx, sz, shw, shd] = blk('show');
      roomG.add(box(shw * 2, 0.05, shd * 2, pubMats.table, sx, 0.8, sz), box(shw * 2 - 0.1, 0.75, shd * 2 - 0.1, pubMats.end, sx, 0.4, sz));
      const sg = sign([['새로 나온 소설', 800, INK]], 0.9, 0.17);
      sg.position.set(sx, 0.62, sz + shd + 0.003);
      roomG.add(sg);
      [['소나기', '황순원', '#2f5fa8'], ['메밀꽃 필 무렵', '이효석', '#cf4530'], ['진달래꽃', '김소월', '#c94f7c'], ['운수 좋은 날', '현진건', '#5a606b'], ['날개', '이상', '#e0a01e'], ['봄봄', '김유정', '#2f7d5b']].forEach(([t, a, c], i) => {
        const cv = coverArt(t, a, c);
        const u = -shw + 0.2 + i * ((shw * 2 - 0.4) / 5);
        cv.position.set(sx + u, 0.98, sz + (i % 2 ? -0.08 : 0.08));
        cv.rotation.x = -0.25;
        roomG.add(cv, box(0.2, 0.02, 0.12, libMats.brass, sx + u, 0.835, sz + (i % 2 ? -0.08 : 0.08) - 0.05, false));
      });
    }
    if (key === 'hist') { // 3층 인문·역사: 벽 서가 사다리, 유물 진열장 둘, 목록 카드함과 그 위 옛 지도, 흉상, 지구본
      const lad = new THREE.Group();
      lad.position.set(-2.2, 0, -D / 2 + LIB.shelfD + 0.4);
      lad.rotation.x = -0.15;
      [-0.22, 0.22].forEach(lx => lad.add(box(0.045, 3.1, 0.045, libMats.trim, lx, 1.55, 0, false)));
      for (let y = 0.3; y < 3.0; y += 0.3) lad.add(box(0.44, 0.03, 0.035, libMats.brass, 0, y, 0, false));
      roomG.add(lad);
      const glass = new THREE.MeshStandardMaterial({ color: '#dfeef2', transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false });
      ['vit0', 'vit1'].forEach((id, i) => {
        const [, vx, vz, hw, hd] = blk(id);
        const gb = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.42, hd * 2), glass);
        gb.position.set(vx, 1.0, vz); gb.userData.noRay = true;
        roomG.add(box(hw * 2, 0.78, hd * 2, pubMats.table, vx, 0.39, vz), gb, box(hw * 2 + 0.02, 0.03, hd * 2 + 0.02, libMats.brass, vx, 1.22, vz, false));
        if (i === 0) { // 펼친 옛 책과 두루마리
          const pL = box(0.3, 0.02, 0.4, M.page, vx - 0.16, 0.81, vz, false); pL.rotation.z = 0.12;
          const pR = box(0.3, 0.02, 0.4, M.page, vx + 0.16, 0.81, vz, false); pR.rotation.z = -0.12;
          const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 12), M.page);
          scroll.rotation.z = Math.PI / 2; scroll.position.set(vx + 0.05, 0.82, vz + 0.22);
          roomG.add(pL, pR, scroll);
        } else { // 나침반과 옛 동전
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.03, 24), libMats.brass);
          disc.position.set(vx - 0.2, 0.8, vz);
          const face = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.032, 24), M.page);
          face.position.set(vx - 0.2, 0.802, vz);
          roomG.add(disc, face, box(0.015, 0.035, 0.15, M.ribbon, vx - 0.2, 0.81, vz, false));
          [0, 1, 2].forEach(k => { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.01, 16), libMats.brass); c.position.set(vx + 0.1 + k * 0.1, 0.785, vz + (k % 2 ? 0.08 : -0.06)); roomG.add(c); });
        }
      });
      { // 목록 카드함(서랍 여럿, 놋쇠 손잡이)
        const [, cx, cz, hw, hd] = blk('cat');
        const dr = [];
        roomG.add(box(hw * 2, 1.3, hd * 2, pubMats.table, cx, 0.65, cz));
        for (let r2 = 0; r2 < 6; r2++) for (let c = 0; c < 4; c++) {
          const y = 0.18 + r2 * 0.19, z = cz - hd + 0.2 + c * ((hd * 2 - 0.4) / 3);
          dr.push([cx - hw - 0.005, y, z, 0.02, 0.15, 0.3]);
          roomG.add(box(0.03, 0.025, 0.07, libMats.brass, cx - hw - 0.02, y - 0.03, z, false));
        }
        roomG.add(instBoxes(dr, libMats.shelf));
        plate('목록 카드', cx - hw - 0.02, 1.4, cz, -Math.PI / 2, 0.6);
        const map = canvasPlane(2.2, 1.1, 1024, drawMap);
        map.position.set(W / 2 - 0.012, 2.35, cz); map.rotation.y = -Math.PI / 2;
        roomG.add(map);
      }
      { // 흉상(받침 위 머리와 어깨)
        const [, bx, bz] = blk('bust');
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 14), BIG.stone);
        head.position.set(bx, 1.42, bz); head.scale.set(0.9, 1.1, 0.95);
        roomG.add(box(0.4, 1.0, 0.4, BIG.stoneDark, bx, 0.5, bz), box(0.34, 0.2, 0.2, BIG.stone, bx, 1.12, bz), box(0.1, 0.1, 0.1, BIG.stone, bx, 1.25, bz), head);
      }
      const [, gx, gz] = blk('globe');
      globe(gx, gz);
    }
    if (key === 'sci') { // 4층 과학·예술: 그림 액자와 주기율표, DNA 조각, 이젤 둘과 물감 탁자, 창가 망원경, 칠판, 행성 모형
      const backY = 2.2;
      [[-4.9, 1.0, 0.75], [-3.6, 0.8, 0.9], [1.5, 0.9, 0.75], [2.7, 0.7, 0.9]].forEach(([x, w, h], i) => framed(x, backY, -D / 2 + 0.03, w, h, 11 + i * 7));
      const pt = canvasPlane(2.6, 1.35, 1024, drawElements);
      pt.position.set(-1.0, backY, -D / 2 + 0.012);
      roomG.add(pt);
      [-1.3, 1.3].forEach((z, i) => framed(-W / 2 + 0.03, 1.65, z, 0.8, 1.0, 41 + i * 5, true));
      const ch = canvasPlane(2.6, 1.2, 1024, drawChalk);
      ch.position.set(W / 2 - 0.012, 1.55, -2.5); ch.rotation.y = -Math.PI / 2;
      roomG.add(ch, box(0.06, 0.04, 2.6, libMats.trim, W / 2 - 0.04, 0.93, -2.5, false));
      { // DNA 두 줄 나선(천천히 돈다)
        const [, dx, dz] = blk('dna');
        const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.5, 32), M.white);
        ped.position.set(dx, 0.25, dz); ped.castShadow = true;
        roomG.add(ped);
        const helix = new THREE.Group();
        helix.position.set(dx, 0, dz);
        const n = 24, ballG = new THREE.SphereGeometry(0.055, 12, 8), cols = ['#3a7ab8', '#e05a4a'];
        const balls = new THREE.InstancedMesh(ballG, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 }), n * 2);
        const rungs = [];
        const mt = new THREE.Matrix4(), cl = new THREE.Color();
        for (let i = 0; i < n; i++) {
          const y = 0.62 + i * 0.085, a = i * 0.42, R = 0.3;
          [0, 1].forEach(s2 => {
            const ang = a + s2 * Math.PI;
            mt.makeTranslation(Math.cos(ang) * R, y, Math.sin(ang) * R);
            balls.setMatrixAt(i * 2 + s2, mt);
            balls.setColorAt(i * 2 + s2, cl.set(cols[s2]));
          });
          if (i % 2 === 0) { const rg = box(R * 2, 0.022, 0.022, M.cream, 0, y, 0, false); rg.rotation.y = -a; helix.add(rg); rungs.push(rg); }
        }
        balls.userData.own = [balls.material];
        helix.add(balls);
        roomG.add(helix);
        waterAnims.push(dt => { helix.rotation.y += dt * 0.35; });
      }
      ['easel0', 'easel1'].forEach((id, i) => { const [, ex, ez] = blk(id); easel(ex, ez, Math.PI / 2 + (i ? -0.3 : 0.3), 29 + i * 6); });
      { // 물감 탁자: 물감 통과 붓
        const [, px, pz, hw, hd] = blk('paint');
        roomG.add(box(hw * 2, 0.04, hd * 2, pubMats.table, px, 0.74, pz));
        [-1, 1].forEach(sx => [-1, 1].forEach(sz => roomG.add(box(0.04, 0.72, 0.04, pubMats.leg, px + sx * (hw - 0.05), 0.36, pz + sz * (hd - 0.05)))));
        ['#e05a4a', '#f2c14e', '#3a7ab8', '#3a9a7a', '#c94f7c'].forEach((c, i) => {
          const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 14), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
          pot.userData.own = [pot.material];
          pot.position.set(px - hw + 0.15 + i * 0.18, 0.8, pz - 0.06);
          roomG.add(pot);
        });
        roomG.add(box(0.012, 0.012, 0.3, libMats.trim, px + 0.2, 0.765, pz + 0.12, false), box(0.012, 0.012, 0.3, libMats.trim, px + 0.3, 0.765, pz + 0.1, false));
      }
      { // 창가 망원경: 다리 셋과 창 쪽으로 든 통
        const [, sx, sz] = blk('scope');
        const g = new THREE.Group();
        g.position.set(sx, 0, sz);
        [0, 2.1, 4.2].forEach(a => { const leg = box(0.03, 1.15, 0.03, M.metal, Math.cos(a) * 0.2, 0.56, Math.sin(a) * 0.2, false); leg.rotation.set(Math.sin(a) * 0.17, 0, -Math.cos(a) * 0.17); g.add(leg); });
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.95, 16), M.white);
        tube.position.set(-0.15, 1.25, 0.1); tube.rotation.z = Math.PI / 2 - 0.45; tube.rotation.y = -0.35;
        g.add(tube);
        roomG.add(g);
      }
      orrery(1.4, 2.62, 2.4, H);
    }
    if (key === 'view') { // 5층 전망 열람실: 왼쪽 벽과 뒤 벽이 바닥부터 천장까지 유리, 그 밖에 마을 풍경
      const glassM = new THREE.MeshStandardMaterial({ color: '#d7ecf3', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.2, depthWrite: false });
      const lp = new THREE.Mesh(new THREE.PlaneGeometry(D, H), glassM);
      lp.position.set(-W / 2, H / 2, 0); lp.rotation.y = Math.PI / 2; lp.userData.noRay = true;
      const bw = W / 2 + 3.3, bp = new THREE.Mesh(new THREE.PlaneGeometry(bw, H), glassM);
      bp.position.set(-W / 2 + bw / 2, H / 2, -D / 2); bp.userData.noRay = true;
      roomG.add(lp, bp);
      const mul = [];
      for (let z = -D / 2; z <= D / 2 + 0.01; z += D / 6) mul.push([-W / 2 + 0.03, H / 2, z, 0.06, H, 0.06]);
      for (let x = -W / 2; x <= 3.31; x += bw / 6) mul.push([x, H / 2, -D / 2 + 0.03, 0.06, H, 0.06]);
      mul.push([-W / 2 + 0.03, 1.0, 0, 0.05, 0.05, D], [-W / 2 + bw / 2, 1.0, -D / 2 + 0.03, bw, 0.05, 0.05]); // 가로 난간
      roomG.add(instBoxes(mul, M.white));
      [[-W / 2 - 6, 0, Math.PI / 2, D + 26], [-W / 2 + bw / 2 - 2, -D / 2 - 6, 0, bw + 24]].forEach(([x, z, ry, w], i) => {
        const v = canvasPlane(w, 12, 1024, (g, cw, ch2) => drawView(g, cw, ch2, 31 + i * 17), { basic: true });
        v.position.set(x, 3.0, z); v.rotation.y = ry; v.userData.noRay = true;
        viewMats.push(v.material);
        roomG.add(v);
      });
      const fs = sign([[fl.name, 800, INK]], 1.6, 0.26); fs.position.set(-0.5, H - 0.55, -D / 2 + 0.3); roomG.add(fs);
      const beanCols = ['#e0a03c', '#3a8a8a', '#d9694f']; // 빈백 셋(앉는 자리는 아니고 놓아 둔 것)
      lay.blocks.forEach(([, x, z], i) => {
        const mat = new THREE.MeshStandardMaterial({ color: beanCols[i], roughness: 0.95 });
        const bag = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), mat);
        bag.scale.set(1, 0.55, 1); bag.position.set(x, 0.24, z); bag.castShadow = true; bag.receiveShadow = true;
        const dent = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 12), mat);
        dent.scale.set(1, 0.45, 1); dent.position.set(x + 0.08, 0.36, z - 0.12); dent.rotation.z = -0.3;
        bag.userData.own = [mat];
        roomG.add(bag, dent);
      });
    }
    // 매단 표지판: 1층은 열람실·자료실, 위층은 층 이름 하나(입구 쪽)
    const hang = (text, x, y, z, w) => {
      const sg = sign([[text, 800, INK]], w, 0.24);
      sg.position.set(x, y, z);
      roomG.add(sg, box(0.012, H - y - 0.12, 0.012, pubMats.leg, x - w / 2 + 0.1, (H + y + 0.12) / 2, z, false), box(0.012, H - y - 0.12, 0.012, pubMats.leg, x + w / 2 - 0.1, (H + y + 0.12) / 2, z, false));
    };
    if (fl.n === 1) { hang('열람실', -2.1, 2.55, 0.9, 1.0); hang('자료실', -1.1, 2.7, -0.75, 1.0); }
    else if (!fl.lounge) hang(fl.name, 3.0, 2.75, -1.9, 1.8);
    const dk = L.items.desk;
    if (dk) hang(fl.n === 1 ? '대출 · 반납' : '안내', dk.x, 2.5, dk.z, fl.n === 1 ? 1.3 : 0.8);
    [[o.wood, pubMats.shelf], [o.trim, pubMats.end], [o.books, libMats.book, o.colors]].forEach(([list, mat, cols]) => {
      if (!list.length) return;
      const im = instBoxes(list, mat, cols);
      if (mat === libMats.book) im.userData.noRay = true;
      roomG.add(im);
    });
    if (o.titled.length) { const tb = titledBooks(o.titled); tb.userData.noRay = true; roomG.add(tb); }
  }

  // 분수: 돌 둘레, 물, 가운데 기둥과 위 접시
  const waterAnims = []; // 분수 물(프레임마다 움직인다). 방이나 마을을 다시 지을 때 비운다
  let waterTex = null;
  function fountain(g, fx, fz) {
    if (!waterTex) { // 아래로 흐르는 물결 무늬(세로 줄)
      const cv = document.createElement('canvas');
      cv.width = 64; cv.height = 128;
      const gg = cv.getContext('2d');
      gg.fillStyle = 'rgba(210,235,255,0.55)'; gg.fillRect(0, 0, 64, 128);
      for (let i = 0; i < 40; i++) { gg.fillStyle = `rgba(255,255,255,${0.25 + (i % 3) * 0.15})`; gg.fillRect((i * 13) % 64, (i * 29) % 128, 2, 10 + (i % 5) * 6); }
      waterTex = new THREE.CanvasTexture(cv);
      waterTex.wrapS = waterTex.wrapT = THREE.RepeatWrapping;
      waterTex.repeat.set(6, 1);
    }
    const flowMat = new THREE.MeshStandardMaterial({ map: waterTex, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, roughness: 0.1, emissive: '#9cc8e8', emissiveIntensity: 0.15 });
    const curtain = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.7, 0.82, 32, 1, true), flowMat); // 위 접시 가장자리에서 아래 물로
    curtain.position.set(fx, 0.82, fz);
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.05, 0.32, 10, 1, true), flowMat); // 위로 솟는 물줄기
    jet.position.set(fx, 1.47, fz);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#dff1ff', transparent: true, opacity: 0.5, depthWrite: false });
    const rings = [0, 0.5].map(ph => { const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.68, 40), ringMat.clone()); r.rotation.x = -Math.PI / 2; r.position.set(fx, 0.425, fz); r.userData.ph = ph; return r; });
    g.add(curtain, jet, ...rings);
    let tt = 0;
    waterAnims.push(dt => {
      tt += dt;
      waterTex.offset.y = (waterTex.offset.y + dt * 0.9) % 1;
      jet.scale.y = 0.9 + Math.sin(tt * 7) * 0.08;
      rings.forEach(r => { const k = ((tt * 0.45 + r.userData.ph) % 1); r.scale.setScalar(0.85 + k * 0.45); r.material.opacity = 0.5 * (1 - k); });
    });
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.05, 0.45, 40), parkMats.stone);
    ring.position.set(fx, 0.225, fz);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.04, 40), parkMats.water);
    water.position.set(fx, 0.4, fz);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 16), parkMats.stone);
    pillar.position.set(fx, 0.8, fz);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.18, 0.12, 28), parkMats.stone);
    dish.position.set(fx, 1.25, fz);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 28), parkMats.water);
    top.position.set(fx, 1.3, fz);
    [ring, pillar, dish].forEach(m => { m.castShadow = true; m.receiveShadow = true; });
    g.add(ring, water, pillar, dish, top);
  }
  // 책 읽는 공원: 잔디, 생울타리(문 자리는 비운다), 모래 마당, 분수, 나무와 꽃, 가로등
  function buildPark(W, D) {
    const rnd = seeded(77);
    const gcv = document.createElement('canvas');
    gcv.width = gcv.height = 256;
    const gg = gcv.getContext('2d');
    gg.fillStyle = '#6f9d4c'; gg.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1800; i++) { gg.fillStyle = ['#5f8d40', '#7caa56', '#6a9846', '#84b15c'][i % 4]; gg.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 2 + rnd() * 5); }
    const gTex = new THREE.CanvasTexture(gcv);
    gTex.colorSpace = THREE.SRGBColorSpace;
    gTex.wrapS = gTex.wrapT = THREE.RepeatWrapping;
    gTex.repeat.set(W / 2, D / 2);
    const gMat = new THREE.MeshStandardMaterial({ map: gTex, roughness: 1 });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(W, D), gMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = 0.003;
    grass.receiveShadow = true;
    grass.userData.own = [gTex, gMat];
    roomG.add(grass);
    // 생울타리: 높이 1.1, 두께 0.4(안쪽 면이 걷는 끝 W/2-0.4와 맞는다). 오른쪽은 문 자리를 비운다. 앞쪽은 3인칭에서 걷어 낸다.
    const t = 0.4, h = 1.1, dz = L.doorZ;
    const hedges = [[0, h / 2, -D / 2 + t / 2, W, h, t], [-W / 2 + t / 2, h / 2, 0, t, h, D - 2 * t],
      [W / 2 - t / 2, h / 2, (-D / 2 + t + dz - 0.6) / 2, t, h, dz - 0.6 - (-D / 2 + t)], [W / 2 - t / 2, h / 2, (dz + 0.6 + D / 2 - t) / 2, t, h, D / 2 - t - dz - 0.6]];
    roomG.add(instBoxes(hedges, parkMats.hedge));
    const fh = instBoxes([[0, h / 2, D / 2 - t / 2, W, h, t]], parkMats.hedge);
    fh.userData.cut = true;
    roomG.add(fh);
    // 모래 마당과 문까지 가는 길
    const [fx, fz] = PARK.fountain;
    const yard = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), parkMats.sand);
    yard.rotation.x = -Math.PI / 2; yard.position.set(fx, 0.006, fz); yard.receiveShadow = true;
    const path = new THREE.Mesh(new THREE.PlaneGeometry(W / 2 - 1.8, 1.3), parkMats.sand);
    path.rotation.x = -Math.PI / 2; path.position.set(fx + 1.8 + (W / 2 - 1.8) / 2, 0.005, dz); path.receiveShadow = true;
    roomG.add(yard, path);
    fountain(roomG, fx, fz);
    if (0) { // (분수는 fountain()으로 옮겼다)
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.05, 0.45, 40), parkMats.stone);
    ring.position.set(fx, 0.225, fz);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.04, 40), parkMats.water);
    water.position.set(fx, 0.4, fz);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 16), parkMats.stone);
    pillar.position.set(fx, 0.8, fz);
    const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.18, 0.12, 28), parkMats.stone);
    dish.position.set(fx, 1.25, fz);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.03, 28), parkMats.water);
    top.position.set(fx, 1.3, fz);
    [ring, pillar, dish].forEach(m => { m.castShadow = true; m.receiveShadow = true; });
    roomG.add(ring, water, pillar, dish, top);
    }
    // 나무, 덤불, 꽃
    PARK.trees.forEach(([x, z, k]) => put(roomG, k, { h: 3.2 + rnd() * 0.8 }, x, 0, z, rnd() * 6));
    [[-3.6, -3.75], [3.6, -3.75], [-5.15, 1.4], [0, -3.8]].forEach(([x, z]) => put(roomG, 'bushL', { h: 0.85 }, x, 0, z, rnd() * 6));
    for (let i = 0; i < 18; i++) {
      const a = rnd() * Math.PI * 2, r = 2.55 + rnd() * 0.35;
      put(roomG, ['flowerR', 'flowerY', 'flowerP'][i % 3], { h: 0.3 }, fx + Math.cos(a) * r, 0, fz + Math.sin(a) * r, rnd() * 6);
    }
    // 가로등 넷(밤에 밝다)
    [[-2.6, -1.9], [2.6, -1.9], [-2.6, 2.4], [2.6, 2.4]].forEach(([x, z]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.6, 10), parkMats.iron);
      post.position.set(x, 1.3, z);
      post.castShadow = true;
      roomG.add(post, box(0.2, 0.26, 0.2, parkMats.lantern, x, 2.72, z, false), box(0.26, 0.04, 0.26, parkMats.iron, x, 2.87, z, false));
    });
  }

  function buildRoom() {
    clearGroup(roomG);
    waterAnims.length = 0;
    const p = B.PAINTS.find(p => p.id === B.state.room.paint) || B.PAINTS[0];
    const W = L.W, D = L.D, H = roomH();
    const lib = B.theme === 'library', park = B.theme === 'park', pub = B.theme === 'publib', attic = B.theme === 'attic';

    M.wall.color.set(lib ? LIB.wall : pub ? pubStyle().wall : p.wall);
    M.floor.color.set(lib ? LIB.floor : pub ? pubStyle().floor : attic ? '#e6c9a0' : '#ffffff');
    M.ceil.color.set(lib ? LIB.ceil : '#f4f1eb');
    M.wood.color.set(lib ? '#8a6448' : '#ffffff');
    M.woodDark.color.set(lib ? '#7a5a44' : '#ffffff');
    M.rug.color.set(p.rug);
    M.rugEdge.color.set(p.rug).multiplyScalar(0.72);
    floorTex.repeat.set(W / 1.12, D / 2.2);

    const plane = (w, h, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.receiveShadow = true; return m; };
    const floor = plane(W, D, M.floor); floor.rotation.x = -Math.PI / 2;
    const ceil = plane(W, D, M.ceil); ceil.rotation.x = Math.PI / 2; ceil.position.y = H;
    const back = plane(W, H, M.wall); back.position.set(0, H / 2, -D / 2);
    const front = plane(W, H, M.wall); front.position.set(0, H / 2, D / 2); front.rotation.y = Math.PI;
    const left = plane(D, H, M.wall); left.position.set(-W / 2, H / 2, 0); left.rotation.y = Math.PI / 2;
    const right = plane(D, H, M.wall); right.position.set(W / 2, H / 2, 0); right.rotation.y = -Math.PI / 2;
    ceil.userData.cut = front.userData.cut = true; // 3인칭에서는 천장과 앞 벽을 걷어 낸다
    if (park) roomG.add(floor); // 공원은 벽과 천장 대신 생울타리
    else if (attic) { // 다락: 무릎벽, 박공벽, 지붕 비탈(비탈과 서까래는 3인칭에서 천장처럼 걷어 낸다)
      const K = ATTIC.knee, R = ATTIC.ridge, V = (x, y) => new THREE.Vector2(x, y);
      const gable = (z, ry) => {
        const m = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([V(-W / 2, 0), V(W / 2, 0), V(W / 2, K), V(0, R), V(-W / 2, K)])), M.wall);
        m.position.z = z; m.rotation.y = ry; m.receiveShadow = true;
        return m;
      };
      const gb = gable(-D / 2, 0), gf = gable(D / 2, Math.PI);
      gf.userData.cut = true;
      const kl = plane(D, K, M.wall); kl.position.set(-W / 2, K / 2, 0); kl.rotation.y = Math.PI / 2;
      const kr = plane(D, K, M.wall); kr.position.set(W / 2, K / 2, 0); kr.rotation.y = -Math.PI / 2;
      roomG.add(floor, gb, gf, kl, kr);
      const sl = Math.hypot(W / 2, R - K), ang = Math.atan2(R - K, W / 2);
      [-1, 1].forEach(sx => {
        const g = new THREE.Group(); // 비탈 하나: 판, 서까래, 하늘 창
        g.position.set(sx * W / 4, (K + R) / 2, 0);
        g.rotation.z = -sx * ang;
        const roof = plane(sl, D, atticRoof); roof.rotation.x = Math.PI / 2; // 아래(방 안)를 본다
        g.add(roof);
        for (let z = -D / 2 + 0.5; z < D / 2; z += 1.0) g.add(box(sl, 0.09, 0.08, atticBeam, 0, -0.05, z, false));
        const sky = plane(0.7, 0.9, M.pane); sky.rotation.x = Math.PI / 2; sky.position.set(0.1, -0.01, sx < 0 ? -0.9 : 1.0);
        g.add(sky, box(0.8, 0.04, 0.06, atticBeam, 0.1, -0.03, sky.position.z - 0.48, false), box(0.8, 0.04, 0.06, atticBeam, 0.1, -0.03, sky.position.z + 0.48, false));
        g.userData.cut = true; g.userData.noRay = true;
        roomG.add(g);
      });
      const ridge = box(0.14, 0.14, D, atticBeam, 0, R - 0.07, 0, false);
      ridge.userData.cut = true; ridge.userData.noRay = true;
      roomG.add(ridge);
      // 박공벽의 둥근 창
      const rw = new THREE.Mesh(new THREE.CircleGeometry(0.36, 40), M.pane);
      rw.position.set(0, 2.35, -D / 2 + 0.006);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.035, 8, 40), M.white);
      rim.position.set(0, 2.35, -D / 2 + 0.02);
      roomG.add(rw, rim, box(0.72, 0.03, 0.03, M.white, 0, 2.35, -D / 2 + 0.02, false), box(0.03, 0.72, 0.03, M.white, 0, 2.35, -D / 2 + 0.02, false));
      // 용마루에서 내려온 매단 등
      const shadeG = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.18, 24, 1, true), M.shade);
      shadeG.position.set(0, 2.5, 0.4);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), M.bulb);
      bulb.position.set(0, 2.44, 0.4);
      roomG.add(box(0.012, R - 2.59, 0.012, M.metal, 0, (R + 2.59) / 2, 0.4, false), shadeG, bulb);
    }
    else if (pub && pubKey() === 'view') { // 도서관 5층: 왼쪽과 뒤는 유리벽(엘리베이터 자리만 벽)
      const liftWall = plane(W / 2 - 3.3, H, M.wall);
      liftWall.position.set((W / 2 + 3.3) / 2, H / 2, -D / 2);
      roomG.add(floor, ceil, front, right, liftWall);
    }
    else roomG.add(floor, ceil, back, front, left, right);

    // 걸레받이
    const bh = 0.09, bt = 0.016;
    const trimMat = lib ? libMats.trim : M.white; // 걸레받이와 문틀(끝판왕 서재는 짙은 나무)
    const frontBase = box(W, bh, bt, trimMat, 0, bh / 2, D / 2 - bt / 2, false);
    frontBase.userData.cut = true;
    if (!park) roomG.add(
      box(W, bh, bt, trimMat, 0, bh / 2, -D / 2 + bt / 2, false),
      frontBase,
      box(bt, bh, D, trimMat, -W / 2 + bt / 2, bh / 2, 0, false),
      box(bt, bh, D, trimMat, W / 2 - bt / 2, bh / 2, 0, false));

    // 왼쪽 벽의 창(끝판왕 서재는 벽난로 자리라 없다)
    if (!lib && !park && !pub && !attic) {
    const wx = -W / 2 + 0.006, wy = 1.55, wz = 0.3, ww = 1.5, wh = 1.25, f = 0.06;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), M.pane);
    pane.position.set(wx, wy, wz);
    pane.rotation.y = Math.PI / 2;
    roomG.add(pane,
      box(0.05, f, ww + f * 2, M.white, wx + 0.02, wy + wh / 2 + f / 2, wz, false),
      box(0.09, f, ww + f * 2 + 0.06, M.white, wx + 0.04, wy - wh / 2 - f / 2, wz, false),
      box(0.05, wh, f, M.white, wx + 0.02, wy, wz - ww / 2 - f / 2, false),
      box(0.05, wh, f, M.white, wx + 0.02, wy, wz + ww / 2 + f / 2, false),
      box(0.035, wh, 0.035, M.white, wx + 0.015, wy, wz, false),
      box(0.035, 0.035, ww, M.white, wx + 0.015, wy, wz, false));
    }

    // 천장 등(어두울 때 켜진다). 끝판왕 서재는 샹들리에가 대신한다.
    const lampDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.05, 32), M.ceilLamp);
    lampDisk.position.set(0, H - 0.025, 0);
    lampDisk.userData.cut = true;
    if (!lib && !park && !pub && !attic) roomG.add(lampDisk);
    ceilLight.position.set(0, attic ? 2.4 : H - 0.2, attic ? 0.4 : 0);

    // 오른쪽 벽의 문. 걸어가거나 누르면 밖(마을)으로 나간다.
    const dz = L.doorZ, dxw = W / 2;
    const dh = attic ? 1.22 : 2.02; // 다락은 무릎벽(1.4m)에 낸 작은 문
    const door = box(0.05, dh, 0.86, M.wood, dxw - 0.03, dh / 2, dz, false);
    door.userData.kind = 'door';
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 14), M.metal);
    knob.position.set(dxw - 0.08, attic ? 0.62 : 1.0, dz - 0.33);
    const upstairs = (B.floor && B.floor.n > 1) || attic; // 도서관 위층과 다락: 문 대신 계단(밖으로는 1층에서만)
    const doorSign = sign([[upstairs ? '계단' : '밖으로', 700, INK]], 0.3, 0.085);
    doorSign.castShadow = false;
    doorSign.rotation.y = -Math.PI / 2;
    doorSign.position.set(dxw - 0.058, attic ? 1.0 : 1.6, dz);
    doorSign.userData.kind = 'door';
    roomG.add(door, knob, doorSign,
      box(0.07, dh + 0.08, 0.07, trimMat, dxw - 0.035, (dh + 0.08) / 2, dz - 0.465, false),
      box(0.07, dh + 0.08, 0.07, trimMat, dxw - 0.035, (dh + 0.08) / 2, dz + 0.465, false),
      box(0.07, 0.08, 1.0, trimMat, dxw - 0.035, dh + 0.07, dz, false),
      box(0.55, 0.012, 0.8, M.rugEdge, dxw - 0.5, 0.006, dz, false));
    roomPicks = [door, doorSign];
    // 내 방 왼쪽 벽 안쪽의 계단 문: 2층 다락(책이 모이면 열린다)
    const at = !lib && !park && !pub && !attic ? B.attic : null;
    if (at) {
      const az = -D / 2 + 1.25, ax = -W / 2;
      const d2 = box(0.05, 2.02, 0.86, M.wood, ax + 0.03, 1.01, az, false);
      const k2 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 14), M.metal);
      k2.position.set(ax + 0.08, 1.0, az + 0.33);
      const s2 = sign([[at.open ? '2층 다락' : `2층 · ${at.need}권`, 700, at.open ? INK : '#7d766a']], 0.36, 0.085);
      s2.castShadow = false;
      s2.rotation.y = Math.PI / 2;
      s2.position.set(ax + 0.058, 1.6, az);
      [d2, s2].forEach(m => { m.userData.kind = 'attic'; roomPicks.push(m); });
      roomG.add(d2, k2, s2,
        box(0.07, 2.1, 0.07, trimMat, ax + 0.035, 1.05, az - 0.465, false),
        box(0.07, 2.1, 0.07, trimMat, ax + 0.035, 1.05, az + 0.465, false),
        box(0.07, 0.08, 1.0, trimMat, ax + 0.035, 2.09, az, false));
    }

    if (lib) buildLibrary(W, D, H);
    if (park) buildPark(W, D);
    if (pub) buildPublib(W, D, H);
    // 뒤쪽 벽의 시계. 바늘은 지금 시각을 가리킨다(끝판왕 서재는 벽이 책장이라 없다).
    const ck = new THREE.Group();
    ck.position.set(W / 2 - 1.8, 1.95, -D / 2 + 0.02);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 48), M.white);
    dial.rotation.x = Math.PI / 2;
    dial.castShadow = true;
    ck.add(dial);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.008, i % 3 ? 0.018 : 0.034, 0.004), M.metal);
      tick.position.set(Math.sin(a) * 0.14, Math.cos(a) * 0.14, 0.018);
      tick.rotation.z = -a;
      ck.add(tick);
    }
    const hand = (w, len, z) => {
      const pivot = new THREE.Group();
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, len, 0.004), M.metal);
      m.position.set(0, len / 2 - 0.012, z);
      pivot.add(m);
      ck.add(pivot);
      return pivot;
    };
    clock = lib || park ? null : { h: hand(0.012, 0.085, 0.021), m: hand(0.008, 0.125, 0.026) };
    if (!lib && !park) roomG.add(ck);

    // 햇빛이 드는 방향과 그림자 범위
    sun.position.set(-W / 2 - 1.5, 4.4, 3.4);
    sun.target.position.set(W * 0.12, 0.4, -D / 2 + 0.3);
    const sc = sun.shadow.camera;
    const reach = Math.max(W, D) / 2 + 2.2;
    sc.left = -reach; sc.right = reach; sc.top = reach; sc.bottom = -reach;
    sc.near = 0.5; sc.far = 24;
    sc.updateProjectionMatrix();
    applyLight();
    applyCut();
  }

  /* ---------- 가구와 책 ---------- */

  let picks = [];                // 누를 수 있는 것
  const bookMeshes = new Map();  // 책 id -> 물체

  function bookDims(s) {
    return {
      t: clamp(0.026, 0.02 + (s.w - 2.5) * 0.0074, 0.056), // 쪽수가 많을수록 두껍다
      h: C.clear * s.ht / 100,
      d: 0.15 + ((s.ht - 80) / 17) * 0.03,
    };
  }

  function buildCase(c, at, fresh) {
    const g = new THREE.Group();
    g.position.z = -C.depth / 2; // 원점을 책장 바닥 가운데로
    const tag = { kind: 'case', id: c.id, item: 'case:' + c.id };
    const add = m => { m.userData = { ...m.userData, ...tag }; g.add(m); picks.push(m); };
    const hw = C.innerW / 2;

    add(box(C.side, C.h, C.depth, M.wood, -hw - C.side / 2, C.h / 2, C.depth / 2));
    add(box(C.side, C.h, C.depth, M.wood, hw + C.side / 2, C.h / 2, C.depth / 2));
    add(box(C.innerW, C.h - C.plinth, 0.012, M.woodDark, 0, C.plinth + (C.h - C.plinth) / 2, 0.006));
    add(box(C.innerW, C.plinth, C.depth - 0.03, M.woodDark, 0, C.plinth / 2, (C.depth - 0.03) / 2));
    for (let k = 0; k <= B.ROWS; k++) {
      add(box(C.innerW, C.board, C.depth, M.wood, 0, C.plinth + k * (C.clear + C.board) + C.board / 2, C.depth / 2));
    }

    const list = B.shown(c.id);
    const rowEnd = []; // 줄마다 마지막 책이 끝난 자리(목표 칸을 이어 그릴 때)
    for (let r = 0; r < B.ROWS; r++) {
      const slice = list.slice(r * B.ROW, (r + 1) * B.ROW);
      const specs = slice.map(b => B.spec(b));
      const dims = specs.map(bookDims);
      const sum = dims.reduce((a, d) => a + d.t, 0);
      const k = Math.min(1, (C.innerW - 0.012) / (sum || 1));
      const y0 = C.plinth + (B.ROWS - 1 - r) * (C.clear + C.board) + C.board;
      let cur = -hw + 0.006;
      slice.forEach((b, i) => {
        const s = specs[i], d = dims[i], t = d.t * k;
        const H = 640, W = Math.max(28, Math.round(H * t / d.h));
        const tex = cached(`s|${b.title}|${b.color}|${b.author}|${b.n}|${s.band}|${W}|${b.rating || 0}`, () => drawSpine(b, s, W, H));
        const spine = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, envMapIntensity: envI });
        const cover = clothMat(s.c);
        const m = new THREE.Mesh(new THREE.BoxGeometry(t - 0.0012, d.h, d.d), [cover, cover, M.page, M.page, spine, M.page]);
        const z = C.depth - 0.014 - d.d / 2 - (s.dx + 6) * 0.0009;
        m.position.set(cur + t / 2, y0 + d.h / 2, z);
        m.castShadow = true;
        m.receiveShadow = true;
        m.userData = { kind: 'book', id: b.id, where: c.id, base: z, z0: z, axis: 'z', off: 0, own: [spine], label: (b.author ? `${b.title} · ${b.author}` : b.title) + (b.rating ? ` · ★${b.rating}` : '') };
        if (fresh.has(b.id) && !calm()) { m.userData.anim = { t: -fresh.get(b.id) / 1000, from: 0.3 }; m.position.z = z + 0.3; }
        g.add(m);
        picks.push(m);
        bookMeshes.set(b.id, m);
        cur += t;
      });
      rowEnd[r] = cur;
    }

    // 올해 목표까지 남은 칸: 다음 책이 들어갈 책장에 흐린 빈 책을 세우고, 마지막(목표) 칸에 붉은 리본을 단다
    const gl = B.goal;
    if (gl && gl.caseId === c.id && !B.visiting) {
      const tg = 0.034, gh = C.clear * 0.82, gd = 0.15;
      let r = Math.floor(list.length / B.ROW), inRow = list.length % B.ROW, cur = inRow ? rowEnd[r] : -hw + 0.006, last = null;
      const room = Math.min(gl.left, B.CAP - list.length);
      for (let k = 0; k < room; k++) {
        if (cur + tg > hw - 0.004 || inRow >= B.ROW) { r++; cur = -hw + 0.006; inRow = 0; } // 폭이나 칸 수가 차면 다음 줄
        if (r >= B.ROWS) break;
        const y0 = C.plinth + (B.ROWS - 1 - r) * (C.clear + C.board) + C.board;
        const gm = new THREE.Mesh(new THREE.BoxGeometry(tg - 0.004, gh, gd), M.ghost);
        gm.position.set(cur + tg / 2, y0 + gh / 2, C.depth - 0.014 - gd / 2);
        g.add(gm);
        last = { x: cur + tg / 2, y: y0 + C.clear };
        cur += tg;
        inRow++;
      }
      if (last) { // 목표 칸 위에서 늘어진 리본
        const rb = box(0.016, 0.24, 0.004, M.ribbon, last.x, last.y - 0.12, C.depth + 0.004, false);
        const tail = box(0.016, 0.03, 0.004, M.ribbon, last.x, last.y - 0.255, C.depth + 0.004, false);
        tail.rotation.z = 0.5;
        g.add(rb, tail);
      }
    }

    // 번호판
    const n = list.length;
    const parts = [[c.name, 700, INK], [`${n}/${B.CAP}`, 500, '#5d564c']];
    if (n >= B.CAP) parts.push(['꽉 참', 700, STAMP]);
    const plate = sign(parts, 0.36, 0.078);
    plate.position.set(-hw + 0.17, C.h + 0.039, C.depth - 0.02);
    plate.rotation.x = -0.12;
    plate.userData = { ...plate.userData, ...tag };
    g.add(plate);
    picks.push(plate);
    return placed(g, at);
  }

  function buildMore() {
    const g = new THREE.Group();
    g.position.z = -C.depth / 2;
    const geo = new THREE.BoxGeometry(C.outerW, C.h, C.depth);
    const line = new THREE.LineSegments(new THREE.EdgesGeometry(geo), M.dash);
    line.computeLineDistances();
    line.position.set(0, C.h / 2, C.depth / 2);
    const vol = new THREE.Mesh(geo, M.ghost);
    vol.position.copy(line.position);
    vol.userData = { kind: 'more' };
    const label = sign([['+', 500, INK], ['책장 하나 더 놓기', 700, INK]], 0.56, 0.11);
    label.castShadow = false;
    label.position.set(0, 1.02, C.depth + 0.004);
    label.userData = { ...label.userData, kind: 'more' };
    g.add(line, vol, label);
    picks.push(vol, label);
    return placed(g, L.more);
  }

  function buildDesk(fresh) {
    const g = new THREE.Group();
    g.position.z = -(DESK.d / 2 + 0.02); // 원점을 책상 바닥 가운데로
    const tag = { kind: 'desk', item: 'desk' };
    const add = m => { m.userData = { ...m.userData, ...tag }; g.add(m); picks.push(m); };
    const zc = DESK.d / 2 + 0.02;

    if (!put(g, 'desk', { box: [DESK.w, DESK.h, DESK.d] }, 0, 0, zc, 0, tag, picks)) {
      add(box(DESK.w, 0.04, DESK.d, M.wood, 0, DESK.h - 0.02, zc));
      add(box(0.05, DESK.h - 0.04, 0.05, M.wood, -DESK.w / 2 + 0.06, (DESK.h - 0.04) / 2, 0.08));
      add(box(0.05, DESK.h - 0.04, 0.05, M.wood, -DESK.w / 2 + 0.06, (DESK.h - 0.04) / 2, DESK.d - 0.04));
      const dw = 0.42, dh = DESK.h - 0.14;
      const dx = DESK.w / 2 - dw / 2 - 0.02;
      add(box(dw, dh, DESK.d - 0.06, M.wood, dx, 0.1 + dh / 2, zc));
      for (let i = 0; i < 3; i++) {
        const y = 0.1 + dh * (i + 0.5) / 3;
        add(box(dw - 0.04, dh / 3 - 0.02, 0.014, M.woodDark, dx, y, DESK.d - 0.003));
        add(box(0.1, 0.012, 0.02, M.metal, dx, y, DESK.d + 0.012));
      }
    }

    // 의자. 책상 위 책을 가리지 않게 낮은 것을 옆으로 빼 둔다.
    const cx = -0.22, cz = DESK.d + 0.3;
    if (!put(g, 'chair', { h: 0.78 }, cx, 0, cz, Math.PI + 0.35, tag, picks)) {
      const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.165, 0.04, 36), M.wood);
      seat.position.set(cx, 0.45, cz - 0.18);
      seat.castShadow = true;
      seat.receiveShadow = true;
      add(seat);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => add(box(0.03, 0.43, 0.03, M.woodDark, cx + sx * 0.1, 0.215, cz - 0.18 + sz * 0.1)));
    }
    put(g, 'plant2', { h: 0.26 }, DESK.w / 2 - 0.48, DESK.h, 0.17);

    // 스탠드
    const lx = DESK.w / 2 - 0.2, lz = 0.2, ly = DESK.h;
    const cyl = (rt, rb, h, mat, y, open) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 28, 1, !!open), mat);
      m.position.set(lx, y, lz);
      m.castShadow = !open;
      return m;
    };
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), M.bulb);
    bulb.position.set(lx, ly + 0.37, lz);
    if (!put(g, 'lampTable', { h: 0.46 }, lx, ly, lz)) {
      g.add(cyl(0.085, 0.095, 0.02, M.metal, ly + 0.01), cyl(0.011, 0.011, 0.36, M.metal, ly + 0.2), cyl(0.07, 0.14, 0.15, M.shade, ly + 0.4, true), bulb);
    }
    { // 스탠드 불빛을 책상이 놓인 자리와 방향에 맞춘다
      const at = L.items.desk, ax = axes(at), lzc = lz - (DESK.d / 2 + 0.02);
      lampLight.position.set(at.x + ax.tng.x * lx + ax.n.x * lzc, ly + 0.34, at.z + ax.tng.z * lx + ax.n.z * lzc);
    }

    // 눕혀 쌓은 책. 한 더미에 열 권, 책상에 세 더미까지, 나머지는 옆 바닥에
    const list = B.inPlace('desk');
    for (let i = 0; i < list.length; i += B.PILE) {
      const p = i / B.PILE;
      const px = p < 3 ? -DESK.w / 2 + 0.2 + p * 0.31 : DESK.w / 2 + 0.32 + (p - 3) * 0.33;
      let y = p < 3 ? DESK.h : 0;
      list.slice(i, i + B.PILE).forEach(b => {
        const s = B.spec(b), d = bookDims(s);
        const W = 512, H = Math.max(28, Math.round(W * d.t / d.h));
        const tex = cached(`f|${b.title}|${b.color}|${b.author}|${b.n}|${s.band}|${H}`, () => drawFlat(b, s, W, H));
        const spine = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, envMapIntensity: envI });
        const cover = clothMat(s.c);
        const m = new THREE.Mesh(new THREE.BoxGeometry(d.h, d.t - 0.0012, d.d), [M.page, M.page, cover, cover, spine, M.page]);
        const yy = y + d.t / 2;
        const fz = zc + 0.06 - (s.dx + 6) * 0.002;
        m.position.set(px + s.dx * 0.004, yy, fz);
        m.rotation.y = s.dx * 0.012;
        m.castShadow = true;
        m.receiveShadow = true;
        m.userData = { kind: 'book', id: b.id, where: 'desk', base: yy, z0: fz, axis: 'y', off: 0, own: [spine], label: (b.author ? `${b.title} · ${b.author}` : b.title) + (b.rating ? ` · ★${b.rating}` : '') };
        if (fresh.has(b.id) && !calm()) { m.userData.anim = { t: -fresh.get(b.id) / 1000, from: 0.28 }; m.position.y = yy + 0.28; }
        g.add(m);
        picks.push(m);
        bookMeshes.set(b.id, m);
        y += d.t;
      });
    }

    // 별 다섯 개 받침대: 별 다섯 개를 준 책 가운데 가장 최근에 다 읽은 한 권이 표지를 보이며 선다.
    // 스탠드 앞, 책상 오른쪽 앞(책 더미 세 개와 화분, 스탠드, 앉아 읽는 책과 안 겹친다). 책장에도 그대로 있다.
    const star = B.stand && B.stand();
    if (star) {
      const s = B.spec(star), d = bookDims(s);
      const st = new THREE.Group();
      st.position.set(DESK.w / 2 - 0.19, DESK.h, DESK.d - 0.11); // 책상 윗면(0.74m, 모델에서 잰 값)
      st.rotation.y = -0.18; // 방 가운데 쪽으로 살짝
      const pw = d.d + 0.04, pd = 0.11, pt = 0.012, tilt = -0.2; // 받침 폭·깊이·두께, 뒤로 기댄 각
      const R = new THREE.Euler(tilt, 0, 0);
      const zb = -0.02; // 책 밑면 뒤 모서리가 받침에 닿는 자리
      const W = 320, H = Math.round(W * d.h / d.d);
      const tex = cached(`c|${star.title}|${star.author}|${s.c}|${s.band}|${s.ink}|${s.serif}|${H}`, () => drawCover(star, s, W, H));
      const front = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, envMapIntensity: envI });
      const cloth = clothMat(s.c);
      const bk = new THREE.Mesh(new THREE.BoxGeometry(d.d, d.h, d.t), [M.page, cloth, M.page, M.page, front, cloth]);
      bk.rotation.x = tilt;
      bk.position.set(0, pt, zb).sub(new THREE.Vector3(0, -d.h / 2, -d.t / 2).applyEuler(R)); // 뒤 아래 모서리를 받침 위에
      const lipZ = zb + d.t * Math.cos(tilt) + 0.006; // 책 앞 아래 모서리 바로 앞에 턱
      const leg = box(pw * 0.5, d.h * 0.62, 0.01, M.woodDark, 0, 0, 0);
      leg.rotation.x = tilt;
      leg.position.set(0, pt, zb).add(new THREE.Vector3(0, d.h * 0.31, -0.005).applyEuler(R)); // 책 등 뒤에 기댄 받침 다리
      const parts = [box(pw, pt, pd, M.woodDark, 0, pt / 2, 0), box(pw, 0.016, 0.012, M.woodDark, 0, pt + 0.008, lipZ), leg];
      const tagged = m => { m.castShadow = true; m.receiveShadow = true; st.add(m); picks.push(m); return m; };
      parts.forEach(m => { m.userData = { ...tag }; tagged(m); });
      bk.userData = { kind: 'book', id: star.id, where: 'desk', item: 'desk', label: `별 다섯 개 · ${star.title}${star.author ? ' · ' + star.author : ''}` };
      tagged(bk);
      g.add(st);
    }

    // 옛날 모니터(누르면 찾기 창). 책상 왼쪽 뒤: 책 더미(앞쪽, z 0.276부터)와 화분(x 0.07~0.27) 사이를 비켜 깊이 0.24로 둔다.
    {
      const mx = -0.3, mz = 0.03 + 0.12, crtTag = { kind: 'crt', item: 'desk' };
      const crt = [
        box(0.3, 0.25, 0.24, M.crt, mx, DESK.h + 0.02 + 0.125, mz),   // 몸통
        box(0.16, 0.02, 0.14, M.crt, mx, DESK.h + 0.01, mz),          // 받침
      ];
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.18), new THREE.MeshBasicMaterial({ map: cached('crt|찾기', drawCrt) }));
      scr.position.set(mx, DESK.h + 0.02 + 0.13, mz + 0.121);
      scr.userData.own = [scr.material];
      [...crt, scr].forEach(m => { m.userData = { ...crtTag, own: m.userData.own }; g.add(m); picks.push(m); });
    }
    // 탁상 달력: 이번 달 읽은 날을 칠한다(내 방만). 누르면 기록 창. 모니터와 화분 사이 빈 곳(x -0.12~0.04, z 0.11~0.19)
    const mo = B.month;
    if (mo) {
      const key = `cal|${mo.y}-${mo.m}|${mo.today}|${mo.days.join(',')}`;
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.13), new THREE.MeshStandardMaterial({ map: cached(key, () => drawCalendar(mo)), roughness: 0.9 }));
      face.position.set(-0.04, DESK.h + 0.065 * Math.cos(0.3), 0.15 + 0.065 * Math.sin(0.3));
      face.rotation.x = -0.3;
      const back = box(0.16, 0.13, 0.006, M.woodDark, -0.04, DESK.h + 0.062, 0.12, false);
      back.rotation.x = 0.3;
      const calTag = { kind: 'cal', item: 'desk' };
      face.userData = { ...calTag, own: [face.material] };
      back.userData = { ...calTag };
      g.add(face, back);
      picks.push(face, back);
    }
    // 읽고 싶은 책 더미: 책상 왼쪽 바닥에 눕혀 쌓고(여덟 권까지), 앞에 작은 팻말. 누르면 기록 창(읽고 싶은 책 목록)
    const wl = B.wish || [];
    if (wl.length) {
      const wx = -DESK.w / 2 - 0.26, wz = 0.34, wishTag = { kind: 'wishpile', item: 'desk' };
      let y = 0;
      wl.slice(-8).forEach((b, i) => {
        const sp = B.spec(b), d = bookDims(sp);
        const m = new THREE.Mesh(new THREE.BoxGeometry(d.h, d.t - 0.0012, d.d), [M.page, M.page, clothMat(sp.c), clothMat(sp.c), clothMat(sp.c), M.page]);
        m.position.set(wx + ((i * 37) % 5 - 2) * 0.006, y + d.t / 2, wz);
        m.rotation.y = ((i * 53) % 7 - 3) * 0.04;
        m.castShadow = true;
        m.userData = { ...wishTag };
        g.add(m);
        picks.push(m);
        y += d.t;
      });
      const card = sign([['읽고 싶은 책', 700, INK], [`${wl.length}`, 800, STAMP]], 0.3, 0.07);
      card.position.set(wx, y + 0.05, wz + 0.1);
      card.rotation.x = -0.35;
      card.userData = { ...card.userData, ...wishTag };
      g.add(card);
      picks.push(card);
    }
    return placed(g, L.items.desk);
  }

  // 탁상 달력 그림: 위에 달, 아래 날짜 칸(읽은 날은 붉게, 오늘은 테두리)
  function drawCalendar(mo) {
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 260;
    const g = cv.getContext('2d');
    g.fillStyle = PAPER; g.fillRect(0, 0, 320, 260);
    g.fillStyle = '#b43a2e'; g.fillRect(0, 0, 320, 44);
    g.fillStyle = '#fff'; g.font = `800 28px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center';
    g.fillText(`${mo.m + 1}월`, 160, 23);
    const first = new Date(mo.y, mo.m, 1).getDay(), last = new Date(mo.y, mo.m + 1, 0).getDate(), set = new Set(mo.days);
    const cw = 40, ch = 33, ox = 20, oy = 54;
    g.font = `700 17px ${FONT}`;
    for (let d = 1; d <= last; d++) {
      const i = first + d - 1, x = ox + (i % 7) * cw, y = oy + Math.floor(i / 7) * ch;
      if (set.has(d)) { g.fillStyle = '#c0583f'; g.fillRect(x + 3, y + 3, cw - 6, ch - 6); }
      if (d === mo.today) { g.strokeStyle = INK; g.lineWidth = 3; g.strokeRect(x + 3, y + 3, cw - 6, ch - 6); }
      g.fillStyle = set.has(d) ? '#fff' : INK;
      g.fillText(String(d), x + cw / 2, y + ch / 2 + 1);
    }
    return cv;
  }

  // 옛날 모니터 화면: 어두운 초록 바탕에 밝은 초록 글자
  function drawCrt() {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 192;
    const g = cv.getContext('2d');
    const bg = g.createRadialGradient(128, 96, 20, 128, 96, 150);
    bg.addColorStop(0, '#1d4a32'); bg.addColorStop(1, '#0b1a12');
    g.fillStyle = bg; g.fillRect(0, 0, 256, 192);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    for (let y = 0; y < 192; y += 4) g.fillRect(0, y, 256, 2); // 주사선
    g.fillStyle = '#8dffb4';
    g.font = `700 34px ${FONT}`;
    g.textBaseline = 'middle';
    g.fillText('> 책 찾기_', 22, 84);
    g.globalAlpha = 0.55;
    g.font = `500 18px ${FONT}`;
    g.fillText('제목 · 문구 · 느낀 점', 24, 128);
    return cv;
  }

  // 들여놓은 가구 하나(책장과 책상 말고)
  function buildDecor(id) {
    const it = L.items[id];
    const def = KIND[it.k];
    const g = new THREE.Group();
    const m = fitted('k:' + it.k, { s: KIT });
    if (m) {
      if (def.flat) m.traverse(o => { if (o.isMesh) { o.material = /Darker/.test(o.material.name) ? M.rugEdge : M.rug; o.castShadow = false; } });
      // 고른 천 색. 깔개는 가장자리를 조금 어둡게 한다
      const cloth = it.c && (B.CLOTHS || []).find(c => c.key === it.c);
      if (cloth) m.traverse(o => {
        if (!o.isMesh) return;
        if (def.flat) o.material = clothMat(o.material === M.rugEdge ? '#' + new THREE.Color(cloth.hex).multiplyScalar(0.8).getHexString() : cloth.hex);
        else if (/^carpet(Blue)?$/.test(o.material.name)) o.material = clothMat(cloth.hex);
      });
      g.add(m);
      if (id === 'side') put(g, 'plant1', { h: 0.34 }, 0, m.userData.size[1], 0); // 처음 있던 협탁 위의 작은 화분
    }
    if (def.lamp) floorLight.position.set(it.x, 1.52, it.z);
    g.traverse(o => { if (o.isMesh) o.userData = { ...o.userData, item: id }; });
    return placed(g, it);
  }

  let editPicks = []; // 가구 옮기기에서 누를 수 있는 것(가구 전부)

  const itemGroups = new Map(); // 가구 id -> 방에 놓인 묶음(끌어 옮기거나 잠깐 숨길 때 쓴다)

  function buildFurniture(fresh) {
    themeKit(B.theme === 'library');
    clearGroup(furnG);
    picks = [...roomPicks];
    bookMeshes.clear();
    itemGroups.clear();
    hovered = null;
    texCache.forEach(e => { e.used = false; });
    const add = (id, grp) => { itemGroups.set(id, grp); furnG.add(grp); };
    B.state.cases.forEach((c, i) => add('case:' + c.id, buildCase(c, L.cases[i].at, fresh)));
    if (!B.visiting) add('__more', buildMore()); // 남의 집에서는 책장을 놓을 수 없다
    add('desk', buildDesk(fresh));
    Object.keys(L.items).forEach(id => { if (id !== 'desk') add(id, buildDecor(id)); });
    editPicks = [];
    furnG.traverse(o => { if (o.isMesh && itemOf(o.userData)) editPicks.push(o); });
    texCache.forEach((e, k) => { if (!e.used) { e.tex.dispose(); texCache.delete(k); } });
    if (B.theme === 'library') floorLight.position.copy(libFire); // 이 집에서는 바닥 스탠드 빛을 벽난로 불로 쓴다
    showMarker();
    hideBlockers();
  }

  // 책장이나 책상을 가까이 볼 때, 그 앞을 가리는 가구는 잠깐 안 보이게 한다
  function hideBlockers() {
    const a = focus && L ? (focus === 'desk' ? L.items.desk : caseAt(focus)) : null;
    const self = focus === 'desk' ? 'desk' : 'case:' + focus;
    itemGroups.forEach((grp, id) => {
      const flat = L && L.items[id] && KIND[L.items[id].k] && KIND[L.items[id].k].flat;
      if (!a || id === self || flat) { grp.visible = true; return; }
      const { n, tng } = axes(a);
      const dx = grp.position.x - a.x, dz = grp.position.z - a.z;
      const ahead = dx * n.x + dz * n.z, side = dx * tng.x + dz * tng.z;
      grp.visible = !(ahead > 0.15 && ahead < 5.5 && Math.abs(side) < 1.4);
    });
    // 앞에 앉아 읽는 사람도 숨긴다(남의 집 책상을 볼 때 책상 의자의 집주인 머리가 가리던 것)
    npcs.forEach(p => {
      if (!a) { p.g.visible = true; return; }
      const { n, tng } = axes(a);
      const dx = p.g.position.x - a.x, dz = p.g.position.z - a.z;
      const ahead = dx * n.x + dz * n.z, side = dx * tng.x + dz * tng.z;
      p.g.visible = !(ahead > -0.2 && ahead < 5.5 && Math.abs(side) < 1.4);
    });
  }

  /* ---------- 캐릭터(3인칭에서 보이는 나) ---------- */

  function buildAvatar() {
    // 머리가 크고 몸이 짧은 꼬마. 키는 1m쯤.
    const g = new THREE.Group();
    const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, envMapIntensity: 0.45 });
    const skin = mat('#f3cba8'), top = mat('#f2b84b'), pants = mat('#3d5a80'), hair = mat('#3a2a22'), shoe = mat('#5b4636'), cheek = mat('#f3a0a0'), eye = mat('#2a211c');
    const part = (w, h, d, m, x, y, z, r = 0.3) => {
      const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * r), m);
      o.position.set(x, y, z);
      o.castShadow = true;
      o.receiveShadow = true;
      return o;
    };
    const limb = (w, h, d, m, x, y) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      pivot.add(part(w, h, d, m, 0, -h / 2, 0));
      g.add(pivot);
      return pivot;
    };
    const legL = limb(0.15, 0.24, 0.16, pants, -0.085, 0.26);
    const legR = limb(0.15, 0.24, 0.16, pants, 0.085, 0.26);
    legL.add(part(0.16, 0.07, 0.2, shoe, 0, -0.225, 0.02));
    legR.add(part(0.16, 0.07, 0.2, shoe, 0, -0.225, 0.02));
    g.add(part(0.36, 0.32, 0.26, top, 0, 0.4, 0, 0.35));
    const armL = limb(0.1, 0.24, 0.12, top, -0.225, 0.53);
    const armR = limb(0.1, 0.24, 0.12, top, 0.225, 0.53);
    armL.add(part(0.1, 0.08, 0.11, skin, 0, -0.26, 0, 0.4));
    armR.add(part(0.1, 0.08, 0.11, skin, 0, -0.26, 0, 0.4));
    g.add(
      part(0.5, 0.44, 0.44, skin, 0, 0.8, 0, 0.42),
      part(0.54, 0.2, 0.48, hair, 0, 0.96, -0.01, 0.45),
      part(0.54, 0.34, 0.14, hair, 0, 0.84, -0.19, 0.4),
      part(0.5, 0.08, 0.06, hair, 0, 0.9, 0.2, 0.4),
      part(0.05, 0.075, 0.02, eye, -0.1, 0.78, 0.222, 0.45),
      part(0.05, 0.075, 0.02, eye, 0.1, 0.78, 0.222, 0.45),
      part(0.07, 0.04, 0.015, cheek, -0.165, 0.71, 0.22, 0.45),
      part(0.07, 0.04, 0.015, cheek, 0.165, 0.71, 0.22, 0.45));
    g.userData.limbs = { legL, legR, armL, armR };
    return g;
  }
  // 캐릭터는 받아 온 꼬마 모델을 쓴다. 못 불러오면 위에서 코드로 그린 꼬마를 그대로 쓴다.
  const avatar = new THREE.Group();
  let chibi = buildAvatar();
  avatar.add(chibi);
  scene.add(avatar);
  let mixer = null;
  let acts = null;
  let walkW = 0, runW = 0;
  let seated = false, sitW = 0; // 책 읽는 중이면 소파에 앉는다(읽는 동안은 못 걷는다)
  let lockedAt = 0;
  let holdW = 0;                // 두 손으로 책을 든 정도
  let spyCam = null;            // 살펴보기용 카메라
  // 앉아서 책 읽는 자세: 몸과 다리는 '앉기' 동작에서, 팔은 '두 손으로 들기' 동작에서 가져온다.
  // (앉기 동작의 팔은 옆으로 늘어져서 소파 팔걸이를 뚫는다)
  const isArm = t => /^arm-/.test(t.name);
  function readingClips(anims) {
    const sit = anims.find(a => a.name === 'sit');
    const hold = anims.find(a => a.name === 'holding-both');
    if (!sit) return null;
    return {
      body: new THREE.AnimationClip('sit-body', sit.duration, sit.tracks.filter(t => !isArm(t))),
      armsDown: new THREE.AnimationClip('sit-arms', sit.duration, sit.tracks.filter(isArm)),
      armsHold: hold ? new THREE.AnimationClip('hold-arms', hold.duration, hold.tracks.filter(isArm)) : null,
    };
  }
  let avatarKey = '';

  async function setAvatar(key) {
    if (!key || key === avatarKey) return;
    avatarKey = key;
    let g;
    try { g = await gltf.loadAsync(`models/people/character-${key}.glb`); } catch (e) { return; }
    if (key !== avatarKey) return;
    const obj = g.scene;
    const bb = new THREE.Box3().setFromObject(obj);
    const k = 1.15 / (bb.max.y - bb.min.y); // 키 1.15m
    obj.scale.setScalar(k);
    obj.position.y = -bb.min.y * k;
    obj.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      o.material.envMapIntensity = 0.45;
    });
    avatar.clear();
    avatar.add(obj);
    avatar.add(held); // 손에 든 책은 캐릭터를 바꿔도 남는다
    chibi = null;
    mixer = null;
    const idle = g.animations.find(a => a.name === 'idle');
    const step = g.animations.find(a => a.name === 'walk');
    if (idle && step) {
      mixer = new THREE.AnimationMixer(obj);
      acts = { idle: mixer.clipAction(idle), walk: mixer.clipAction(step) };
      acts.idle.play();
      acts.walk.play();
      acts.walk.setEffectiveWeight(0);
      const sprint = g.animations.find(a => a.name === 'sprint');
      if (sprint) { acts.run = mixer.clipAction(sprint); acts.run.play(); acts.run.setEffectiveWeight(0); }
      walkW = 0;
      const rc = readingClips(g.animations);
      if (rc) {
        acts.sit = mixer.clipAction(rc.body);
        acts.armsDown = mixer.clipAction(rc.armsDown);
        acts.armsHold = rc.armsHold ? mixer.clipAction(rc.armsHold) : null;
        [acts.sit, acts.armsDown, acts.armsHold].forEach(a => { if (a) { a.play(); a.setEffectiveWeight(0); } });
      }
      sitW = 0;
      holdW = 0;
    }
  }

  /* ---------- 마을(문 밖) ---------- */

  const townG = new THREE.Group();
  townG.visible = false;
  scene.add(townG);
  let place = 'in';     // 'in': 집 안, 'town': 마을
  let houses = [];      // 마을의 집: { id, doorX, doorZ, box }
  let townPicks = [];
  // 마을(2026-12-02 넓힘): 100x76m. 굽은 길 셋(동서), 샛길 둘(남북), 북에서 남으로 굽이치는 개울과 다리 셋.
  // 구역 셋: 서쪽 숲 마을, 가운데 마을(광장, 공원, 이웃), 동쪽 물가 마을. 큰 건물 둘(도서관, 끝판왕 서재)은 맨 뒤 줄에 서서 다른 집을 가리지 않는다.
  const TOWN = { w: 100, d: 76, road: 1.9 };
  const ROADS = [ // z = Z + A·sin(x/l + p)
    { Z: -17, A: 1.1, l: 14, p: 0.5 }, // 북쪽 언덕길(큰 건물 앞)
    { Z: 2, A: 1.9, l: 11, p: 1.7 },   // 가운데 길
    { Z: 23, A: 1.5, l: 13, p: -0.8 }, // 남쪽 길
  ];
  const roadZ = (k, x) => ROADS[k].Z + ROADS[k].A * Math.sin(x / ROADS[k].l + ROADS[k].p);
  const roadSlope = (k, x) => (ROADS[k].A / ROADS[k].l) * Math.cos(x / ROADS[k].l + ROADS[k].p);
  const LANES = [{ X: -35, B: 1.4, m: 7, p: 0.3 }, { X: 41, B: 1.2, m: 8, p: 1.1 }]; // x = X + B·sin(z/m + p), 언덕길에서 남쪽 길까지
  const laneX = (j, z) => LANES[j].X + LANES[j].B * Math.sin(z / LANES[j].m + LANES[j].p);
  const STREAM = { X: 23, B: 2.6, m: 9, p: 0.6, half: 1.6 }; // 개울 가운데 x = X + B·sin(z/m + p), 폭의 절반 half
  const streamX = z => STREAM.X + STREAM.B * Math.sin(z / STREAM.m + STREAM.p);
  let bridges = []; // { x, z, ang, len, wid }: 길이 개울을 건너는 곳
  const PLAZA = { x: -2, z: 11.5, r: 3 }; // 마을 가운데 광장
  // 책 읽는 공원: 광장 동쪽, 가운데 길과 남쪽 집 줄 사이. 분수 둘레 긴 의자 네 줄(열두 자리)에 앉아 읽는다.
  const PARKT = { x: 10.5, z: 11.5, w: 10.4, d: 6.0 };
  // 집터 스물넷(집 수는 그대로): [줄(0 언덕길, 1 가운데 길, 2 남쪽 길), x, 자리]. 자리: 'library'·'manor' 큰 건물, 0~3 이웃(내 집 포함), 없으면 빈집
  const PLOTS = [
    [0, -8, 'library'], [0, 10, 'manor'], [0, -41], [0, -29], [0, 33], [0, 44],
    [1, -12, 0], [1, -5, 1], [1, 2, 2], [1, 9, 3], [1, -44], [1, -28], [1, -20], [1, 31], [1, 36],
    [2, -44], [2, -28], [2, -19], [2, -10], [2, 5], [2, 14], [2, 31], [2, 36], [2, 46],
  ];
  const district = x => (x < -16 ? 'west' : x > 27 ? 'east' : 'mid'); // 구역
  let townCull = [], cullAt = 0; // 멀리 있는 것은 그리지 않는다(폰 속도)
  let townSeats = [], townBlocks = [];
  const PARK_READERS = [
    { seat: 'park:1', avatar: 'female-f', sec: 1260, color: '#27324a', who: '이웃' },
    { seat: 'park:7', avatar: 'male-f', sec: 2050, color: '#5a1f1b', who: '이웃' },
    { seat: 'park:11', avatar: 'male-g', sec: 640, color: '#2f3b2a', who: '이웃' },
  ];
  const ROOFS = ['#d9694f', '#5b7fb4', '#6aa56a', '#9a6fb0', '#e0a03c'];

  function grassTexture() {
    const S = 512;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const g = cv.getContext('2d');
    const r = seeded(5);
    g.fillStyle = '#6fae4f';
    g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(30,80,20,0.09)';
      g.fillRect(r() * S, r() * S, 2 + r() * 3, 2 + r() * 3);
    }
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(22, 16);
    return t;
  }
  const soft = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, envMapIntensity: 0.4 });
  const TM = {
    grass: new THREE.MeshStandardMaterial({ map: grassTexture(), roughness: 1, envMapIntensity: 0.3 }),
    path: soft('#d8c08c', 1),
    stone: soft('#c9c2b3', 1),
    stone2: soft('#a9a294', 1),
    trunk: soft('#7a5a3c'),
    leaf: soft('#4f9a52'),
    leaf2: soft('#6bb45e'),
    brick: soft('#b5694a'),
    red: soft('#d9584a', 0.7),
    glass: new THREE.MeshBasicMaterial({ color: '#fff3c4' }),
    dark: new THREE.MeshBasicMaterial({ color: '#4b5563' }),
    petals: ['#f6d04d', '#f08a8a', '#ffffff', '#c9a0e8'].map(c => soft(c, 0.8)),
  };

  // 움직이지 않는 조각들을 재질마다 한 덩어리로 합친다(그리는 횟수를 줄여 폰에서 가볍게).
  // world: 참이면 조각의 세계 좌표(matrixWorld)로 합친다. maps: 그림 입힌 재질도 합친다(글자판처럼 저마다 그림이 다른 것은 재질이 달라 저절로 따로 남는다)
  function mergeStatic(meshes, { world = false, maps = false } = {}) {
    const byMat = new Map(), out = [];
    meshes.forEach(m => {
      if (!m.isMesh || Array.isArray(m.material) || (m.material.map && !maps)) { out.push(m); return; }
      const key = m.material.uuid + (m.castShadow ? '|c' : '');
      if (!byMat.has(key)) byMat.set(key, []);
      byMat.get(key).push(m);
    });
    byMat.forEach(list => {
      if (list.length < 2) { out.push(...list); return; }
      const geos = list.map(m => {
        let mx = m.matrixWorld;
        if (!world) { m.updateMatrix(); mx = m.matrix; }
        const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        g.applyMatrix4(mx);
        g.clearGroups();
        Object.keys(g.attributes).forEach(k => { if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); });
        if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        return g;
      });
      const merged = mergeGeometries(geos, false);
      geos.forEach(g => g.dispose());
      if (!merged) { out.push(...list); return; }
      merged.computeBoundingBox();
      const c = merged.boundingBox.getCenter(new THREE.Vector3());
      merged.translate(-c.x, -c.y, -c.z); // 멀리 있는 것 숨기기가 자리로 재므로 덩어리 가운데에 둔다
      const mm = new THREE.Mesh(merged, list[0].material);
      mm.position.copy(c);
      mm.castShadow = list[0].castShadow;
      mm.receiveShadow = true;
      out.push(mm);
    });
    return out;
  }

  /* ---------- 마을의 큰 건물 둘: 끝판왕 서재(석조 저택)와 마을 도서관(기둥과 박공, 돔) ---------- */
  const BIG = {
    stone: new THREE.MeshStandardMaterial({ color: '#e6ddcc', roughness: 0.85 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: '#bfb5a4', roughness: 0.9 }),
    trim: new THREE.MeshStandardMaterial({ color: '#3a2a1f', roughness: 0.6 }),
    slate: new THREE.MeshStandardMaterial({ color: '#3d434c', roughness: 0.7, flatShading: true }),
    copper: new THREE.MeshStandardMaterial({ color: '#5f8f80', roughness: 0.5, metalness: 0.3 }),
    glow: new THREE.MeshStandardMaterial({ color: '#ffd9a0', emissive: '#ffb860', emissiveIntensity: 0.9, roughness: 0.6 }),
    door: new THREE.MeshStandardMaterial({ color: '#4a2c1a', roughness: 0.6 }),
  };
  // 큰 건물의 바닥 크기(가로, 앞에서 뒤까지). 마을 집터 간격 6.4m 안에 들어간다.
  const BIG_SIZE = { manor: [5.0, 4.6], library: [5.6, 5.8] };
  // 삼각 단면을 길게 뽑는다. 박공지붕(along 'x')이나 박공벽(along 'z')
  function prism(along, len, span, rise, mat) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, rise)]), { depth: len, bevelEnabled: false });
    g.translate(0, 0, -len / 2);
    if (along === 'x') g.rotateY(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  // 불 켜진 창 하나: 빛나는 유리, 나무 테, 가운데 살
  function bigWindow(list, x, y, z, w, h, side) {
    const at = (dx, dy, ww, hh, dd, mat, cast) => {
      const m = side ? box(dd, hh, ww, mat, x, y + dy, z + dx, cast) : box(ww, hh, dd, mat, x + dx, y + dy, z, cast);
      list.push(m);
    };
    at(0, 0, w, h, 0.04, BIG.glow, false);
    at(0, h / 2 + 0.05, w + 0.2, 0.1, 0.1, BIG.trim, false);
    at(0, -h / 2 - 0.06, w + 0.26, 0.12, 0.14, BIG.stoneDark, false);
    at(-w / 2 - 0.04, 0, 0.08, h, 0.08, BIG.trim, false);
    at(w / 2 + 0.04, 0, 0.08, h, 0.08, BIG.trim, false);
    at(0, 0, 0.04, h, 0.06, BIG.trim, false);
    at(0, h * 0.1, w, 0.04, 0.06, BIG.trim, false);
  }
  function bigHouse(kind, hs, x, front, tag) {
    const parts = [];
    const add = (...ms) => ms.forEach(m => { m.userData = { ...m.userData, ...tag }; townG.add(m); townPicks.push(m); });
    if (kind === 'manor') { // 끝판왕 서재: 2층 석조, 박공지붕, 굴뚝, 큰 문, 불 켜진 큰 창, 앞의 생울타리
      const [w, d] = BIG_SIZE.manor, zc = front - d / 2, H = 4.4;
      parts.push(box(w, H, d, BIG.stone, x, H / 2, zc), box(w + 0.1, 0.35, d + 0.1, BIG.stoneDark, x, 0.175, zc),
        box(w + 0.04, 0.1, d + 0.04, BIG.trim, x, 2.25, zc), box(w + 0.2, 0.18, d + 0.2, BIG.trim, x, H + 0.05, zc));
      const roof = prism('x', w + 0.4, d + 0.5, 1.7, BIG.slate);
      roof.position.set(x, H + 0.14, zc);
      parts.push(roof);
      [-1.7, 1.7].forEach(dx => parts.push(box(0.5, 1.5, 0.5, BIG.stoneDark, x + dx, H + 1.0, zc - 0.9), box(0.6, 0.1, 0.6, BIG.trim, x + dx, H + 1.78, zc - 0.9)));
      // 문과 계단, 문 둘레, 등불
      parts.push(box(1.2, 2.0, 0.08, BIG.door, x, 0.35 + 1.0, front + 0.04), box(0.04, 2.0, 0.1, BIG.trim, x, 1.35, front + 0.06),
        box(1.6, 0.16, 0.14, BIG.trim, x, 2.43, front + 0.07), box(0.16, 2.1, 0.12, BIG.trim, x - 0.72, 1.4, front + 0.06), box(0.16, 2.1, 0.12, BIG.trim, x + 0.72, 1.4, front + 0.06),
        box(2.2, 0.12, 0.42, BIG.stoneDark, x, 0.06, front + 0.21), box(1.8, 0.12, 0.22, BIG.stoneDark, x, 0.18, front + 0.11));
      [-1.0, 1.0].forEach(dx => parts.push(box(0.16, 0.24, 0.16, BIG.glow, x + dx, 1.95, front + 0.16, false), box(0.22, 0.04, 0.22, BIG.trim, x + dx, 2.09, front + 0.16, false)));
      // 창: 아래층 둘, 위층 둘, 옆면 둘씩
      [-1.7, 1.7].forEach(dx => { bigWindow(parts, x + dx, 1.3, front + 0.03, 0.9, 1.5, false); bigWindow(parts, x + dx, 3.35, front + 0.03, 0.85, 1.2, false); });
      [-1.1, 1.1].forEach(dz => [-1, 1].forEach(sx => { bigWindow(parts, x + sx * (w / 2 + 0.02), 1.3, zc + dz, 0.8, 1.4, true); bigWindow(parts, x + sx * (w / 2 + 0.02), 3.35, zc + dz, 0.8, 1.1, true); }));
      const plate = sign([[hs.name, 700, INK]], 1.8, 0.3);
      plate.position.set(x, 3.25, front + 0.06);
      parts.push(plate);
      [-1.75, 1.75].forEach(dx => townG.add(box(1.5, 0.55, 0.42, parkMats.hedge, x + dx, 0.275, front + 0.75)));
    } else { // 마을 도서관: 넓은 계단, 기둥 넷, 박공벽과 이름 띠, 큰 문, 높은 창, 지붕 위 돔
      const [w, d] = BIG_SIZE.library, bodyF = front - 1.4, bd = d - 1.4, zc = bodyF - bd / 2, H1 = 4.0, FH = 2.6, H = H1 + FH * 4; // 5층
      parts.push(box(w, H, bd, BIG.stone, x, H / 2, zc), box(w + 0.2, 0.4, bd + 0.2, BIG.stoneDark, x, 0.2, zc), box(w + 0.3, 0.3, bd + 0.3, BIG.stoneDark, x, H + 0.15, zc));
      // 위 네 층: 층마다 띠와 불 켜진 창(앞 넷, 옆 둘씩). 가볍게 창은 유리와 테 두 덩어리로
      for (let f = 0; f < 4; f++) {
        const y0 = H1 + FH * f;
        parts.push(box(w + 0.12, 0.14, bd + 0.12, BIG.stoneDark, x, y0 + 0.07, zc));
        const wy = y0 + FH / 2 + 0.1;
        [-2.0, -0.7, 0.7, 2.0].forEach(dx => parts.push(box(0.66, 1.5, 0.05, BIG.trim, x + dx, wy, bodyF + 0.01, false), box(0.54, 1.38, 0.05, BIG.glow, x + dx, wy, bodyF + 0.03, false)));
        [-1, 1].forEach(sx => [-1.0, 1.0].forEach(dz => parts.push(box(0.05, 1.5, 0.66, BIG.trim, x + sx * (w / 2 + 0.01), wy, zc + dz, false), box(0.05, 1.38, 0.54, BIG.glow, x + sx * (w / 2 + 0.03), wy, zc + dz, false))));
      }
      parts.push(box(4.6, 0.4, 1.05, BIG.stoneDark, x, 0.2, front - 0.875), box(4.8, 0.27, 0.35, BIG.stoneDark, x, 0.135, front - 0.175), box(4.9, 0.13, 0.2, BIG.stoneDark, x, 0.065, front - 0.05));
      [-2.0, -0.75, 0.75, 2.0].forEach(dx => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 3.2, 16), BIG.stone);
        col.position.set(x + dx, 0.4 + 1.6, front - 0.9);
        col.castShadow = true;
        parts.push(col, box(0.46, 0.12, 0.46, BIG.stoneDark, x + dx, 0.46, front - 0.9), box(0.52, 0.16, 0.52, BIG.stoneDark, x + dx, 3.52, front - 0.9));
      });
      parts.push(box(5.0, 0.45, 1.6, BIG.stone, x, 3.83, front - 0.8));
      const ped = prism('z', 1.6, 5.0, 1.0, BIG.stone);
      ped.position.set(x, 4.05, front - 0.8);
      parts.push(ped);
      const band = sign([[hs.name, 800, INK]], 2.6, 0.34);
      band.position.set(x, 3.83, front + 0.005);
      parts.push(band);
      // 큰 문과 위의 빛 창, 문 사이 높은 창
      parts.push(box(1.4, 2.4, 0.08, BIG.door, x, 0.4 + 1.2, bodyF + 0.04), box(0.04, 2.4, 0.1, BIG.trim, x, 1.6, bodyF + 0.06), box(1.4, 0.36, 0.05, BIG.glow, x, 3.05, bodyF + 0.04, false));
      [-1.4, 1.4].forEach(dx => bigWindow(parts, x + dx, 1.95, bodyF + 0.03, 0.5, 1.9, false));
      [-1.2, 0.2, 1.6].forEach(dz => [-1, 1].forEach(sx => bigWindow(parts, x + sx * (w / 2 + 0.02), 2.0, zc + dz * 0.95, 0.7, 2.2, true)));
      // 돔: 둥근 받침, 구리 지붕, 꼭대기
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.6, 28), BIG.stone);
      drum.position.set(x, H + 0.6, zc);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), BIG.copper);
      dome.position.set(x, H + 0.9, zc);
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.45, 10), BIG.copper);
      tip.position.set(x, H + 2.1, zc);
      [drum, dome, tip].forEach(m => { m.castShadow = true; });
      parts.push(drum, dome, tip);
      // 계단 양옆 가로등
      [-2.7, 2.7].forEach(dx => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.4, 10), parkMats.iron);
        post.position.set(x + dx, 1.2, front + 0.3);
        townG.add(post, box(0.24, 0.3, 0.24, BIG.glow, x + dx, 2.55, front + 0.3, false), box(0.3, 0.05, 0.3, parkMats.iron, x + dx, 2.73, front + 0.3, false));
      });
    }
    add(...mergeStatic(parts));
  }

  // 내 집 문 앞 등(읽는 동안 켜진다)
  const myLampMat = new THREE.MeshStandardMaterial({ color: '#fff1cf', emissive: '#ffcf7a', emissiveIntensity: 0.05, roughness: 0.6 });
  let myLampMesh = null;
  const myLamp = myLampMat;
  // 굽은 띠(길, 개울, 둑): 점들을 따라 폭 w로 깐다. 위를 보는 면
  function ribbon(pts, w, mat, y) {
    const pos = [], uv = [], idx = [];
    let len = 0;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
      const nx = -tz / tl, nz = tx / tl;
      if (i) len += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
      pos.push(p.x + nx * w / 2, y, p.z + nz * w / 2, p.x - nx * w / 2, y, p.z - nz * w / 2);
      uv.push(0, len / w, 1, len / w);
      if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.userData.keep = true;
    return m;
  }
  // 같은 모델 여럿을 한 번에 그린다(InstancedMesh). list: [모델, 높이, x, y, z, 돌림]. 모델이 없는 것은 돌려준다
  function instModels(parent, list) {
    const byKey = new Map(), missing = [];
    list.forEach(it => { if (!byKey.has(it[0])) byKey.set(it[0], []); byKey.get(it[0]).push(it); });
    const tmp = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
    byKey.forEach((items, key) => {
      const proto = fitted(key, { h: 1 });
      if (!proto) { missing.push(...items); return; }
      proto.updateMatrixWorld(true);
      proto.traverse(src => {
        if (!src.isMesh) return;
        const im = new THREE.InstancedMesh(src.geometry, src.material, items.length);
        items.forEach(([, h, x, y, z, ry, by], i) => {
          const k = by === 'w' ? h / proto.userData.size[0] : h; // 'w'면 h는 너비
          tmp.compose(p.set(x, y, z), q.setFromAxisAngle(up, ry), sc.set(k, k, k)).multiply(src.matrixWorld);
          im.setMatrixAt(i, tmp);
        });
        im.castShadow = true;
        im.receiveShadow = true;
        im.userData.keep = true;
        im.computeBoundingSphere();
        parent.add(im);
      });
    });
    return missing;
  }
  // 흐르는 개울 물 무늬
  let streamTex = null;
  function streamMat() {
    if (!streamTex) {
      const cv = document.createElement('canvas');
      cv.width = 64; cv.height = 256;
      const g = cv.getContext('2d');
      g.fillStyle = '#4f8fb3'; g.fillRect(0, 0, 64, 256);
      const r = seeded(77);
      for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.16})`; g.fillRect(r() * 64, r() * 256, 4 + r() * 18, 2 + r() * 3); }
      streamTex = new THREE.CanvasTexture(cv);
      streamTex.colorSpace = THREE.SRGBColorSpace;
      streamTex.wrapS = streamTex.wrapT = THREE.RepeatWrapping;
      streamTex.repeat.set(1, 0.5);
    }
    if (!TM.stream) TM.stream = new THREE.MeshStandardMaterial({ map: streamTex, roughness: 0.3, metalness: 0.05, envMapIntensity: envI }); // TM에 넣어 낮밤 빛을 같이 받는다
    return TM.stream;
  }
  const inStream = (x, z) => Math.abs(x - streamX(z)) < STREAM.half + 0.25;
  const onBridge = (x, z) => bridges.some(b => {
    const dx = x - b.x, dz = z - b.z, c = Math.cos(b.ang), s = Math.sin(b.ang);
    return Math.abs(dx * c + dz * s) < b.len / 2 && Math.abs(-dx * s + dz * c) < b.wid / 2 - 0.25;
  });
  // 마을에서 그 자리로: 개울 건너편이면 가까운 다리로 건넌다
  function townGo(x, z, pick) {
    const side = (px, pz) => Math.sign(px - streamX(pz));
    const run = Math.hypot(x - me.x, z - me.z) > 7;
    if (side(me.x, me.z) === side(x, z) || !bridges.length) { me.goal = { x, z, pick, run }; me.route = null; return; }
    const b = bridges.reduce((a, c) => (Math.abs(c.z - (me.z + z) / 2) < Math.abs(a.z - (me.z + z) / 2) ? c : a));
    const ex = Math.cos(b.ang) * (b.len / 2 + 0.6), ez = Math.sin(b.ang) * (b.len / 2 + 0.6);
    const ends = [{ x: b.x - ex, z: b.z - ez }, { x: b.x + ex, z: b.z + ez }];
    if (side(ends[0].x, ends[0].z) !== side(me.x, me.z)) ends.reverse();
    me.goal = { ...ends[0], run };
    me.route = [{ ...ends[1], run }, { x, z, pick, run }];
  }

  function buildTown() {
    themeKit(false);
    waterAnims.length = 0;
    clearGroup(townG);
    townPicks = [];
    houses = [];
    bridges = [];
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(TOWN.w + 40, TOWN.d + 34), TM.grass); // 걸어 다니는 곳보다 넓게 깔아 가장자리가 안 보이게
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    ground.userData.keep = true;
    TM.grass.map.repeat.set(40, 30);
    townG.add(ground);
    const flat = (w, d, mat, x, z) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.011, z);
      m.receiveShadow = true;
      townG.add(m);
    };
    const r = seeded(11);
    const trees = [], flowers = [], bushes = []; // 한 번에 그릴 것

    // 길과 샛길(굽은 띠)
    const X0 = -TOWN.w / 2 + 3, X1 = TOWN.w / 2 - 3;
    ROADS.forEach((rd, k) => {
      const pts = [];
      for (let x = X0; x <= X1 + 0.01; x += 1) pts.push({ x, z: roadZ(k, x) });
      townG.add(ribbon(pts, TOWN.road, TM.path, 0.012));
    });
    LANES.forEach((ln, j) => {
      const pts = [];
      for (let z = roadZ(0, ln.X); z <= roadZ(2, ln.X) + 0.01; z += 1) pts.push({ x: laneX(j, z), z });
      townG.add(ribbon(pts, 1.5, TM.path, 0.013));
    });
    // 개울: 모래 둑, 흐르는 물, 둑의 돌. 길이 지나는 곳마다 나무다리
    {
      const pts = [];
      for (let z = -TOWN.d / 2 - 14; z <= TOWN.d / 2 + 14; z += 1) pts.push({ x: streamX(z), z });
      const bank = ribbon(pts, STREAM.half * 2 + 1.3, parkMats.sand, 0.007);
      const water = ribbon(pts, STREAM.half * 2, streamMat(), 0.016);
      townG.add(bank, water);
      waterAnims.push(dt => { if (streamTex) streamTex.offset.y = (streamTex.offset.y - dt * 0.18) % 1; });
      const stones = [];
      for (let z = -TOWN.d / 2; z < TOWN.d / 2; z += 0.9) [-1, 1].forEach(sd => { if (r() < 0.55) stones.push([streamX(z) + sd * (STREAM.half + 0.2 + r() * 0.3), z + r() * 0.6, 0.12 + r() * 0.16]); });
      const sm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7), TM.stone2, stones.length);
      const mt = new THREE.Matrix4();
      stones.forEach(([x, z, s], i) => { mt.compose(new THREE.Vector3(x, s * 0.25, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.55, s)); sm.setMatrixAt(i, mt); });
      sm.receiveShadow = true; sm.userData.keep = true;
      sm.computeBoundingSphere();
      townG.add(sm);
      ROADS.forEach((rd, k) => {
        let x = STREAM.X, z = 0;
        for (let i = 0; i < 8; i++) { z = roadZ(k, x); x = streamX(z); }
        const ang = Math.atan(roadSlope(k, x)), len = STREAM.half * 2 + 2.6, wid = 2.4;
        bridges.push({ x, z, ang, len, wid });
        const g = new THREE.Group();
        g.position.set(x, 0, z);
        g.rotation.y = -ang;
        g.add(box(len, 0.1, wid, M.woodDark, 0, 0.05, 0)); // 바닥판 윗면 0.1
        for (let u = -len / 2 + 0.25; u < len / 2; u += 0.45) g.add(box(0.04, 0.012, wid - 0.1, M.wood, u, 0.104, 0, false));
        [-1, 1].forEach(sd => {
          g.add(box(len, 0.07, 0.08, M.wood, 0, 0.82, sd * (wid / 2 - 0.05)));
          for (let u = -len / 2 + 0.1; u <= len / 2; u += len / 4 - 0.05) g.add(box(0.1, 0.82, 0.1, M.woodDark, u, 0.41, sd * (wid / 2 - 0.05)));
        });
        townG.add(g);
      });
    }

    // 집터: 큰 건물 둘은 맨 뒤 줄, 이웃(내 집 포함)은 가운데 길 가운데, 나머지는 주인을 기다리는 빈집
    const named = B.houses;
    const small = named.filter(h => h.id !== 'n4' && h.id !== 'n5');
    const w = 3.6, d = 3.2, h = 2.2;
    const tintOf = { west: '#e6efd6', mid: '#ffffff', east: '#dbe8f6' }; // 구역마다 집 색을 조금씩
    const fences = []; // 숲 마을 앞마당 울타리(한 번에 그린다)
    const planters = []; // 집 앞 화분(한 번에 그린다)
    PLOTS.forEach(([k, x, slot], i) => {
      const big = slot === 'library' || slot === 'manor' ? slot : null;
      const hs = big ? named.find(n => n.id === (big === 'library' ? 'n5' : 'n4')) || { id: `v-${i}`, name: '빈집', vacant: true }
        : typeof slot === 'number' ? small[slot] || { id: `v-${i}`, name: '빈집', vacant: true } : { id: `v-${i}`, name: '빈집', vacant: true };
      const road = roadZ(k, x);
      const front = road - (big ? 3.3 : 2.6);
      const tag = { kind: 'house', id: hs.id };
      const parts = [[hs.name, 700, hs.vacant ? '#7d766a' : INK]];
      if (hs.mine) parts.push(['내 집', 500, '#5d564c']);
      else if (hs.vacant) parts.push(['주인을 기다려', 500, '#7d766a']);
      else if (!hs.open) parts.push(['나만 보기', 700, STAMP]);
      const zc = front - d / 2;
      const hm = big ? null : fitted(['houseA', 'houseB', 'houseC', 'houseD', 'houseE'][i % 5], { w });
      if (big) bigHouse(big, hs, x, front, tag);
      else if (hm) {
        // 받아 온 집. 색은 그림 석 장을 돌려 가며 입히고, 구역마다 조금 물들인다. 문패는 길가 팻말로 세운다.
        hm.position.set(x, 0, front - hm.userData.size[2] / 2);
        hm.rotation.y = HOUSE_TURN;
        hm.updateMatrixWorld(true);
        const own = new Map(), pieces = [];
        hm.traverse(o => {
          if (!o.isMesh) return;
          if (!own.has(o.material.uuid)) {
            const m = o.material.clone();
            m.map = houseSkins[i % houseSkins.length];
            m.color.set(tintOf[district(x)]);
            own.set(o.material.uuid, m);
          }
          o.material = own.get(o.material.uuid);
          pieces.push(o);
        });
        const solid = mergeStatic(pieces, { world: true, maps: true });
        solid.forEach((o, j) => {
          if (o.parent) { o.updateMatrixWorld(true); o.matrixWorld.decompose(o.position, o.quaternion, o.scale); o.removeFromParent(); } // 못 합친 조각은 세계 자리로 옮겨 낸다
          o.castShadow = true; o.receiveShadow = true;
          o.userData = { ...tag, ...(j === 0 ? { own: [...own.values()] } : {}) };
          townPicks.push(o);
          townG.add(o);
        });
        const plate = sign(parts, 1.3, 0.24);
        plate.position.set(x - 1.25, 1.02, front + 1.0);
        plate.userData = { ...plate.userData, ...tag };
        townG.add(plate, box(0.07, 0.95, 0.07, M.wood, x - 1.25, 0.475, front + 0.96));
        townPicks.push(plate);
        planters.push(['planter', 0.62, x - 0.85, 0, front + 0.28, 0, 'w'], ['planter', 0.62, x + 0.85, 0, front + 0.28, 0, 'w']);
      } else {
        const paint = B.PAINTS.find(p => p.id === hs.paint) || B.PAINTS[0];
        const wallMat = soft(paint.wall, 0.95);
        const roofMat = new THREE.MeshStandardMaterial({ color: ROOFS[i % ROOFS.length], roughness: 0.8, flatShading: true, envMapIntensity: 0.4 });
        const body = box(w, h, d, wallMat, x, h / 2, zc);
        body.userData = { ...tag, own: [wallMat, roofMat] };
        const roofGeo = new THREE.ConeGeometry(1, 1.5, 4);
        roofGeo.rotateY(Math.PI / 4);
        const roof = new THREE.Mesh(roofGeo, roofMat);
        roof.scale.set((w + 0.7) / Math.SQRT2, 1, (d + 0.7) / Math.SQRT2);
        roof.position.set(x, h + 0.75, zc);
        roof.castShadow = true;
        roof.userData = tag;
        const door = box(0.8, 1.3, 0.07, M.wood, x, 0.65, front + 0.03);
        door.userData = tag;
        const plate = sign(parts, 1.8, 0.3);
        plate.position.set(x, 1.72, front + 0.05);
        plate.userData = { ...plate.userData, ...tag };
        townG.add(body, roof, door, plate);
        townPicks.push(body, roof, door, plate);
      }
      if (big !== 'library') townG.add(box(0.08, 0.7, 0.08, M.white, x + (big ? 2.2 : 1.4), 0.35, front + 1.05), box(0.34, 0.22, 0.24, TM.red, x + (big ? 2.2 : 1.4), 0.8, front + 1.05));
      flat(big === 'library' ? 2.4 : 1.1, road - front - 0.4, TM.path, x, (front + road - 0.4) / 2);
      if (district(x) === 'west' && !big) { // 숲 마을: 앞마당 나무 울타리
        const fz = front + 1.55;
        [[-1.9, -0.75], [0.75, 1.9]].forEach(([a, b]) => { fences.push([x + (a + b) / 2, 0.42, fz, b - a, 0.06, 0.05], [x + (a + b) / 2, 0.22, fz, b - a, 0.06, 0.05]); for (let u = a; u <= b + 0.01; u += 0.38) fences.push([x + u, 0.28, fz, 0.07, 0.56, 0.07]); });
      }
      if (hs.mine) { // 내 집: 앞마당 나무가 읽은 시간만큼 자라고(10시간마다 조금씩, 50시간이면 다 큼), 문 앞 등은 읽는 동안 켜진다
        const hrs = (B.totalSec || 0) / 3600, grow = Math.min(1, hrs / 50);
        put(townG, 'tree2', { h: 0.9 + grow * 2.6 }, x + 2.3, 0, front + 0.7, 0.6);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.5, 10), M.metal);
        post.position.set(x - 0.75, 0.75, front + 0.35);
        myLampMesh = box(0.18, 0.22, 0.18, myLampMat, x - 0.75, 1.6, front + 0.35, false);
        townG.add(post, myLampMesh);
      }
      const [bw, bd] = big ? BIG_SIZE[big] : [w, d];
      houses.push({ id: hs.id, name: hs.name, vacant: !!hs.vacant, doorX: x, doorZ: front, road, box: [x - bw / 2 - 0.28, x + bw / 2 + 0.28, front - bd - 0.28, front + 0.28] });
    });

    if (fences.length) { const fm = instBoxes(fences, M.wood); fm.userData.keep = true; townG.add(fm); }
    // 마을 가운데 광장: 돌바닥, 게시판, 긴 의자, 등. 게시판에 글이 실제로 오가는 건 서버가 붙은 뒤다.
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(PLAZA.r, PLAZA.r, 0.05, 48), TM.stone);
    stone.position.set(PLAZA.x, 0.025, PLAZA.z);
    stone.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 40), TM.stone2);
    ring.position.set(PLAZA.x, 0.03, PLAZA.z);
    ring.receiveShadow = true;
    townG.add(stone, ring);
    const r1 = roadZ(1, PLAZA.x) + 0.9, r2 = roadZ(2, PLAZA.x) - 0.9;
    flat(1.5, PLAZA.z - PLAZA.r - r1 + 0.3, TM.path, PLAZA.x, (r1 + PLAZA.z - PLAZA.r) / 2);
    flat(1.5, r2 - PLAZA.z - PLAZA.r + 0.3, TM.path, PLAZA.x, (r2 + PLAZA.z + PLAZA.r) / 2); // 광장에서 남쪽 길로
    const bz = PLAZA.z - PLAZA.r + 0.7; // 게시판은 광장 뒤쪽에서 앞을 본다
    const boardTag = { kind: 'board' };
    const panel = box(1.9, 1.05, 0.07, M.wood, PLAZA.x, 1.25, bz);
    const title = sign([['광장 게시판', 700, INK]], 1.2, 0.2);
    title.position.set(PLAZA.x, 1.55, bz + 0.04);
    const note = sign([['글과 댓글이 올라올 자리', 500, '#5d564c']], 1.5, 0.17);
    note.position.set(PLAZA.x, 1.15, bz + 0.04);
    [panel, title, note].forEach(m => { m.userData = { ...m.userData, ...boardTag }; townPicks.push(m); });
    townG.add(panel, title, note,
      box(0.09, 1.7, 0.09, M.woodDark, PLAZA.x - 0.86, 0.85, bz),
      box(0.09, 1.7, 0.09, M.woodDark, PLAZA.x + 0.86, 0.85, bz),
      box(2.1, 0.09, 0.3, M.woodDark, PLAZA.x, 1.86, bz));
    put(townG, 'k:benchCushion', { s: KIT }, PLAZA.x - 2.1, 0.05, PLAZA.z + 0.2, Math.PI / 2);
    put(townG, 'k:benchCushion', { s: KIT }, PLAZA.x + 2.1, 0.05, PLAZA.z + 0.2, -Math.PI / 2);
    [-1, 1].forEach(sx => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.3, 12), M.metal);
      post.position.set(PLAZA.x + sx * 2.5, 1.15, PLAZA.z - 1.6);
      post.castShadow = true;
      const lampBall = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), M.bulb);
      lampBall.position.set(PLAZA.x + sx * 2.5, 2.4, PLAZA.z - 1.6);
      townG.add(post, lampBall);
    });
    // 구역 팻말: 가운데 길에서 숲 마을, 물가 마을로 들어서는 곳
    [[-16.5, '← 숲 마을'], [28.5, '물가 마을 →']].forEach(([x, t]) => {
      const sg = sign([[t, 700, INK]], 1.4, 0.26);
      const z = roadZ(1, x) + 1.5;
      sg.position.set(x, 1.1, z);
      townG.add(sg, box(0.08, 1.05, 0.08, M.wood, x, 0.52, z - 0.04));
    });

    // 걸어 다니는 데를 막지 않는 자리인가(길, 샛길, 개울, 문 앞, 광장, 공원, 집을 피한다)
    const open = (x, z, pad) => !ROADS.some((rd, k) => Math.abs(z - roadZ(k, x)) < 0.95 + pad)
      && !LANES.some((ln, j) => Math.abs(x - laneX(j, z)) < 0.75 + pad && z > roadZ(0, ln.X) - 1 && z < roadZ(2, ln.X) + 1)
      && Math.abs(x - streamX(z)) > STREAM.half + 0.7 + pad
      && !(Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.r + 0.3 + pad)
      && !(Math.abs(x - PLAZA.x) < 0.75 + pad && z > roadZ(1, PLAZA.x) && z < roadZ(2, PLAZA.x))
      && !(Math.abs(x - PARKT.x) < PARKT.w / 2 + pad && Math.abs(z - PARKT.z) < PARKT.d / 2 + pad)
      && !houses.some(hs => (x > hs.box[0] - pad && x < hs.box[1] + pad && z > hs.box[2] - pad && z < hs.box[3] + pad)
        || (Math.abs(x - hs.doorX) < 0.55 + pad && z > hs.doorZ - 0.2 && z < hs.road));
    const treeKeys = ['tree1', 'tree2', 'tree3', 'tree4'];
    const tree = (x, z, k) => trees.push([treeKeys[Math.floor(r() * 4)], 2.6 * k, x, 0, z, r() * 6.28]);
    // 책 읽는 공원: 모래 마당, 분수, 긴 의자 네 줄, 가로등, 꽃, 모퉁이 나무, 팻말, 가운데 길에서 들어오는 길
    {
      const { x: cx, z: cz } = PARKT;
      townSeats = [];
      townBlocks = [[cx - 1.1, cx + 1.1, cz - 1.1, cz + 1.1]];
      const yard = new THREE.Mesh(new THREE.CircleGeometry(2.5, 48), TM.stone);
      yard.rotation.x = -Math.PI / 2;
      yard.position.set(cx, 0.012, cz);
      yard.receiveShadow = true;
      townG.add(yard);
      const rz = roadZ(1, cx) + 0.95;
      flat(1.4, cz - 2.5 - rz + 0.2, TM.path, cx, (cz - 2.5 + rz) / 2);
      fountain(townG, cx, cz);
      let k = 0;
      [[0, -3.15, 0], [-3.5, 0, Math.PI / 2], [3.5, 0, -Math.PI / 2], [0, 3.15, Math.PI]].forEach(([dx, dz, ry]) => {
        const nx = Math.sin(ry), nz = Math.cos(ry), tx = Math.cos(ry), tz = -Math.sin(ry);
        [-0.76, 0, 0.76].forEach(off => {
          const bx = cx + dx + tx * off, bz = cz + dz + tz * off;
          put(townG, 'k:benchCushion', { s: KIT }, bx, 0, bz, ry);
          townSeats.push({ id: `park:${k}:0`, item: `park:${k}`, kind: 'sofa', ent: new THREE.Vector3(nx, 0, nz), tng: new THREE.Vector3(tx, 0, tz), pose: POSE.sofa, hold: 1,
            x: bx + nx * 0.13, z: bz + nz * 0.13, y: 0.42, face: ry });
          townBlocks.push([bx - 0.4, bx + 0.4, bz - 0.4, bz + 0.4]);
          k++;
        });
      });
      [[-2.6, -2.2], [2.6, -2.2], [-2.6, 2.2], [2.6, 2.2]].forEach(([dx, dz]) => {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.3, 12), M.metal);
        post.position.set(cx + dx, 1.15, cz + dz);
        post.castShadow = true;
        const lampBall = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), M.bulb);
        lampBall.position.set(cx + dx, 2.4, cz + dz);
        townG.add(post, lampBall);
      });
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * Math.PI * 2 + r() * 0.2, rr = 1.35 + r() * 0.15;
        flowers.push([['flowerR', 'flowerY', 'flowerP'][i % 3], 0.3, cx + Math.cos(a) * rr, 0.012, cz + Math.sin(a) * rr, r() * 6]);
      }
      [[-4.7, -2.6], [4.7, -2.6], [-4.7, 2.6], [4.7, 2.6]].forEach(([dx, dz]) => tree(cx + dx, cz + dz, 1.1 + r() * 0.3));
      const ps = sign([['책 읽는 공원', 700, INK]], 1.4, 0.26);
      ps.position.set(cx - 1.4, 1.0, roadZ(1, cx - 1.4) + 1.35);
      townG.add(ps, box(0.07, 0.95, 0.07, M.wood, cx - 1.4, 0.475, roadZ(1, cx - 1.4) + 1.31));
    }

    // 나무: 마을 가장자리를 두르고, 숲 마을은 빽빽하게, 나머지는 띄엄띄엄
    for (let x = -TOWN.w / 2 + 1.4; x < TOWN.w / 2 - 1; x += 2.6) { tree(x + r() * 0.8, -TOWN.d / 2 + 1.6 + r() * 1.4, 0.9 + r() * 0.5); tree(x + r() * 0.8, TOWN.d / 2 - 1.2 - r() * 0.8, 0.9 + r() * 0.5); }
    for (let z = -TOWN.d / 2 + 4; z < TOWN.d / 2 - 2; z += 4.2) { tree(-TOWN.w / 2 + 1.5 + r() * 0.6, z + r(), 1 + r() * 0.3); tree(TOWN.w / 2 - 1.5 - r() * 0.6, z + r(), 1 + r() * 0.3); }
    for (let i = 0; i < 70; i++) { const x = -TOWN.w / 2 + 3 + r() * 31, z = -TOWN.d / 2 + 3 + r() * (TOWN.d - 6); if (open(x, z, 1.0)) tree(x, z, 0.9 + r() * 0.6); } // 숲 마을
    for (let i = 0; i < 40; i++) { const x = -16 + r() * (TOWN.w / 2 + 13), z = -TOWN.d / 2 + 3 + r() * (TOWN.d - 6); if (open(x, z, 1.2)) tree(x, z, 0.85 + r() * 0.5); }
    // 물가 마을: 개울 둑의 갈대
    const reeds = [];
    for (let z = -TOWN.d / 2 + 2; z < TOWN.d / 2 - 2; z += 0.35) {
      if (r() < 0.45 || bridges.some(b => Math.abs(z - b.z) < 2)) continue;
      const x = streamX(z) + STREAM.half + 0.25 + r() * 0.4, hh = 0.5 + r() * 0.5;
      reeds.push([x, hh / 2, z, 0.035, hh, 0.035]);
    }
    if (reeds.length) { const rm = instBoxes(reeds, parkMats.hedge); rm.userData.keep = true; townG.add(rm); }
    // 집 사이사이의 덤불, 길가의 꽃
    houses.forEach(hs => {
      [-1, 1].forEach(sd => {
        const x = hs.doorX + sd * 2.9, z = hs.doorZ - 0.5;
        if (open(x, z, 0.2)) bushes.push([r() > 0.5 ? 'bushL' : 'bush', 0.55 + r() * 0.25, x, 0, z, r() * 6.28]);
      });
    });
    for (let i = 0; i < 260; i++) {
      const k = i % 3, x = (r() - 0.5) * (TOWN.w - 6);
      const z = roadZ(k, x) + (r() > 0.5 ? 1.3 + r() * 1.4 : -1.3 - r() * 0.6);
      if (!open(x, z, 0.15)) continue; // 길과 문 앞, 광장은 비운다
      flowers.push([district(x) === 'east' ? 'flowerP' : ['flowerR', 'flowerY', 'flowerP'][i % 3], 0.34, x, 0, z, r() * 6.28]);
    }
    // 한 번에 그린다. 모델이 없으면 둥근 나무와 꽃잎 공으로
    const ball = (rad, mat, x, y, z, sy = 1) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(rad, 14, 10), mat);
      m.scale.y = sy;
      m.position.set(x, y, z);
      m.castShadow = true;
      townG.add(m);
    };
    instModels(townG, trees).forEach(([, hh, x, , z]) => {
      const k = hh / 2.6;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * k, 0.17 * k, 0.9 * k, 10), TM.trunk);
      trunk.position.set(x, 0.45 * k, z);
      townG.add(trunk);
      ball(0.85 * k, TM.leaf, x, 1.45 * k, z, 0.92);
    });
    instModels(townG, bushes).forEach(([, hh, x, , z]) => ball(hh * 0.6, TM.leaf2, x, hh * 0.4, z, 0.7));
    instModels(townG, flowers).forEach(([, , x, , z], i) => ball(0.07, TM.petals[i % 4], x, 0.09, z));
    instModels(townG, planters);
    townCull = townG.children.filter(o => !o.userData.keep);
    cullAt = 0;
  }

  // 마을 해: 그림자는 캐릭터 둘레만(넓은 마을 전체를 그림자에 담으면 흐려지고 느리다). 4m 넘게 움직이면 따라간다
  let sunAt = null;
  function townSun(force) {
    const cx = Math.round(me.x / 4) * 4, cz = Math.round(me.z / 4) * 4;
    if (!force && sunAt && sunAt.x === cx && sunAt.z === cz) return;
    sunAt = { x: cx, z: cz };
    sun.position.set(cx - 16, 30, cz + 16);
    sun.target.position.set(cx, 0, cz);
    sun.target.updateMatrixWorld();
    const sc = sun.shadow.camera;
    sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30;
    sc.near = 0.5; sc.far = 90;
    sc.updateProjectionMatrix();
  }
  // 멀리 있는 것은 숨긴다(0.25초마다). 보이는 넓이는 카메라 거리에 맞춘다
  function cullTown(now) {
    if (now - cullAt < 250) return;
    cullAt = now;
    const dist = camera.position.y / Math.sin(TILT);
    const R = dist * 1.5 + 10, R2 = R * R;
    townCull.forEach(o => { const dx = o.position.x - me.x, dz = o.position.z - me.z; o.visible = dx * dx + dz * dz < R2; });
    if (scene.fog) { scene.fog.near = dist * 1.2 + 14; scene.fog.far = dist * 1.2 + 14 + R; }
    townSun(false);
  }

  /* ---------- 빛: 기기의 시계를 따른다 ---------- */

  const mix = (a, b, k) => a + (b - a) * k;
  const tint = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k);
  const smooth = (a, b, x) => { const t = clamp(0, (x - a) / (b - a), 1); return t * t * (3 - 2 * t); };
  let lightKey = '';
  let lightTick = 0;
  const lightNow = () => {
    const d = new Date();
    return `${place}|${B.theme || ''}|${place === 'town' ? 'auto' : B.state.room.light || 'auto'}|${d.getHours()}:${d.getMinutes()}`;
  };

  // k: 0 한밤 ~ 1 한낮. warm: 해 뜰 녘과 질 녘에 1. 집 안은 "늘 낮/늘 밤"으로 고정할 수 있다.
  function applyLight() {
    const mode = place === 'town' ? 'auto' : B.state.room.light || 'auto';
    const d = new Date();
    const h = d.getHours() + d.getMinutes() / 60;
    let k = Math.min(smooth(5.8, 7.4, h), 1 - smooth(17.4, 19.4, h));
    if (mode === 'day') k = 1;
    else if (mode === 'night') k = 0;
    const warm = mode === 'auto' ? 1 - Math.abs(2 * k - 1) : 0;
    lightKey = lightNow();
    const sunCol = tint('#fff1dc', '#ffae6b', warm);
    if (place === 'town' || isPark()) {
      scene.background = tint(tint('#101826', '#bfe3f2', k), '#f3b98c', warm * 0.75);
      if (scene.fog) scene.fog.color.copy(scene.background);
      parkMats.lantern.emissiveIntensity = mix(1.6, 0.2, k);
      BIG.glow.emissiveIntensity = mix(1.3, 0.3, k);
      hemi.color.copy(tint('#6f86b8', '#eef7ff', k));
      hemi.groundColor.copy(tint('#1c2a1c', '#a6d483', k));
      hemi.intensity = mix(0.22, 0.85, k);
      sun.color.copy(k < 0.12 ? new THREE.Color('#9db4e8') : sunCol);
      sun.intensity = mix(0.35, 2.5, k);
      lampLight.intensity = ceilLight.intensity = floorLight.intensity = 0;
      sun.castShadow = true;
      renderer.toneMappingExposure = mix(1.1, 0.92, k);
      envI = mix(0.1, 0.4, k);
    } else if (isLib()) { // 끝판왕 서재: 늘 밤, 샹들리에·스탠드·벽난로의 따뜻한 빛만
      scene.background = new THREE.Color('#0e0a07');
      hemi.color.set('#6a5442');
      hemi.groundColor.set('#1a110b');
      hemi.intensity = 0.62;
      sun.intensity = 0;
      sun.castShadow = false;
      lampLight.intensity = 9;
      ceilLight.color.set('#ffc489');
      ceilLight.intensity = 34;
      floorLight.color.set('#ff9a4a');
      floorLight.intensity = 7;
      M.shade.emissiveIntensity = 0.95;
      M.cream.emissiveIntensity = 0.85;
      M.ceilLamp.emissiveIntensity = 0;
      lampMats.forEach(m => { m.emissiveIntensity = 1; });
      renderer.toneMappingExposure = 1.4;
      envI = 0.08;
    } else {
      sun.castShadow = true;
      ceilLight.color.set('#ffe2b8');
      floorLight.color.set('#ffdcae');
      scene.background = tint('#0c0d11', '#24221f', k);
      M.pane.color.copy(tint(tint('#141c2e', '#e4f0ff', k), '#ffc58c', warm * 0.7));
      viewMats.forEach(m => m.color.copy(tint(tint('#2a3350', '#ffffff', k), '#ffc9a0', warm * 0.5))); // 5층 창밖 풍경
      hemi.color.copy(tint('#8fa2c8', '#fff6e6', k));
      hemi.groundColor.copy(tint('#2a2620', '#cdbfae', k));
      hemi.intensity = mix(0.16, 0.95, k);
      sun.color.copy(sunCol);
      sun.intensity = mix(0, 2.6, k);
      lampLight.intensity = mix(14, 1.4, k);
      ceilLight.intensity = mix(13, 0, k);
      floorLight.intensity = mix(11, 1.2, k);
      M.shade.emissiveIntensity = mix(0.9, 0.25, k);
      M.cream.emissiveIntensity = mix(0.85, 0.2, k);
      M.ceilLamp.emissiveIntensity = mix(1, 0, k);
      lampMats.forEach(m => { m.emissiveIntensity = mix(1, 0.3, k); });
      renderer.toneMappingExposure = mix(1.15, 1, k);
      envI = mix(0.07, 0.55, k);
    }
    const all = [...Object.values(M), ...Object.values(TM).flat(), ...clothMats.values(), ...kitMats, ...Object.values(libMats), ...Object.values(parkMats)];
    all.forEach(m => { if (m.isMeshStandardMaterial) m.envMapIntensity = envI; });
    bookMeshes.forEach(m => { m.material[4].envMapIntensity = envI; });
  }

  /* ---------- 걷기와 보기 ---------- */

  const me = { x: 0, z: 0.4, yaw: 0, pitch: -0.07, face: 0, goal: null, step: 0, moving: false, y: 0, lv: 0, stair: false, route: null };
  // 바닥(1층)에 내려놓는다. 끝판왕 서재 2층에서 다른 곳으로 옮겨 갈 때
  const ground = () => { me.y = 0; me.lv = 0; me.stair = false; me.route = null; };
  let view = '3p';    // '3p': 위에서 내려다보는 3인칭, '1p': 1인칭
  try { if (localStorage.getItem('book-room.view') === '1p') view = '1p'; } catch (e) { /* 저장소를 못 쓰면 3인칭으로 */ }
  let focus = null;   // 가까이 보는 자리: 책장 id, 'desk', 또는 null
  let tween = null;
  let hovered = null;
  let drag = null;
  let moved = false;
  let hintGone = false;
  let gateAt = 0;     // 문을 방금 지났으면 잠깐 다시 열리지 않게
  const zooms = { in: 1, town: 1 }; // 걸어 다닐 때 얼마나 당겨 보는지(집 안은 1이면 방 전체)
  let edit = false;   // 가구 옮기기 중
  let picked = null;  // 옮기려고 고른 가구
  let spawn = true;   // 다음에 방을 그릴 때 문 안쪽에 세운다
  const keys = new Set();
  const joy = { x: 0, y: 0 };
  const MOVE = { w: [1, 0], s: [-1, 0], a: [0, -1], d: [0, 1] };
  const ARROW = { arrowup: [1, 0], arrowdown: [-1, 0], arrowleft: [0, -1], arrowright: [0, 1] };

  const quatLook = (pos, look) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(pos, look, new THREE.Vector3(0, 1, 0)));
  // 3인칭은 포켓몬 게임처럼 위에서 비스듬히 내려다본다. 각도는 늘 같다.
  const TILT = THREE.MathUtils.degToRad(46);
  const DIR3 = new THREE.Vector3(0, Math.sin(TILT), Math.cos(TILT));
  const q3 = quatLook(DIR3.clone(), new THREE.Vector3(0, 0, 0));
  const third = () => view === '3p' || place === 'town' || edit; // 마을과 가구 옮기기는 늘 3인칭
  const narrow = () => camera.aspect < 0.8;
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const bounds = () => place === 'town'
    ? [-TOWN.w / 2 + 1.2, TOWN.w / 2 - 1.2, -TOWN.d / 2 + 3.2, TOWN.d / 2 - 1.2]
    : [-L.W / 2 + 0.4, L.W / 2 - 0.4, -L.D / 2 + 0.4, L.D / 2 - 0.4];

  function applyCut() {
    roomG.children.forEach(o => { if (o.userData.cut) o.visible = !third(); });
  }

  // 3인칭 카메라 자리. 집 안은 방 전체가 한 화면에 들어오게, 넘치면 캐릭터를 따라간다. 마을은 늘 따라간다.
  function pose3() {
    const t = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const tanH = t * camera.aspect;
    let look, dist;
    if (place === 'town') {
      dist = clamp(17, 13 / (2 * tanH), 40) / zooms.town;
      look = new THREE.Vector3(me.x, 0.5, me.z - 0.4);
    } else {
      const needW = L.W + 0.6;
      const needV = L.D * Math.sin(TILT) + (B.theme === 'library' ? 3.8 : ROOM_H) * Math.cos(TILT) + 0.8; // 끝판왕 서재는 2층 난간까지
      dist = Math.max(needW / (2 * tanH), needV / (2 * t)) / zooms.in; // 처음엔 방 전체가 한 화면에 들어온다. 당기면 캐릭터를 따라간다.
      const sx = Math.max(0, L.W / 2 + 0.3 - dist * tanH);
      const sz = Math.max(0, (needV / 2 - dist * t) / Math.sin(TILT));
      look = new THREE.Vector3(clamp(-sx, me.x, sx), 0.75, -0.04 * L.D + clamp(-sz, me.z, sz));
      const up = isLib() ? clamp(0, me.y / DECK_TOP, 1) : 0; // 끝판왕 서재 2층에 올라가면 화면이 그쪽으로 따라간다
      if (up) { look.y += up * 1.7; look.x += (me.x - look.x) * up * 0.35; look.z += (me.z - look.z) * up * 0.3; dist *= 1 - up * 0.15; }
    }
    return { pos: look.addScaledVector(DIR3, dist), quat: q3.clone() };
  }

  // 걸어 다닐 때 카메라가 있을 자리
  function walkPose() {
    if (third()) return pose3();
    return { pos: new THREE.Vector3(me.x, EYE + me.y, me.z), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(me.pitch, me.yaw, 0, 'YXZ')) };
  }

  const caseAt = id => (L.cases.find(c => c.id === id) || {}).at;
  // 세계 좌표의 한 점이 책장 가운데에서 옆으로 얼마나 떨어져 있나
  const lateral = (at, w) => w.clone().sub(new THREE.Vector3(at.x, 0, at.z)).dot(axes(at).tng);

  // 가까이 볼 때 카메라가 있을 자리. 가구가 어느 쪽을 보든 그 앞에 선다.
  function poseFor(id) {
    const vf = THREE.MathUtils.degToRad(camera.fov);
    const t = Math.tan(vf / 2);
    const tanH = t * camera.aspect;
    const at = id === 'desk' ? L.items.desk : caseAt(id);
    if (!at) return null;
    const { n, tng } = axes(at);
    const spot = (u, y, out) => new THREE.Vector3(at.x, 0, at.z).addScaledVector(tng, u).addScaledVector(n, out).setY(y);
    if (id === 'desk') {
      const d = Math.max(1.05, (DESK.w * 1.1 / 2) / tanH);
      return { pos: spot(-0.12, 0.84 + d * 0.42, d), look: spot(-0.12, 0.84, -0.1) };
    }
    // 떠 있는 조작(위의 이름표, 아래의 막대)에 가려지지 않는 자리에 책장이 꽉 차게 선다
    const h = wrap.clientHeight;
    const top = narrow() ? document.querySelector('.hud--tl').getBoundingClientRect().bottom + 12 : 22;
    const bar = document.getElementById('focusbar');
    const bottom = (bar.hidden ? (narrow() ? 104 : 56) : bar.offsetHeight) + 22 + 14;
    const free = Math.max(0.35, (h - top - bottom) / h);
    const objH = C.h + 0.11; // 번호판까지
    const d0 = Math.max((objH / 2) / t / free, (C.outerW * 1.08 / 2) / tanH);
    const shift = ((top + (h - top - bottom) / 2) - h / 2) / h * (2 * d0 * t);
    const cy0 = objH / 2 + shift;
    let u = 0, cy = cy0, d = d0;
    if (fz.zoom > 1.01) { // 당겨 본 상태: 보이는 범위가 책장 밖으로 나가지 않게 가운데를 잡는다
      d = d0 / fz.zoom;
      const mx = Math.max(0, C.outerW / 2 + 0.04 - d * tanH);
      const lo = Math.min(cy0, d * t - 0.14);
      const hi = Math.max(cy0, objH - d * t + 0.34);
      u = clamp(-mx, fz.cx == null ? -mx : fz.cx, mx);
      cy = clamp(lo, fz.cy == null ? hi : fz.cy, hi);
    }
    return { pos: spot(u, cy, C.depth / 2 + d), look: spot(u, cy, -1) };
  }

  const fz = { zoom: 1, cx: null, cy: null }; // 가까이 볼 때 얼마나 당겼고 어디를 보는지(cx: 책장 가운데에서 옆으로)
  let sel = -1;      // 화살표로 고른 책의 순번
  let near = null;   // 걸어 다니다 가까이 온 것. 스페이스로 할 수 있다

  function applyFocusPose() {
    const p = focus && poseFor(focus);
    if (!p) return;
    tween = null;
    camera.position.copy(p.pos);
    camera.quaternion.copy(quatLook(p.pos, p.look));
  }

  function setZoom(z, fly) {
    fz.zoom = clamp(1, z, 3.6);
    emit('room:zoom', fz.zoom);
    if (!focus || focus === 'desk') return;
    const p = poseFor(focus);
    if (fly) flyTo(p.pos, quatLook(p.pos, p.look), null, p.look);
    else applyFocusPose();
  }

  // 지금 서 있는 곳에서 가장 가까운, 스페이스로 할 수 있는 것
  function findNear() {
    let best = null, bestD = Infinity;
    const see = (kind, id, x, z, reach, label) => {
      const dd = Math.hypot(me.x - x, me.z - z);
      if (dd < reach && dd < bestD) { bestD = dd; best = { kind, id, label }; }
    };
    if (place === 'town') {
      houses.forEach(hs => see('house', hs.id, hs.doorX, hs.doorZ + 0.5, 1.5, hs.vacant ? '빈집 살펴보기' : `${hs.name} 들어가기`));
      see('board', 'board', PLAZA.x, PLAZA.z - PLAZA.r + 1.6, 1.5, '게시판 보기');
      const taken = new Set(npcs.map(n => n.seat));
      townSeats.forEach(s => { if (!taken.has(s.id)) see('seat', s.id, s.x + s.ent.x * 0.55, s.z + s.ent.z * 0.55, 0.85, '책 읽기'); });
    }
    else if (isLib() && (me.lv || me.stair)) { // 끝판왕 서재 2층(또는 계단 위)
      const dk = libDeck();
      see('down', 'down', dk.sx, dk.S.zTop - 0.25, 1.1, '1층으로 내려가기');
    }
    else {
      if (isLib()) { const dk = libDeck(); see('up', 'up', dk.sx, dk.foot + 0.4, 0.95, '2층으로 올라가기'); }
      const front = (at, out) => { const { n } = axes(at); return [at.x + n.x * out, at.z + n.z * out]; };
      L.cases.forEach(c => { const [x, z] = front(c.at, C.depth / 2 + 0.5); see('case', c.id, x, z, 1.15, `${c.name} 보기`); });
      if (B.theme === 'publib') see('lift', 'lift', PUB.lift, -L.D / 2 + 0.85, 1.1, '엘리베이터 타기');
      const at = B.theme ? null : B.attic;
      if (at) see('attic', 'attic', -L.W / 2 + 0.6, -L.D / 2 + 1.25, 1.0, at.open ? '2층 다락으로' : `2층 다락(${at.need}권에 열림)`);
      const [dx, dz] = front(L.items.desk, DESK.d / 2 + 0.5);
      see('desk', 'desk', dx, dz, 1.25, '책상 보기');
      see('door', 'door', L.W / 2 - 0.4, L.doorZ, 1.25, (B.floor && B.floor.n > 1) || B.theme === 'attic' ? '계단으로 1층에' : '밖으로 나가기');
      // 빈 소파(내 집이면 책상 의자도) 앞에 서면 책 읽기
      const taken = new Set(npcs.map(n => n.seat));
      seatList().forEach(s => { if (!taken.has(s.id)) see('seat', s.id, s.x + s.ent.x * 0.55, s.z + s.ent.z * 0.55, 0.85, '책 읽기'); });
      if (!B.visiting) { const [x, z] = front(L.more, C.depth / 2 + 0.5); see('more', 'more', x, z, 1, '책장 하나 더 놓기'); }
    }
    return best;
  }

  // 스페이스(또는 화면의 버튼): 가까이 있는 것에 들어가거나, 고른 책을 펼친다
  function act() {
    if (tween || edit) return;
    if (focus) { if (hovered) emit('room:pick', { kind: 'book', id: hovered.userData.id }); return; }
    if (!near) return;
    if (near.kind === 'case') setFocus(near.id);
    else if (near.kind === 'desk') setFocus('desk');
    else if (near.kind === 'more') emit('room:pick', { kind: 'more' });
    else if (near.kind === 'house') gate({ kind: 'house', id: near.id });
    else if (near.kind === 'board') emit('room:pick', { kind: 'board' });
    else if (near.kind === 'seat') emit('room:pick', { kind: 'read' }); // 가장 가까운 빈자리, 곧 이 자리에 앉는다
    else if (near.kind === 'lift') emit('room:pick', { kind: 'lift' });
    else if (near.kind === 'attic') emit('room:pick', { kind: 'attic' });
    else if (near.kind === 'up') goRoute([...upRoute(libDeck()), { x: libDeck().S.x0 - 0.7, z: (libDeck().back[2] + libDeck().back[3]) / 2, raw: true }]);
    else if (near.kind === 'down') goRoute(downRoute(libDeck()));
    else gate({ kind: 'door' });
  }

  // 가까이 보는 중에 화살표로 책을 고른다
  function stepSel(k) {
    const desk = focus === 'desk';
    const list = desk ? B.inPlace('desk') : B.shown(focus);
    if (!list.length) return;
    const step = desk ? (k === 'arrowup' || k === 'arrowright' ? 1 : -1)
      : k === 'arrowleft' ? -1 : k === 'arrowright' ? 1 : k === 'arrowup' ? -B.ROW : B.ROW;
    sel = sel < 0 ? 0 : clamp(0, sel + step, list.length - 1);
    const m = bookMeshes.get(list[sel].id);
    if (!m) return;
    const w = m.getWorldPosition(new THREE.Vector3());
    if (!desk && fz.zoom > 1.01) { fz.cx = lateral(caseAt(focus), w); fz.cy = w.y; applyFocusPose(); }
    setHover(m);
    const v = w.clone().project(camera);
    const r = canvas.getBoundingClientRect();
    tip.style.left = (r.left + (v.x + 1) / 2 * r.width) + 'px';
    tip.style.top = (r.top + (1 - v.y) / 2 * r.height) + 'px';
  }

  function flyTo(pos, quat, after, look) { // look: 닿았을 때 바라볼 점(알면 준다)
    if (calm()) { camera.position.copy(pos); camera.quaternion.copy(quat); tween = null; if (after) after(); return; }
    // 바라보는 점도 같이 옮긴다. 위치와 방향을 따로 돌리면 중간에 엉뚱한 곳을 비췄다가 들어온다.
    const p0 = camera.position.clone(), q0 = camera.quaternion.clone();
    const dist = p0.distanceTo(pos);
    const fwd = q => new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const l1 = look ? look.clone() : pos.clone().addScaledVector(fwd(quat), Math.max(1.5, dist * 0.4));
    const l0 = p0.clone().addScaledVector(fwd(q0), Math.max(1.5, p0.distanceTo(l1)));
    tween = { p0, q0, p1: pos, q1: quat, l0, l1, t: 0, dur: clamp(0.7, 0.5 + dist * 0.03, 1.0), after };
  }

  // at: 누른 곳(세계 좌표). 당겨 볼 때 그곳이 가운데 오게 한다.
  // close: 넓은 화면에서도 당겨서 본다(첫 책이 꽂히는 순간. 가운데를 안 주면 맨 윗단 왼쪽을 본다)
  function setFocus(id, quiet, at, close) {
    if (place === 'town' || edit) id = null;
    if (id && !poseFor(id)) id = null;
    const was = focus;
    focus = id;
    if (id !== was) {
      // 폰처럼 좁은 화면에서는 처음부터 당겨서 보여 준다
      const a = id && id !== 'desk' && at ? caseAt(id) : null;
      fz.zoom = id && id !== 'desk' && (narrow() || close) ? 2.4 : 1;
      fz.cx = a ? lateral(a, at) : null;
      fz.cy = a ? at.y : null;
      if (close && id !== 'desk') { // 첫 책이 들어갈 맨 윗단 왼쪽 칸을 가운데에
        fz.cx = -C.innerW / 2 + 0.1;
        fz.cy = C.plinth + (B.ROWS - 1) * (C.clear + C.board) + C.board + 0.12;
      }
      sel = -1;
      emit('room:zoom', fz.zoom);
    }
    me.goal = null;
    setHover(null);
    if (id) {
      const p = poseFor(id);
      flyTo(p.pos, quatLook(p.pos, p.look), null, p.look);
    } else if (was) {
      // 보던 가구 앞에 서서 그 가구를 본다
      const a = was === 'desk' ? L.items.desk : caseAt(was);
      if (a) {
        const { n } = axes(a);
        const out = (was === 'desk' ? DESK.d / 2 : C.depth / 2) + 0.95;
        ground();
        me.x = clamp(-L.W / 2 + 0.4, a.x + n.x * out, L.W / 2 - 0.4);
        me.z = clamp(-L.D / 2 + 0.4, a.z + n.z * out, L.D / 2 - 0.4);
        me.face = Math.atan2(-n.x, -n.z);
        me.yaw = Math.atan2(n.x, n.z);
      }
      me.pitch = -0.07;
      const p = walkPose();
      // 돌아올 때 바라볼 점: 돌아온 카메라가 비추는 바닥 쪽 점. 이걸 주지 않으면 허공의 점을 보며 돌아서 빙빙 돌았다(2026-12-01)
      const fw = new THREE.Vector3(0, 0, -1).applyQuaternion(p.quat);
      const reach = fw.y < -0.05 ? (p.pos.y - 0.6) / -fw.y : 4;
      flyTo(p.pos, p.quat, null, p.pos.clone().addScaledVector(fw, reach));
    }
    hideBlockers();
    if (!quiet && was !== focus) emit('room:focus', focus);
  }

  function applyView(fly) {
    camera.fov = third() ? 30 : (narrow() ? 72 : 58);
    camera.updateProjectionMatrix();
    canvas.classList.toggle('is-3p', third());
    applyCut();
    if (!L) return;
    const p = focus ? poseFor(focus) : null;
    if (p) { tween = null; camera.position.copy(p.pos); camera.quaternion.copy(quatLook(p.pos, p.look)); return; }
    const w = walkPose();
    if (fly) flyTo(w.pos, w.quat);
    else { tween = null; camera.position.copy(w.pos); camera.quaternion.copy(w.quat); }
  }

  function setView(v) {
    if ((v !== '1p' && v !== '3p') || v === view || place === 'town' || edit) return;
    view = v;
    try { localStorage.setItem('book-room.view', v); } catch (e) { /* 다음에 3인칭으로 열릴 뿐이다 */ }
    me.goal = null;
    moved = false;
    hintGone = false;
    document.getElementById('walk-hint').classList.remove('is-gone');
    applyView(!focus);
    emit('room:view', view);
  }

  /* ---------- 가구 옮기기 ---------- */

  const marker = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  const itemOf = u => u.item || (u.kind === 'book' ? (u.where === 'desk' ? 'desk' : 'case:' + u.where) : null);
  const isCase = id => id.startsWith('case:');
  const itemAt = id => (isCase(id) ? caseAt(id.slice(5)) : L.items[id]);
  const kindOf = id => (isCase(id) ? 'case' : (L.items[id] || {}).k);
  const itemName = id => (isCase(id) ? (L.cases.find(c => c.id === id.slice(5)) || {}).name : id === 'desk' ? '책상' : (KIND[kindOf(id)] || {}).name);

  // 가구 밑에 깔리는 표시. bad면 빨갛게(놓을 수 없는 자리).
  function markAt(kind, at, bad) {
    const [x0, x1, z0, z1] = rectOf(kind, at, 0.08);
    marker.visible = true;
    marker.position.set((x0 + x1) / 2, 0.035, (z0 + z1) / 2);
    marker.scale.set(x1 - x0, z1 - z0, 1);
    marker.material.color.set(bad ? '#e0553f' : '#ffffff');
  }
  function showMarker(bad) {
    const at = edit && picked && L ? itemAt(picked) : null;
    marker.visible = false;
    if (at) markAt(kindOf(picked), at, bad);
  }

  function setEdit(on) {
    edit = !!on && place !== 'town' && !B.visiting;
    picked = null;
    if (edit && focus) { focus = null; emit('room:focus', null); }
    me.goal = null;
    showMarker();
    if (L) applyView(true);
    emit('room:edit', { on: edit });
  }

  // 그 종류의 가구를 그 자리에 놓을 수 있나. 칸(25cm)에 맞춘 자리와 안 되는 까닭을 돌려준다.
  function spotFor(kind, id, x, z, r) {
    const snap = v => Math.round(v * 4) / 4;
    const [w, d] = footOf(kind);
    const hw = (r % 2 ? d : w) / 2, hd = (r % 2 ? w : d) / 2;
    const at = {
      x: clamp(-L.W / 2 + hw + 0.02, snap(x), L.W / 2 - hw - 0.02),
      z: clamp(-L.D / 2 + hd + 0.02, snap(z), L.D / 2 - hd - 0.02),
      r,
    };
    const raw = [at.x - hw, at.x + hw, at.z - hd, at.z + hd];
    const solid = kind === 'case' || kind === 'desk' || !KIND[kind].flat;
    let bad = null;
    if (solid) {
      const others = L.obstacles.filter(o => o.id !== id);
      if (raw[1] > L.W / 2 - 0.8 && raw[2] < L.doorZ + 0.6 && raw[3] > L.doorZ - 0.6) bad = '문 앞은 비워 둬야 해.';
      else if (others.some(o => hits(raw, o.raw))) bad = '거기는 다른 가구와 겹쳐.';
      else if (others.some(o => o.front && hits(raw, o.front))) bad = '책장 앞은 비워 둬야 책을 볼 수 있어.';
      else if (kind === 'case') {
        const fr = frontZone(at);
        if (fr[0] < -L.W / 2 || fr[1] > L.W / 2 || fr[2] < -L.D / 2 || fr[3] > L.D / 2) bad = '책장 앞이 벽에 막혀. 앞을 비워 줘.';
        else if (others.some(o => hits(fr, o.raw))) bad = '책장 앞에 다른 가구가 있어. 앞을 비워 줘.';
      }
    }
    return { at, bad };
  }

  function tryMove(id, x, z, r) {
    const s = spotFor(kindOf(id), id, x, z, r);
    if (s.bad) {
      showMarker(true);
      setTimeout(() => showMarker(), 600);
      emit('room:edit', { on: true, name: itemName(id), bad: s.bad });
      return;
    }
    emit('room:place', { id, at: s.at });
    emit('room:edit', { on: true, name: itemName(id) }); // 앞서 뜬 "안 돼" 안내를 지운다
  }

  function editTap(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hit = ray.intersectObjects(editPicks, false)[0];
    const id = hit && itemOf(hit.object.userData);
    if (id && id !== picked) {
      picked = id;
      showMarker();
      emit('room:edit', { on: true, name: itemName(id) });
      return;
    }
    if (!picked) return;
    const pt = ray.ray.intersectPlane(floorPlane, new THREE.Vector3());
    if (pt) tryMove(picked, pt.x, pt.z, itemAt(picked).r);
  }

  function rotatePicked() {
    if (!edit || !picked) return;
    const at = itemAt(picked);
    tryMove(picked, at.x, at.z, (at.r + 1) % 4);
  }

  // 가구를 새로 들인다. 캐릭터 가까운 빈자리를 찾아 놓고, 바로 옮길 수 있게 골라 둔다.
  async function addItem(k) {
    if (!KIND[k] || !L || place === 'town' || B.visiting) return;
    await loadKind(k);
    if (!edit) setEdit(true);
    let found = null;
    for (let ring = 0; ring <= 12 && !found; ring++) {
      for (let i = 0; i < Math.max(1, ring * 8) && !found; i++) {
        const a = (i / Math.max(1, ring * 8)) * Math.PI * 2;
        const s = spotFor(k, null, me.x + Math.cos(a) * ring * 0.5, me.z - 0.8 + Math.sin(a) * ring * 0.5, 0);
        if (!s.bad && Math.hypot(s.at.x - me.x, s.at.z - me.z) > 0.5) found = s.at;
      }
    }
    if (!found) { emit('room:edit', { on: true, bad: '놓을 빈자리가 없어. 방을 넓히거나 가구를 빼 줘.' }); return; }
    const id = 'i' + Date.now().toString(36);
    picked = id;
    emit('room:place', { id, at: found, k });
    emit('room:edit', { on: true, name: KIND[k].name });
  }

  // 고른 가구를 방에서 뺀다. 책장과 책상은 여기서 못 뺀다.
  function removePicked() {
    if (!edit || !picked) return;
    if (isCase(picked)) { emit('room:edit', { on: true, name: itemName(picked), bad: '책장은 꾸미기의 "치우기"로 치워.' }); return; }
    if (picked === 'desk') { emit('room:edit', { on: true, name: '책상', bad: '책상은 뺄 수 없어. 책을 쌓아 두는 곳이라서.' }); return; }
    const id = picked;
    picked = null;
    marker.visible = false;
    emit('room:remove', { id });
    emit('room:edit', { on: true });
  }

  function setHover(m) {
    if (hovered === m) return;
    hovered = m;
    canvas.classList.toggle('is-point', !!m);
    if (m && m.userData.label) { tip.textContent = m.userData.label; tip.hidden = false; }
    else tip.hidden = true;
  }

  // 문이나 집 문턱을 지났다. 연달아 울리지 않게 잠깐 쉰다.
  function gate(detail) {
    const now = performance.now();
    if (now - gateAt < 1200) return;
    gateAt = now;
    me.goal = null;
    emit('room:pick', detail);
  }

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function hitAt(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    // 잠깐 숨겨 둔 가구는 건너뛴다(보이지 않는 것도 맞기 때문)
    const seen = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
    const hit = ray.intersectObjects(place === 'town' ? townPicks : picks, false).find(h => seen(h.object));
    return hit ? hit.object : null;
  }

  function pickAt(e) {
    if (tween || cine) return;
    if (edit) { editTap(e); return; }
    const o = hitAt(e);
    if (!o) {
      // 3인칭에서는 바닥을 누르면 거기로 걸어간다
      if (third() && !focus) {
        if (isLib()) { // 2층 바닥을 눌렀으면 계단으로 올라가서 그리로, 2층에서 1층 바닥을 눌렀으면 내려가서 그리로
          const dk = libDeck();
          const up = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -LIB.deckY), new THREE.Vector3());
          if (up && onDeck({ ...dk, back: [dk.back[0] - 0.2, dk.back[1] + 0.2, dk.back[2] - 0.3, dk.back[3] + 0.2], left: [dk.left[0] - 0.3, dk.left[1] + 0.2, dk.left[2], dk.left[3] + 0.3] }, up.x, up.z)) {
            const x = clamp(dk.back[0], up.x, dk.back[1]), z = clamp(dk.back[2], up.z, dk.left[3]);
            const tx = z > dk.back[3] ? clamp(dk.left[0], x, dk.left[1]) : x, tz = tx > dk.left[1] ? clamp(dk.back[2], z, dk.back[3]) : z;
            if (me.lv) goRoute(deckRoute(dk, tx, tz));
            else { const after = dk.back[3] < tz ? [{ x: (dk.left[0] + dk.left[1]) / 2, z: (dk.back[2] + dk.back[3]) / 2, raw: true }] : []; goRoute([...upRoute(dk), ...after, { x: tx, z: tz, raw: true }]); }
            return;
          }
          if (me.lv || me.stair) {
            const pt = ray.ray.intersectPlane(floorPlane, new THREE.Vector3());
            const [x0, x1, z0, z1] = bounds();
            if (pt) goRoute([...(me.stair ? [] : deckRoute(dk, dk.sx, dk.S.zTop - 0.2)), ...downRoute(dk), { x: clamp(x0, pt.x, x1), z: clamp(z0, pt.z, z1) }]);
            return;
          }
        }
        const pt = ray.ray.intersectPlane(floorPlane, new THREE.Vector3());
        const [x0, x1, z0, z1] = bounds();
        if (pt && pt.x > x0 - 1.5 && pt.x < x1 + 1.5 && pt.z > z0 - 3 && pt.z < z1 + 1.5) {
          if (place === 'town') townGo(clamp(x0, pt.x, x1), clamp(z0, pt.z, z1));
          else goRoute([{ x: clamp(x0, pt.x, x1), z: clamp(z0, pt.z, z1) }]); // 방 안은 가구를 돌아서 간다
        }
      }
      return;
    }
    const u = o.userData;
    if (u.kind === 'board') townGo(PLAZA.x, PLAZA.z - PLAZA.r + 1.6, { kind: 'board' }); // 게시판 앞으로 걸어간다
    else if (u.kind === 'house') {
      // 그 집 문 앞까지 걸어가서 들어간다
      const hs = houses.find(hs => hs.id === u.id);
      if (hs) townGo(hs.doorX, hs.doorZ + 0.3, { kind: 'house', id: hs.id });
    }
    else if (u.kind === 'door') {
      if (third() && !focus) me.goal = { x: L.W / 2 - 0.45, z: L.doorZ, pick: { kind: 'door' } };
      else emit('room:pick', { kind: 'door' });
    }
    else if (u.kind === 'more') emit('room:pick', { kind: 'more' });
    else if (u.kind === 'book') {
      if (focus === u.where) emit('room:pick', { kind: 'book', id: u.id });
      else {
        setFocus(u.where, false, o.getWorldPosition(new THREE.Vector3())); // 누른 책이 가운데 오게
      }
    }
    else if (u.kind === 'case') { if (focus !== u.id) setFocus(u.id); }
    else if (u.kind === 'desk') { if (focus !== 'desk') setFocus('desk'); }
    else if (u.kind === 'crt') emit('room:pick', { kind: 'search' }); // 책상의 옛날 모니터: 찾기 창
    else if (u.kind === 'lift') emit('room:pick', { kind: 'lift' }); // 도서관 엘리베이터
    else if (u.kind === 'attic') emit('room:pick', { kind: 'attic' }); // 내 방의 계단 문(2층 다락)
    else if (u.kind === 'cal' || u.kind === 'wishpile') emit('room:pick', { kind: 'log' }); // 탁상 달력, 읽고 싶은 책 더미: 기록 창
  }

  const pts = new Map();   // 화면에 닿아 있는 손가락(또는 마우스)
  let pinch = null;        // 두 손가락으로 벌리고 오므리는 중
  let moving = null;       // 가구 옮기기에서 끌고 있는 가구
  const ZOOM_RANGE = { in: [1, 4], town: [0.22, 2.5] }; // 마을은 더 멀리 빼서 큰 건물이 한눈에 들어오게
  const span = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const aim = e => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
  };

  canvas.addEventListener('pointerdown', e => {
    if (cine) { skipCine(); return; } // 장면 중에 누르면 건너뛴다
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 잡을 수 없는 포인터면 그냥 넘어간다 */ }
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) {
      // 두 손가락: 벌리면 당겨 보고 오므리면 멀리 본다. 책장을 볼 때도, 걸어 다닐 때도 된다.
      if (moving) { const g = itemGroups.get(moving.id); if (g) g.position.set(moving.from.x, 0, moving.from.z); showMarker(); }
      const key = focus ? (focus === 'desk' ? null : 'focus') : place === 'town' ? 'town' : 'in';
      pinch = key ? { key, d0: Math.max(10, span()), z0: key === 'focus' ? fz.zoom : zooms[key] } : null;
      drag = null;
      moving = null;
      return;
    }
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0, t: performance.now() };
    if (edit && !tween) {
      // 가구를 잡았으면 끌어서 옮길 수 있다
      aim(e);
      const hit = ray.intersectObjects(editPicks, false)[0];
      const id = hit && itemOf(hit.object.userData);
      const pt = id && ray.ray.intersectPlane(floorPlane, new THREE.Vector3());
      if (id && pt) { const at = itemAt(id); moving = { id, from: { ...at }, dx: at.x - pt.x, dz: at.z - pt.z, last: null }; }
    }
  });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    if (pinch) {
      if (pts.size === 2) {
        const z = pinch.z0 * span() / pinch.d0;
        if (pinch.key === 'focus') setZoom(z, false);
        else { const [lo, hi] = ZOOM_RANGE[pinch.key]; zooms[pinch.key] = clamp(lo, z, hi); moved = true; }
      }
      return;
    }
    if (drag && e.pointerId === drag.id) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      drag.moved += Math.abs(dx) + Math.abs(dy);
      if (drag.moved > 6) setHover(null);
      if (moving && drag.moved > 6) {
        // 끄는 가구가 손을 따라온다. 놓을 수 없는 자리면 표시가 빨개진다.
        aim(e);
        const pt = ray.ray.intersectPlane(floorPlane, new THREE.Vector3());
        if (pt) {
          if (picked !== moving.id) { picked = moving.id; emit('room:edit', { on: true, name: itemName(picked) }); }
          const kind = kindOf(moving.id);
          const s = spotFor(kind, moving.id, pt.x + moving.dx, pt.z + moving.dz, moving.from.r);
          moving.last = s;
          const g = itemGroups.get(moving.id);
          if (g) g.position.set(s.at.x, 0.07, s.at.z);
          markAt(kind, s.at, !!s.bad);
        }
        return;
      }
      if (focus && focus !== 'desk' && !tween && fz.zoom > 1.01 && drag.moved > 6) {
        // 당겨 본 책장을 끌어서 옮겨 본다
        const a = caseAt(focus);
        const rel = camera.position.clone().sub(new THREE.Vector3(a.x, 0, a.z));
        const wpp = (2 * (rel.dot(axes(a).n) - C.depth / 2) * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / canvas.clientHeight;
        fz.cx = rel.dot(axes(a).tng) - dx * wpp;
        fz.cy = camera.position.y + dy * wpp;
        applyFocusPose();
        return;
      }
      if (!third() && !focus && !tween && drag.moved > 6) {
        canvas.classList.add('is-grab');
        me.yaw -= dx * 0.0036; // 오른쪽으로 끌면 오른쪽을 본다(예전엔 지도처럼 반대로 돌았다)
        me.pitch = clamp(-1.1, me.pitch - dy * 0.0036, 1.1);
        moved = true;
      }
      return;
    }
    if (e.pointerType !== 'mouse' || tween) return;
    const o = hitAt(e);
    const u = o && o.userData;
    if (u && u.kind === 'book' && focus === u.where) setHover(o);
    else { setHover(null); canvas.classList.toggle('is-point', !!u); }
    tip.style.left = e.clientX + 'px';
    tip.style.top = e.clientY + 'px';
  });
  const endDrag = e => {
    pts.delete(e.pointerId);
    if (pinch) { if (pts.size < 2) pinch = null; drag = null; return; }
    if (!drag || e.pointerId !== drag.id) return;
    const click = drag.moved < 8 && performance.now() - drag.t < 600;
    const mv = moving;
    drag = null;
    moving = null;
    canvas.classList.remove('is-grab');
    if (mv && !click) {
      // 끌던 가구를 놓았다. 놓을 수 있는 자리면 거기에, 아니면 제자리로.
      if (mv.last && !mv.last.bad) {
        emit('room:place', { id: mv.id, at: mv.last.at });
        emit('room:edit', { on: true, name: itemName(mv.id) }); // 앞서 뜬 "안 돼" 안내를 지운다
      } else {
        const g = itemGroups.get(mv.id);
        if (g) g.position.set(mv.from.x, 0, mv.from.z);
        showMarker();
        if (mv.last) emit('room:edit', { on: true, name: itemName(mv.id), bad: mv.last.bad });
      }
      return;
    }
    if (click && e.type === 'pointerup') pickAt(e);
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => setHover(null));

  // 아이폰 사파리가 두 손가락 동작으로 화면 전체를 키우지 않게 한다
  ['gesturestart', 'gesturechange'].forEach(t => canvas.addEventListener(t, e => e.preventDefault()));

  // 휠(트랙패드의 두 손가락): 책장을 볼 때와 3인칭으로 걸을 때는 당기고 밀기, 1인칭에서는 둘러보기
  canvas.addEventListener('wheel', e => {
    if (tween) return;
    if (focus) {
      if (focus === 'desk') return;
      e.preventDefault();
      setZoom(fz.zoom * (e.deltaY < 0 ? 1.12 : 0.89), false);
      return;
    }
    e.preventDefault();
    if (third()) {
      const key = place === 'town' ? 'town' : 'in';
      const [lo, hi] = ZOOM_RANGE[key];
      zooms[key] = clamp(lo, zooms[key] * (e.deltaY < 0 ? 1.1 : 0.91), hi);
      return;
    }
    me.pitch = clamp(-1.1, me.pitch - e.deltaY * 0.0025, 1.1);
    me.yaw -= e.deltaX * 0.0025;
    moved = true;
  }, { passive: false });

  const busy = e => document.querySelector('dialog[open]') || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
  // 키는 글자가 아니라 자판 자리(e.code)로 읽는다. 맥에서 한글 입력 상태면 W가 'ㅈ'로 들어와 1인칭에서 못 걷던 것(2026-12-01)
  const CODE_KEY = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyV: 'v', ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright', Space: ' ', Enter: 'enter', NumpadEnter: 'enter' };
  const JAMO_KEY = { 'ㅈ': 'w', 'ㅁ': 'a', 'ㄴ': 's', 'ㅇ': 'd', 'ㅍ': 'v' };
  const keyOf = e => CODE_KEY[e.code] || JAMO_KEY[e.key] || String(e.key || '').toLowerCase();
  addEventListener('keydown', e => {
    if (cine) { skipCine(); return; }
    if (busy(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = keyOf(e);
    if (k === 'v') { setView(view === '3p' ? '1p' : '3p'); return; }
    if (k === ' ' || k === 'enter') {
      if (/^(BUTTON|A)$/.test(e.target.tagName)) return; // 버튼 위에서는 버튼이 받는다
      e.preventDefault();
      act();
      return;
    }
    if (k === 'shift') { keys.add('shift'); return; }
    if (focus && ARROW[k]) { e.preventDefault(); stepSel(k); return; }
    if (!MOVE[k] && !ARROW[k]) return;
    e.preventDefault();
    keys.add(k);
    if (focus) setFocus(null);
  });
  addEventListener('keyup', e => { keys.delete(keyOf(e)); keys.delete(String(e.key || '').toLowerCase()); });
  addEventListener('blur', () => keys.clear()); // 창을 벗어나면 눌린 키를 잊는다(계속 걷지 않게)
  addEventListener('blur', () => keys.clear());

  // 손잡이(휴대폰)
  let joyId = null;
  const knob = stick.firstElementChild;
  const joyMove = e => {
    const r = stick.getBoundingClientRect();
    let dx = (e.clientX - (r.left + r.width / 2)) / 36, dy = (e.clientY - (r.top + r.height / 2)) / 36;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joy.x = dx; joy.y = dy;
    knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
  };
  stick.addEventListener('pointerdown', e => { joyId = e.pointerId; stick.setPointerCapture(joyId); joyMove(e); if (focus) setFocus(null); });
  stick.addEventListener('pointermove', e => { if (e.pointerId === joyId) joyMove(e); });
  const joyEnd = e => { if (e.pointerId !== joyId) return; joyId = null; joy.x = joy.y = 0; knob.style.transform = ''; };
  stick.addEventListener('pointerup', joyEnd);
  stick.addEventListener('pointercancel', joyEnd);

  /* ---------- 앉는 자리(소파), 손에 든 책, 다른 독자, 책 읽기 장면 ---------- */
  // 소파 한 칸이 책 읽는 자리 하나다. spots: 가구 가운데에서 옆으로 떨어진 자리, out: 앞으로 나온 정도, y: 앉은 높이
  // 값은 모델에서 잰 것이다(tools/glb_seat.py): 방석 윗면이 바닥에서 0.44m, 방석 가운데가 가구 가운데보다 0.09m 앞.
  // 앉은 자세의 엉덩이가 캐릭터 발밑 기준 0.13m쯤 위라서 y는 0.3.
  const SEATS = {
    loungeChair: { spots: [0], out: 0.24, y: 0.4 },
    loungeChairRelax: { spots: [0], out: 0.02, y: 0.4 },
    loungeSofa: { spots: [-0.465, 0.465], out: 0.24, y: 0.4 },
    // 상점의 소파들(같은 방식으로 잰 값)
    loungeSofaLong: { spots: [-0.465, 0.465], out: -0.15, y: 0.4 },
    loungeDesignChair: { spots: [0], out: 0.28, y: 0.4 },
    loungeDesignSofa: { spots: [-0.53, 0.53], out: 0.28, y: 0.4 },
    // 긴 의자: 방석 윗면 0.456m(모델 0.24 x 1.9), 등받이 앞면이 가운데에서 -0.114m, 캐릭터 몸통 뒤 -0.24 → 앞으로 0.13
    benchCushion: { spots: [0], out: 0.13, y: 0.42 },
    // 나무 의자(도서관 열람 탁자): 방석 윗면 0.456(모델 0.24 x 1.9), 등받이 앞면 -0.114(긴 의자와 같다). 탁자에서 읽으니 책은 탁자 위(책상 자세)
    chair: { spots: [0], out: 0.13, y: 0.42, desk: true },
  };
  // 책을 든 자리(캐릭터 기준)와 기울기. 소파에서는 무릎 위에, 책상에서는 책상 위에 펼친다.
  // 소파: 앞으로 뻗은 두 손 사이(손은 캐릭터 발밑 기준 높이 0.05~0.36, 앞으로 0.57까지). 책상: 팔은 내리고 책은 책상 위에.
  const POSE = { sofa: { y: 0.24, z: 0.5, tilt: -1.0 }, desk: { y: 0.38, z: 0.44, tilt: -1.35 } };
  // owner: 주인 자리(책상 의자)까지 넣는다. 내가 앉을 자리를 찾을 때는 내 집에서만 참이다.
  function seatList(owner = !B.visiting) {
    if (place === 'town') return townSeats; // 마을에서는 공원 긴 의자
    if (!L) return [];
    const out = [];
    Object.entries(L.items).forEach(([id, it]) => {
      const def = SEATS[it.k];
      if (!def) return;
      const { n, tng } = axes(it);
      // ent: 걸어 들어오는 쪽(소파는 앞쪽). 앉으면 그쪽을 본다.
      def.spots.forEach((sx, i) => out.push({
        // 탁자 의자는 책상 의자처럼 의자 뒤(탁자 반대쪽)에서 들어온다. 그래야 장면 카메라가 옆에서 본다
        id: `${id}:${i}`, item: id, kind: def.desk ? 'desk' : 'sofa', ent: def.desk ? { x: -n.x, y: 0, z: -n.z } : n, tng, pose: def.desk ? POSE.desk : POSE.sofa, hold: def.desk ? 0 : 1,
        x: it.x + tng.x * sx + n.x * def.out, z: it.z + tng.z * sx + n.z * def.out,
        y: def.y, face: it.r * Math.PI / 2,
      }));
    });
    // 책상 의자는 그 집 주인 자리다. 손님이 아무리 와도 비어 있고, 손님은 앉을 수 없다.
    const d = L.items.desk;
    if (d && owner) {
      const { n, tng } = axes(d);
      out.push({
        id: 'desk:0', item: 'desk', kind: 'desk', ent: n, tng, pose: POSE.desk, hold: 0, // 의자 뒤(책상 반대쪽)에서 걸어 들어와 책상을 보고 앉는다
        x: d.x - tng.x * 0.22 + n.x * 0.59, z: d.z - tng.z * 0.22 + n.z * 0.59,
        y: 0.39, face: d.r * Math.PI / 2 + Math.PI + 0.35,
      });
    }
    return out;
  }

  const span2 = (a, b, k) => a + (b - a) * k; // a에서 b까지 k만큼
  const part = (t, a, b) => clamp(0, (t - a) / (b - a), 1); // t가 a~b 사이 어디쯤인지(0~1)
  const easeOut = k => 1 - Math.pow(1 - k, 3);
  const easeInOut = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  const easeBack = k => { const c = 2.4; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); }; // 넘쳤다 돌아온다

  // 손에 든 책: 책등이 세로로 서고 두 표지가 양옆으로 열린다. 낮게 펼쳐 들어 얼굴을 가리지 않는다.
  const paperMat = new THREE.MeshStandardMaterial({ color: '#f6f1e6', roughness: 0.92, side: THREE.DoubleSide });
  function makeBook(color) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.78 });
    const hinges = [-1, 1].map(sx => {
      const h = new THREE.Group();
      const cover = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.24, 0.012), mat);
      cover.position.x = sx * 0.085;
      cover.castShadow = true;
      const pages = new THREE.Mesh(new THREE.BoxGeometry(0.156, 0.224, 0.016), paperMat);
      pages.position.set(sx * 0.081, 0, 0.014);
      h.add(cover, pages);
      g.add(h);
      return h;
    });
    const leaves = [0, 1].map(() => {
      const h = new THREE.Group();
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.218), paperMat);
      leaf.position.x = 0.075;
      h.add(leaf);
      g.add(h);
      return h;
    });
    g.scale.setScalar(1.3);
    // open: 0 닫힘 ~ 1 활짝(넘치면 더 젖혀진다). flick: 낱장 하나가 넘어간 정도(0~1)
    const set = (open, flick = 1) => {
      const a = (1 - open) * Math.PI / 2;
      hinges[0].rotation.y = a;
      hinges[1].rotation.y = -a;
      leaves[0].rotation.y = span2(-a - 0.05, a - Math.PI + 0.05, flick);
      leaves[1].rotation.y = -a - 0.1;
    };
    // 앉아서 읽는 자세. 가끔 한 장씩 넘긴다(phase로 사람마다 엇갈리게).
    const hold = (now, phase, pose) => {
      g.position.set(0, pose.y, pose.z);
      g.rotation.set(pose.tilt, Math.PI, 0, 'YXZ');
      const ph = (now / 1000 + phase) % 8;
      set(0.8, ph < 0.6 ? easeOut(ph / 0.6) : 1);
    };
    return { g, mat, set, hold };
  }
  const myBook = makeBook('#3d5a80');
  const held = myBook.g;
  held.visible = false;
  avatar.add(held);
  let yawNow = null;  // 앉아 있을 때 몸이 향한 쪽(장면이 끝난 뒤 부드럽게 돌아온다)
  let mySeat = null;  // 내가 앉은 자리

  // 이 방에서 책 읽고 있는 다른 사람들(지금은 예시 이웃). 머리 위에 읽은 시간이 뜬다.
  const readersG = new THREE.Group();
  scene.add(readersG);
  const tagsEl = document.getElementById('tags');
  let npcs = [];
  let readersKey = '';
  let lastCount = -1;
  const clockOf = sec => {
    const t = Math.max(0, Math.floor(sec)), p = n => String(n).padStart(2, '0');
    const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60);
    return h ? `${h}:${p(m)}:${p(t % 60)}` : `${p(m)}:${p(t % 60)}`;
  };
  function makeTag(who) {
    const el = document.createElement('div');
    el.className = 'tag';
    const label = document.createElement('i');
    label.textContent = `${who} · 읽는 중`;
    el.append(label, document.createElement('span'));
    el.style.display = 'none';
    if (tagsEl) tagsEl.append(el);
    return el;
  }
  const myTag = makeTag('나');
  const v3 = new THREE.Vector3();
  function placeTag(el, x, y, z, text, show) {
    if (show) v3.set(x, y, z).project(camera);
    if (!show || v3.z > 1 || Math.abs(v3.x) > 1.05 || Math.abs(v3.y) > 1.05) { el.style.display = 'none'; return; }
    el.style.display = '';
    el._sx = (v3.x + 1) / 2 * wrap.clientWidth;
    el._sy = (1 - v3.y) / 2 * wrap.clientHeight;
    el._sz = v3.z;
    el.style.transform = `translate(-50%, -100%) translate(${el._sx.toFixed(1)}px, ${el._sy.toFixed(1)}px)`;
    if (el.lastChild.textContent !== text) { el.lastChild.textContent = text; el._w = 0; }
  }
  // 머리 위 시간표가 화면에서 겹치면 가까운 사람 것만 남긴다(폰에서 겹쳤다, 2026-12-01). 내 것은 늘 남긴다.
  function declutterTags(list) {
    const kept = [];
    list.filter(e => e && e.style.display !== 'none').sort((a, b) => (a === myTag ? -1 : b === myTag ? 1 : a._sz - b._sz)).forEach(e => {
      if (!e._w) { e._w = e.offsetWidth || 70; e._h = e.offsetHeight || 40; }
      const hit = kept.some(k => Math.abs(k._sx - e._sx) < (k._w + e._w) / 2 + 4 && Math.abs(k._sy - e._sy) < (k._h + e._h) / 2 + 2);
      if (hit) e.style.display = 'none'; else kept.push(e);
    });
  }

  function buildReaders(list = Array.isArray(B.readers) ? B.readers : [], seats = seatList(true)) { // 집주인은 책상 의자에 앉는다. 마을에서는 공원 사람들
    const key = list.map(r => `${r.seat}/${r.avatar}`).join('|') + '#' + seats.map(s => `${s.id}/${s.x.toFixed(1)}/${s.z.toFixed(1)}/${s.face.toFixed(1)}`).join('|');
    if (key === readersKey) return; // 바뀐 게 없다
    readersKey = key;
    npcs.forEach(n => { readersG.remove(n.g); n.tag.remove(); });
    npcs = [];
    list.forEach((r, i) => {
      const seat = seats.find(s => s.item === r.seat);
      if (!seat || npcs.some(n => n.seat === seat.id)) return;
      const g = new THREE.Group();
      g.position.set(seat.x, seat.y, seat.z);
      g.rotation.y = seat.face;
      const book = makeBook(r.color || '#7a4a8c');
      g.add(book.g);
      readersG.add(g);
      const npc = { g, book, seat: seat.id, pose: seat.pose, hold: seat.hold, t0: performance.now(), sec0: +r.sec || 0, mixer: null, tag: makeTag(r.who || '손님'), phase: 2.7 + i * 3.1 };
      npcs.push(npc);
      gltf.loadAsync(`models/people/character-${r.avatar}.glb`).then(m => {
        if (!npcs.includes(npc)) return;
        const obj = m.scene;
        const bb = new THREE.Box3().setFromObject(obj);
        const k = 1.15 / (bb.max.y - bb.min.y);
        obj.scale.setScalar(k);
        obj.position.y = -bb.min.y * k;
        obj.traverse(o => {
          if (!o.isMesh) return;
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
          o.material.envMapIntensity = 0.45;
        });
        g.add(obj);
        const rc = readingClips(m.animations);
        if (rc) {
          npc.mixer = new THREE.AnimationMixer(obj);
          npc.mixer.clipAction(rc.body).play();
          npc.mixer.clipAction(npc.hold && rc.armsHold ? rc.armsHold : rc.armsDown).play();
        }
      }).catch(() => { /* 모델을 못 불러오면 책과 시간표만 보인다 */ });
    });
  }

  function stepReaders(dt, now) {
    readersG.visible = true;
    const tags = !focus && !cine && !edit;
    npcs.forEach(n => {
      if (n.mixer) n.mixer.update(dt);
      n.book.hold(now, n.phase, n.pose);
      placeTag(n.tag, n.g.position.x, n.g.position.y + 1.3, n.g.position.z, clockOf(n.sec0 + (now - n.t0) / 1000), tags);
    });
    const mine = seated ? seatSpot() : null;
    const sec = B.readSec;
    placeTag(myTag, mine ? mine.x : 0, mine ? mine.y + 1.3 : 0, mine ? mine.z : 0, sec == null ? '' : clockOf(sec), tags && !!mine && sec != null && third());
    declutterTags([myTag, ...npcs.map(n => n.tag)]);
    const count = npcs.length + (mine ? 1 : 0);
    if (count !== lastCount) { lastCount = count; emit('room:readers', count); }
  }

  // 내가 앉은 자리(소파를 치웠으면 null)
  function seatSpot() {
    return mySeat ? seatList().find(s => s.id === mySeat) || null : null;
  }

  // 그 점이 벽에 너무 붙었거나 가구 안인가(skip은 빼고 본다)
  const roomLeft = p => Math.min(L.W / 2 - Math.abs(p.x), L.D / 2 - Math.abs(p.z));
  // structOnly: 방 구조(벽, 벽난로, 기둥, 계단, 서가, 열람 탁자)만 본다. 장면 카메라용(가구는 장면 동안 숨긴다)
  const blockedAt = (x, z, skip, structOnly) => roomLeft({ x, z }) < 0.25 || L.obstacles.some(o => o.id !== skip
    && (!structOnly || /^(lib|pub|park):/.test(o.id))
    && x > o.raw[0] - 0.2 && x < o.raw[1] + 0.2 && z > o.raw[2] - 0.2 && z < o.raw[3] + 0.2);
  // 거기서 그쪽으로 얼마나 비어 있나
  function clearRun(ox, oz, dx, dz, max, skip, from, structOnly) {
    let d = from;
    while (d < max && !blockedAt(ox + dx * (d + 0.1), oz + dz * (d + 0.1), skip, structOnly)) d += 0.1;
    return d;
  }

  // 책 읽기 장면. 컷 셋: 책을 끼고 소파로 걸어온다 → 돌아서며 뛰어 앉는다 → 책을 들어 올려 촥 편다. 그리고 원래 보던 자리로 돌아간다.
  // 소파가 놓인 방향과 그 둘레의 빈 곳에 맞춰 카메라 자리를 잡는다. 화면을 누르거나 아무 키나 누르면 건너뛴다.
  const CINE_END = 4.5;
  let cine = null;

  // 장면 카메라: 그 시각에 설 곳과 볼 곳(ax, az는 그때 캐릭터 자리). c.sd(왼쪽·오른쪽), c.k(거리 배율)는 planCine이 정한다.
  function camAt(c, t, ax, az) {
    const s = c.s, desk = s.kind === 'desk', kk = c.k || 1;
    const P = (out, sideways, y) => new THREE.Vector3(s.x + (s.ent.x * out + s.tng.x * sideways * c.sd) * kk, y, s.z + (s.ent.z * out + s.tng.z * sideways * c.sd) * kk);
    const far = Math.min(c.front, 2.6), lat = c.side;
    const tall = camera.aspect < 0.8; // 세로로 긴 화면은 더 넓게 잡는다
    let p, look, fov, roll = 0;
    if (t < 1.5) {
      // 컷 1: 바닥 가까이에서 옆으로 따라가며 올려다본다
      const k = part(t, 0, 1.5);
      p = P(span2(far * 0.62, far * 0.4, k), Math.min(lat, 3.2), 0.35);
      look = new THREE.Vector3(ax, 0.72, az);
      fov = tall ? 66 : 46;
      roll = 0.07 * c.sd;
    } else if (t < 2.95) {
      // 컷 2: 위에서 비스듬히, 돌면서 내려온다
      const k = easeOut(part(t, 1.5, 2.95));
      p = P(Math.min((c.camFront || c.front) - 0.2, span2(2.0, 2.7, k)), Math.min(lat, 1.7) * span2(1, 0.4, k), span2(2.8, 2.1, k));
      look = new THREE.Vector3(s.x, 0.6, s.z).addScaledVector(s.ent, desk ? -0.2 : 0.25);
      fov = tall ? 70 : 50;
      roll = -0.05 * c.sd * (1 - k);
    } else {
      // 컷 3: 앞에서 가까이. 책이 펴지는 순간 한 번 당기고 살짝 흔들린다
      const k = easeInOut(part(t, 2.95, 4.2));
      const punch = Math.sin(part(t, 3.3, 3.75) * Math.PI);
      const shake = t > 3.3 ? (1 - part(t, 3.3, 3.62)) * 0.014 : 0;
      if (desk) { // 책상이 앞을 막으니 옆에서 본다
        p = P(-0.2, Math.max(1.3, Math.min(c.side, span2(2.9, 2.5, k)) - punch * 0.2), span2(1.6, 1.45, k));
        look = new THREE.Vector3(s.x, 0.9, s.z).addScaledVector(s.ent, -0.15);
        fov = tall ? 60 : 38;
      } else {
        p = P(Math.min((c.camFront || c.front) - 0.2, span2(2.9, 2.5, k) - punch * 0.22), Math.min(lat, 0.8), span2(1.3, 1.15, k));
        look = new THREE.Vector3(s.x, 0.68, s.z).addScaledVector(s.ent, 0.1);
        fov = tall ? 58 : 38;
      }
      p.x += Math.sin(t * 97) * shake;
      p.y += Math.sin(t * 131) * shake;
    }
    p.x = clamp(-L.W / 2 + 0.25, p.x, L.W / 2 - 0.25);
    p.z = clamp(-L.D / 2 + 0.25, p.z, L.D / 2 - 0.25);
    return { p, look, fov, roll };
  }
  // 그 시각의 캐릭터 자리(장면의 걷기·앉기와 같은 셈)
  function avatarAt(c, t) {
    const s = c.s, far = Math.min(c.front, 2.6);
    const out = span2(span2(far, 0.72, easeInOut(part(t, 0, 1.45))), 0, easeInOut(part(t, 1.55, 2.5)));
    return { x: s.x + s.ent.x * out, z: s.z + s.ent.z * out, y: t > 2.5 ? s.y : 0 };
  }
  // 카메라 자리가 괜찮은가: 방 안, 천장·2층 바닥 아래, 카메라에서 캐릭터 엉덩이·머리까지 벽·책장·기둥·2층 바닥 같은 방 구조에 막히지 않는다(가구는 장면 동안 숨긴다)
  const camRay = new THREE.Raycaster();
  function camClear(c, t) {
    const a = avatarAt(c, t), { p } = camAt(c, t, a.x, a.z), H = roomH();
    const wall = B.theme === 'library' ? 0.36 : 0.26; // 끝판왕 서재는 벽마다 책장(깊이 0.32)
    // 보통 방(높이 2.6)은 천장 위로 올라가도 된다(천장은 위에서 안 보인다). 높은 방(서재 5m, 도서관 3.4m)만 천장 아래로
    if (Math.abs(p.x) > L.W / 2 - wall || Math.abs(p.z) > L.D / 2 - wall || (H > 3 && p.y > H - 0.25) || p.y < 0.2) return false;
    if (B.theme === 'library' && p.y > LIB.deckY - 0.25 && (p.z < -L.D / 2 + LIB.deckD + 0.15 || p.x < -L.W / 2 + LIB.deckD + 0.15)) return false;
    if (t >= 2.95 && Math.hypot(p.x - a.x, p.z - a.z) < 1.2) return false; // 너무 가까우면 얼굴이 잘린다
    const targets = [...roomG.children.filter(o => !o.userData.noRay), readersG]; // 옆에 앉아 읽는 사람도 가린다
    return [0.35, 0.85].every(dy => {
      const q = new THREE.Vector3(a.x, a.y + dy, a.z), d = q.sub(p), len = d.length();
      camRay.set(p, d.normalize());
      camRay.far = Math.max(0.05, len - 0.25);
      return camRay.intersectObjects(targets, true).length === 0;
    });
  }
  // 자리마다 카메라 후보를 재서 고른다(2026-12-01): 왼쪽·오른쪽, 거리 그대로·조금 가깝게. 컷 셋이 다 되면 그것,
  // 안 되면 앉은 뒤의 컷만(걸어오는 컷과 내려오는 컷을 뺀다), 그것도 안 되면 장면 없이 앉는다.
  function planCine(c) {
    const full = [0.05, 0.75, 1.45, 1.6, 2.3, 2.9, 3.0, 3.6, 4.2], short = [3.0, 3.6, 4.2];
    for (const [times, t0] of [[full, 0], [short, 2.95]]) {
      for (const k of [1, 0.78]) for (const sd of [c.sd, -c.sd]) {
        c.sd = sd; c.k = k;
        if (times.every(t => camClear(c, t))) return { sd, k, t0 };
      }
    }
    return null;
  }

  let lastPlan = null; // 마지막 장면이 고른 카메라(살펴보기용)
  function startCine() {
    const s = seatSpot();
    if (!s || calm()) return;
    const front = clearRun(s.x, s.z, s.ent.x, s.ent.z, 3.2, s.item, 0.5); // 걸어 들어올 쪽이 얼마나 비었나
    const fx = s.x + s.ent.x * Math.min(1, front), fz = s.z + s.ent.z * Math.min(1, front);
    const sideA = clearRun(fx, fz, s.tng.x, s.tng.z, 3.4, s.item, 0.2);
    const sideB = clearRun(fx, fz, -s.tng.x, -s.tng.z, 3.4, s.item, 0.2);
    const camFront = clearRun(s.x, s.z, s.ent.x, s.ent.z, 3.4, s.item, 0.5, true); // 카메라는 가구 너머에 서도 된다(그 가구는 숨긴다)
    const c = { t: 0, s, front, camFront, sd: sideA >= sideB ? 1 : -1, side: Math.max(sideA, sideB), walk: 1, sit: 0, hold: 0 };
    const plan = planCine(c);
    lastPlan = plan ? { ...plan, seat: s.id } : { none: true, seat: s.id };
    if (!plan) return; // 막히지 않는 카메라가 없으면 장면 없이 앉는다
    c.sd = plan.sd; c.k = plan.k; c.t = plan.t0;
    cine = c;
    tween = null;
    emit('room:cine', true);
    stepCine(0);
  }

  function stepCine(dt) {
    const c = cine, s = c.s;
    if (!c.freeze) c.t += dt; // freeze는 cineAt으로 세운 경우. 팔 값 hold와 섞지 않는다
    const t = c.t;
    const desk = s.kind === 'desk';
    const P = (out, sideways, y) => new THREE.Vector3(s.x + s.ent.x * out + s.tng.x * sideways * c.sd, y, s.z + s.ent.z * out + s.tng.z * sideways * c.sd);
    const far = Math.min(c.front, 2.6);      // 걸어오기 시작하는 곳(소파 앞)
    const lat = c.side;                      // 카메라가 옆으로 설 수 있는 거리

    // --- 캐릭터 ---
    const go = easeInOut(part(t, 0, 1.45));              // 걸어온다
    const jump = part(t, 1.55, 2.5);                     // 돌아서며 뛰어 앉는다
    const jk = easeInOut(jump);
    const out = span2(span2(far, 0.72, go), 0, jk);
    const arc = Math.sin(jump * Math.PI) * 0.55;
    avatar.position.set(s.x + s.ent.x * out, span2(0, s.y, jk) + arc, s.z + s.ent.z * out);
    if (desk) { // 책상을 보고 걸어와 폴짝 앉고, 책을 펼 때 카메라 쪽으로 몸을 살짝 튼다
      avatar.rotation.y = s.face - Math.sin(jump * Math.PI) * 0.5 * c.sd - (0.35 + 0.6 * c.sd) * easeOut(part(t, 2.9, 3.3));
      yawNow = avatar.rotation.y;
    } else {    // 소파를 보고 걷다가 반 바퀴 돌아 앉는다
      avatar.rotation.y = s.face + Math.PI + Math.PI * jk * c.sd;
      yawNow = s.face;
    }
    const land = part(t, 2.5, 2.95);                     // 앉는 순간 눌렸다 펴진다
    const sq = 1 - Math.sin(land * Math.PI) * 0.16 * (1 - land);
    avatar.scale.set(2 - sq, sq, 2 - sq);
    c.walk = t < 1.5 ? 1 : 0;
    c.sit = jump > 0.45 ? 1 : 0;
    c.hold = t > 3.05 ? s.hold : 0; // 책을 들어 올릴 때 두 팔도 올라온다(책상에서는 책을 책상에 놓는다)
    // 옆구리에 낀 책을 앞으로 빼서 촥 편다.
    // 앉으면 몸이 0.28m 내려가니(몸통 높이 서서 0.32~0.57, 앉아서 0.04~0.29) 책도 같이 내린다.
    // 머리(앉아서 높이 0.29~0.93, 앞 끝 0.31, probe로 잰 값) 앞을 지나가지 않게 앞으로 먼저 빼고, 그다음 가운데로 모아 올린다.
    const up = easeOut(part(t, 3.0, 3.4));
    const open = easeBack(part(t, 3.28, 3.75));
    const y0 = span2(0.42, 0.12, part(t, 2.5, 2.95));
    const late = part(up, 0.3, 1);
    held.position.set(span2(0.27, 0, late), span2(y0, s.pose.y, late), span2(0.04, s.pose.z, Math.min(1, up * 2)));
    held.rotation.set(span2(0, s.pose.tilt, up), span2(Math.PI / 2, Math.PI, up), 0, 'YXZ');
    myBook.set(open * 0.8, easeOut(part(t, 3.4, 4.0)));

    // --- 카메라: 컷마다 자리가 바뀐다(자리는 camAt, 장면을 시작할 때 planCine이 막히지 않는 후보를 골라 둔다) ---
    const { p, look, fov, roll } = camAt(c, t, avatar.position.x, avatar.position.z);
    if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.position.copy(p);
    camera.quaternion.copy(quatLook(p, look));
    if (roll) camera.rotateZ(roll);

    // 걷어 냈던 벽과 천장을 다시 세우고, 카메라와 캐릭터 사이를 가리는 가구는 숨긴다(그사이 방이 다시 그려져도 맞게 프레임마다)
    roomG.children.forEach(o => { if (o.userData.cut) o.visible = true; });
    const ax = avatar.position.x, az = avatar.position.z;
    const vx = ax - p.x, vz = az - p.z, vv = vx * vx + vz * vz || 1;
    itemGroups.forEach((grp, id) => {
      const it = L.items[id];
      if (id === s.item || (it && KIND[it.k] && KIND[it.k].flat)) { grp.visible = true; return; }
      const k = clamp(0, ((grp.position.x - p.x) * vx + (grp.position.z - p.z) * vz) / vv, 0.85);
      grp.visible = Math.hypot(grp.position.x - (p.x + vx * k), grp.position.z - (p.z + vz * k)) >= 0.8;
    });

    if (t >= CINE_END) {
      cine = null;
      avatar.scale.set(1, 1, 1);
      hideBlockers();
      applyView(true);
      emit('room:cine', false);
    }
  }
  const skipCine = () => { if (cine && !cine.freeze) cine.t = Math.max(cine.t, CINE_END); };

  function walk(dt) {
    const tp = third();
    let f = -joy.y, r = joy.x;
    keys.forEach(k => {
      const m = MOVE[k] || (tp ? ARROW[k] : null);
      if (m) { f += m[0]; r += m[1]; }
    });
    if (!tp) {
      // 1인칭에서 화살표는 고개를 돌린다
      const turn = (keys.has('arrowleft') ? 1 : 0) - (keys.has('arrowright') ? 1 : 0);
      const tilt = (keys.has('arrowup') ? 1 : 0) - (keys.has('arrowdown') ? 1 : 0);
      if (turn || tilt) {
        me.yaw += turn * 1.9 * dt;
        me.pitch = clamp(-1.1, me.pitch + tilt * 1.2 * dt, 1.1);
        moved = true;
      }
    }
    let vx = 0, vz = 0;
    const len = Math.hypot(f, r);
    if (seated) { // 읽는 동안에는 걷지 않는다. 걸으려 하면 앱이 "잠깐 멈춤"을 권한다(일어나는 건 앱이 정한다)
      if (len > 0.05 || me.goal) {
        me.goal = null;
        if (performance.now() - lockedAt > 2500) { lockedAt = performance.now(); emit('room:locked'); }
      }
      me.moving = false;
      return;
    }
    if (len > 0.05) {
      me.goal = null; me.route = null;
      if (len > 1) { f /= len; r /= len; }
      const yaw = tp ? 0 : me.yaw;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      vx = -sin * f + cos * r;
      vz = -cos * f - sin * r;
    } else if (me.goal) {
      const dx = me.goal.x - me.x, dz = me.goal.z - me.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.08) {
        const pick = me.goal.pick;
        me.goal = null;
        if (me.route && me.route.length) { // 갈 길의 다음 점(1층 바닥이면 가구를 돌아서)
          const nx = me.route.shift();
          if (nx.raw || place === 'town' || me.lv || me.stair) me.goal = nx;
          else { const p = findPath(me.x, me.z, nx.x, nx.z); me.goal = p[0]; me.route = [...p.slice(1), ...me.route]; }
        }
        else if (pick) gate(pick);
      } else { vx = dx / dist; vz = dz / dist; }
    }
    const sp = Math.hypot(vx, vz);
    me.moving = sp > 0.05;
    if (!me.moving) return;
    const bx = me.x, bz = me.z;
    const [x0, x1, z0, z1] = bounds();
    const run = keys.has('shift') || Math.hypot(joy.x, joy.y) > 0.92 || !!(me.goal && me.goal.run); // 달리기: Shift, 손잡이 끝까지, 마을에서 먼 데를 누르면
    me.running = run;
    const speed = place === 'town' ? (run ? 6.4 : 3) : run ? 3.6 : 2.4;
    me.x = clamp(x0, me.x + vx * speed * dt, x1);
    me.z = clamp(z0, me.z + vz * speed * dt, z1);
    // 네모 안에 들어갔으면 가장 가까운 변으로 밀어낸다. 밀려난 변의 번호를 돌려준다(없으면 -1).
    const pushOut = ([ox0, ox1, oz0, oz1]) => {
      if (me.x <= ox0 || me.x >= ox1 || me.z <= oz0 || me.z >= oz1) return -1;
      const out = [me.x - ox0, ox1 - me.x, me.z - oz0, oz1 - me.z];
      const side = out.indexOf(Math.min(...out));
      if (side === 0) me.x = ox0; else if (side === 1) me.x = ox1; else if (side === 2) me.z = oz0; else me.z = oz1;
      return side;
    };
    if (place === 'town') {
      // 집은 지나갈 수 없다. 정면 가운데(문)로 걸어 들어가면 그 집에 들어간다.
      houses.forEach(hs => {
        if (pushOut(hs.box) === 3 && Math.abs(me.x - hs.doorX) < 0.45 && vz < -0.3) gate({ kind: 'house', id: hs.id });
      });
      townBlocks.forEach(b => pushOut(b)); // 공원 분수와 긴 의자
      // 개울은 다리로만 건넌다
      const wet = (x, z) => inStream(x, z) && !onBridge(x, z);
      if (wet(me.x, me.z)) { if (!wet(me.x, bz)) me.z = bz; else if (!wet(bx, me.z)) me.x = bx; else { me.x = bx; me.z = bz; } }
    } else {
      // 끝판왕 서재: 계단 아래 입구로 걸어 들어가면 오르고, 2층에서는 난간 안쪽 길로만 걷는다
      const dk = isLib() ? libDeck() : null;
      const inMouth = dk && me.x > dk.mouth[0] && me.x < dk.mouth[1];
      if (dk && !me.lv && !me.stair && inMouth && bz >= dk.foot - 0.02 && me.z < dk.foot) me.stair = true;
      if (dk && me.stair) {
        me.x = clamp(dk.mouth[0], me.x, dk.mouth[1]);
        if (me.z >= dk.foot) { me.stair = false; me.lv = 0; }
        else if (me.z <= dk.S.zTop) { me.stair = false; me.lv = 1; }
      } else if (dk && me.lv) {
        if (!onDeck(dk, me.x, me.z)) {
          if (onDeck(dk, me.x, bz)) me.z = bz; else if (onDeck(dk, bx, me.z)) me.x = bx; else { me.x = bx; me.z = bz; }
        }
        if (me.x > dk.mouth[0] && me.x < dk.mouth[1] && me.z > dk.S.zTop) me.stair = true; // 위에서 계단으로 내려선다
      } else {
        L.obstacles.forEach(o => { if (!(inMouth && o.id === 'lib:stair' && me.z > dk.foot - 0.02)) pushOut(o.rect); }); // 가구는 지나갈 수 없다(계단 입구는 들어선다)
        if (tp && !edit && me.x >= x1 - 0.02 && Math.abs(me.z - L.doorZ) < 0.42 && vx > 0.3) gate({ kind: 'door' }); // 오른쪽 벽의 문으로 걸어 나간다
      }
    }
    if (me.goal && Math.hypot(me.x - bx, me.z - bz) < 0.0005) { // 막혔다
      const pick = me.goal.pick;
      const near2 = Math.hypot(me.goal.x - me.x, me.goal.z - me.z) < 0.6;
      me.goal = null; me.route = null;
      if (pick && near2) gate(pick);
    }
    let da = Math.atan2(vx, vz) - me.face;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    me.face += da * Math.min(1, dt * 12);
    me.step += dt * 10 * sp;
    moved = true;
  }

  /* ---------- 그리기 ---------- */

  function resize() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    applyView(false);
  }
  new ResizeObserver(resize).observe(wrap);

  let last = performance.now();
  function frame(now) {
    const raw = Math.min(0.25, (now - last) / 1000); // 장면은 느린 기기에서도 제 속도로 가게 실제 흐른 시간을 쓴다
    const dt = Math.min(0.05, raw);
    last = now;
    if (L) {
      if (cine) stepCine(raw); // 책 읽기 장면이 카메라와 캐릭터를 움직인다
      else if (tween) {
        tween.t += dt;
        const k = clamp(0, tween.t / tween.dur, 1);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; // 천천히 떠나서 천천히 닿는다
        camera.position.lerpVectors(tween.p0, tween.p1, e);
        const le = 1 - Math.pow(1 - Math.min(1, k / 0.6), 3); // 고개는 먼저 돌린다
        camera.quaternion.copy(quatLook(camera.position, new THREE.Vector3().lerpVectors(tween.l0, tween.l1, le)));
        camera.quaternion.slerp(tween.q1, e * e * e * e); // 끝에서 정해 둔 방향에 정확히 닿게
        if (k >= 1) { const a = tween.after; tween = null; if (a) a(); }
      } else if (!focus) {
        walk(dt);
        if (third()) {
          camera.position.lerp(pose3().pos, 1 - Math.exp(-dt * 7));
          camera.quaternion.copy(q3);
        } else {
          camera.position.set(me.x, EYE + me.y, me.z);
          camera.rotation.set(me.pitch, me.yaw, 0);
        }
      }

      if (spyCam && spyCam.at) { camera.position.copy(spyCam.at); camera.quaternion.copy(quatLook(spyCam.at, spyCam.look)); }
      else if (spyCam && !cine) { // 살펴보기용: 앉은 자리를 정해 준 쪽에서 본다
        const sp = seatSpot();
        if (sp) {
          const pp = new THREE.Vector3(sp.x + sp.ent.x * spyCam.out + sp.tng.x * spyCam.side, spyCam.y, sp.z + sp.ent.z * spyCam.out + sp.tng.z * spyCam.side);
          camera.position.copy(pp);
          camera.quaternion.copy(quatLook(pp, new THREE.Vector3(sp.x, 0.65, sp.z)));
        }
      }

      // 가까이 온 것이 바뀌면 알린다(스페이스 안내)
      const n = focus || tween || edit || cine ? null : findNear();
      if ((n && n.kind + n.id + n.label) !== (near && near.kind + near.id + near.label)) {
        near = n;
        emit('room:near', n ? n.label : null);
      }

      { const fy = footY(); me.y = Math.abs(fy - me.y) > 0.5 ? fy : me.y + (fy - me.y) * Math.min(1, dt * 16); } // 디딤판 사이는 부드럽게 잇는다
      // 캐릭터: 3인칭으로 걸어 다닐 때만 보인다
      avatar.visible = !!cine || (third() && !focus);
      const seat = seated && !edit ? seatSpot() : null;
      if (seated && !seat && place !== 'town' && !edit) { seated = false; emit('room:stand'); } // 앉아 있던 소파가 없어졌다
      if (!cine) {
        if (seat) {
          if (yawNow == null) yawNow = seat.face;
          yawNow += Math.atan2(Math.sin(seat.face - yawNow), Math.cos(seat.face - yawNow)) * Math.min(1, dt * 5);
          avatar.position.set(seat.x, seat.y + Math.sin(now / 900) * 0.004, seat.z);
          avatar.rotation.y = yawNow;
          myBook.hold(now, 0, seat.pose);
        } else { yawNow = null; avatar.position.set(me.x, me.y, me.z); avatar.rotation.y = me.face; }
      }
      held.visible = !!cine || !!seat;
      stepReaders(dt, now);
      if (mixer) {
        walkW += ((cine ? cine.walk : me.moving && !tween ? 1 : 0) - walkW) * Math.min(1, dt * 10);
        sitW = acts.sit ? sitW + ((cine ? cine.sit : seat ? 1 : 0) - sitW) * Math.min(1, dt * (cine ? 16 : 8)) : 0;
        holdW += ((cine ? cine.hold : seat ? seat.hold : 0) - holdW) * Math.min(1, dt * 10);
        const hw = acts.armsHold ? holdW : 0;
        runW += ((me.running && me.moving && !tween && !cine ? 1 : 0) - runW) * Math.min(1, dt * 8);
        const rw = acts.run ? runW : 0;
        acts.walk.setEffectiveWeight(walkW * (1 - sitW) * (1 - rw));
        if (acts.run) acts.run.setEffectiveWeight(walkW * (1 - sitW) * rw);
        acts.idle.setEffectiveWeight((1 - walkW) * (1 - sitW));
        if (acts.sit) {
          acts.sit.setEffectiveWeight(sitW);
          acts.armsDown.setEffectiveWeight(sitW * (1 - hw));
          if (acts.armsHold) acts.armsHold.setEffectiveWeight(sitW * hw);
        }
        mixer.update(dt);
      } else if (chibi) {
        const limbs = chibi.userData.limbs;
        const sw = me.moving && !tween ? Math.sin(me.step) * 0.7 : 0;
        const ease = Math.min(1, dt * 14);
        limbs.legL.rotation.x += (sw - limbs.legL.rotation.x) * ease;
        limbs.legR.rotation.x += (-sw - limbs.legR.rotation.x) * ease;
        limbs.armL.rotation.x += (-sw * 0.8 - limbs.armL.rotation.x) * ease;
        limbs.armR.rotation.x += (sw * 0.8 - limbs.armR.rotation.x) * ease;
      }

      // 시계가 넘어가면 빛도 따라간다(10초마다 본다)
      lightTick += dt;
      if (lightTick > 10) { lightTick = 0; if (lightNow() !== lightKey) applyLight(); }

      if (isLib()) floorLight.intensity = 7 + Math.sin(now * 0.011) * 0.9 + Math.sin(now * 0.029 + 1.3) * 0.6; // 벽난로 불이 일렁인다
      waterAnims.forEach(f => f(Math.min(dt, 0.1))); // 분수 물, 개울
      if (place === 'town') cullTown(now);
      if (myLamp) myLamp.emissiveIntensity = B.readSec != null ? 1.6 : 0.05; // 읽는 중이면 내 집 문 앞 등이 켜진다
      if (clock) {
        const d = new Date();
        const min = d.getMinutes() + d.getSeconds() / 60;
        clock.m.rotation.z = -(min / 60) * Math.PI * 2;
        clock.h.rotation.z = -((d.getHours() % 12 + min / 60) / 12) * Math.PI * 2;
      }

      bookMeshes.forEach(m => {
        const u = m.userData;
        const want = m === hovered ? 0.05 : 0;
        if (u.anim) {
          u.anim.t += dt;
          m.visible = u.anim.t >= 0; // 들어올 차례가 되기 전에는 허공에 떠 있지 않게 숨긴다
          const k = clamp(0, u.anim.t / 0.6, 1);
          m.position[u.axis] = u.base + u.anim.from * Math.pow(1 - k, 3);
          if (k >= 1) delete u.anim;
        } else if (Math.abs(u.off - want) > 0.0004) {
          u.off += (want - u.off) * Math.min(1, dt * 14);
          m.position.z = u.z0 + u.off;
        }
      });
      if (moved && !hintGone) { hintGone = true; document.getElementById('walk-hint').classList.add('is-gone'); }
      renderer.render(scene, camera);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- app.js가 부르는 것 ---------- */

  let token = 0;
  async function sync(fresh) {
    const my = ++token;
    const st = B.state;
    await ensureFonts(st.books.map(b => b.title).join('') + st.cases.map(c => c.name).join('') + '0123456789/+ 책장하나더놓기꽉참밖으로' + (B.theme === 'library' && !libAtlas ? LIB_TITLES.flat().join('') : ''));
    if (!modelsDone) await Promise.race([modelsReady, new Promise(r => setTimeout(r, 3000))]); // 모델을 잠깐 기다린다
    // 이 방에 놓인 가구 종류의 모델을 먼저 불러온다(바닥에서 차지하는 크기를 알아야 자리를 잡는다)
    await ensureKinds(st.room.furnished ? Object.values(st.room.items || {}).map(it => it.k) : Object.values(BASE));
    if (my !== token || place === 'town') return; // 마을에 있는 동안은 집 안을 그리지 않는다
    const first = !L;
    L = layout();
    const roomKey = `${L.W}|${L.D}|${st.room.paint}|${B.theme || ''}|${B.attic ? +B.attic.open : '-'}`;
    if (roomKey !== lastRoom) { lastRoom = roomKey; buildRoom(); }
    buildFurniture(fresh || new Map());
    buildReaders();
    if (lightNow() !== lightKey) applyLight();
    if (spawn) { // 문 안쪽에 서서 방 안을 본다
      spawn = false;
      me.x = L.W / 2 - 1.5; me.z = L.doorZ; me.face = -Math.PI / 2; me.yaw = Math.PI / 2; me.pitch = -0.07; me.goal = null; ground();
    }
    if (first) resize();
    if (focus) {
      const p = poseFor(focus);
      if (!p) setFocus(null);
      else if (!tween) flyTo(p.pos, quatLook(p.pos, p.look), null, p.look);
    } else {
      me.x = clamp(-L.W / 2 + 0.4, me.x, L.W / 2 - 0.4);
      if (third() && !tween) applyView(false); // 방 크기가 바뀌었으면 한 화면에 다시 맞춘다
    }
    canvas.dataset.ready = '1';
  }

  function resetHint() {
    moved = false;
    hintGone = false;
    document.getElementById('walk-hint').classList.remove('is-gone');
  }

  window.Room3D = {
    sync,
    focus: (id, close) => { if (L) setFocus(id || null, false, null, !!close); },
    setView,
    get view() { return view; },
    get place() { return place; },
    setAvatar,
    // 책 읽기: 가장 가까운 빈 소파에 가서 앉는다. 걷거나 밖으로 나가면 일어난다. 앉았으면 true.
    // opts.color: 든 책의 색, opts.show: 앉는 장면을 보여 준다
    read: (on, opts) => {
      seated = false;
      if (!on || edit || (!L && place !== 'town')) return false;
      const taken = new Set(npcs.map(n => n.seat));
      const free = seatList().filter(s => !taken.has(s.id));
      if (!free.length) { mySeat = null; return false; } // 앉을 소파가 없다
      const far = s => Math.hypot(s.x - me.x, s.z - me.z);
      // 새로 읽기 시작하면 가장 가까운 빈자리, 잠깐 멈췄다 이어 읽으면 앉아 있던 자리
      const s = (!(opts && opts.show) && free.find(x => x.id === mySeat)) || free.reduce((a, b) => (far(a) <= far(b) ? a : b));
      if (place === 'town' && far(s) > 4) { mySeat = null; seated = false; return false; } // 마을에서는 가까운 긴 의자에만 앉는다
      mySeat = s.id;
      seated = true;
      if (focus) setFocus(null);
      me.goal = null;
      ground();
      me.x = s.x; me.z = s.z; me.face = s.face;
      if (opts && opts.color) myBook.mat.color.set(opts.color);
      if (opts && opts.show) startCine();
      return true;
    },
    get seats() { return seatList().length; },
    get seated() { return seated; },
    act,
    edit: setEdit,
    rotate: rotatePicked,
    addItem,
    removePicked,
    // 새 책장이 놓일 빈자리, 그리고 지금 책장들이 서 있는 자리
    // (방금 옮긴 가구까지 반영되도록 그때그때 다시 잰다)
    moreSpot: () => (L ? { ...layout().more } : null),
    spots: () => (L ? Object.fromEntries(layout().cases.map(c => [c.id, { ...c.at }])) : {}),
    // 지금 방에 놓인 가구(종류와 자리). 처음 배치를 저장으로 옮길 때 쓴다.
    items: () => (L ? Object.fromEntries(Object.entries(L.items).map(([id, it]) => [id, { k: it.k, x: it.x, z: it.z, r: it.r, ...(it.c ? { c: it.c } : {}) }])) : {}),
    get picked() { return edit ? picked : null; }, // 꾸미기에서 고른 가구 id
    zoom: () => setZoom(fz.zoom > 1.01 ? 1 : 2.4, true),
    // 문 밖 마을로 나간다. from: 방금 나온 집
    town: async from => {
      await ensureFonts(B.houses.map(h => h.name).join('') + '내 집나만 보기광장 게시판글과 댓글이 올라올 자리빈집주인을 기다려');
      await ensureKinds(['benchCushion']);
      if (focus) { focus = null; emit('room:focus', null); }
      place = 'town';
      seated = false;
      tween = null;
      if (edit) { edit = false; picked = null; marker.visible = false; emit('room:edit', { on: false }); }
      buildTown();
      buildReaders(PARK_READERS, townSeats);
      townSun();
      applyLight();
      roomG.visible = furnG.visible = false;
      townG.visible = true;
      const hs = houses.find(h => h.id === from) || houses[0];
      me.x = hs.doorX; me.z = hs.doorZ + 1.1; me.face = 0; me.goal = null; ground();
      townSun(true);
      scene.fog = new THREE.Fog(scene.background, 40, 90); // 먼 데는 하늘빛으로 흐리게(cullTown이 거리를 맞춘다)
      gateAt = performance.now();
      resetHint();
      applyView(false);
    },
    // 집 안으로 들어선다(내 집이든 남의 집이든). 이어서 sync가 그 집을 그린다.
    enter: () => {
      place = 'in';
      scene.fog = null;
      seated = false;
      tween = null;
      townG.visible = false;
      roomG.visible = furnG.visible = true;
      lastRoom = ''; // 빛과 벽을 다시 맞춘다
      spawn = true;
      if (edit) { edit = false; picked = null; marker.visible = false; emit('room:edit', { on: false }); }
      gateAt = performance.now();
      if (focus) { focus = null; emit('room:focus', null); }
      resetHint();
      if (L) applyView(false);
    },
    // 확인용: 지금 무엇이 그려져 있는지
    // 살펴보기용: 책 읽기 장면을 그 시각에 멈춰 세운다(음수면 풀어 준다)
    cineAt: t => { if (t < 0) { if (cine) { cine.freeze = false; cine.t = 9; } return; } if (!cine) startCine(); if (cine) { cine.t = t; cine.freeze = true; } },
    // 살펴보기용: 앉은 자리를 그 방향에서 보는 카메라(앞으로, 옆으로, 높이). 인자 없이 부르면 끈다.
    get cinePlan() { return lastPlan; }, // 마지막 책 읽기 장면이 고른 카메라(살펴보기용)
    spy: (out, side, y) => { spyCam = out == null ? null : { out, side, y }; if (!spyCam && L) applyView(false); },
    eye: (px, py, pz, lx, ly, lz) => { spyCam = px == null ? null : { at: new THREE.Vector3(px, py, pz), look: new THREE.Vector3(lx, ly, lz) }; if (!spyCam && L) applyView(false); }, // 살펴보기: 그 자리에서 그 점을 본다
    feet: () => ({ y: +me.y.toFixed(4), lv: me.lv, stair: me.stair, deckTop: DECK_TOP }),
    // 살펴보기용: 지금 자세에서 캐릭터의 부위(뼈)마다 차지하는 범위(캐릭터 발밑 기준, m)
    probe: () => {
      avatar.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      const parts = {};
      avatar.traverse(o => {
        if (!o.isSkinnedMesh) return;
        o.skeleton.update();
        const si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
        for (let i = 0; i < o.geometry.attributes.position.count; i++) {
          o.getVertexPosition(i, v);
          v.applyMatrix4(o.matrixWorld);
          avatar.worldToLocal(v);
          let best = 0, bw = -1;
          for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (w > bw) { bw = w; best = si.getComponent(i, k); } }
          const name = o.skeleton.bones[best].name;
          const q = parts[name] || (parts[name] = { n: 0, x: [9, -9], y: [9, -9], z: [9, -9] });
          q.n++;
          [['x', v.x], ['y', v.y], ['z', v.z]].forEach(([k, val]) => { q[k][0] = Math.min(q[k][0], val); q[k][1] = Math.max(q[k][1], val); });
        }
      });
      Object.values(parts).forEach(q => ['x', 'y', 'z'].forEach(k => { q[k] = q[k].map(n => +n.toFixed(2)); }));
      return { sitW: +sitW.toFixed(2), avatarY: +avatar.position.y.toFixed(2), parts };
    },
    peek: () => ({ books: bookMeshes.size, picks: picks.length, focus, view, place, houses: houses.length, W: L && L.W, me: [+me.x.toFixed(2), +me.z.toFixed(2)], cam: camera.position.toArray().map(v => +v.toFixed(2)), dir: new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).toArray().map(v => +v.toFixed(2)), near: near && near.label }),
    walkTo: (x, z) => { me.goal = { x, z }; me.route = null; }, // 확인용: 그 자리로 걸어간다
    go: (x, z) => (place === 'town' ? townGo(x, z) : goRoute([{ x, z }])), // 확인용: 누른 것처럼(가구·개울을 돌아서)
    // 배경 소리가 묻는 것: 마을에서 개울·분수에 얼마나 가까운지(0~1)
    soundSpot: () => {
      if (place !== 'town') return { water: 0 };
      const d = Math.min(Math.abs(me.x - streamX(me.z)) - STREAM.half, Math.hypot(me.x - PARKT.x, me.z - PARKT.z) - 1);
      return { water: clamp(0, 1 - d / 10, 1) };
    },
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, geo: renderer.info.memory.geometries, tex: renderer.info.memory.textures, shown: townCull.filter(o => o.visible).length, all: townCull.length }), // 확인용: 그리는 양
  };

  modelsReady.then(() => {
    modelsDone = true;
    if (!L) return; // 아직 첫 그림 전이면 sync가 알아서 모델로 그린다
    lastRoom = '';
    if (place === 'town') buildTown();
    else sync(new Map());
  });
  setAvatar(B.avatar);
  sync(new Map());
  requestAnimationFrame(frame);
  emit('room:view', view);
}
