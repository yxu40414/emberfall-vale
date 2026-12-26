// Emberfall Vale — collision registry and living-world extras (round 3).
// Colliders are circles {x,z,r} and oriented boxes {x,z,hw,hd,ry} in world
// space. Walls register as segments so doorways stay passable while walls,
// trees, rocks, fences and furniture block the hero, the cart and villagers.
'use strict';
const Extras = (() => {
  const colliders = [];
  const doors = [];        // {pivot, x, z, open}
  const interiors = [];    // enterable buildings: door trigger + interior scene kind
  const coins = [];
  const animals = [];
  let waterfall = null, river = null;
  const H = Vale.heightAt;
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  const box = (w, h, d, c, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; return m;
  };
  const cyl = (rt, rb, h, c, x, y, z, seg = 10) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(c));
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; return m;
  };
  const circle = (x, z, r) => colliders.push({ x, z, r });
  const obox = (x, z, hw, hd, ry = 0) => colliders.push({ x, z, hw, hd, ry });
  // Local-to-world for a building at (bx,bz) rotated ry.
  const lw = (bx, bz, ry, lx, lz) => [bx + lx * Math.cos(ry) + lz * Math.sin(ry),
                                      bz - lx * Math.sin(ry) + lz * Math.cos(ry)];

  // Push a point (px,pz) with body radius out of every collider. Two passes
  // settle corners; returns the corrected [x,z].
  function resolve(px, pz, radius) {
    let x = px, z = pz;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of colliders) {
        if (c.r !== undefined) {
          const dx = x - c.x, dz = z - c.z, rr = c.r + radius;
          const d2 = dx * dx + dz * dz;
          if (d2 < rr * rr && d2 > 1e-6) {
            const d = Math.sqrt(d2); x = c.x + dx / d * rr; z = c.z + dz / d * rr;
          } else if (d2 <= 1e-6) { x = c.x + rr; }
        } else {
          const cos = Math.cos(c.ry), sin = Math.sin(c.ry);
          const dx = x - c.x, dz = z - c.z;
          const lx = dx * cos - dz * sin, lz = dx * sin + dz * cos;
          const qx = Math.max(-c.hw, Math.min(c.hw, lx));
          const qz = Math.max(-c.hd, Math.min(c.hd, lz));
          const ex = lx - qx, ez = lz - qz, d2 = ex * ex + ez * ez;
          if (d2 < radius * radius) {
            let nx, nz;
            if (d2 > 1e-6) { const d = Math.sqrt(d2); nx = qx + ex / d * radius; nz = qz + ez / d * radius; }
            else { // centre inside the box: exit along the shallowest axis
              const ax = c.hw - Math.abs(lx), az = c.hd - Math.abs(lz);
              if (ax < az) { nx = (lx >= 0 ? c.hw + radius : -c.hw - radius); nz = lz; }
              else { nx = lx; nz = (lz >= 0 ? c.hd + radius : -c.hd - radius); }
            }
            const c2 = Math.cos(c.ry), s2 = Math.sin(c.ry);
            x = c.x + nx * c2 + nz * s2; z = c.z - nx * s2 + nz * c2;
          }
        }
      }
    }
    return [x, z];
  }

  // Register a building whose door leads to a full interior scene (built by
  // buildInterior below). The outdoor shell stays solid and roofed; stepping
  // to the door fades into the interior, stepping out fades back.
  let interiorSeq = 0;
  function registerInterior(e) {
    e.id = interiorSeq++;
    e.coinTaken = false;
    if (e.spawnX === undefined) { e.spawnX = e.x + e.outX * 2.7; e.spawnZ = e.z + e.outZ * 2.7; }
    e.spawnHeading = Math.atan2(e.outX, e.outZ);
    interiors.push(e);
    return e;
  }
  function houseName(bx, bz) {
    const P = Vale.PLACES;
    if (Math.hypot(bx - P.lighthouse.x, bz - P.lighthouse.z) < 34) return "守塔人小屋";
    if (Math.hypot(bx - P.harbour.x, bz - P.harbour.z) < 34) return '港口小屋';
    if (Math.hypot(bx - P.farm.x, bz - P.farm.z) < 30) return '麦田农舍';
    return '村中小屋';
  }

  // ---- enterable house shell + wall colliders with a door gap ------------
  // Called by Props.house for every dwelling: front wall (local +z) has a
  // 1.7 m doorway at local x=0; the door panel swings open when near, and
  // the doorway triggers the interior scene instead of a hollow shell.
  function dressHouse(g, bx, bz, ry, opts = {}) {
    const wallMat = opts.wallMat;
    // Front wall segments either side of the doorway + lintel above it.
    for (const sx of [-2.32, 2.32]) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(2.66, 4.4, 0.34), wallMat);
      seg.position.set(sx, 2.2, 2.93); seg.castShadow = seg.receiveShadow = true; g.add(seg);
      const [wx, wz] = lw(bx, bz, ry, sx, 2.93); obox(wx, wz, 1.33, 0.2, ry);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.98, 1.5, 0.34), wallMat);
    lintel.position.set(0, 3.65, 2.93); lintel.castShadow = true; g.add(lintel);
    // Back + side wall colliders (visual walls already exist as one box,
    // hidden by Props in favour of these segments).
    let [wx, wz] = lw(bx, bz, ry, 0, -2.93); obox(wx, wz, 3.5, 0.2, ry);
    for (const sx of [-3.43, 3.43]) { [wx, wz] = lw(bx, bz, ry, sx, 0); obox(wx, wz, 0.2, 3.0, ry); }
    // Swinging door on a hinge at the left jamb.
    const pivot = new THREE.Group(); pivot.position.set(-0.82, 0, 2.93);
    const door = box(1.6, 2.85, 0.14, 0x6d4a2a, 0.8, 1.43, 0);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    knob.position.set(1.42, 1.45, 0.14);
    pivot.add(door, knob); g.add(pivot);
    const [dx, dz] = lw(bx, bz, ry, 0, 2.93);
    doors.push({ pivot, x: dx, z: dz, open: 0 });
    // The room itself is a separate interior scene (see buildInterior):
    // no furniture in the outdoor shell, no hidden roof, no dollhouse view.
    registerInterior({
      x: dx, z: dz, outX: Math.sin(ry), outZ: Math.cos(ry), kind: 'cottage',
      name: houseName(bx, bz), coin: !!opts.coin, rug: opts.rug, blanket: opts.blanket,
      npc: (interiors.length % 2 === 0),
    });
  }

  function addCoin(parent, x, y, z) {
    const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18),
      new THREE.MeshPhongMaterial({ color: 0xffd166, emissive: 0x996600, shininess: 120 }));
    coin.rotation.x = Math.PI / 2; coin.position.set(x, y, z); coin.castShadow = true;
    parent.add(coin);
    const wp = new THREE.Vector3(); coin.getWorldPosition(wp);
    coins.push({ mesh: coin, x: wp.x, z: wp.z, taken: false, baseY: y, local: parent !== undefined && parent.type === 'Group' });
    return coin;
  }
  function worldCoin(scene, x, z) {
    const y = Math.max(H(x, z), Vale.WATER_Y) + 1.25;
    const holder = new THREE.Group(); holder.position.set(x, y, z); scene.add(holder);
    const coin = addCoin(holder, 0, 0, 0);
    const c = coins[coins.length - 1]; c.x = x; c.z = z; c.baseY = y; c.holder = holder;
    return coin;
  }

  // ---- interior scenes ---------------------------------------------------
  // Each enterable building fades into a complete room: plank floor, walls,
  // beamed ceiling, glowing windows, fireplace, furniture, an occupant and
  // (in some homes) a golden coin. Rooms are cached per kind and recoloured
  // per house. Local colliders keep the hero out of the furniture.
  const interiorCache = {};
  const INTERIOR_STYLE = {
    cottage: { W: 11, D: 8.4, wall: 0xf0dfc0, wains: 0x8a6238, floor: 0x9a6b3a, npc: [0x7a4a8a, 0x5a3570],
      line: '“小心别踩到猫，旅人——炉火正暖，累了就歇歇。”' },
    keeper: { W: 9.4, D: 9.4, wall: 0xd9d2c2, wains: 0x51627e, floor: 0x7d5a34, npc: [0xc94f4f, 0x8a3b2e],
      line: '守塔人塞拉: “海图、灯油、备用灯芯——灯塔需要的都在这儿。”' },
    barn: { W: 13, D: 9.4, wall: 0xc9a06a, wains: 0x7a4a28, floor: 0xa87f46, npc: [0xb5502f, 0x7a3a22],
      line: '农夫托宾: “干草、工具和收成都在这儿——别吵醒母鸡。”' },
    mill: { W: 10, D: 10, wall: 0xe6d7b8, wains: 0x6d4a2a, floor: 0x8f683c, npc: [0x53a05a, 0x35703c],
      line: '磨坊主安娜: “风帆转，石磨碾，村里人就有饭吃。”' },
    hall: { W: 26, D: 17, wall: 0xb8ac98, wains: 0x5d4a3a, floor: 0x6e5233, npc: [0x51627e, 0x33404d],
      line: '管家罗文: “鸦堡大厅已经备好，就等灯塔庆典了。”' },
  };
  // ---- 鸦堡大厅: a proper castle hall, not a cottage with banners -------
  // Stone tile floor, red carpet, pillared nave, throne dais, great
  // fireplace, tapestries, chandeliers, feast tables, and a staircase up
  // to a balcony treasure vault (brass key by the fireplace, chest above).
  function buildCastleInterior(entry) {
    let room = interiorCache.hall;
    if (!room) {
      const W = 26, D = 17, Hh = 7.4;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x1d1712);
      scene.add(new THREE.HemisphereLight(0xffe2b8, 0x4a3a2c, 0.62));
      const moon = new THREE.DirectionalLight(0xbfd4ff, 0.35);
      moon.position.set(8, 12, -6); scene.add(moon);
      const collidersLocal = [];
      const solid = (x, z, hw, hd) => collidersLocal.push({ x, z, hw, hd });
      const B = (w, h, d, c, x, y, z, ry = 0) => { const m = box(w, h, d, c, x, y, z, ry); m.castShadow = false; scene.add(m); return m; };
      const C = (rt, rb, h, c, x, y, z, seg = 12) => { const m = cyl(rt, rb, h, c, x, y, z, seg); m.castShadow = false; scene.add(m); return m; };
      const gold = new THREE.MeshPhongMaterial({ color: 0xffd166, emissive: 0x775500, shininess: 120 });
      // Checker stone floor + red carpet aisle to the throne.
      for (let ix = 0; ix < 13; ix++) for (let iz = 0; iz < 9; iz++)
        B(2, 0.18, 1.9, (ix + iz) % 2 ? 0x8d8272 : 0x776c5c, -12 + ix * 2, -0.09, -7.6 + iz * 1.9);
      B(3.4, 0.07, 13.5, 0x8a2f2b, 0, 0.04, 0.6);
      B(3.9, 0.05, 13.9, 0xd9a441, 0, 0.02, 0.6);
      for (let i = 0; i < 7; i++) {
        const dia = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0),
          new THREE.MeshBasicMaterial({ color: 0xffd98a }));
        dia.scale.set(1, 0.18, 1); dia.position.set(0, 0.1, 6 - i * 1.9); scene.add(dia);
      }
      // Stone walls with pilasters, arched glowing windows, tapestries.
      B(W, Hh, 0.4, 0x9a8f7c, 0, Hh / 2, -D / 2);
      B(0.4, Hh, D, 0x938873, -W / 2, Hh / 2, 0);
      B(0.4, Hh, D, 0x938873, W / 2, Hh / 2, 0);
      const segW = (W - 2.2) / 2;
      B(segW, Hh, 0.4, 0x9a8f7c, -(1.1 + segW / 2), Hh / 2, D / 2);
      B(segW, Hh, 0.4, 0x9a8f7c, 1.1 + segW / 2, Hh / 2, D / 2);
      B(2.2, Hh - 3.4, 0.4, 0x9a8f7c, 0, 3.4 + (Hh - 3.4) / 2, D / 2);
      const doorPanel = B(2.0, 3.4, 0.18, 0x4a3220, 0, 1.7, D / 2 + 0.06);
      for (const s of [-1, 1]) {
        B(0.28, 3.6, 0.5, 0x6d5a40, s * 1.18, 1.8, D / 2);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.05, 7, 16), gold);
        ring.position.set(s * 0.55, 1.7, D / 2 - 0.12); scene.add(ring);
      }
      B(2.8, 0.34, 0.55, 0x6d5a40, 0, 3.58, D / 2);
      // Vaulted ceiling beams + hanging banners.
      for (let i = -2; i <= 2; i++) B(0.42, 0.5, D, 0x4a3421, i * 5.2, Hh - 0.25, 0);
      B(W, 0.3, D, 0x5d4a38, 0, Hh + 0.12, 0);
      function tapestry(x, y, z, ry, col, emblemCol) {
        const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
        const cloth = box(2.5, 4.4, 0.09, col, 0, 0, 0); cloth.castShadow = false; g.add(cloth);
        const trim = box(2.7, 0.24, 0.12, 0xd9a441, 0, 2.28, 0); trim.castShadow = false; g.add(trim);
        const trim2 = box(2.7, 0.24, 0.12, 0xd9a441, 0, -2.28, 0); trim2.castShadow = false; g.add(trim2);
        const em = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0),
          new THREE.MeshBasicMaterial({ color: emblemCol }));
        em.scale.z = 0.22; em.position.set(0, 0.65, 0.1); g.add(em);
        const crow = box(1.15, 0.28, 0.08, emblemCol, 0, -0.85, 0.08); crow.castShadow = false; g.add(crow);
        scene.add(g); return g;
      }
      tapestry(-5.6, 4.15, -D / 2 + 0.32, 0, 0x8a2f2b, 0xffd98a);
      tapestry(5.6, 4.15, -D / 2 + 0.32, 0, 0x33455e, 0xffd98a);
      tapestry(-W / 2 + 0.32, 4.15, 3.4, Math.PI / 2, 0x33455e, 0xf3e5c8);
      tapestry(W / 2 - 0.32, 4.15, 6.2, -Math.PI / 2, 0x8a2f2b, 0xf3e5c8);
      // Tall arched windows (glowing panes + mullions) on both side walls.
      function tallWindow(x, z, ry) {
        const g = new THREE.Group(); g.position.set(x, 4.5, z); g.rotation.y = ry;
        const pane = new THREE.Mesh(new THREE.BoxGeometry(1.7, 3.9, 0.08),
          new THREE.MeshBasicMaterial({ color: 0xffe0a0 }));
        g.add(pane);
        const arch = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 16, 1, false, 0, Math.PI),
          new THREE.MeshBasicMaterial({ color: 0xffe0a0 }));
        arch.rotation.x = Math.PI / 2; arch.rotation.z = Math.PI / 2; arch.position.y = 1.95; g.add(arch);
        for (const [w, h, fx, fy] of [[1.95, 0.2, 0, 2.0], [1.95, 0.2, 0, -2.0], [0.2, 4.2, -0.92, 0], [0.2, 4.2, 0.92, 0], [0.1, 3.9, 0, 0], [1.7, 0.1, 0, 0.7], [1.7, 0.1, 0, -0.7]]) {
          const m = box(w, h, 0.14, 0x4a3421, fx, fy, 0.06); m.castShadow = false; g.add(m);
        }
        scene.add(g);
      }
      tallWindow(-W / 2 + 0.3, -3.6, Math.PI / 2);
      tallWindow(-W / 2 + 0.3, 6.4, Math.PI / 2);
      tallWindow(W / 2 - 0.3, 1.2, -Math.PI / 2);
      // Pillared nave with capitals and torch sconces.
      const torchFlames = [];
      for (const sx of [-7.6, 7.6]) for (const pz of [-3.6, 0.6, 4.8]) {
        C(0.62, 0.78, Hh - 0.8, 0xa79c8c, sx, (Hh - 0.8) / 2, pz, 14);
        B(1.75, 0.5, 1.75, 0x8d8272, sx, 0.25, pz);
        B(1.75, 0.55, 1.75, 0x8d8272, sx, Hh - 1.05, pz);
        solid(sx, pz, 0.85, 0.85);
        const tx = sx + (sx < 0 ? 0.85 : -0.85);
        C(0.09, 0.13, 0.85, 0x3d2817, tx, 3.15, pz, 7);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.85, 8),
          new THREE.MeshBasicMaterial({ color: 0xffa63d }));
        flame.position.set(tx, 3.85, pz); scene.add(flame); torchFlames.push(flame);
        const tl = new THREE.PointLight(0xff9a3d, 0.55, 13, 1.4);
        tl.position.set(tx, 4.0, pz); scene.add(tl);
      }
      // Throne dais: steps, high-backed throne, crow banner, braziers.
      B(8.6, 0.3, 3.4, 0x8d8272, 0, 0.15, -6.55);
      B(7.2, 0.3, 2.7, 0x9a8f7c, 0, 0.45, -6.85);
      B(5.6, 0.3, 2.1, 0xa79c8c, 0, 0.75, -7.1);
      B(3.2, 0.09, 3.0, 0x8a2f2b, 0, 0.94, -6.8);
      const throne = new THREE.Group(); throne.position.set(0, 0.9, -7.35); scene.add(throne);
      const tAdd = (m) => { m.castShadow = false; throne.add(m); return m; };
      tAdd(box(1.9, 0.55, 1.5, 0x6d2f2b, 0, 0.75, 0.25));
      tAdd(box(1.7, 3.6, 0.4, 0x4a3421, 0, 2.35, -0.5));
      tAdd(box(1.35, 2.9, 0.18, 0x8a2f2b, 0, 2.3, -0.26));
      for (const s of [-1, 1]) {
        tAdd(box(0.34, 1.15, 1.45, 0x4a3421, s * 1.02, 1.25, 0.25));
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.27, 12, 9), gold);
        orb.position.set(s * 1.02, 1.98, 0.85); throne.add(orb);
        tAdd(cyl(0.14, 0.18, 4.3, 0x6d4a2a, s * 1.0, 2.15, -0.55, 9));
        const finial = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.85, 9), gold);
        finial.position.set(s * 1.0, 4.72, -0.55); throne.add(finial);
      }
      const crownEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0),
        new THREE.MeshBasicMaterial({ color: 0xffd98a }));
      crownEmblem.scale.z = 0.3; crownEmblem.position.set(0, 3.55, -0.12); throne.add(crownEmblem);
      solid(0, -7.3, 1.35, 0.85);
      for (const s of [-1, 1]) {
        C(0.55, 0.38, 1.25, 0x3d3d44, s * 3.1, 1.5, -6.1, 10);
        const bf = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.15, 8),
          new THREE.MeshBasicMaterial({ color: 0xff9a3d }));
        bf.position.set(s * 3.1, 2.62, -6.1); scene.add(bf); torchFlames.push(bf);
        const bl = new THREE.PointLight(0xff9a3d, 0.8, 15, 1.3);
        bl.position.set(s * 3.1, 3.0, -6.1); scene.add(bl);
        solid(s * 3.1, -6.1, 0.62, 0.62);
      }
      // Great fireplace on the left wall: stone surround, mantel, fire.
      const fx = -W / 2 + 0.95;
      B(1.7, 4.6, 5.2, 0x7d7466, fx, 2.3, -1.2);
      B(1.15, 2.3, 3.1, 0x241a12, fx + 0.45, 1.2, -1.2);
      B(2.0, 0.34, 5.8, 0x6d4a2a, fx + 0.15, 3.55, -1.2);
      B(1.9, 0.22, 5.6, 0x8d8272, fx + 0.35, 0.11, -1.2);
      for (const s of [-0.8, 0, 0.8]) {
        const log = C(0.19, 0.19, 1.9, 0x4a3220, fx + 0.75, 0.42, -1.2 + s * 0.7, 8);
        log.rotation.x = Math.PI / 2; log.rotation.z = s * 0.35;
      }
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.0, 9),
        new THREE.MeshBasicMaterial({ color: 0xff8a2a }));
      fire.position.set(fx + 0.8, 1.35, -1.2); scene.add(fire);
      const fire2 = new THREE.Mesh(new THREE.ConeGeometry(0.52, 1.45, 9),
        new THREE.MeshBasicMaterial({ color: 0xffd166 }));
      fire2.position.set(fx + 0.88, 1.12, -0.85); scene.add(fire2);
      const fireLight = new THREE.PointLight(0xff9a3d, 1.7, 24, 1.25);
      fireLight.position.set(fx + 2.2, 2.4, -1.2); scene.add(fireLight);
      solid(fx, -1.2, 1.0, 2.75);
      // Mantel dressing: candlesticks, shield, portrait of the old lord.
      for (const s of [-1, 1]) {
        C(0.07, 0.12, 0.75, 0xffd98a, fx + 0.25, 4.1, -1.2 + s * 2.25, 8);
        const cf = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 7),
          new THREE.MeshBasicMaterial({ color: 0xffc978 }));
        cf.position.set(fx + 0.25, 4.68, -1.2 + s * 2.25); scene.add(cf); torchFlames.push(cf);
      }
      const shield = C(0.95, 0.95, 0.14, 0x33455e, fx + 0.95, 5.35, -1.2, 18);
      shield.rotation.z = Math.PI / 2;
      const shieldEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0),
        new THREE.MeshBasicMaterial({ color: 0xffd98a }));
      shieldEmblem.scale.x = 0.25; shieldEmblem.position.set(fx + 1.06, 5.35, -1.2); scene.add(shieldEmblem);
      // Two long feast tables with benches, goblets, roast and candles.
      const pickups = [];
      function addPickup(kind, x, y, z, label) {
        const g = new THREE.Group(); g.position.set(x, y, z); scene.add(g);
        let mesh;
        if (kind === 'key') {
          mesh = new THREE.Group();
          const bow = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 8, 18), gold); mesh.add(bow);
          const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.95, 8), gold);
          shaft.position.y = -0.68; mesh.add(shaft);
          const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.1), gold);
          tooth.position.set(0.17, -1.02, 0); mesh.add(tooth);
          const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.1), gold);
          tooth2.position.set(0.13, -0.8, 0); mesh.add(tooth2);
          const glow = new THREE.PointLight(0xffd166, 0.8, 7, 1.4); g.add(glow);
        } else if (kind === 'gem') {
          mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0),
            new THREE.MeshPhongMaterial({ color: 0x7fe0c3, emissive: 0x1d7a5e, shininess: 140 }));
        } else {
          mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18), gold);
          mesh.rotation.x = Math.PI / 2;
        }
        g.add(mesh);
        const pk = { kind, x, y, z, label, group: g, mesh, taken: false, baseY: y };
        pickups.push(pk); return pk;
      }
      for (const sx of [-4.7, 4.7]) {
        B(2.1, 0.2, 7.6, 0x6d4a2a, sx, 1.12, 0.8);
        for (const lz of [-2.6, 0.8, 4.0]) B(1.8, 1.05, 0.34, 0x4a3421, sx, 0.55, lz);
        for (const bx of [sx - 1.65, sx + 1.65]) {
          B(0.62, 0.16, 7.2, 0x7a5230, bx, 0.68, 0.8);
          for (const lz of [-2.2, 3.8]) B(0.5, 0.62, 0.3, 0x4a3421, bx, 0.32, lz);
          solid(bx, 0.8, 0.42, 3.7);
        }
        solid(sx, 0.8, 1.18, 3.9);
        for (let i = 0; i < 4; i++) {
          const gz = -2.2 + i * 1.95;
          C(0.17, 0.09, 0.4, 0xffd166, sx + (i % 2 ? 0.55 : -0.55), 1.43, gz, 9);
          C(0.34, 0.24, 0.14, 0xf3e5c8, sx + (i % 2 ? -0.5 : 0.5), 1.3, gz + 0.55, 10);
        }
        const roast = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 9), mat(0xa85a32));
        roast.scale.set(0.9, 0.72, 1.5); roast.position.set(sx, 1.55, 0.8); scene.add(roast);
        for (const cz of [-1.4, 3.0]) {
          C(0.12, 0.17, 0.7, 0xffd98a, sx, 1.58, cz, 8);
          const cf = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.45, 7),
            new THREE.MeshBasicMaterial({ color: 0xffc978 }));
          cf.position.set(sx, 2.12, cz); scene.add(cf); torchFlames.push(cf);
        }
      }
      // Chandeliers: iron rings, candles, chains, warm light.
      const lanterns = [];
      for (const cz of [-3.4, 1.2, 5.4]) {
        const g = new THREE.Group(); g.position.set(0, Hh - 0.35, cz); scene.add(g);
        const chain = cyl(0.045, 0.045, 1.7, 0x3d3d44, 0, -0.85, 0, 6); chain.castShadow = false; g.add(chain);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.11, 8, 28), mat(0x3d3d44));
        ring.rotation.x = Math.PI / 2; ring.position.y = -1.75; g.add(ring);
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2, cx = Math.cos(a) * 1.55, czz = Math.sin(a) * 1.55;
          const candle = cyl(0.09, 0.11, 0.55, 0xf3e5c8, cx, -1.45, czz, 7); candle.castShadow = false; g.add(candle);
          const cf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.42, 7),
            new THREE.MeshBasicMaterial({ color: 0xffc978 }));
          cf.position.set(cx, -0.98, czz); g.add(cf); torchFlames.push(cf);
        }
        const cl = new THREE.PointLight(0xffc978, 0.95, 19, 1.25);
        cl.position.y = -1.5; g.add(cl);
        lanterns.push(g);
      }
      // Staircase up the right wall to the balcony treasure vault.
      const stairTopY = 2.7;
      for (let i = 0; i < 12; i++) {
        const t = i / 11, sz = 4.9 - t * 9.6, sy = 0.22 + t * (stairTopY - 0.22);
        B(2.7, 0.34, 1.05, i % 2 ? 0x9a8f7c : 0x8d8272, 11.15, sy - 0.17, sz);
        B(2.7, 0.08, 1.05, 0x8a2f2b, 11.15, sy + 0.03, sz);
      }
      // Balcony platform (back-right) with railing and support pillars.
      B(6.4, 0.42, 3.9, 0x8d8272, 9.75, stairTopY - 0.21, -6.55);
      B(6.4, 0.09, 3.9, 0x6d4a2a, 9.75, stairTopY + 0.04, -6.55);
      for (const [px, pz] of [[7.0, -4.95], [7.0, -8.05], [12.35, -4.95]])
        C(0.42, 0.55, stairTopY, 0xa79c8c, px, stairTopY / 2, pz, 12);
      // Railings: stair west side + balcony front/side (gap where stairs land).
      for (let i = 0; i < 9; i++) {
        const t = i / 8, rz = 4.2 - t * 8.6, ry2 = 0.55 + t * (stairTopY - 0.3);
        B(0.14, 1.05, 0.14, 0x4a3421, 9.72, ry2 + 0.45, rz);
      }
      const rail = B(0.16, 0.16, 9.4, 0x6d4a2a, 9.72, 2.15, -0.1); rail.rotation.x = 0.245;
      solid(9.72, -0.35, 0.2, 4.35);                       // stair side wall
      for (let i = 0; i < 4; i++) B(0.14, 1.0, 0.14, 0x4a3421, 6.85 + i * 0.95, stairTopY + 0.5, -4.72);
      B(3.1, 0.16, 0.16, 0x6d4a2a, 8.25, stairTopY + 1.02, -4.72);
      solid(8.25, -4.72, 1.6, 0.2);                        // balcony front rail
      for (let i = 0; i < 4; i++) B(0.14, 1.0, 0.14, 0x4a3421, 6.68, stairTopY + 0.5, -5.2 - i * 0.95);
      B(0.16, 0.16, 3.6, 0x6d4a2a, 6.68, stairTopY + 1.02, -6.55);
      solid(6.68, -6.55, 0.2, 1.85);                       // balcony side rail
      // Vault dressing: gold piles, gem bowls, armour stands, chest.
      for (const [gx, gz, s] of [[8.0, -7.7, 1.15], [11.9, -5.5, 0.85], [7.6, -5.6, 0.7]]) {
        const pile = new THREE.Mesh(new THREE.ConeGeometry(s, s * 0.62, 14), gold);
        pile.position.set(gx, stairTopY + s * 0.3, gz); scene.add(pile);
        solid(gx, gz, s * 0.85, s * 0.85);
      }
      for (const [ax, az] of [[12.15, -7.9], [7.15, -7.95]]) {
        C(0.1, 0.14, 2.5, 0x4a3421, ax, stairTopY + 1.25, az, 7);
        B(0.95, 1.25, 0.55, 0xb8bcc4, ax, stairTopY + 1.75, az);
        const helm = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 9), mat(0xc9ced8));
        helm.position.set(ax, stairTopY + 2.75, az); scene.add(helm);
        B(0.14, 0.7, 0.5, 0xc94f4f, ax, stairTopY + 3.25, az);
        solid(ax, az, 0.55, 0.55);
      }
      const chestG = new THREE.Group(); chestG.position.set(10.1, stairTopY + 0.08, -7.55); scene.add(chestG);
      const chestBase = box(2.1, 1.05, 1.35, 0x6d4a2a, 0, 0.55, 0); chestBase.castShadow = false; chestG.add(chestBase);
      for (const bx of [-0.85, 0, 0.85]) {
        const band = box(0.24, 1.12, 1.42, 0x3d3d44, bx, 0.56, 0); band.castShadow = false; chestG.add(band);
      }
      const lidPivot = new THREE.Group(); lidPivot.position.set(0, 1.08, -0.67); chestG.add(lidPivot);
      const lid = box(2.15, 0.55, 1.4, 0x7a5230, 0, 0.27, 0.67); lid.castShadow = false; lidPivot.add(lid);
      const lidBand = box(0.26, 0.6, 1.46, 0xffd166, 0, 0.27, 0.67); lidBand.castShadow = false; lidPivot.add(lidBand);
      const lock = box(0.42, 0.52, 0.16, 0xffd166, 0, 0.92, 0.72); lock.castShadow = false; chestG.add(lock);
      const chestGlow = new THREE.PointLight(0xffd166, 0, 9, 1.3);
      chestGlow.position.set(0, 1.7, 0.4); chestG.add(chestGlow);
      solid(10.1, -7.55, 1.18, 0.8);
      const chest = { x: 10.1, z: -7.55, y: stairTopY, group: chestG, lidPivot, glow: chestGlow, opened: false, label: '鸦堡宝库宝箱' };
      // Pickups: brass key on the mantel, gems and coins to explore for.
      addPickup('key', fx + 0.35, 4.35, -1.2, '黄铜钥匙');
      addPickup('gem', -4.7, 1.95, 0.8, '湖光宝石');
      addPickup('gem', 4.7, 1.95, 0.8, '湖光宝石');
      addPickup('coin', 2.6, 1.55, -6.3, '金币');
      addPickup('coin', -2.6, 1.55, -6.3, '金币');
      addPickup('gem', 11.9, stairTopY + 1.25, -5.5, '湖光宝石');
      // Bookshelves + scroll desk in the left-front corner (library nook).
      B(4.6, 3.6, 0.6, 0x4a3421, -9.8, 1.8, 7.95);
      for (let r = 0; r < 3; r++) for (let i = 0; i < 11; i++)
        B(0.3, 0.85, 0.42, [0xc94f4f, 0x4f7fc9, 0x53a05a, 0xe8a33d, 0x7a4a8a][(i + r) % 5],
          -11.7 + i * 0.39, 0.95 + r * 1.1, 7.62);
      solid(-9.8, 7.95, 2.4, 0.5);
      B(2.6, 0.16, 1.4, 0x6d4a2a, -9.6, 1.08, 5.9);
      B(2.2, 0.06, 1.1, 0xf3e5c8, -9.6, 1.2, 5.9);
      solid(-9.6, 5.9, 1.4, 0.8);
      // Steward 罗文 by the throne.
      const npc = Player.makePerson({ tunic: 0x33455e, cloak: 0x8a2f2b, hair: 0x2e2018 });
      npc.group.scale.setScalar(0.94);
      npc.group.position.set(4.15, 0.9, -6.35);
      npc.group.rotation.y = -0.5;
      scene.add(npc.group);
      solid(4.15, -6.35, 0.5, 0.5);
      const coinDummy = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.01, 4), gold);
      coinDummy.visible = false; coinDummy.position.set(0, -5, 0); scene.add(coinDummy);
      const catDummy = new THREE.Group(); scene.add(catDummy);
      function floorHeight(x, z) {
        if (x > 6.55 && z < -4.55) return stairTopY;                    // balcony
        if (x > 9.55 && z <= 5.35 && z >= -4.9)                        // staircase ramp
          return Math.max(0, Math.min(stairTopY, (5.35 - z) / 10.25 * stairTopY));
        if (Math.abs(x) < 4.3 && z < -4.85) return z < -6.9 ? 0.9 : z < -5.9 ? 0.6 : 0.3;  // dais steps
        return 0;
      }
      room = { scene, kind: 'hall', W, D, H: Hh, collidersLocal, npc, coin: coinDummy,
        fire, fire2, fireLight, lanterns, rugMat: mat(0x8a2f2b), blanketMat: mat(0x33455e),
        cat: catDummy, line: '管家罗文：“鸦堡大厅——王座、壁炉、宴席都在。楼梯上是宝库，黄铜钥匙在壁炉台上，别告诉别人。”',
        doorPanel, pickups, chest, floorHeight, torchFlames };
      interiorCache.hall = room;
    }
    room.npc.group.visible = entry.npc !== false;
    room.coin.visible = false;
    room.entry = entry;
    return room;
  }
  function buildInterior(entry) {
    if (entry.kind === 'hall') return buildCastleInterior(entry);
    const kind = entry.kind, st = INTERIOR_STYLE[kind] || INTERIOR_STYLE.cottage;
    let room = interiorCache[kind];
    if (!room) {
      const { W, D } = st, Hh = 4.7;
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x2a1f16);
      scene.add(new THREE.HemisphereLight(0xffe6c0, 0x5a4632, 0.72));
      const sunIn = new THREE.DirectionalLight(0xffd9a8, 0.5);
      sunIn.position.set(-6, 9, -8); scene.add(sunIn);
      const collidersLocal = [];
      const solid = (x, z, hw, hd) => collidersLocal.push({ x, z, hw, hd });
      const B = (w, h, d, c, x, y, z, ry = 0) => { const m = box(w, h, d, c, x, y, z, ry); m.castShadow = false; scene.add(m); return m; };
      const C = (rt, rb, h, c, x, y, z, seg = 10) => { const m = cyl(rt, rb, h, c, x, y, z, seg); m.castShadow = false; scene.add(m); return m; };
      // Plank floor with alternating shades.
      for (let i = 0; i < 12; i++)
        B(W, 0.18, D / 12, i % 2 ? st.floor : new THREE.Color(st.floor).multiplyScalar(0.88).getHex(),
          0, -0.09, -D / 2 + D / 24 + i * D / 12);
      // Walls: back, sides, front with a framed door.
      B(W, Hh, 0.32, st.wall, 0, Hh / 2, -D / 2);
      B(0.32, Hh, D, st.wall, -W / 2, Hh / 2, 0);
      B(0.32, Hh, D, st.wall, W / 2, Hh / 2, 0);
      const segW = (W - 1.9) / 2;
      B(segW, Hh, 0.32, st.wall, -(0.95 + segW / 2), Hh / 2, D / 2);
      B(segW, Hh, 0.32, st.wall, 0.95 + segW / 2, Hh / 2, D / 2);
      B(1.9, Hh - 3.0, 0.32, st.wall, 0, 3.0 + (Hh - 3.0) / 2, D / 2);
      const doorPanel = B(1.7, 3.0, 0.16, 0x6d4a2a, 0, 1.5, D / 2 + 0.05);
      B(0.18, 3.1, 0.4, 0x5d3d22, -0.98, 1.55, D / 2);
      B(0.18, 3.1, 0.4, 0x5d3d22, 0.98, 1.55, D / 2);
      B(2.15, 0.2, 0.4, 0x5d3d22, 0, 3.12, D / 2);
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd98a }));
      knob.position.set(0.62, 1.5, D / 2 - 0.08); scene.add(knob);
      // Wainscot + skirting so walls read finished, not hollow.
      B(W - 0.3, 1.05, 0.1, st.wains, 0, 0.53, -D / 2 + 0.2);
      B(0.1, 1.05, D - 0.3, st.wains, -W / 2 + 0.2, 0.53, 0);
      B(0.1, 1.05, D - 0.3, st.wains, W / 2 - 0.2, 0.53, 0);
      // Beamed pitched ceiling.
      for (const s of [-1, 1]) {
        const ceil = B(W, 0.16, D / 2 + 0.7, 0xe8d9b8, 0, Hh + 0.72, s * D / 4);
        ceil.rotation.x = -s * 0.34;
      }
      for (let i = -2; i <= 2; i++) B(0.3, 0.34, D, 0x5d3d22, i * W / 5, Hh - 0.05, 0);
      B(W, 0.36, 0.36, 0x5d3d22, 0, Hh + 0.55, 0);
      // Glowing windows with frames, cross bars and curtains.
      function window_(x, y, z, ry) {
        const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry;
        const pane = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.6, 0.08),
          new THREE.MeshBasicMaterial({ color: 0xffdf94 }));
        g.add(pane);
        const fr = (w, h, d, fx, fy) => { const m = box(w, h, d, 0x5d3d22, fx, fy, 0.05); m.castShadow = false; g.add(m); };
        fr(1.55, 0.16, 0.14, 0, 0.88); fr(1.55, 0.16, 0.14, 0, -0.88);
        fr(0.16, 1.9, 0.14, -0.78, 0); fr(0.16, 1.9, 0.14, 0.78, 0);
        fr(0.09, 1.6, 0.1, 0, 0); fr(1.35, 0.09, 0.1, 0, 0);
        for (const s of [-1, 1]) {
          const cur = box(0.42, 1.95, 0.08, kind === 'hall' ? 0x8a3b2e : 0xc94f4f, s * 0.92, 0, 0.1);
          cur.castShadow = false; g.add(cur);
        }
        scene.add(g);
      }
      window_(-W / 4 - 0.6, 2.85, -D / 2 + 0.22, 0);
      window_(W / 4 + 0.6, 2.85, -D / 2 + 0.22, 0);
      window_(W / 2 - 0.22, 2.85, 1.2, -Math.PI / 2);
      // Rug (recoloured per house) + a sleeping cat.
      const rugMat = mat(0xa8432f);
      const rug = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.07, 3.2), rugMat);
      rug.position.set(0, 0.04, 0.5); rug.receiveShadow = true; scene.add(rug);
      B(4.9, 0.05, 3.5, 0xe8d9b8, 0, 0.02, 0.5);
      const cat = new THREE.Group();
      const catBody = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mat(0xe8a33d));
      catBody.scale.set(1.25, 0.55, 0.9); catBody.position.y = 0.22; cat.add(catBody);
      const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.27, 10, 8), mat(0xe8a33d));
      catHead.position.set(0.48, 0.3, 0.1); cat.add(catHead);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.22, 5), mat(0xd98a2a));
        ear.position.set(0.42, 0.56, 0.1 + s * 0.15); cat.add(ear);
      }
      cat.position.set(1.5, 0.05, 1.35); cat.rotation.y = 0.7; scene.add(cat);
      // Fireplace on the left wall with animated fire.
      const fx = -W / 2 + 0.62;
      B(1.05, 3.1, 2.5, 0x8d8272, fx, 1.55, -1.1);
      B(0.7, 1.35, 1.45, 0x2b2118, fx + 0.3, 0.72, -1.1);
      B(1.25, 0.22, 2.8, 0x6d4a2a, fx + 0.08, 2.28, -1.1);
      for (const s of [-0.35, 0.3]) {
        const log = C(0.13, 0.13, 1.05, 0x5d3d22, fx + 0.42, 0.3, -1.1 + s, 7);
        log.rotation.x = Math.PI / 2; log.rotation.z = s;
      }
      const fire = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.25, 8),
        new THREE.MeshBasicMaterial({ color: 0xff9a3d }));
      fire.position.set(fx + 0.45, 0.85, -1.1); scene.add(fire);
      const fire2 = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.85, 8),
        new THREE.MeshBasicMaterial({ color: 0xffd166 }));
      fire2.position.set(fx + 0.5, 0.72, -0.95); scene.add(fire2);
      const fireLight = new THREE.PointLight(0xff9a3d, 1.25, 17, 1.2);
      fireLight.position.set(fx + 1.3, 1.7, -1.1); scene.add(fireLight);
      solid(fx, -1.1, 0.72, 1.4);
      // Table with chairs, candle and supper.
      const tx = -1.15, tz = -0.7;
      B(2.7, 0.16, 1.5, 0x7a4a28, tx, 1.06, tz);
      for (const [lx, lz] of [[-1.2, -0.6], [1.2, -0.6], [-1.2, 0.6], [1.2, 0.6]])
        B(0.17, 1.02, 0.17, 0x5d3d22, tx + lx, 0.52, tz + lz);
      for (const [cx2, cz2, ry] of [[tx, tz + 1.25, Math.PI], [tx - 1.95, tz, Math.PI / 2], [tx + 1.95, tz, -Math.PI / 2]]) {
        const chair = new THREE.Group(); chair.position.set(cx2, 0, cz2); chair.rotation.y = ry;
        const seat = box(0.68, 0.12, 0.68, 0x8a6238, 0, 0.64, 0); seat.castShadow = false; chair.add(seat);
        const backr = box(0.68, 0.95, 0.12, 0x8a6238, 0, 1.12, -0.3); backr.castShadow = false; chair.add(backr);
        scene.add(chair); solid(cx2, cz2, 0.42, 0.42);
      }
      solid(tx, tz, 1.45, 0.85);
      C(0.15, 0.19, 0.52, 0xffd98a, tx - 0.7, 1.42, tz, 8);
      const candleLight = new THREE.PointLight(0xffc978, 0.6, 10, 1.2);
      candleLight.position.set(tx - 0.7, 1.95, tz); scene.add(candleLight);
      for (const [bx2, bz2] of [[tx + 0.45, tz - 0.3], [tx + 0.95, tz + 0.35]]) {
        C(0.3, 0.2, 0.2, 0xf3e5c8, bx2, 1.24, bz2, 10);
        const stew = new THREE.Mesh(new THREE.SphereGeometry(0.24, 9, 6), mat(0xc96a2e));
        stew.scale.y = 0.45; stew.position.set(bx2, 1.34, bz2); scene.add(stew);
      }
      const bread = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 7), mat(0xd9a45a));
      bread.scale.set(1.5, 0.62, 0.85); bread.position.set(tx + 0.1, 1.3, tz + 0.42); scene.add(bread);
      // Bed in the back-right corner (blanket recoloured per house).
      const bedX = W / 2 - 1.35, bedZ = -D / 2 + 2.05;
      const blanketMat = mat(0x4f7fc9);
      if (kind !== 'barn') {
        B(1.9, 0.55, 3.6, 0x6d4a2a, bedX, 0.42, bedZ);
        B(1.75, 0.34, 3.45, 0xf3e5c8, bedX, 0.82, bedZ);
        const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.22, 2.3), blanketMat);
        blanket.position.set(bedX, 0.98, bedZ + 0.5); scene.add(blanket);
        B(1.3, 0.3, 0.75, 0xfff6e0, bedX, 1.02, bedZ - 1.25);
        B(1.9, 1.5, 0.18, 0x5d3d22, bedX, 1.0, bedZ - 1.85);
        solid(bedX, bedZ, 1.05, 1.9);
      }
      // Bookshelf with colourful books on the back wall.
      const shelfX = kind === 'hall' ? -W / 2 + 2.6 : 1.9, shelfZ = -D / 2 + 0.55;
      B(2.5, 3.1, 0.55, 0x6d4a2a, shelfX, 1.55, shelfZ);
      for (let r = 0; r < 3; r++) {
        B(2.3, 0.12, 0.62, 0x8a6238, shelfX, 0.62 + r * 0.95, shelfZ + 0.05);
        for (let i = 0; i < 7; i++)
          B(0.27, 0.72, 0.42, [0xc94f4f, 0x4f7fc9, 0x53a05a, 0xe8a33d, 0x7a4a8a][(i + r) % 5],
            shelfX - 0.95 + i * 0.32, 1.05 + r * 0.95, shelfZ + 0.08);
      }
      solid(shelfX, shelfZ, 1.35, 0.45);
      // Kitchen counter, pots and sacks along the front-right wall.
      const kx = W / 2 - 1.7, kz = D / 2 - 1.05;
      B(3.1, 1.05, 1.15, 0x8a6238, kx, 0.53, kz);
      B(3.3, 0.14, 1.35, 0xa87f46, kx, 1.12, kz);
      C(0.34, 0.4, 0.5, 0x3d3d44, kx - 0.9, 1.45, kz, 10);
      C(0.26, 0.32, 0.42, 0x8d8272, kx + 0.1, 1.41, kz + 0.15, 10);
      for (let i = 0; i < 4; i++) {
        const jar = new THREE.Mesh(new THREE.SphereGeometry(0.21, 9, 7), mat([0xc94f4f, 0xe8a33d, 0x53a05a, 0xf3e5c8][i]));
        jar.position.set(kx + 0.75 + i * 0.42, 1.4, kz - 0.25); scene.add(jar);
      }
      solid(kx, kz, 1.65, 0.68);
      // Barrels, crates and a plant by the door.
      C(0.52, 0.6, 1.15, 0x9a6b3a, -W / 2 + 1.05, 0.58, D / 2 - 1.1, 11);
      B(1.0, 1.0, 1.0, 0xc9a86a, -W / 2 + 2.35, 0.5, D / 2 - 1.0);
      solid(-W / 2 + 1.05, D / 2 - 1.1, 0.62, 0.62);
      solid(-W / 2 + 2.35, D / 2 - 1.0, 0.58, 0.58);
      C(0.34, 0.26, 0.55, 0xb5502f, W / 2 - 0.85, 0.28, -0.6, 9);
      const plant = new THREE.Mesh(new THREE.SphereGeometry(0.55, 9, 7), mat(0x4e8f42));
      plant.position.set(W / 2 - 0.85, 0.95, -0.6); scene.add(plant);
      solid(W / 2 - 0.85, -0.6, 0.45, 0.45);
      // Wall art + hanging lanterns.
      B(1.5, 1.15, 0.1, 0x5d3d22, -2.6, 3.0, -D / 2 + 0.24);
      B(1.3, 0.95, 0.12, 0x7fb2cf, -2.6, 3.0, -D / 2 + 0.26);
      const hill = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.6, 7), mat(0x53a05a));
      hill.position.set(-2.85, 2.82, -D / 2 + 0.34); scene.add(hill);
      const lanterns = [];
      for (const lx of [-W / 4, W / 4]) {
        const g = new THREE.Group(); g.position.set(lx, Hh - 0.1, 0.4);
        const cord = cyl(0.03, 0.03, 0.9, 0x3d2817, 0, -0.45, 0, 5); cord.castShadow = false; g.add(cord);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 11, 9), new THREE.MeshBasicMaterial({ color: 0xffd98a }));
        lamp.position.y = -1.05; g.add(lamp);
        const cap = cyl(0.42, 0.5, 0.22, 0x6d4a2a, 0, -0.78, 0, 9); cap.castShadow = false; g.add(cap);
        const ll = new THREE.PointLight(0xffc978, 0.75, 12, 1.2); ll.position.y = -1.05; g.add(ll);
        scene.add(g); lanterns.push(g);
      }
      // Variant dressing so each building kind feels like itself.
      if (kind === 'keeper') {
        B(2.6, 0.14, 1.5, 0x7a4a28, 0.6, 1.08, -D / 2 + 1.6);            // chart table
        B(2.3, 0.06, 1.25, 0xf3e5c8, 0.6, 1.18, -D / 2 + 1.6);
        solid(0.6, -D / 2 + 1.6, 1.4, 0.85);
        const scope = C(0.14, 0.2, 1.7, 0xc9a86a, W / 2 - 1.6, 1.9, -1.8, 9);
        scope.rotation.z = 0.85; scope.rotation.x = 0.3;
        C(0.09, 0.13, 1.5, 0x5d3d22, W / 2 - 1.6, 0.75, -1.8, 7);
        solid(W / 2 - 1.6, -1.8, 0.5, 0.5);
        for (let i = 0; i < 3; i++) C(0.3, 0.36, 0.75, 0x51627e, -W / 2 + 1.1 + i * 0.85, 0.38, 1.6, 9); // oil cans
      } else if (kind === 'barn') {
        for (const [hx, hz] of [[W / 2 - 2.2, -D / 2 + 1.8], [W / 2 - 3.9, -D / 2 + 1.6], [W / 2 - 3.0, -D / 2 + 3.2]]) {
          const bale = C(0.95, 0.95, 1.35, 0xe8c95e, hx, 0.95, hz, 12);
          bale.rotation.z = Math.PI / 2; solid(hx, hz, 1.05, 1.05);
        }
        for (let i = 0; i < 5; i++) {
          const sack = new THREE.Mesh(new THREE.SphereGeometry(0.55, 9, 7), mat(0xc9b083));
          sack.scale.y = 0.82; sack.position.set(-W / 2 + 1.2 + i * 0.95, 0.45, -D / 2 + 1.15); scene.add(sack);
        }
        solid(-W / 2 + 3.1, -D / 2 + 1.15, 2.6, 0.7);
        B(0.14, 2.4, 0.14, 0x6d4a2a, W / 2 - 0.7, 1.2, 1.8).rotation.z = 0.22;   // pitchfork handle
      } else if (kind === 'mill') {
        const stoneWheel = C(1.35, 1.35, 0.55, 0xa79c8c, W / 2 - 2.3, 0.85, -D / 2 + 2.4, 18);
        B(3.1, 0.5, 3.1, 0x8a6238, W / 2 - 2.3, 0.32, -D / 2 + 2.4);
        solid(W / 2 - 2.3, -D / 2 + 2.4, 1.65, 1.65);
        const gear = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.2, 8, 18), mat(0x6d4a2a));
        gear.position.set(-W / 2 + 0.55, 3.1, 1.9); gear.rotation.y = Math.PI / 2; scene.add(gear);
        for (let i = 0; i < 4; i++) {
          const sack = new THREE.Mesh(new THREE.SphereGeometry(0.55, 9, 7), mat(0xf0e6d2));
          sack.scale.y = 0.85; sack.position.set(0.4 + i * 1.0, 0.47, D / 2 - 1.25); scene.add(sack);
        }
        solid(1.9, D / 2 - 1.25, 2.2, 0.7);
      } else if (kind === 'hall') {
        B(7.5, 0.18, 2.0, 0x6d4a2a, 0.6, 1.1, -0.6);                     // long feast table
        for (const lx of [-3.2, 3.2]) B(0.3, 1.05, 1.7, 0x5d3d22, 0.6 + lx, 0.53, -0.6);
        solid(0.6, -0.6, 3.85, 1.1);
        for (const bx2 of [-2.6, -0.6, 1.4, 3.4]) {
          C(0.13, 0.17, 0.55, 0xffd98a, bx2, 1.48, -0.6, 8);
          const goblet = C(0.16, 0.08, 0.34, 0xffd166, bx2 + 0.55, 1.37, -0.25, 9);
          goblet.material = new THREE.MeshPhongMaterial({ color: 0xffd166, emissive: 0x775500, shininess: 110 });
        }
        for (const [bx2, col] of [[-4.6, 0xc94f4f], [4.9, 0x51627e]]) {  // banners
          B(1.5, 3.2, 0.09, col, bx2, 2.9, -D / 2 + 0.3);
          const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0),
            new THREE.MeshBasicMaterial({ color: 0xffd98a }));
          emblem.position.set(bx2, 3.5, -D / 2 + 0.42); emblem.scale.z = 0.25; scene.add(emblem);
        }
        B(1.7, 0.6, 1.5, 0x8a3b2e, W / 2 - 1.6, 0.55, -D / 2 + 2.0);      // steward's chair
        B(1.7, 2.3, 0.28, 0x6d4a2a, W / 2 - 1.6, 1.7, -D / 2 + 1.35);
        solid(W / 2 - 1.6, -D / 2 + 1.9, 0.95, 0.85);
      }
      // Occupant (Player loads after Extras; resolved at call time).
      const npc = Player.makePerson({ tunic: st.npc[0], cloak: st.npc[1], hair: 0x4a3220 });
      npc.group.scale.setScalar(0.92);
      npc.group.position.set(-W / 2 + 2.35, 0, -0.15);
      npc.group.rotation.y = Math.PI / 2.4;
      scene.add(npc.group);
      solid(-W / 2 + 2.35, -0.15, 0.5, 0.5);
      // Golden coin on the shelf (shown only in homes that hide one).
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 18),
        new THREE.MeshPhongMaterial({ color: 0xffd166, emissive: 0x996600, shininess: 120 }));
      coin.rotation.x = Math.PI / 2;
      coin.position.set(shelfX + 0.4, 2.35, shelfZ + 0.55);
      scene.add(coin);
      room = { scene, kind, W, D, collidersLocal, npc, coin, fire, fire2, fireLight,
        lanterns, rugMat, blanketMat, cat, line: st.line, doorPanel };
      interiorCache[kind] = room;
    }
    room.rugMat.color.set(entry.rug || 0xa8432f);
    room.blanketMat.color.set(entry.blanket || 0x4f7fc9);
    room.npc.group.visible = entry.npc !== false;
    room.coin.visible = !!entry.coin && !entry.coinTaken;
    room.entry = entry;
    return room;
  }
  // Axis-aligned local collision for interior furniture.
  function resolveLocal(room, px, pz, radius) {
    let x = px, z = pz;
    for (let pass = 0; pass < 2; pass++) for (const c of room.collidersLocal) {
      const qx = Math.max(c.x - c.hw, Math.min(c.x + c.hw, x));
      const qz = Math.max(c.z - c.hd, Math.min(c.z + c.hd, z));
      const ex = x - qx, ez = z - qz, d2 = ex * ex + ez * ez;
      if (d2 < radius * radius) {
        if (d2 > 1e-6) { const d = Math.sqrt(d2); x = qx + ex / d * radius; z = qz + ez / d * radius; }
        else {
          const ax = c.hw - Math.abs(x - c.x), az = c.hd - Math.abs(z - c.z);
          if (ax < az) x = c.x + (x >= c.x ? c.hw + radius : -c.hw - radius);
          else z = c.z + (z >= c.z ? c.hd + radius : -c.hd - radius);
        }
      }
    }
    x = Math.max(-room.W / 2 + 0.75, Math.min(room.W / 2 - 0.75, x));
    const zMax = Math.abs(x) < 0.85 ? room.D / 2 + 0.5 : room.D / 2 - 0.75;   // door gap
    z = Math.max(-room.D / 2 + 0.75, Math.min(zMax, z));
    return [x, z];
  }
  function tickInterior(room, t, hx, hz) {
    if (!room) return;
    const flick = 1 + Math.sin(t * 11) * 0.12 + Math.sin(t * 23.7) * 0.07;
    room.fire.scale.set(flick, 1 + Math.sin(t * 9.3) * 0.16, flick);
    room.fire2.scale.set(2 - flick, 1 + Math.cos(t * 12.1) * 0.14, 2 - flick);
    room.fireLight.intensity = 1.25 * flick;
    room.lanterns.forEach((g, i) => { g.rotation.z = Math.sin(t * 1.6 + i * 2.1) * 0.07; g.rotation.x = Math.cos(t * 1.3 + i) * 0.05; });
    if (room.coin.visible) room.coin.rotation.y += 0.045;
    if (room.cat) room.cat.scale.y = 1 + Math.sin(t * 2.1) * 0.045;      // breathing
    if (room.torchFlames) room.torchFlames.forEach((f, i) => {
      const s2 = 1 + Math.sin(t * 12 + i * 1.7) * 0.16;
      f.scale.set(s2, 1 + Math.cos(t * 10 + i) * 0.2, s2);
    });
    if (room.pickups) for (const pk of room.pickups) {
      if (pk.taken) continue;
      pk.group.position.y = pk.baseY + Math.sin(t * 2.4 + pk.x) * 0.13;
      pk.group.rotation.y += 0.03;
    }
    if (room.chest && room.chest.opened && room.chest.lidPivot.rotation.x > -1.85)
      room.chest.lidPivot.rotation.x -= 0.045;
    if (room.npc.group.visible) {
      const p = room.npc.group.position;
      room.npc.group.rotation.y = Math.atan2(hx - p.x, hz - p.z);
      room.npc.armR.rotation.x = -0.55 + Math.sin(t * 2.4) * 0.4;        // friendly wave
      room.npc.armL.rotation.x = Math.sin(t * 1.4) * 0.08;
    }
  }

  // ---- extra world dressing ----------------------------------------------
  function buildExtras(scene) {
    const P = Vale.PLACES;
    // Waterfall spilling from the north-east hills into 明镜湖 + river.
    const wf = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(9, 0), mat(0x7d7466));
    rock.position.set(86, H(86, -34) + 6, -34); rock.scale.set(1.2, 1.5, 1); rock.castShadow = true;
    scene.add(rock); circle(86, -34, 8.5);
    const fallMat = new THREE.MeshBasicMaterial({ color: 0xbfe6f7, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
    const fall = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 17, 1, 8), fallMat);
    fall.position.set(80.5, H(86, -34) + 6.5, -29); fall.rotation.y = 0.7; fall.rotation.x = 0.1;
    scene.add(fall);
    const foam = new THREE.Mesh(new THREE.CircleGeometry(5.5, 20),
      new THREE.MeshBasicMaterial({ color: 0xf6ecd2, transparent: true, opacity: 0.75 }));
    foam.rotation.x = -Math.PI / 2; foam.position.set(77, Vale.WATER_Y + 0.12, -24); scene.add(foam);
    waterfall = { fall, foam };
    // River ribbon from the falls to the lake.
    const riverPts = [[77, -24], [70, -12], [62, -2], [56, 8], [50, 16]];
    const verts = [], idx = [];
    riverPts.forEach(([x, z], i) => {
      const y = Math.max(H(x, z), Vale.WATER_Y) + 0.14;
      verts.push(x - 2.2, y, z, x + 2.2, y, z);
      if (i < riverPts.length - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    rg.setIndex(idx); rg.computeVertexNormals();
    river = new THREE.Mesh(rg, new THREE.MeshPhongMaterial({ color: 0x6fc3e8, transparent: true, opacity: 0.82, shininess: 200 }));
    scene.add(river);
    // Stone bridge where the harbour road crosses the river mouth.
    const bridge = new THREE.Group();
    const bx = 52, bz = 22, by = H(bx, bz);
    for (let i = -3; i <= 3; i++) {
      const seg = box(2.4, 0.7, 5.6, 0xa79c8c, i * 2.3, 1.6 - Math.abs(i) * 0.28, 0);
      bridge.add(seg);
      bridge.add(box(2.4, 1.0, 0.4, 0x8d8272, i * 2.3, 2.3 - Math.abs(i) * 0.28, 2.6));
      bridge.add(box(2.4, 1.0, 0.4, 0x8d8272, i * 2.3, 2.3 - Math.abs(i) * 0.28, -2.6));
    }
    bridge.position.set(bx, by, bz); bridge.rotation.y = 0.5; scene.add(bridge);
    for (const s of [-1, 1]) { const [px, pz] = lw(bx, bz, 0.5, 0, s * 2.6); obox(px, pz, 8.2, 0.35, 0.5); }
    // Market dressing: crates, barrels, fences around gardens and farm.
    const crateSpots = [[-49, 66], [-73, 66], [-55, 42], [88, 118], [104, 122], [-104, 100], [-128, 116]];
    for (const [x, z] of crateSpots) {
      const y = H(x, z);
      scene.add(box(1.15, 1.15, 1.15, 0xc9a86a, x, y + 0.58, z, x * 0.1));
      scene.add(cyl(0.55, 0.62, 1.2, 0x9a6b3a, x + 1.5, y + 0.6, z + 0.6, 10));
      circle(x, z, 0.85); circle(x + 1.5, z + 0.6, 0.68);
    }
    function fenceRun(x1, z1, x2, z2) {
      const len = Math.hypot(x2 - x1, z2 - z1), n = Math.floor(len / 2.2);
      const ang = Math.atan2(x2 - x1, z2 - z1);
      for (let i = 0; i <= n; i++) {
        const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n;
        scene.add(box(0.22, 1.5, 0.22, 0x6d4a2a, x, H(x, z) + 0.75, z));
      }
      for (const hy of [0.65, 1.2]) {
        const rail = box(0.14, 0.2, len, 0x8a6238, (x1 + x2) / 2, H((x1 + x2) / 2, (z1 + z2) / 2) + hy, (z1 + z2) / 2, ang);
        scene.add(rail);
      }
      obox((x1 + x2) / 2, (z1 + z2) / 2, 0.28, len / 2, ang);
    }
    fenceRun(-88, 44, -88, 84); fenceRun(-36, 44, -36, 84);
    fenceRun(-140, 92, -96, 92); fenceRun(-140, 92, -140, 126);
    fenceRun(78, 108, 78, 140);
    // Extra cottages to thicken the village + harbour (enterable via Props).
    // (Placed by Props.buildVillage extension below through window hook.)
    // Coins: rooftops of adventure — interiors handled in dressHouse.
    for (const [x, z] of [[18, -88], [58, 6], [96, 124], [-152, -24], [-38, -128], [150, -30], [42, 44], [-118, 96]])
      worldCoin(scene, x, z);

    // ---- Round 4 density: market street, foreground flowers, crops, boats --
    // Village street dressing: lantern poles, bunting, stalls' goods, benches.
    const lanternGlow = new THREE.MeshBasicMaterial({ color: 0xffd98a });
    for (const [x, z] of [[-52,72],[-70,72],[-52,54],[-70,54],[-44,63],[-80,63],[90,120],[104,132],[-112,102]]) {
      const y = H(x, z);
      scene.add(cyl(0.09, 0.12, 3.6, 0x4a3421, x, y + 1.8, z, 6));
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), lanternGlow);
      lamp.position.set(x, y + 3.75, z); scene.add(lamp);
      scene.add(box(0.9, 0.14, 0.9, 0x6d4a2a, x, y + 4.15, z));
      circle(x, z, 0.4);
    }
    // Bunting strings across the market square.
    const flagCols = [0xd95f4b, 0xf2c14e, 0x4e9a8a, 0xe8e0c8, 0x7a5fa0];
    for (const [x1, z1, x2, z2] of [[-52,72,-70,72],[-52,54,-70,54],[-70,72,-70,54],[-52,72,-52,54]]) {
      const y1 = H(x1, z1) + 4.4, y2 = H(x2, z2) + 4.4;
      for (let i = 1; i < 10; i++) {
        const t = i / 10, sag = Math.sin(t * Math.PI) * 0.9;
        const flag = box(0.34, 0.5, 0.04, flagCols[i % 5],
          x1 + (x2 - x1) * t, y1 + (y2 - y1) * t - sag, z1 + (z2 - z1) * t, Math.atan2(x2 - x1, z2 - z1));
        scene.add(flag);
      }
    }
    // Market goods: pumpkin piles, bread crates, flower buckets, benches.
    for (const [x, z] of [[-48,60],[-74,68],[-57,44],[92,114],[-108,112]]) {
      const y = H(x, z);
      for (let i = 0; i < 5; i++) {
        const pk = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), mat(i % 2 ? 0xe07b2a : 0xc95f1e));
        pk.position.set(x + (i % 3 - 1) * 0.75, y + 0.4 + (i > 2 ? 0.62 : 0), z + Math.floor(i / 3) * 0.7);
        pk.scale.y = 0.82; pk.castShadow = true; scene.add(pk);
      }
      scene.add(box(2.4, 0.16, 0.62, 0x8a6238, x + 2.6, y + 0.62, z));
      scene.add(box(0.2, 0.62, 0.55, 0x6d4a2a, x + 1.7, y + 0.31, z));
      scene.add(box(0.2, 0.62, 0.55, 0x6d4a2a, x + 3.5, y + 0.31, z));
      circle(x, z, 1.05);
    }
    // Foreground flower meadows near roads and landmarks (instanced-look clusters).
    let fseed = 12345; const frnd = () => (fseed = (fseed * 16807) % 2147483647) / 2147483647;
    const flowerCols = [0xf2c14e, 0xe88bb0, 0xf7f1de, 0xb07fd4, 0xe86a4e];
    const meadowSpots = [[-62,64,42],[42,26,40],[18,-96,34],[96,122,34],[-118,108,36],[150,-30,30],[-38,-140,34],[0,40,50]];
    const flowerPts = [];
    for (const [cx, cz, r] of meadowSpots) {
      for (let i = 0; i < 170; i++) {
        const a = frnd() * 6.28, d = Math.sqrt(frnd()) * r;
        const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, y = H(x, z);
        if (y < Vale.WATER_Y + 0.4) continue;
        flowerPts.push([x, y, z]);
      }
    }
    const stemMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 4),
      new THREE.MeshLambertMaterial({ color: 0x3e7a34 }), flowerPts.length);
    const headMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.19, 7, 6),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), flowerPts.length);
    const dummy = new THREE.Object3D(), fcol = new THREE.Color();
    flowerPts.forEach(([x, y, z], i) => {
      dummy.position.set(x, y + 0.28, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
      dummy.updateMatrix(); stemMesh.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, y + 0.64, z); dummy.updateMatrix();
      headMesh.setMatrixAt(i, dummy.matrix);
      headMesh.setColorAt(i, fcol.setHex(flowerCols[i % 5]));
    });
    scene.add(stemMesh, headMesh);

    // Market crowd figures browsing the stalls.
    for (const [x, z, col, ry] of [[-50,62,0x7a5fa0,2.4],[-72,60,0x4e9a8a,-1.2],[-56,48,0xd95f4b,0.6],[-66,76,0x3e6b8a,3.0],[94,118,0xe8a33d,-0.8],[-110,104,0x8a5a7a,1.4]]) {
      const g = new THREE.Group(), y = H(x, z);
      const robe = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.7, 9), mat(col));
      robe.position.y = 0.85; robe.castShadow = true; g.add(robe);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), mat(0xe8b88a));
      head.position.y = 1.95; g.add(head);
      g.add(box(0.72, 0.16, 0.72, 0xf2c14e, 0, 2.24, 0));
      g.add(box(0.5, 0.5, 0.34, 0xc9a86a, 0.55, 0.95, 0.25));
      g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
      circle(x, z, 0.55);
    }
    // Wheat crop rows + hay bales at the farm.
    for (let row = 0; row < 9; row++) for (let i = 0; i < 16; i++) {
      const x = -136 + i * 2.1, z = 96 + row * 2.4, y = H(x, z);
      const stalk = cyl(0.05, 0.09, 1.5, 0xe0b84e, x, y + 0.75, z, 5);
      stalk.castShadow = false; scene.add(stalk);
      const grain = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.7, 6), mat(0xf2d06e));
      grain.position.set(x, y + 1.75, z); scene.add(grain);
    }
    for (const [x, z] of [[-104,118],[-126,88],[-96,96]]) {
      const bale = cyl(0.95, 0.95, 1.3, 0xe8c95e, x, H(x, z) + 0.95, z, 12);
      bale.rotation.z = Math.PI / 2; bale.castShadow = true; scene.add(bale);
      circle(x, z, 1.1);
    }
    // Extra harbour boats with coloured sails + dock barrels.
    for (const [x, z, col] of [[84,146,0xd95f4b],[112,150,0x4e9a8a],[122,136,0xf2c14e]]) {
      const g = new THREE.Group();
      g.add(box(5.2, 1.1, 1.9, 0x7a4e2a, 0, 0.55, 0));
      g.add(cyl(0.09, 0.11, 5.6, 0x5d3d22, 0, 3.4, 0, 6));
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 3.6),
        new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide }));
      sail.position.set(0.2, 3.7, 0.12); g.add(sail);
      g.position.set(x, Vale.WATER_Y, z); g.rotation.y = x * 0.13;
      scene.add(g);
    }
    // Wildlife: deer grazing, rabbits hopping, ducks on the lake.
    function deer(x, z) {
      const g = new THREE.Group(), body = box(1.9, 1.0, 0.85, 0xa97a4e, 0, 1.35, 0);
      g.add(body);
      const neck = box(0.42, 1.1, 0.42, 0xa97a4e, 1.05, 1.95, 0); neck.rotation.z = -0.5; g.add(neck);
      g.add(box(0.85, 0.5, 0.5, 0xb98a5a, 1.55, 2.45, 0));
      for (const s of [-1, 1]) {
        const ant = cyl(0.04, 0.06, 0.95, 0x7a5a38, 1.35, 3.05, s * 0.24, 5);
        ant.rotation.x = s * 0.5; g.add(ant);
        g.add(box(0.3, 0.18, 0.1, 0xf3e5c8, 1.2, 2.6, s * 0.34));
      }
      const legs = [];
      for (const [lx, lz] of [[-0.75, -0.28], [-0.75, 0.28], [0.75, -0.28], [0.75, 0.28]]) {
        const leg = cyl(0.11, 0.09, 1.35, 0x8a6238, lx, 0.68, lz, 6); g.add(leg); legs.push(leg);
      }
      g.add(box(0.5, 0.35, 0.3, 0xf3e5c8, -1.05, 1.55, 0));
      g.position.set(x, H(x, z), z); scene.add(g);
      animals.push({ g, kind: 'deer', hx: x, hz: z, tx: x, tz: z, wait: Math.random() * 4, legs, neck });
    }
    function rabbit(x, z) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mat(0xd8cfc0));
      body.position.y = 0.42; body.scale.set(1.25, 0.9, 0.9); body.castShadow = true; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), mat(0xe6ddd0));
      head.position.set(0.5, 0.68, 0); g.add(head);
      for (const s of [-1, 1]) g.add(box(0.12, 0.62, 0.2, 0xd8cfc0, 0.42, 1.18, s * 0.14));
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), mat(0xffffff));
      tail.position.set(-0.52, 0.55, 0); g.add(tail);
      g.position.set(x, H(x, z), z); scene.add(g);
      animals.push({ g, kind: 'rabbit', hx: x, hz: z, tx: x, tz: z, wait: Math.random() * 3, hop: Math.random() * 7 });
    }
    function duck(x, z) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), mat(0xf7f1de));
      body.scale.set(1.3, 0.75, 0.9); body.position.y = 0.32; g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mat(0x3e7a4e));
      head.position.set(0.62, 0.78, 0); g.add(head);
      g.add(box(0.42, 0.14, 0.3, 0xe8a33d, 0.98, 0.72, 0));
      g.position.set(x, Vale.WATER_Y + 0.1, z); scene.add(g);
      animals.push({ g, kind: 'duck', hx: x, hz: z, tx: x, tz: z, wait: 0, phase: Math.random() * 7 });
    }
    deer(-20, -60); deer(-8, -70); deer(120, -90); deer(-170, 30);
    rabbit(-44, 88); rabbit(-80, 34); rabbit(30, 70); rabbit(-100, 130);
    duck(36, 30); duck(48, 20); duck(42, 36);
    // Distant islets + second lighthouse rock for horizon depth.
    for (const [x, z, s] of [[-330, -190, 46], [360, 210, 58], [-290, 300, 38], [300, -320, 66]]) {
      const isle = new THREE.Mesh(new THREE.ConeGeometry(s, s * 0.55, 9), mat(0x5d8a52));
      isle.position.set(x, 2, z); scene.add(isle);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(s * 0.4, s * 0.3, 9), mat(0xf4f1e8));
      cap.position.set(x, s * 0.42, z); scene.add(cap);
    }
  }

  function tick(t, dt, px, pz) {
    for (const d of doors) {
      const near = Math.hypot(d.x - px, d.z - pz) < 4.6;
      d.open += ((near ? 1 : 0) - d.open) * Math.min(1, dt * 5);
      d.pivot.rotation.y = -d.open * 1.85;
    }
    // Roofs always stay on: interiors are separate scenes, never a
    // roof-hidden hollow shell seen from outside.
    for (const c of coins) {
      if (c.taken) continue;
      c.mesh.rotation.y += dt * 2.6;
    }
    if (waterfall) {
      waterfall.fall.material.opacity = 0.55 + Math.sin(t * 6) * 0.1;
      waterfall.fall.scale.x = 1 + Math.sin(t * 3.1) * 0.05;
      const s = 1 + Math.sin(t * 2.2) * 0.12;
      waterfall.foam.scale.set(s, s, 1);
    }
    for (const a of animals) {
      const p = a.g.position;
      const flee = Math.hypot(px - p.x, pz - p.z) < (a.kind === 'deer' ? 13 : 7);
      a.wait -= dt;
      if (flee && a.kind !== 'duck') {
        a.tx = p.x + (p.x - px) * 2.2; a.tz = p.z + (p.z - pz) * 2.2; a.wait = 1.5;
      } else if (a.wait <= 0) {
        a.tx = a.hx + (Math.random() - 0.5) * (a.kind === 'duck' ? 26 : 34);
        a.tz = a.hz + (Math.random() - 0.5) * (a.kind === 'duck' ? 20 : 34);
        a.wait = 2.5 + Math.random() * 5;
      }
      const dx = a.tx - p.x, dz = a.tz - p.z, dist = Math.hypot(dx, dz);
      const speed = a.kind === 'deer' ? (flee ? 7.5 : 1.6) : a.kind === 'rabbit' ? 3.4 : 1.1;
      if (dist > 0.8) {
        p.x += dx / dist * dt * speed; p.z += dz / dist * dt * speed;
        a.g.rotation.y = Math.atan2(dx, dz) - Math.PI / 2;
        if (a.legs) a.legs.forEach((leg, i) => { leg.rotation.x = Math.sin(t * (flee ? 11 : 4) + i * 1.7) * 0.5; });
        if (a.neck) a.neck.rotation.z = -0.5 + Math.sin(t * 0.8) * 0.18;
      }
      if (a.kind === 'duck') p.y = Vale.WATER_Y + 0.1 + Math.sin(t * 2 + a.phase) * 0.08;
      else {
        const hop = a.kind === 'rabbit' && dist > 0.8 ? Math.abs(Math.sin(t * 9 + a.hop)) * 0.42 : 0;
        p.y = Math.max(H(p.x, p.z), Vale.WATER_Y - 0.3) + hop;
        const [rx, rz] = resolve(p.x, p.z, 0.55); p.x = rx; p.z = rz;
      }
    }
  }

  return { colliders, doors, coins, interiors, circle, obox, lw, resolve, dressHouse, registerInterior, buildInterior, resolveLocal, tickInterior, buildExtras, tick, addCoin };
})();
