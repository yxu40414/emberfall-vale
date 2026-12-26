// Emberfall Vale — buildings, landmarks, vegetation and shard beacons.
// Everything is built from primitives with flat colours: village houses with
// pitched roofs, a striped lighthouse, a turning windmill, Ravenkeep Castle,
// a harbour with boats, a stone shrine, and hundreds of trees and rocks.
'use strict';
const Props = (() => {
  const H = Vale.heightAt;
  let seed = 1234567;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  // Procedural surface textures: roof shingles, castle stone, wood planks.
  function tex(size, draw, rx = 2, ry = 2) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    draw(cv.getContext('2d'), size);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
    if (THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4; return t;
  }
  let _s = 4242; const trnd = () => (_s = (_s * 16807) % 2147483647) / 2147483647;
  const shingleTex = tex(256, (c, s) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, s, s);
    const rows = 8, rh = s / rows;
    for (let r = 0; r < rows; r++) for (let i = -1; i < 6; i++) {
      const x = i * (s / 5) + (r % 2) * s / 10, y = r * rh;
      const v = 196 + Math.floor(trnd() * 46);
      c.fillStyle = `rgb(${v},${v - 14},${v - 30})`;
      c.beginPath(); c.roundRect(x + 2, y + 2, s / 5 - 4, rh + 7, 7); c.fill();
      c.fillStyle = 'rgba(70,40,24,.45)'; c.fillRect(x + 2, y + rh - 2, s / 5 - 4, 3);
    }
  }, 3, 2);
  const stoneTex = tex(256, (c, s) => {
    c.fillStyle = '#8d8272'; c.fillRect(0, 0, s, s);
    const rows = 6, rh = s / rows;
    for (let r = 0; r < rows; r++) for (let i = -1; i < 4; i++) {
      const x = i * (s / 3) + (r % 2) * s / 6, y = r * rh;
      const v = 168 + Math.floor(trnd() * 42);
      c.fillStyle = `rgb(${v},${v - 9},${v - 26})`;
      c.beginPath(); c.roundRect(x + 3, y + 3, s / 3 - 6, rh - 6, 8); c.fill();
      c.fillStyle = 'rgba(255,250,235,.18)'; c.fillRect(x + 6, y + 5, s / 3 - 12, 4);
    }
  }, 3, 2);
  const plankTex = tex(256, (c, s) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 6; i++) {
      const v = 205 + Math.floor(trnd() * 40);
      c.fillStyle = `rgb(${v},${v - 22},${v - 48})`; c.fillRect(i * s / 6, 0, s / 6 - 3, s);
      c.strokeStyle = 'rgba(96,64,34,.35)';
      for (let j = 0; j < 7; j++) { c.beginPath(); const x = i * s / 6 + 4 + trnd() * (s / 6 - 9);
        c.moveTo(x, 0); c.bezierCurveTo(x + 3, s / 3, x - 3, 2 * s / 3, x + 2, s); c.stroke(); }
    }
  }, 2, 2);
  const plasterTex = tex(256, (c, s) => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) { const v = 226 + Math.floor(trnd() * 29);
      c.fillStyle = `rgb(${v},${v - 8},${v - 22})`; c.fillRect(trnd() * s, trnd() * s, 3, 3); }
  }, 2, 1);
  const texMat = (c, t) => new THREE.MeshLambertMaterial({ color: c, map: t });
  // Animated dressing registry: chimney smoke, lantern glows, banners.
  const animated = { smoke: [], glows: [], banners: [] };
  function glowSprite(color, scale, opacity = 0.55) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,240,200,1)'); g.addColorStop(0.35, 'rgba(255,205,120,.55)');
    g.addColorStop(1, 'rgba(255,190,100,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(cv), color, transparent: true, opacity,
      depthWrite: false, blending: THREE.AdditiveBlending }));
    sp.scale.set(scale, scale, 1);
    animated.glows.push(sp);
    return sp;
  }
  function addSmoke(parent, x, y, z) {
    const puffs = [];
    for (let i = 0; i < 7; i++) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64;
      const c = cv.getContext('2d');
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
      g.addColorStop(0, 'rgba(250,248,244,.85)'); g.addColorStop(1, 'rgba(250,248,244,0)');
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.4, depthWrite: false }));
      sp.position.set(x, y, z); parent.add(sp); puffs.push(sp);
    }
    animated.smoke.push({ puffs, x, y, z, phase: rnd() * 7 });
  }
  function tick(t) {
    for (const s of animated.smoke) s.puffs.forEach((sp, i) => {
      const k = ((t * 0.14 + i / s.puffs.length + s.phase) % 1);
      sp.position.set(s.x + k * 2.6 + Math.sin(t + i) * 0.3, s.y + k * 7.5, s.z + k * 0.8);
      const sc = 1.1 + k * 3.4; sp.scale.set(sc, sc, 1);
      sp.material.opacity = 0.42 * (1 - k) * Math.min(1, k * 6);
    });
    animated.glows.forEach((g, i) => {
      const base = g.userData.base || (g.userData.base = g.scale.x);
      const f = 1 + Math.sin(t * 5.3 + i * 1.7) * 0.07;
      g.scale.set(base * f, base * f, 1);
    });
    animated.banners.forEach((b, i) => { b.rotation.y = Math.sin(t * 2.4 + i * 1.3) * 0.3; });
  }
  const box = (w, h, d, c, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; return m;
  };
  const cyl = (rt, rb, h, c, x, y, z, seg = 12) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c));
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
  };
  const cone = (r, h, c, x, y, z, seg = 10) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat(c));
    m.position.set(x, y, z); m.castShadow = true; return m;
  };

  function house(x, z, ry, wall, roof, wx = x, wz = z) {
    const g = new THREE.Group(), y = H(x, z);
    const wallMat = texMat(wall, plasterTex);
    const back = new THREE.Mesh(new THREE.BoxGeometry(7, 4.4, 0.34), wallMat);
    back.position.set(0, 2.2, -2.93); back.castShadow = back.receiveShadow = true; g.add(back);
    for (const sx of [-3.43, 3.43]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.34, 4.4, 6), wallMat);
      side.position.set(sx, 2.2, 0); side.castShadow = side.receiveShadow = true; g.add(side);
      const winS = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 1.05),
        new THREE.MeshBasicMaterial({ color: 0xffdf94 }));
      winS.position.set(sx * 1.02, 2.7, 0.6); g.add(winS);
    }
    // Timber framing on the front face.
    for (const bx of [-3.3, 0, 3.3]) g.add(box(0.32, 4.4, 0.14, 0x6d4a2a, bx, 2.2, 3.04));
    g.add(box(7, 0.34, 0.14, 0x6d4a2a, 0, 4.25, 3.04));
    g.add(box(7, 0.34, 0.14, 0x6d4a2a, 0, 0.35, 3.04));
    const roofMesh = new THREE.Mesh(new THREE.ConeGeometry(5.6, 3.2, 4), texMat(roof, shingleTex));
    roofMesh.position.y = 6; roofMesh.castShadow = true;
    roofMesh.rotation.y = Math.PI / 4; roofMesh.scale.set(1.18, 1, 1); g.add(roofMesh);
    g.add(box(1.5, 0.22, 0.3, 0x8a6238, 0, 2.52, 3.1));
    for (const wx of [-2, 2]) {
      g.add(box(1.34, 1.34, 0.12, 0x5d3d22, wx, 2.7, 3.03));
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.16),
        new THREE.MeshBasicMaterial({ color: 0xffdf94 }));
      win.position.set(wx, 2.7, 3.06); g.add(win);
      g.add(box(0.09, 1.1, 0.18, 0x5d3d22, wx, 2.7, 3.08));
      g.add(box(1.1, 0.09, 0.18, 0x5d3d22, wx, 2.7, 3.08));
      const glow = glowSprite(0xffc978, 2.6, 0.4); glow.position.set(wx, 2.7, 3.5); g.add(glow);
      // Flower box under each window.
      g.add(box(1.5, 0.34, 0.44, 0x7a4a28, wx, 1.92, 3.22));
      for (let i = 0; i < 5; i++) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 6),
          mat([0xff8fab, 0xffd166, 0xc94f4f][i % 3]));
        fl.position.set(wx - 0.55 + i * 0.28, 2.18, 3.24); g.add(fl);
        const lf = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 6), mat(0x4e8f42));
        lf.position.set(wx - 0.42 + i * 0.28, 2.08, 3.2); g.add(lf);
      }
    }
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.9), texMat(0xb0a08c, stoneTex));
    chimney.position.set(2.2, 6.05, -1); chimney.castShadow = true; g.add(chimney);
    g.add(box(1.35, 0.5, 1.35, 0x8d8272, 2.2, 5.35, -1));   // flashing collar on the roof slope
    g.add(box(1.15, 0.24, 1.15, 0x6d5a44, 2.2, 7.22, -1));  // chimney cap
    addSmoke(g, 2.2, 7.55, -1);
    g.position.set(x, y - 0.15, z); g.rotation.y = ry;
    Extras.dressHouse(g, wx, wz, ry, { wallMat, roof: roofMesh, coin: (Math.abs(x * 7 + z) % 3) < 1.2,
      rug: [0xa8432f, 0x4f7fc9, 0x53a05a][Math.abs(Math.round(x + z)) % 3],
      blanket: [0xc94f4f, 0x4f7fc9, 0xe8a33d][Math.abs(Math.round(x)) % 3] });
    return g;
  }

  function buildVillage(scene) {
    const v = Vale.PLACES.village;
    const walls = [0xf3e5c8, 0xeed9b8, 0xf7ecd4, 0xe8d3ae], roofs = [0xb5502f, 0x9c4630, 0xc05a33, 0x8a5a34];
    const spots = [[-76, 52, .4], [-48, 50, -.3], [-78, 76, 1.2], [-46, 78, -1.1], [-64, 84, 3.0], [-84, 64, 1.6], [-40, 64, -1.6], [-70, 40, .1]];
    spots.forEach(([x, z, ry], i) => scene.add(house(x, z, ry, walls[i % 4], roofs[i % 4])));
    // Well with a little roof, market stalls and lamp posts.
    const w = Vale.PLACES.well, wy = H(w.x, w.z);
    scene.add(cyl(1.7, 1.9, 1.2, 0x9a8d7d, w.x, wy + 0.6, w.z));
    scene.add(cyl(1.45, 1.45, 0.25, 0x2e6f9e, w.x, wy + 1.15, w.z));
    scene.add(box(0.25, 3.4, 0.25, 0x6d4a2a, w.x - 1.7, wy + 1.7, w.z));
    scene.add(box(0.25, 3.4, 0.25, 0x6d4a2a, w.x + 1.7, wy + 1.7, w.z));
    const wr = cone(2.9, 1.6, 0xb5502f, w.x, wy + 4.1, w.z, 4); wr.rotation.y = Math.PI / 4; scene.add(wr);
    Extras.circle(w.x, w.z, 2.0);
    for (const [x, z, c] of [[-52, 70, 0xc94f4f], [-70, 70, 0x4f7fc9], [-58, 46, 0x53a05a]]) {
      const y = H(x, z);
      scene.add(box(4.4, 1.1, 2.4, 0x8a6238, x, y + 0.8, z));
      const awn = box(5, 0.18, 3.2, c, x, y + 3.1, z); awn.rotation.z = 0.12; scene.add(awn);
      for (const dx of [-2.2, 2.2]) scene.add(box(0.2, 3.1, 0.2, 0x6d4a2a, x + dx, y + 1.55, z + 1.3));
      for (let i = 0; i < 5; i++) scene.add(box(0.55, 0.55, 0.55, [0xe8a33d, 0xc94f4f, 0x7fb069][i % 3], x - 1.6 + i * 0.8, y + 1.65, z));
      Extras.obox(x, z, 2.3, 1.35, 0);
    }
    for (const [x, z] of [[-56, 56], [-68, 72], [-50, 60], [-74, 58]]) {
      const y = H(x, z);
      scene.add(cyl(0.09, 0.12, 3.6, 0x3d3d44, x, y + 1.8, z, 6));
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffd98a }));
      lamp.position.set(x, y + 3.75, z); scene.add(lamp);
      const lg = glowSprite(0xffc978, 4.2, 0.5); lg.position.set(x, y + 3.75, z); scene.add(lg);
      scene.add(cyl(0.5, 0.62, 0.35, 0x3d3d44, x, y + 4.35, z, 8));
      Extras.circle(x, z, 0.32);
    }
    // Festival bunting strung across the square and wooden signposts.
    const flagCols = [0xc94f4f, 0xffd166, 0x4f7fc9, 0x53a05a, 0xff8fab];
    for (const [[x1, z1], [x2, z2]] of [[[-72, 56], [-46, 58]], [[-70, 72], [-48, 70]]]) {
      const y1 = H(x1, z1) + 6.4, y2 = H(x2, z2) + 6.4;
      for (let i = 0; i <= 14; i++) {
        const t = i / 14, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
        const y = y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * 1.5;
        const flag = box(0.85, 1.05, 0.06, flagCols[i % 5], x, y - 0.5, z, Math.atan2(x2 - x1, z2 - z1));
        scene.add(flag);
      }
      scene.add(cyl(0.12, 0.16, 6.6, 0x6d4a2a, x1, H(x1, z1) + 3.3, z1, 6));
      scene.add(cyl(0.12, 0.16, 6.6, 0x6d4a2a, x2, H(x2, z2) + 3.3, z2, 6));
    }
    for (const [x, z, ry] of [[-56, 66, 0.8], [86, 34, -0.9], [-46, -40, 0.2], [150, -24, 2.2]]) {
      const y = H(x, z);
      scene.add(cyl(0.14, 0.18, 3.4, 0x6d4a2a, x, y + 1.7, z, 6));
      scene.add(box(2.5, 0.55, 0.12, 0xc9a86a, x, y + 3.0, z, ry));
      scene.add(box(2.1, 0.55, 0.12, 0xa8895a, x, y + 2.35, z, ry + 2.6));
      Extras.circle(x, z, 0.34);
    }
    return v;
  }

  function buildLighthouse(scene) {
    const p = Vale.PLACES.lighthouse, y = H(p.x, p.z), g = new THREE.Group();
    const bands = [0xf4efe4, 0xc94f4f, 0xf4efe4, 0xc94f4f, 0xf4efe4];
    bands.forEach((c, i) => g.add(cyl(3.1 - i * 0.32, 3.45 - i * 0.32, 4.6, c, 0, 2.3 + i * 4.6, 0, 18)));
    g.add(cyl(2.5, 2.5, 0.7, 0x3d3d44, 0, 23.4, 0, 18));
    const lampRoom = cyl(1.7, 1.7, 2.6, 0x2c3540, 0, 25, 0, 10); g.add(lampRoom);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 12),
      new THREE.MeshBasicMaterial({ color: 0x554d3a }));
    lamp.position.y = 25; g.add(lamp);
    const lampGlow = glowSprite(0xffd98a, 9, 0.35); lampGlow.position.y = 25; g.add(lampGlow);
    g.add(cone(2.6, 2.6, 0x8a3b2e, 0, 27.6, 0, 12));
    const lhDoor = box(0.2, 2.8, 1.5, 0x4a3220, -3.32, 1.4, 0); g.add(lhDoor);
    g.add(box(0.24, 3.1, 0.24, 0x5d3d22, -3.3, 1.55, -0.88));
    g.add(box(0.24, 3.1, 0.24, 0x5d3d22, -3.3, 1.55, 0.88));
    g.add(house(11, 9, -0.7, 0xf3e5c8, 0xb5502f, p.x + 11, p.z + 9));
    g.children[g.children.length - 1].position.y = H(p.x + 11, p.z + 9) - y;
    g.position.set(p.x, y - 0.2, p.z);
    scene.add(g);
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.34) continue; // door gap west
      Extras.circle(p.x + Math.cos(a) * 3.25, p.z + Math.sin(a) * 3.25, 0.85);
    }
    Extras.registerInterior({ x: p.x - 3.35, z: p.z, outX: -1, outZ: 0, kind: 'keeper',
      name: "Keeper's Room — Ember Lighthouse", coin: false, rug: 0x51627e, blanket: 0xc94f4f, npc: true });
    // Rotating beacon beam, lit once the shards are delivered.
    const beam = new THREE.Mesh(new THREE.ConeGeometry(7, 90, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
    beam.rotation.z = Math.PI / 2 - 0.06;
    const beamPivot = new THREE.Group();
    beam.position.x = 45; beamPivot.add(beam);
    beamPivot.position.set(p.x, y + 25, p.z);
    scene.add(beamPivot);
    return { group: g, lamp, beam, beamPivot };
  }

  function buildWindmill(scene) {
    const p = Vale.PLACES.windmill, y = H(p.x, p.z), g = new THREE.Group();
    g.add(cyl(3.4, 4.6, 13, 0xe9dcc0, 0, 6.5, 0, 14));
    g.add(cone(4.4, 4.2, 0x8a5a34, 0, 15, 0, 12));
    g.add(box(1.5, 2.8, 0.2, 0x4a3220, 0, 1.4, 4.35));
    g.add(box(1.1, 1.3, 0.15, 0xffe6a3, 0, 8.5, 3.85));
    const sails = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.add(box(0.35, 11.5, 0.35, 0x6d4a2a, 0, 5.2, 0));
      arm.add(box(2.5, 8.6, 0.1, 0xf7f1de, 1.35, 6.4, 0.12));
      arm.rotation.z = i * Math.PI / 2 + 0.4;
      sails.add(arm);
    }
    sails.position.set(0, 12.6, 4.1);
    g.add(sails);
    g.position.set(p.x, y - 0.2, p.z); g.rotation.y = 0.85;
    scene.add(g);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, doorA = Math.PI / 2 - 0.85;
      if (Math.abs(Math.atan2(Math.sin(a - doorA), Math.cos(a - doorA))) < 0.36) continue;
      Extras.circle(p.x + Math.cos(a) * 4.35, p.z + Math.sin(a) * 4.35, 0.95);
    }
    Extras.registerInterior({ x: p.x + Math.sin(0.85) * 4.4, z: p.z + Math.cos(0.85) * 4.4,
      outX: Math.sin(0.85), outZ: Math.cos(0.85), kind: 'mill', name: 'Old Windmill',
      coin: false, rug: 0x53a05a, blanket: 0xe8a33d, npc: true });
    return { sails };
  }

  function buildCastle(scene) {
    const p = Vale.PLACES.castle, y = H(p.x, p.z), g = new THREE.Group();
    const stone = 0xa79c8c, dark = 0x8d8272, roof = 0x51627e;
    g.add(box(10.4, 11, 3, stone, -7.8, 5.5, 13));                  // front wall (gate gap)
    g.add(box(10.4, 11, 3, stone, 7.8, 5.5, 13));
    g.add(box(5.2, 4.6, 3, stone, 0, 8.7, 13));                    // gate lintel
    g.add(box(26, 11, 3, stone, 0, 5.5, -13));
    g.add(box(3, 11, 26, stone, -13, 5.5, 0));
    g.add(box(3, 11, 26, stone, 13, 5.5, 0));
    for (let i = -5; i <= 5; i++) {                                 // battlements
      g.add(box(1.6, 1.6, 3.2, dark, i * 2.5, 11.8, 13));
      g.add(box(1.6, 1.6, 3.2, dark, i * 2.5, 11.8, -13));
    }
    for (const [x, z] of [[-13, 13], [13, 13], [-13, -13], [13, -13]]) {
      g.add(cyl(3.6, 4.1, 19, stone, x, 9.5, z, 14));
      g.add(cone(4.6, 6.5, roof, x, 22.2, z, 12));
      g.add(box(0.9, 1.6, 0.15, 0xffe6a3, x, 14, z + (z > 0 ? 3.85 : -3.85)));
    }
    g.add(box(13, 17, 12, 0xb5a996, 0, 8.5, -3));                   // keep
    g.add(cone(10.5, 7, roof, 0, 20.5, -3, 4)).children;
    const keepRoof = g.children[g.children.length - 1]; keepRoof.rotation.y = Math.PI / 4;
    g.add(cyl(2.6, 3, 26, stone, 8.5, 13, -8, 12));                 // tall tower
    g.add(cone(3.6, 6, 0xb5502f, 8.5, 29, -8, 12));
    const flag = box(3.4, 1.9, 0.08, 0xc94f4f, 10.4, 31.4, -8); g.add(flag);
    g.add(box(4.6, 6.4, 0.4, 0x4a3220, 0, 3.2, 14.6));              // gate
    g.add(box(2.2, 3.6, 0.3, 0x4a3220, 0, 1.8, 3.12));              // keep hall door
    g.add(box(2.7, 0.4, 0.4, 0x8d8272, 0, 3.85, 3.12));
    g.add(box(1.2, 2, 0.15, 0xffe6a3, -3, 12, 3.05));
    g.add(box(1.2, 2, 0.15, 0xffe6a3, 3, 12, 3.05));
    // Hanging banners on the front wall and keep.
    for (const [bx, by, bz, col] of [[-7, 8.6, 14.65, 0xc94f4f], [7, 8.6, 14.65, 0x51627e], [0, 14.5, 3.2, 0xc94f4f]]) {
      const banner = box(2.1, 4.6, 0.1, col, bx, by, bz);
      const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshBasicMaterial({ color: 0xffd98a }));
      emblem.position.set(bx, by + 0.9, bz + 0.12); emblem.scale.z = 0.25;
      g.add(banner, emblem); animated.banners.push(banner);
    }
    g.traverse((o) => {
      if (o.isMesh && o.material && o.material.color &&
          [0xa79c8c, 0x8d8272, 0xb5a996].includes(o.material.color.getHex()))
        o.material = texMat(o.material.color.getHex(), stoneTex);
    });
    // Courtyard life: training dummies, hay cart, braziers, market crates.
    for (const [cx2, cz2] of [[-8, 6], [8, 6], [-8, -8]]) {
      g.add(cyl(0.14, 0.18, 2.6, 0x6d4a2a, cx2, 1.3, cz2, 6));
      g.add(box(1.5, 0.32, 0.32, 0x8a6238, cx2, 2.0, cz2));
      g.add(cyl(0.55, 0.7, 1.5, 0xe3c565, cx2, 1.35, cz2, 8));
    }
    for (const [cx2, cz2] of [[-5, 10.5], [5, 10.5]]) {
      g.add(cyl(0.7, 0.45, 1.1, 0x3d3d44, cx2, 0.55, cz2, 9));
      const bf = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.1, 8),
        new THREE.MeshBasicMaterial({ color: 0xff9a3d }));
      bf.position.set(cx2, 1.55, cz2); g.add(bf);
      const bl = new THREE.PointLight(0xff9a3d, 1.1, 16); bl.position.set(cx2, 2.2, cz2); g.add(bl);
    }
    g.position.set(p.x, y - 0.3, p.z); g.rotation.y = 0.12;
    scene.add(g);
    const lw2 = (lx, lz) => Extras.lw(p.x, p.z, 0.12, lx, lz);
    for (const [lx, lz, hw, hd] of [[-7.8, 13, 5.2, 1.6], [7.8, 13, 5.2, 1.6], [0, -13, 13, 1.6],
        [-13, 0, 1.6, 13], [13, 0, 1.6, 13], [0, -3, 6.6, 6.1]]) {
      const [wx2, wz2] = lw2(lx, lz); Extras.obox(wx2, wz2, hw, hd, 0.12);
    }
    for (const [lx, lz] of [[-13, 13], [13, 13], [-13, -13], [13, -13], [8.5, -8]]) {
      const [wx2, wz2] = lw2(lx, lz); Extras.circle(wx2, wz2, 4.0);
    }
    for (const [lx, lz] of [[-8, 6], [8, 6], [-8, -8], [-5, 10.5], [5, 10.5]]) {
      const [wx2, wz2] = lw2(lx, lz); Extras.circle(wx2, wz2, 0.85);
    }
    { const [hx, hz] = lw2(0, 3.25);
      Extras.registerInterior({ x: hx, z: hz, outX: Math.sin(0.12), outZ: Math.cos(0.12),
        kind: 'hall', name: 'Ravenkeep Great Hall', coin: false, rug: 0x8a3b2e, blanket: 0x51627e, npc: true }); }
    return { flag };
  }

  function buildHarbour(scene) {
    const p = Vale.PLACES.harbour;
    scene.add(house(p.x - 14, p.z - 6, 0.5, 0xf3e5c8, 0x51627e));
    scene.add(house(p.x - 4, p.z - 14, -0.2, 0xeed9b8, 0xb5502f));
    scene.add(house(p.x + 8, p.z - 10, 0.9, 0xf7ecd4, 0x8a5a34));
    // Pier reaching into the cove, with moored sailboats.
    const pier = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const x = p.x + 4 + i * 3.4, z = p.z + 2 + i * 2.2;
      pier.add(box(3.6, 0.35, 4.6, 0x8a6238, x, Vale.WATER_Y + 1.15, z, -0.58));
      pier.add(cyl(0.22, 0.22, 3, 0x6d4a2a, x - 1.4, Vale.WATER_Y + 0.2, z + 1.6, 6));
      pier.add(cyl(0.22, 0.22, 3, 0x6d4a2a, x + 1.4, Vale.WATER_Y + 0.2, z - 1.6, 6));
    }
    scene.add(pier);
    for (let i = 0; i < 9; i++) Extras.circle(p.x + 4 + i * 3.4, p.z + 2 + i * 2.2, 0.5);
    const boats = [];
    for (const [x, z, ry, sail] of [[p.x + 22, p.z + 26, 0.7, 0xf7f1de], [p.x + 36, p.z + 14, -0.4, 0xc94f4f], [p.x + 12, p.z + 34, 1.9, 0x4f7fc9]]) {
      const b = new THREE.Group();
      const hull = box(2.6, 1.1, 7.5, 0x7a4a28, 0, 0.4, 0); hull.scale.x = 1; b.add(hull);
      b.add(cone(1.3, 2.6, 0x7a4a28, 0, 0.5, 4.6, 4));
      b.add(cyl(0.12, 0.12, 7.5, 0x5d3d22, 0, 4.4, 0.4, 6));
      const sailMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: sail, side: THREE.DoubleSide }));
      sailMesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 7.8, 0.4, 0, 1.6, 0.4, 0, 1.6, -3.4], 3));
      sailMesh.geometry.computeVertexNormals();
      b.add(sailMesh);
      b.position.set(x, Vale.WATER_Y + 0.15, z); b.rotation.y = ry;
      scene.add(b); boats.push(b);
    }
    return { boats };
  }

  function buildShrineAndFarm(scene) {
    const s = Vale.PLACES.shrine, sy = H(s.x, s.z);
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2, x = s.x + Math.cos(a) * 7, z = s.z + Math.sin(a) * 7;
      const stone = new THREE.Mesh(new THREE.BoxGeometry(1.7, 4.6 + (i % 3), 1.1), texMat(0xa79c8c, stoneTex));
      stone.position.set(x, H(x, z) + 2, z); stone.rotation.y = a;
      stone.castShadow = stone.receiveShadow = true;
      stone.rotation.z = (rnd() - 0.5) * 0.14; scene.add(stone);
      Extras.circle(x, z, 1.05);
    }
    scene.add(cyl(2.2, 2.6, 1, 0xa79c8c, s.x, sy + 0.5, s.z, 10));
    Extras.circle(s.x, s.z, 2.5);
    const f = Vale.PLACES.farm;
    scene.add(house(f.x, f.z, 0.4, 0xf3e5c8, 0x8a5a34));
    const barn = new THREE.Group(), by = H(f.x + 14, f.z + 4);
    barn.add(box(10, 6, 8, 0xa8432f, 0, 3, 0));
    const br = cone(7.6, 4, 0x6d4a2a, 0, 8, 0, 4); br.rotation.y = Math.PI / 4; br.scale.set(1.25, 1, 1); barn.add(br);
    barn.add(box(3.4, 4.2, 0.2, 0x5d3d22, 0, 2.1, 4.05));
    barn.position.set(f.x + 14, by - 0.15, f.z + 4); barn.rotation.y = -0.3;
    scene.add(barn);
    { const [bx2, bz2] = [f.x + 14, f.z + 4];
      for (const [lx, lz, hw, hd] of [[-3.2, 4, 1.9, 0.3], [3.2, 4, 1.9, 0.3], [0, -4, 5, 0.3], [-5, 0, 0.3, 4], [5, 0, 0.3, 4]]) {
        const [wx2, wz2] = Extras.lw(bx2, bz2, -0.3, lx, lz); Extras.obox(wx2, wz2, hw, hd, -0.3);
      } }
    Extras.registerInterior({ x: f.x + 14 + Math.sin(-0.3) * 4.15, z: f.z + 4 + Math.cos(-0.3) * 4.15,
      outX: Math.sin(-0.3), outZ: Math.cos(-0.3), kind: 'barn', name: 'Wheat Farm Barn',
      coin: false, rug: 0xe3c565, blanket: 0xb5502f, npc: true });
    // Wheat rows and fences.
    const wheat = new THREE.InstancedMesh(new THREE.ConeGeometry(0.32, 1.5, 5), mat(0xe3c565), 420);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 420; i++) {
      const x = f.x - 30 + rnd() * 44, z = f.z - 18 + rnd() * 40;
      m4.makeTranslation(x, H(x, z) + 0.7, z); wheat.setMatrixAt(i, m4);
    }
    scene.add(wheat);
  }

  function buildVegetation(scene) {
    const trunkG = new THREE.CylinderGeometry(0.32, 0.5, 2.6, 6);
    const pineG = new THREE.ConeGeometry(1.7, 5.4, 8);
    const leafG = new THREE.SphereGeometry(2.0, 10, 8);
    const N = 980;
    const trunks = new THREE.InstancedMesh(trunkG, mat(0x6d4a2a), N);
    const pines = new THREE.InstancedMesh(pineG, mat(0x356b38), N);
    const leafs = new THREE.InstancedMesh(leafG, mat(0x4e8f42), N);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    let placed = 0, guard = 0;
    const clearOf = (x, z) => {
      for (const k in Vale.PLACES) { const p = Vale.PLACES[k]; if (Math.hypot(x - p.x, z - p.z) < 32) return false; }
      for (const road of Vale.ROADS) for (const [rx, rz] of road) if (Math.hypot(x - rx, z - rz) < 12) return false;
      return true;
    };
    while (placed < N && guard++ < 9000) {
      const a = rnd() * Math.PI * 2, d = 30 + rnd() * 195;
      const x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h < Vale.WATER_Y + 1 || h > 27 || !clearOf(x, z)) continue;
      const s = 0.65 + rnd() * 0.7, pine = h > 13 || rnd() < 0.42;
      e.set(0, rnd() * 6.28, 0); q.setFromEuler(e);
      v.set(x, h + 1.2 * s, z); sc.set(s, s, s); m4.compose(v, q, sc); trunks.setMatrixAt(placed, m4);
      v.set(x, h + (pine ? 5.4 : 4.6) * s, z); m4.compose(v, q, sc);
      (pine ? pines : leafs).setMatrixAt(placed, m4);
      const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      (pine ? leafs : pines).setMatrixAt(placed, zero);
      Extras.circle(x, z, 0.62 * s + 0.18);
      placed++;
    }
    trunks.count = pines.count = leafs.count = placed;
    const pineCols = [new THREE.Color(0x2f6134), new THREE.Color(0x356b38), new THREE.Color(0x407a3e)];
    const leafCols = [new THREE.Color(0x3f7d38), new THREE.Color(0x4e8f42), new THREE.Color(0x5da244), new THREE.Color(0x6fae4a)];
    for (let i = 0; i < placed; i++) { pines.setColorAt(i, pineCols[i % 3]); leafs.setColorAt(i, leafCols[i % 4]); }
    pines.material = new THREE.MeshLambertMaterial({ color: 0xffffff });
    leafs.material = new THREE.MeshLambertMaterial({ color: 0xffffff });
    trunks.castShadow = pines.castShadow = leafs.castShadow = true;
    scene.add(trunks, pines, leafs);
    // Rocks and flowers for ground detail.
    const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.1, 0), mat(0x8d8578), 160);
    for (let i = 0; i < 160; i++) {
      const a = rnd() * 6.28, d = 20 + rnd() * 205, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const s = 0.5 + rnd() * 1.8;
      e.set(rnd() * 3, rnd() * 3, rnd() * 3); q.setFromEuler(e);
      v.set(x, Math.max(H(x, z), Vale.WATER_Y - 0.4) + 0.3, z); sc.set(s, s * 0.75, s);
      m4.compose(v, q, sc); rocks.setMatrixAt(i, m4);
      if (s > 1.15) Extras.circle(x, z, s * 0.95);
    }
    rocks.castShadow = true; scene.add(rocks);
    // Dense grass tufts and bushes so meadows read lush in screenshots.
    const grass = new THREE.InstancedMesh(new THREE.ConeGeometry(0.3, 0.72, 5),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), 5200);
    const gCols = [new THREE.Color(0x4c8f3c), new THREE.Color(0x5da244), new THREE.Color(0x3f7d38), new THREE.Color(0x6fae4a)];
    let gPlaced = 0, gGuard = 0;
    while (gPlaced < 5200 && gGuard++ < 26000) {
      const a = rnd() * 6.28, d = 12 + rnd() * 205, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h < Vale.WATER_Y + 0.55 || h > 26) continue;
      const s = 0.7 + rnd() * 0.9;
      e.set((rnd() - 0.5) * 0.24, rnd() * 6.28, (rnd() - 0.5) * 0.24); q.setFromEuler(e);
      v.set(x, h + 0.3 * s, z); sc.set(s, s * 0.85, s); m4.compose(v, q, sc);
      grass.setMatrixAt(gPlaced, m4); grass.setColorAt(gPlaced, gCols[gPlaced % 4]);
      gPlaced++;
    }
    grass.count = gPlaced; scene.add(grass);
    const bushes = new THREE.InstancedMesh(new THREE.SphereGeometry(1.15, 9, 7),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), 340);
    const bCols = [new THREE.Color(0x3f7d38), new THREE.Color(0x4e8f42), new THREE.Color(0x5da244)];
    let bPlaced = 0, bGuard = 0;
    while (bPlaced < 340 && bGuard++ < 6000) {
      const a = rnd() * 6.28, d = 18 + rnd() * 200, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      if (h < Vale.WATER_Y + 0.6 || h > 26 || !clearOf(x, z)) continue;
      const s = 0.6 + rnd() * 1.15;
      e.set(0, rnd() * 6.28, 0); q.setFromEuler(e);
      v.set(x, h + 0.62 * s, z); sc.set(s, s * 0.78, s); m4.compose(v, q, sc);
      bushes.setMatrixAt(bPlaced, m4); bushes.setColorAt(bPlaced, bCols[bPlaced % 3]);
      bPlaced++;
    }
    bushes.count = bPlaced; bushes.castShadow = true; scene.add(bushes);
    const flowers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.19, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffffff }), 900);
    const cols = [new THREE.Color(0xff8fab), new THREE.Color(0xffd166), new THREE.Color(0xf7f1de), new THREE.Color(0xc77dff)];
    for (let i = 0; i < 900; i++) {
      const a = rnd() * 6.28, d = 15 + rnd() * 180, x = Math.cos(a) * d, z = Math.sin(a) * d, h = H(x, z);
      m4.makeTranslation(x, h > Vale.WATER_Y + 0.6 ? h + 0.35 : -5, z);
      flowers.setMatrixAt(i, m4); flowers.setColorAt(i, cols[i % 4]);
    }
    scene.add(flowers);
  }

  function buildShards(scene) {
    return Vale.SHARDS.map((s) => {
      const y = Math.max(H(s.x, s.z), Vale.WATER_Y) + 2.1;
      const g = new THREE.Group();
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0),
        new THREE.MeshPhongMaterial({ color: 0xff9a3d, emissive: 0xcc5500, shininess: 90 }));
      gem.castShadow = true; g.add(gem);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.09, 8, 28),
        new THREE.MeshBasicMaterial({ color: 0xffc46b }));
      ring.rotation.x = Math.PI / 2.4; g.add(ring);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, 46, 14, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffb84d, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
      pillar.position.y = 21; g.add(pillar);
      const light = new THREE.PointLight(0xff9a3d, 1.1, 26); g.add(light);
      g.position.set(s.x, y, s.z);
      scene.add(g);
      return { group: g, gem, ring, x: s.x, z: s.z, place: s.place, taken: false, baseY: y };
    });
  }

  return { buildVillage, buildLighthouse, buildWindmill, buildCastle, buildHarbour, buildShrineAndFarm, buildVegetation, buildShards, tick };
})();
