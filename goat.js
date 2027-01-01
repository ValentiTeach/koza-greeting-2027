// Коза збирається з простих форм: жодних зовнішніх моделей.
import { THREE, canvasTexture } from './shared/stage.js';

const INK = 0x1a1230;

/** Три тони світла, як у плакатному друці. */
export const ramp = (() => {
  const t = new THREE.DataTexture(new Uint8Array([105, 185, 255]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
})();
export const toon = (color, extra) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra });

const outline = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });
outline.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.03;');
};

const kylym = canvasTexture(256, 256, (c, w, h) => {
  c.fillStyle = '#ff5c8a'; c.fillRect(0, 0, w, h);
  const band = (y, hh, col) => { c.fillStyle = col; c.fillRect(0, y, w, hh); };
  band(0, 26, '#ffc12e'); band(26, 10, '#fff'); band(h - 36, 10, '#fff'); band(h - 26, 26, '#ffc12e');
  for (let i = 0; i < 4; i++) {
    const x = 32 + i * 64;
    const d = (r, col) => {
      c.fillStyle = col; c.beginPath();
      c.moveTo(x, 128 - r * 1.9); c.lineTo(x + r, 128); c.lineTo(x, 128 + r * 1.9); c.lineTo(x - r, 128); c.fill();
    };
    d(31, '#fff'); d(23, '#2f49c9'); d(11, '#ffc12e');
  }
});

