import { THREE, createStage, clamp, ease, lerp, smooth, rng, canvasTexture } from './shared/stage.js';
import { showGreeting, roomAbove, mountShare, no3d, calm } from './shared/card.js';
import { mountSound, bell, noise, nextNote, carol } from './shared/audio.js';
import { createGoat, ramp, toon } from './goat.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#stage'), intro = $('#intro'), greet = $('#greet');

const R = 7;            // радіус поля
const STEP = 1.75;      // на якій відстані від кози сходить жито
const ENOUGH = 0.58;    // частка поля, після якої решта сходить сама

mountSound($('#sound'));
mountShare([$('#share')]);

await document.fonts.load('800 100px Geologica', '2027').catch(() => {});

let stage;
try { stage = createStage(canvas); } catch (e) { console.warn(e); no3d(greet, intro); }
if (stage) start(stage);

function start(stage) {
  const { scene, camera, renderer } = stage;
  const rand = rng();
  renderer.shadowMap.enabled = true;

  scene.add(new THREE.HemisphereLight(0xffffff, 0xffb8c8, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-7, 13, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 32 });
  sun.shadow.radius = 1.5;
  scene.add(sun);

  // ---------- Поле ----------
  // Земля малюється на полотні: там, де пройшла коза, сніг сходить.
  const TEX = 1024;
  const px = (v) => (v / (R * 2) + 0.5) * TEX;
  let g;
  const ground = canvasTexture(TEX, TEX, (c) => { g = c; snow(); });
  ground.generateMipmaps = false;
  ground.minFilter = THREE.LinearFilter;
  function snow() {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, TEX, TEX);
    g.strokeStyle = '#dfe4f7'; // борозни під снігом
    g.lineWidth = 5;
    for (let y = -40; y < TEX + 80; y += 46) {
      g.beginPath();
      for (let x = 0; x <= TEX; x += 32) g.lineTo(x, y + Math.sin(x / 90 + y / 60) * 9);
      g.stroke();
    }
  }
  const thaw = (x, z, r) => {
    g.fillStyle = '#c9781a';
    g.beginPath();
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const rr = px(r) - px(0) + Math.sin(a * 5 + x * 3) * 9;
      g.lineTo(px(x) + Math.cos(a) * rr, px(z) + Math.sin(a) * rr);
    }
    g.fill();
    ground.needsUpdate = true;
  };

  const top = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.MeshToonMaterial({ map: ground, gradientMap: ramp }));
  top.rotation.x = -Math.PI / 2;
  top.receiveShadow = true;
  scene.add(top);
  // Поле лежить на різьбленому тарелі
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.28, R - 0.2, 0.7, 96), toon(0x2f49c9));
  rim.position.y = -0.37;
  scene.add(rim);
  const bead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.15, 12, 10), toon(0xffc12e), 84);
  const M = new THREE.Matrix4();
  for (let i = 0; i < 84; i++) {
    const a = (i / 84) * Math.PI * 2;
    bead.setMatrixAt(i, M.makeTranslation(Math.cos(a) * (R + 0.16), -0.38, Math.sin(a) * (R + 0.16)));
  }
  scene.add(bead);

  // ---------- Жито, маки, волошки ----------
  // «2027» зчитуємо з напису: де літера — там мак, решта поля під житом.
  const MW = 512, MH = 512;
  const mask = (() => {
    const c = document.createElement('canvas');
    c.width = MW; c.height = MH;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '800 100px Geologica, sans-serif';
    const size = (100 * MW * 0.83) / x.measureText('2027').width;
    x.font = `800 ${size}px Geologica, sans-serif`;
    x.save();
    x.translate(MW / 2, MH / 2 + size * -0.08);
    x.scale(1, 1.6);
    x.fillText('2027', 0, 0);
    x.restore();
    const d = x.getImageData(0, 0, MW, MH).data;
    return (wx, wz) => {
      const ix = Math.floor((wx / (R * 2) + 0.5) * MW), iy = Math.floor((wz / (R * 2) + 0.5) * MH);
      return d[(iy * MW + ix) * 4 + 3] > 120;
    };
  })();

  const spots = { rye: [], poppy: [], corn: [] };
  const grid = 0.235;
  for (let x = -R; x < R; x += grid) {
    for (let z = -R; z < R; z += grid) {
      const wx = x + (rand() - 0.5) * grid * 0.7, wz = z + (rand() - 0.5) * grid * 0.7;
      if (Math.hypot(wx, wz) > R - 0.16) continue;
      if (mask(wx, wz)) spots.poppy.push([wx, wz]);
      else if (rand() < 0.035) spots.corn.push([wx, wz]);
      else spots.rye.push([wx, wz]);
    }
  }

  const U = { uTime: { value: 0 }, uGoat: { value: new THREE.Vector3(99, 0, 99) } };
  const growing = (mat) => {
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
          attribute float aBorn; uniform float uTime; uniform vec3 uGoat;`)
        .replace('#include <begin_vertex>', `
          float age = clamp((uTime - aBorn) / 0.75, 0.0, 1.0);
          float k = age - 1.0;
          float grow = age <= 0.0 ? 0.0 : 1.0 + 2.9 * k * k * k + 1.9 * k * k;
          vec3 transformed = position * vec3(min(1.0, grow * 1.4), grow, min(1.0, grow * 1.4));`)
        .replace('#include <project_vertex>', `
          vec4 wp = instanceMatrix * vec4(transformed, 1.0);
          vec2 root = instanceMatrix[3].xz;
          float h2 = transformed.y * transformed.y;
          wp.x += sin(uTime * 1.7 + root.x * 0.9 + root.y * 0.5) * 0.10 * h2;
          vec2 away = root - uGoat.xz;
          float near = 1.0 - smoothstep(0.35, 1.25, length(away));
          wp.xz += normalize(away + 0.001) * near * h2 * 0.75 * (1.0 - min(1.0, uGoat.y));
          wp.y *= 1.0 - near * 0.35;
          vec4 mvPosition = modelViewMatrix * wp;
          gl_Position = projectionMatrix * mvPosition;`);
    };
    return mat;
  };

  const plants = [];
  const plant = (geo, mat, list, tint, scale) => {
    const mesh = new THREE.InstancedMesh(geo, growing(mat), list.length);
    const born = new THREE.InstancedBufferAttribute(new Float32Array(list.length).fill(1e6), 1);
    geo.setAttribute('aBorn', born);
    mesh.frustumCulled = false;
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    list.forEach(([x, z], i) => {
      const s = scale * (0.85 + rand() * 0.35);
      M.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, rand() * 6.28), new THREE.Vector3(s, s, s));
      mesh.setMatrixAt(i, M);
      mesh.setColorAt(i, col.set(tint[Math.floor(rand() * tint.length)]));
    });
    scene.add(mesh);
    plants.push({ list, born });
  };

  plant(ryeGeometry(), toon(0xffffff), spots.rye, ['#ffc12e', '#ffb01f', '#ffd257', '#f7a51a'], 1);
  plant(flowerGeometry(5, 0.18, 0.62, '#1a1230'), toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), spots.poppy, ['#f02318', '#ff3423', '#e0160f'], 1);
  plant(flowerGeometry(7, 0.16, 0.66, '#ffffff'), toon(0xffffff, { vertexColors: true, side: THREE.DoubleSide }), spots.corn, ['#3f63ff', '#2f49c9'], 1);

  const total = plants.reduce((n, p) => n + p.list.length, 0);
  let sown = 0;
  const sow = (x, z, r, t) => {
    let n = 0;
    for (const { list, born } of plants) {
      let touched = false;
      list.forEach(([px_, pz], i) => {
        if (born.array[i] < 1e5) return;
        const d = Math.hypot(px_ - x, pz - z);
        if (d < r) { born.array[i] = t + d * 0.12 + Math.random() * 0.15; touched = true; n++; }
      });
      if (touched) born.needsUpdate = true;
    }
    sown += n;
    return n;
  };

  // ---------- Сніг ----------
  const flakes = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: 0xffffff }), calm ? 0 : 130);
  const fl = Array.from({ length: 130 }, () => [(rand() - 0.5) * 24, rand() * 12, (rand() - 0.5) * 18, 0.5 + rand()]);
  flakes.frustumCulled = false;
  scene.add(flakes);

  // ---------- Коза ----------
  const goat = createGoat();
    scene.add(goat.object);
  const pos = new THREE.Vector3(-4.2, 0, 2.4), target = new THREE.Vector3(-1.3, 0, 2.2);
  let heading = 0, walk = 0, speed = 0, lastSow = 0, touched = false;
  let finaleAt = null, mix = 0;
  const keys = new Set();

  const reach = (v) => { const l = Math.hypot(v.x, v.z); if (l > R - 0.9) v.multiplyScalar((R - 0.9) / l); v.y = 0; };
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const point = (e) => {
    if (finaleAt !== null) return;
    if (stage.ray(e).ray.intersectPlane(plane, target)) { reach(target); touched = true; }
  };
  canvas.addEventListener('pointerdown', (e) => {
    point(e);
    const d = stage.ray(e).ray.distanceToPoint(pos.clone().setY(1.3));
    if (d < 1.3 || finaleAt !== null) hop();
  });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) point(e); });
  const hop = () => { if (goat.jump()) { bell(91, 0, 0.12); bell(94, 0.08, 0.1); } };
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]') || e.target.closest('button, a, input')) return;
    if (ARROWS[e.key]) { keys.add(e.key); e.preventDefault(); }
    if (e.key === ' ') { hop(); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => keys.delete(e.key));
  addEventListener('blur', () => keys.clear());

  const finale = () => {
    if (finaleAt !== null) return;
    finaleAt = stage.time;
    sow(pos.x, pos.z, 99, stage.time);
    g.fillStyle = '#c9781a';
    setTimeout(() => { g.fillRect(0, 0, TEX, TEX); ground.needsUpdate = true; }, 600);
    target.set(0, 0, stage.portrait ? 4.9 : 5.1);
    intro.hidden = true;
    document.body.classList.add('sown');
    carol(8);
    setTimeout(() => showGreeting(greet), calm ? 200 : 1500);
  };
  $('#skip').addEventListener('click', finale);
  $('#again').addEventListener('click', () => {
    finaleAt = null; sown = 0; touched = false;
    for (const { born } of plants) { born.array.fill(1e6); born.needsUpdate = true; }
    snow(); ground.needsUpdate = true;
    target.set(0, 0, 2);
    greet.hidden = true; greet.classList.remove('on');
    intro.hidden = false;
    document.body.classList.remove('sown');
    canvas.focus();
  });

  // ---------- Камера ----------
  const from = { p: new THREE.Vector3(), t: new THREE.Vector3(), o: {} };
  const to = { p: new THREE.Vector3(), t: new THREE.Vector3(), o: {} };
  const look = new THREE.Vector3();
  stage.onResize = () => {
    const tall = stage.portrait;
    goat.object.scale.setScalar(tall ? 1.4 : 1.12);
    const d = tall ? stage.fit(R + 0.4, 4, 1, 0.5) : stage.fit(R + 0.6, 4.9, 1, 0.74);
    from.p.set(0, d * (tall ? 0.84 : 0.5), d * (tall ? 0.56 : 0.9));
    from.t.set(0, 0, 0);
    from.o = tall ? { x: 0, y: 0.06 } : { x: 0, y: 0.085 };
    // Фінал: майже згори, щоб прочитати «2027»
    const free = tall && roomAbove(greet);
    const f = tall ? stage.fit(R + 0.35, R + 0.3, 1, free.size) : stage.fit(R + 0.6, R + 0.6, 0.55, 0.98);
    to.p.set(0, f * 0.9, f * 0.44);
    to.t.set(0, 0, 0);
    to.o = tall ? { x: 0, y: free.shift } : { x: 0.225, y: 0.01 };
  };

  stage.run((dt, time) => {
    U.uTime.value = time;

    // Рух
    if (keys.size && finaleAt === null) {
      touched = true;
      target.copy(pos);
      for (const k of keys) { target.x += ARROWS[k][0] * 2; target.z += ARROWS[k][1] * 2; }
      reach(target);
    }
    const dx = target.x - pos.x, dz = target.z - pos.z, dist = Math.hypot(dx, dz);
    speed = ease(speed, dist > 0.12 ? clamp(dist / 1.1, 0.25, 1) : 0, 9, dt);
    if (dist > 0.05) {
      const go = Math.min(dist, speed * 6.4 * dt);
      pos.x += (dx / dist) * go;
      pos.z += (dz / dist) * go;
      walk += go;
      const want = Math.atan2(-dz, dx);
      let turn = want - heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      if (dist > 0.3) heading += turn * (1 - Math.exp(-9 * dt));
    } else if (finaleAt !== null) {
      heading = ease(heading, Math.round(heading / 6.283) * 6.283 - 0.95, 3, dt); // повертається до глядача
    }
    goat.object.position.copy(pos);
    goat.object.rotation.y = heading;
    goat.update(dt, time, walk, speed);
    U.uGoat.value.copy(pos);

    // Сіє, поки йде
    if (walk - lastSow > 0.42 && finaleAt === null) {
      lastSow = walk;
      thaw(pos.x, pos.z, STEP);
      if (sow(pos.x, pos.z, STEP, time) > 14) nextNote();
      noise({ freq: 2600, len: 0.07, gain: 0.07 });
      if (touched && sown / total > ENOUGH) finale();
    }

    if (flakes.count) {
      fl.forEach((f, i) => {
        f[1] -= f[3] * dt;
        if (f[1] < -2) f[1] = 11;
        flakes.setMatrixAt(i, M.makeTranslation(f[0] + Math.sin(time + i) * 0.4, f[1], f[2]));
      });
      flakes.instanceMatrix.needsUpdate = true;
    }

    // Камера
    mix = finaleAt === null ? ease(mix, 0, 2.5, dt) : calm ? 1 : Math.max(mix, clamp((time - finaleAt - 0.3) / 2.6));
    const m = smooth(mix);
    camera.position.lerpVectors(from.p, to.p, m);
    camera.position.x += pos.x * 0.1 * (1 - m);
    look.lerpVectors(from.t, to.t, m);
    look.x += pos.x * 0.06 * (1 - m);
    camera.lookAt(look);
    // згори видно лише спину, тому у фіналі коза ледь «стає дибки» до глядача
    goat.object.rotation.x = -0.85 * m;
    goat.object.position.y = 0.35 * m;
    stage.offset.x = lerp(from.o.x, to.o.x, m);
    stage.offset.y = lerp(from.o.y, to.o.y, m);
  });
}

// ---------- Геометрія рослин ----------
/** Складає кілька простих форм в одну геометрію; колір — у вершинах. */
function merge(parts) {
  const P = [], N = [], C = [];
  const col = new THREE.Color();
  for (const [geo, color] of parts) {
    const f = geo.index ? geo.toNonIndexed() : geo;
    P.push(...f.attributes.position.array);
    N.push(...f.attributes.normal.array);
    col.set(color);
    for (let i = 0; i < f.attributes.position.count; i++) C.push(col.r, col.g, col.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  return g;
}

function ryeGeometry() {
  const parts = [[new THREE.CylinderGeometry(0.012, 0.02, 0.62, 3, 1, true).translate(0, 0.31, 0), '#fff']];
  for (let i = 0; i < 4; i++) {
    for (const s of [-1, 1]) {
      const grain = new THREE.OctahedronGeometry(1).scale(0.042, 0.09, 0.05).rotateZ(-s * 0.5);
      parts.push([grain.translate(s * 0.05, 0.62 + i * 0.085, 0).rotateY(i * 0.5), '#fff']);
    }
  }
  parts.push([new THREE.OctahedronGeometry(1).scale(0.035, 0.1, 0.035).translate(0, 0.99, 0), '#fff']);
  return merge(parts);
}

function flowerGeometry(petals, size, height, heart) {
  const parts = [[new THREE.CylinderGeometry(0.012, 0.016, height, 3, 1, true).translate(0, height / 2, 0), '#8a5']];
  for (let i = 0; i < petals; i++) {
    const p = new THREE.CircleGeometry(size * (petals > 5 ? 0.42 : 0.62), 7);
    p.rotateX(-Math.PI / 2 + 0.35).translate(0, height + 0.05, size * 0.5).rotateY((i / petals) * Math.PI * 2);
    parts.push([p, '#fff']);
  }
  parts.push([new THREE.SphereGeometry(size * 0.2, 7, 5).translate(0, height + 0.06, 0), heart]);
  return merge(parts);
}