export function createGoat() {
  const goat = new THREE.Group();   // стоїть на y = 0, дивиться вздовж +x
  const body = new THREE.Group();
  goat.add(body);

  const C = { fur: 0x3b2d63, dark: 0x2a1f4a, pale: 0xfff1e6, horn: 0xffc12e, hoof: 0xff5c8a, white: 0xffffff };
  const mats = Object.fromEntries(Object.entries(C).map(([k, v]) => [k, toon(v)]));

  const add = (geo, mat, parent, [x, y, z], [rx, ry, rz] = [0, 0, 0], scale = [1, 1, 1], lined = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.scale.set(...scale);
    m.castShadow = true;
    parent.add(m);
    if (lined) m.add(new THREE.Mesh(geo, outline));
    return m;
  };

  const ball = new THREE.SphereGeometry(1, 28, 20);

  // Тулуб і кудлата вовна
  add(new THREE.CapsuleGeometry(0.52, 0.85, 10, 26), mats.fur, body, [0, 1.28, 0], [0, 0, Math.PI / 2]);
  const tuft = new THREE.ConeGeometry(0.15, 0.42, 7);
  for (let i = 0; i < 9; i++) {
    for (const side of [-1, 1]) {
      const x = -0.8 + i * 0.2;
      const edge = Math.abs(i - 4) / 4;
      add(tuft, i % 2 ? mats.fur : mats.dark, body, [x, 0.9 + edge * 0.1, side * (0.38 - edge * 0.13)], [Math.PI + side * 0.22, 0, 0]);
    }
  }
  // Килимок на спині
  add(new THREE.CylinderGeometry(0.565, 0.565, 0.78, 32, 1, true, -1.35, 2.7),
    new THREE.MeshToonMaterial({ map: kylym, gradientMap: ramp, side: THREE.DoubleSide }),
    body, [-0.08, 1.28, 0], [0, Math.PI / 2, Math.PI / 2], [1, 1, 1], false).rotation.set(-Math.PI / 2, 0, Math.PI / 2);

  // Хвіст
  const tail = new THREE.Group();
  tail.position.set(-1.0, 1.5, 0);
  body.add(tail);
  add(new THREE.ConeGeometry(0.15, 0.5, 8), mats.fur, tail, [-0.1, 0.2, 0], [0, 0, 0.55]);

  // Ноги: стегно обертається в кульшовому суглобі
  const legs = [];
  const legGeo = new THREE.CylinderGeometry(0.16, 0.095, 0.85, 12);
  const hoofGeo = new THREE.CylinderGeometry(0.11, 0.145, 0.2, 12);
  for (const [x, z, phase] of [[0.55, 0.25, 0], [0.55, -0.25, Math.PI], [-0.6, 0.25, Math.PI], [-0.6, -0.25, 0]]) {
    const leg = new THREE.Group();
    leg.position.set(x, 1.0, z);
    add(legGeo, mats.fur, leg, [0, -0.4, 0]);
    add(hoofGeo, mats.hoof, leg, [0, -0.9, 0]);
    leg.userData.phase = phase;
    body.add(leg);
    legs.push(leg);
  }

  // Шия, голова
  const neck = new THREE.Group();
  neck.position.set(0.72, 1.5, 0);
  body.add(neck);
  add(new THREE.CylinderGeometry(0.24, 0.38, 0.9, 16), mats.fur, neck, [0.2, 0.3, 0], [0, 0, -0.55]);

  const head = new THREE.Group();
  head.position.set(0.48, 0.78, 0);
  neck.add(head);
  add(ball, mats.fur, head, [0, 0, 0], [0, 0, 0], [0.37, 0.35, 0.31]);
  add(new THREE.CapsuleGeometry(0.2, 0.3, 8, 18), mats.pale, head, [0.36, -0.13, 0], [0, 0, Math.PI / 2 - 0.35]);
  add(ball, mats.hoof, head, [0.67, -0.17, 0], [0, 0, 0], [0.07, 0.07, 0.11], false);
  // Борода
  add(new THREE.ConeGeometry(0.12, 0.5, 9), mats.white, head, [0.36, -0.52, 0], [Math.PI, 0, 0.12]);

  const blink = [];
  const flap = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.19, 0.1, side * 0.245);
    eye.rotation.y = -side * 1.0;
    head.add(eye);
    add(ball, mats.white, eye, [0, 0, 0], [0, 0, 0], [0.07, 0.12, 0.12]);
    add(ball, toon(INK), eye, [0.055, 0, 0], [0, 0, 0], [0.035, 0.04, 0.085], false); // зіниця горизонтальна, як у справжніх кіз
    blink.push(eye);

    const ear = new THREE.Group();
    ear.position.set(-0.08, 0.1, side * 0.27);
    head.add(ear);
    add(ball, mats.fur, ear, [-0.04, -0.03, side * 0.22], [side * 0.35, 0, 0], [0.11, 0.055, 0.27]);
    flap.push([ear, side]);

    // Ріг: трубка вздовж кривої, що тоншає до кінчика й має кільця
    const path = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.02, 0.42, side * 0.08),
      new THREE.Vector3(-0.32, 0.78, side * 0.2), new THREE.Vector3(-0.75, 0.82, side * 0.34),
      new THREE.Vector3(-0.98, 0.56, side * 0.44),
    ]);
    const seg = 46, rad = 12;
    const geo = new THREE.TubeGeometry(path, seg, 0.125, rad);
    const p = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / (rad + 1)) / seg;
      const c = path.getPointAt(t);
      v.fromBufferAttribute(p, i).sub(c).multiplyScalar((1 - t * 0.88) * (1 + 0.1 * Math.sin(t * 62))).add(c);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    add(geo, mats.horn, head, [-0.02, 0.24, side * 0.13]);
  }

  // Вінок на рогах і стрічки
  const wreath = [0xff5c8a, 0xffffff, 0x3f63ff, 0xffc12e];
  const petal = new THREE.SphereGeometry(0.1, 10, 8);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 2.5;
    add(petal, toon(wreath[i % 4]), head, [0.12 - Math.abs(a) * 0.06, 0.3 + Math.cos(a) * 0.09, Math.sin(a) * 0.27]);
  }
  const ribbons = [];
  const ribbonGeo = new THREE.PlaneGeometry(1, 0.09, 8, 1);
  ribbonGeo.translate(-0.5, 0, 0);
  [0xff5c8a, 0xffffff, 0x3f63ff, 0xffc12e].forEach((col, i) => {
    const m = new THREE.Mesh(ribbonGeo.clone(), toon(col, { side: THREE.DoubleSide }));
    m.position.set(-0.12, 0.22, (i - 1.5) * 0.15);
    m.userData.i = i;
    head.add(m);
    ribbons.push(m);
  });

  // Дзвінок
  const bell = new THREE.Group();
  bell.position.set(0.28, 0.22, 0);
  neck.add(bell);
  add(new THREE.TorusGeometry(0.31, 0.045, 8, 26), mats.hoof, neck, [0.2, 0.3, 0], [Math.PI / 2, -0.55, 0], [1, 1, 1], false).rotation.set(Math.PI / 2, 0.55, 0);
  add(new THREE.CylinderGeometry(0.07, 0.17, 0.26, 16), mats.horn, bell, [0.16, -0.16, 0]);
  add(ball, toon(INK), bell, [0.16, -0.31, 0], [0, 0, 0], [0.05, 0.05, 0.05], false);

  let jumpT = -1, squash = 0;
  return {
    object: goat,
    jump() { if (jumpT < 0) { jumpT = 0; return true; } return false; },
    /** walk: пройдений шлях, speed: 0…1 */
    update(dt, time, walk, speed) {
      const ph = walk * 2.6;
      for (const l of legs) l.rotation.z = Math.sin(ph + l.userData.phase) * 0.62 * speed;
      let y = Math.abs(Math.sin(ph)) * 0.13 * speed;
      let pitch = Math.sin(ph * 2) * 0.03 * speed;
      if (jumpT >= 0) {
        jumpT += dt / 0.62;
        if (jumpT >= 1) { jumpT = -1; squash = 1; } else {
          y += Math.sin(jumpT * Math.PI) * 1.5;
          pitch += Math.cos(jumpT * Math.PI) * 0.4;
          for (const l of legs) l.rotation.z = (l.position.x > 0 ? 0.9 : -0.9) * Math.sin(jumpT * Math.PI);
        }
      }
      squash = Math.max(0, squash - dt * 4);
      const q = Math.sin(squash * Math.PI) * 0.14;
      body.scale.set(1 + q * 0.5, 1 - q, 1 + q * 0.5);
      body.position.y = y;
      body.rotation.z = pitch;
      // У спокої нахиляється поскубти, в дорозі киває
      const graze = (1 - speed) * Math.max(0, Math.sin(time * 0.7)) ** 3;
      neck.rotation.z = -graze * 1.05 + Math.sin(ph * 2 + 0.6) * 0.09 * speed;
      head.rotation.z = graze * 0.25 + Math.sin(time * 1.3) * 0.04;
      bell.rotation.z = Math.sin(ph * 2) * 0.5 * speed + Math.sin(time * 2) * 0.05;
      tail.rotation.z = Math.sin(time * 9) * 0.25 * (0.3 + speed);
      for (const e of blink) e.scale.y = time % 3.4 < 0.11 ? 0.12 : 1;
      for (const [e, s] of flap) e.rotation.x = s * (Math.sin(ph * 2) * 0.3 * speed + (time % 2.7 < 0.15 ? 0.35 : 0));
      for (const r of ribbons) {
        const p = r.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = -p.getX(i);
          p.setZ(i, Math.sin(time * 5 + r.userData.i + x * 5) * 0.12 * x + (r.userData.i - 1.5) * 0.12 * x);
        }
        p.needsUpdate = true;
        r.rotation.z = lean(speed) + Math.sin(time * 2 + r.userData.i) * 0.06;
      }
    },
  };
}
const lean = (speed) => 0.95 - speed * 0.75;
