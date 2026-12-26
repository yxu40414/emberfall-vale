// Emberfall Vale — traversal systems: rideable horse, sailboats, glider.
// The vale can be crossed four ways: on foot, by horse cart, on horseback
// from the village stable, under sail on Mirror Lake and the harbour cove,
// or gliding down from the castle hill and the lighthouse cliff. This module
// builds and animates the mounts; main.js owns input, physics and state.
'use strict';
const Traversal = (() => {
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
  // Soft round sprite texture shared by wake foam and waterfall mist.
  function puffTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const c = cv.getContext('2d');
    const g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(0.55, 'rgba(255,255,255,.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(cv);
  }
  const puffTex = puffTexture();

  // ---- the village stable and its rideable horse -------------------------
  // A lean-to stable with hay, a trough and a fenced paddock on the village
  // green, a few steps from where the traveller arrives.
  function buildStable(scene) {
    const g = new THREE.Group(), bx = -37, bz = 83, by = H(bx, bz);
    for (const [px, pz] of [[-3.4, -2.2], [3.4, -2.2], [-3.4, 2.2], [3.4, 2.2]])
      g.add(cyl(0.16, 0.19, 3.6, 0x6d4a2a, px, 1.8, pz, 7));
    const roof = box(8.4, 0.18, 5.8, 0x8a5a34, 0, 3.85, 0); roof.rotation.x = 0.16; g.add(roof);
    const roof2 = box(8.4, 0.14, 5.8, 0xa06a3c, 0, 4.02, -0.4); roof2.rotation.x = 0.16; g.add(roof2);
    g.add(box(7.6, 2.6, 0.24, 0x9a6b3a, 0, 1.3, 2.45));            // back wall
    g.add(box(0.24, 2.6, 5, 0x8a6238, 3.7, 1.3, 0));               // side wall
    for (let i = 0; i < 4; i++)                                     // hay bales
      g.add(cyl(0.62, 0.62, 0.95, 0xe8c95e, -2.6 + (i % 2) * 1.35, 0.62 + Math.floor(i / 2) * 1.05, 1.7, 11));
    g.add(box(2.6, 0.55, 0.8, 0x6d4a2a, 1.8, 0.45, 1.6));           // trough
    g.add(box(2.35, 0.12, 0.58, 0x4e8fb8, 1.8, 0.68, 1.6));         // trough water
    g.add(box(1.1, 0.9, 0.7, 0xb5502f, -3.1, 0.45, -1.4));          // saddle stand crate
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    lamp.position.set(-3.4, 3.1, -2.2); g.add(lamp);
    const lampLight = new THREE.PointLight(0xffc978, 0.8, 13);
    lampLight.position.copy(lamp.position); g.add(lampLight);
    g.position.set(bx, by, bz); g.rotation.y = 0.5;
    scene.add(g);
    const [wx, wz] = Extras.lw(bx, bz, 0.5, 0, 2.45); Extras.obox(wx, wz, 3.9, 0.35, 0.5);
    const [sx, sz] = Extras.lw(bx, bz, 0.5, 3.7, 0); Extras.obox(sx, sz, 0.35, 2.6, 0.5);
    // Paddock rails west of the stable, with a gap facing the green.
    for (const [x1, z1, x2, z2] of [[-47, 79, -47, 88], [-47, 88, -38, 90], [-47, 79, -43, 77.6]]) {
      const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(x2 - x1, z2 - z1);
      const n = Math.floor(len / 2.1);
      for (let i = 0; i <= n; i++) {
        const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n;
        scene.add(box(0.2, 1.35, 0.2, 0x6d4a2a, x, H(x, z) + 0.68, z));
      }
      for (const hy of [0.6, 1.12])
        scene.add(box(0.13, 0.18, len, 0x8a6238, (x1 + x2) / 2, H((x1 + x2) / 2, (z1 + z2) / 2) + hy, (z1 + z2) / 2, ang));
      Extras.obox((x1 + x2) / 2, (z1 + z2) / 2, 0.26, len / 2, ang);
    }
    return g;
  }

  // The rideable horse: chestnut coat, white blaze and socks, teal saddle
  // blanket, saddlebags and a two-segment gallop with knee bend.
  function buildHorse(scene) {
    const g = new THREE.Group();
    const bodyG = new THREE.Group(); g.add(bodyG);
    const coat = 0x8a5426, dark = 0x3d2817;
    const barrel = box(1.12, 1.22, 2.7, coat, 0, 1.82, 0); bodyG.add(barrel);
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), mat(coat));
    chest.position.set(0, 1.82, 1.28); chest.scale.set(0.92, 1, 0.9); chest.castShadow = true; bodyG.add(chest);
    const rump = chest.clone(); rump.position.z = -1.28; bodyG.add(rump);
    // Neck and head on a pivot so the horse can graze, bob and look about.
    const neckG = new THREE.Group(); neckG.position.set(0, 2.25, 1.35); bodyG.add(neckG);
    const neck = box(0.56, 1.45, 0.74, coat, 0, 0.52, 0.28); neck.rotation.x = -0.62; neckG.add(neck);
    const headG = new THREE.Group(); headG.position.set(0, 1.12, 0.86); neckG.add(headG);
    const skull = box(0.5, 0.58, 1.25, coat, 0, 0, 0.32); skull.rotation.x = 0.38; headG.add(skull);
    const muzzle = box(0.4, 0.42, 0.55, 0x6d4020, 0, -0.24, 0.88); muzzle.rotation.x = 0.38; headG.add(muzzle);
    const blaze = box(0.2, 0.66, 0.07, 0xf4efe4, 0, 0.14, 0.94); blaze.rotation.x = 0.38; headG.add(blaze);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.44, 6), mat(0x5d3a20));
      ear.position.set(s * 0.19, 0.52, -0.12); ear.rotation.z = -s * 0.18; headG.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mat(0x201812));
      eye.position.set(s * 0.27, 0.18, 0.42); headG.add(eye);
    }
    const mane = box(0.15, 1.65, 0.52, dark, 0, 0.62, -0.05); mane.rotation.x = -0.62; neckG.add(mane);
    const forelock = box(0.3, 0.5, 0.14, dark, 0, 0.48, 0.12); forelock.rotation.x = 0.3; headG.add(forelock);
    const bridle = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 6, 16), mat(0x4a3220));
    bridle.position.set(0, -0.12, 0.78); bridle.rotation.x = 0.38; headG.add(bridle);
    // Saddle, blanket, girth, saddlebags and breast collar.
    bodyG.add(box(1.3, 0.6, 1.35, 0x2e7d74, 0, 2.2, 0.05));
    bodyG.add(box(1.34, 0.14, 1.4, 0xf2c14e, 0, 1.94, 0.05));
    bodyG.add(box(0.95, 0.3, 1.05, 0x6d4020, 0, 2.56, 0.05));
    bodyG.add(box(0.7, 0.34, 0.3, 0x8a5426, 0, 2.72, -0.42));        // cantle
    bodyG.add(box(0.5, 0.3, 0.26, 0x8a5426, 0, 2.72, 0.52));         // pommel
    for (const s of [-1, 1]) {
      bodyG.add(box(0.34, 0.62, 0.8, 0xa8432f, s * 0.72, 2.05, -0.55));   // saddlebag
      bodyG.add(box(0.36, 0.16, 0.84, 0x7a3a22, s * 0.72, 2.4, -0.55));
      const stirrup = cyl(0.035, 0.035, 0.85, 0x4a3220, s * 0.62, 1.95, 0.1, 5);
      bodyG.add(stirrup);
    }
    const tailG = new THREE.Group(); tailG.position.set(0, 2.3, -1.75); bodyG.add(tailG);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.27, 1.7, 8), mat(dark));
    tail.position.y = -0.75; tail.rotation.x = Math.PI - 0.35; tail.castShadow = true; tailG.add(tail);
    // Two-segment legs: shoulder/hip pivot, knee pivot, cannon and hoof.
    const legs = [];
    for (const [lx, lz, front] of [[-0.38, 1.0, 1], [0.38, 1.0, 1], [-0.38, -1.05, 0], [0.38, -1.05, 0]]) {
      const hip = new THREE.Group(); hip.position.set(lx, 1.45, lz); g.add(hip);
      hip.add(box(0.34, 0.85, 0.42, coat, 0, -0.4, 0));
      const knee = new THREE.Group(); knee.position.y = -0.82; hip.add(knee);
      knee.add(box(0.24, 0.72, 0.28, coat, 0, -0.34, 0));
      knee.add(box(0.26, 0.3, 0.3, 0xf4efe4, 0, -0.62, 0));          // white sock
      knee.add(box(0.3, 0.16, 0.38, 0x2e2118, 0, -0.78, 0.04));      // hoof
      legs.push({ hip, knee, front: !!front, side: Math.sign(lx) });
    }
    g.scale.setScalar(1.06);
    scene.add(g);
    return { group: g, bodyG, neckG, headG, tailG, legs, x: -42, z: 73, heading: 1.15, phase: 0, bob: 0 };
  }

  // Gallop cycle: front and hind pairs swing in opposition, knees fold on
  // the recovery stroke, the body rocks and the neck reaches with each
  // stride. At rest the horse grazes and swishes its tail.
  function animateHorse(horse, speed, dt, t) {
    const run = Math.min(1, speed / 15);
    horse.phase += dt * (1.6 + speed * 0.62);
    const p = horse.phase;
    for (const leg of horse.legs) {
      const off = (leg.front ? 0 : Math.PI * 0.92) + (leg.side > 0 ? 0.35 : 0);
      const swing = Math.sin(p + off);
      leg.hip.rotation.x = swing * (0.18 + run * 0.62);
      leg.knee.rotation.x = Math.max(0, Math.sin(p + off - 1.15)) * (0.12 + run * 0.95)
        * (leg.front ? 1 : -0.8);
    }
    horse.bob = Math.abs(Math.sin(p)) * 0.16 * run;
    horse.bodyG.position.y = horse.bob;
    horse.bodyG.rotation.x = Math.sin(p + 0.6) * 0.055 * run;
    const graze = speed < 0.6 ? (0.5 + 0.5 * Math.sin(t * 0.35)) * 0.85 : 0;
    horse.neckG.rotation.x = graze + Math.sin(p + 0.9) * 0.14 * run;
    horse.headG.rotation.x = -graze * 0.55 + Math.sin(t * 1.7) * 0.03;
    horse.tailG.rotation.z = Math.sin(t * 2.3) * (0.22 + run * 0.3);
    horse.tailG.rotation.x = run * 0.55;
    return horse.bob;
  }
  // Rider pose: seated deep, legs bent to the stirrups, hands on the reins.
  function poseHorseRider(hero) {
    hero.legL.rotation.set(-1.05, 0, 0.42); hero.legR.rotation.set(-1.05, 0, -0.42);
    hero.armL.rotation.set(-0.85, 0, 0.25); hero.armR.rotation.set(-0.85, 0, -0.25);
    hero.cloakMesh.rotation.x = 0.55;
  }

  // ---- sailboats ----------------------------------------------------------
  // A clinker-built dinghy with mainsail, jib, pennant, stern lantern and a
  // foam wake. Two are moored in the vale: Mirror Lake and Lantern Harbour.
  function buildSailboat(scene, x, z, heading, sailColour) {
    const g = new THREE.Group();
    const hullMat = mat(0x7a4a28), trimMat = mat(0x51627e);
    const hull = box(2.5, 1.05, 6.4, 0x7a4a28, 0, 0.55, -0.4); g.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(1.24, 2.6, 4), hullMat);
    bow.rotation.set(Math.PI / 2, Math.PI / 4, 0); bow.scale.set(1, 1, 0.62);
    bow.position.set(0, 0.55, 3.9); bow.castShadow = true; g.add(bow);
    g.add(box(2.7, 0.22, 6.6, 0x51627e, 0, 1.12, -0.4));             // gunwale
    g.add(box(2.2, 0.16, 5.6, 0xc9a86a, 0, 1.02, -0.4));             // deck boards
    for (const bz of [1.6, -0.6, -2.6]) g.add(box(2.1, 0.18, 0.55, 0x8a6238, 0, 1.28, bz));
    g.add(box(0.9, 0.9, 0.9, 0xa8895a, -0.55, 1.55, 2.2));           // cargo crate
    g.add(cyl(0.4, 0.46, 0.9, 0x9a6b3a, 0.62, 1.55, 2.1, 10));       // cargo barrel
    const mast = cyl(0.09, 0.13, 8.6, 0x5d3d22, 0, 5.2, 0.9, 7); g.add(mast);
    const boom = cyl(0.06, 0.06, 4.6, 0x5d3d22, 0, 1.85, -1.3, 6);
    boom.rotation.x = Math.PI / 2; g.add(boom);
    const sailMat = new THREE.MeshLambertMaterial({ color: sailColour, side: THREE.DoubleSide });
    const main = new THREE.Mesh(new THREE.BufferGeometry(), sailMat);
    main.geometry.setAttribute('position', new THREE.Float32BufferAttribute(
      [0, 9.2, 0.82, 0, 2.0, 0.82, 0, 2.0, -3.45], 3));
    main.geometry.computeVertexNormals(); main.castShadow = true; g.add(main);
    const stripe = new THREE.Mesh(new THREE.BufferGeometry(),
      new THREE.MeshLambertMaterial({ color: 0xc94f4f, side: THREE.DoubleSide }));
    stripe.geometry.setAttribute('position', new THREE.Float32BufferAttribute(
      [0.02, 5.6, 0.82, 0.02, 4.1, 0.82, 0.02, 4.1, -1.35], 3));
    stripe.geometry.computeVertexNormals(); g.add(stripe);
    const jib = new THREE.Mesh(new THREE.BufferGeometry(),
      new THREE.MeshLambertMaterial({ color: 0xf7f1de, side: THREE.DoubleSide }));
    jib.geometry.setAttribute('position', new THREE.Float32BufferAttribute(
      [0, 8.6, 0.95, 0, 1.7, 0.95, 0, 1.7, 4.3], 3));
    jib.geometry.computeVertexNormals(); jib.castShadow = true; g.add(jib);
    const pennant = box(0.05, 0.42, 1.5, 0xffd166, 0, 9.65, 0.15); g.add(pennant);
    const tiller = cyl(0.05, 0.05, 1.7, 0x5d3d22, 0, 1.5, -3.1, 6);
    tiller.rotation.x = Math.PI / 2 - 0.25; g.add(tiller);
    g.add(cyl(0.06, 0.06, 1.5, 0x5d3d22, -1.05, 1.9, -3.3, 6));
    const sternLamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    sternLamp.position.set(-1.05, 2.75, -3.3); g.add(sternLamp);
    const lampLight = new THREE.PointLight(0xffc978, 0.7, 12);
    lampLight.position.copy(sternLamp.position); g.add(lampLight);
    scene.add(g);
    // Wake: a pool of foam sprites dropped astern while under way.
    const wake = [];
    for (let i = 0; i < 36; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: puffTex, color: 0xeaf6ff, transparent: true, opacity: 0, depthWrite: false }));
      sp.scale.set(1, 0.4, 1); scene.add(sp);
      wake.push({ sp, life: 9 });
    }
    return { group: g, pennant, wake, wakeTimer: 0, x, z, heading, speed: 0 };
  }

  // Sailing physics: W fills the sail, S spills wind and backs water, A/D
  // work the rudder (bite grows with speed). Returns the proposed position;
  // the caller enforces the shoreline so the boat never beaches.
  function sailBoat(boat, dt, throttle, rudder) {
    const target = throttle > 0 ? 10.5 : throttle < 0 ? -3.2 : 0;
    boat.speed += (target - boat.speed) * Math.min(1, dt * (throttle ? 0.55 : 0.35));
    boat.heading += rudder * dt * 0.85 * Math.min(1, Math.abs(boat.speed) / 5)
      * (boat.speed < 0 ? -1 : 1);
    return [boat.x + Math.sin(boat.heading) * boat.speed * dt,
            boat.z + Math.cos(boat.heading) * boat.speed * dt];
  }
  function tickBoat(boat, t, dt, underWay) {
    const g = boat.group;
    g.position.set(boat.x, Vale.WATER_Y + 0.12 + Math.sin(t * 1.25 + boat.x) * 0.09, boat.z);
    g.rotation.y = boat.heading;
    g.rotation.z = Math.sin(t * 0.9 + boat.z) * 0.03 - Math.min(0.16, Math.abs(boat.speed) * 0.014);
    g.rotation.x = Math.sin(t * 1.1 + boat.x * 0.5) * 0.022;
    boat.pennant.rotation.y = Math.sin(t * 6) * 0.45;
    boat.wakeTimer -= dt;
    if (underWay && Math.abs(boat.speed) > 2 && boat.wakeTimer <= 0) {
      boat.wakeTimer = 0.14;
      const slot = boat.wake.find((w) => w.life > 2.2);
      if (slot) {
        slot.life = 0;
        slot.sp.position.set(boat.x - Math.sin(boat.heading) * 3.6,
          Vale.WATER_Y + 0.16, boat.z - Math.cos(boat.heading) * 3.6);
      }
    }
    for (const w of boat.wake) {
      if (w.life > 2.2) { w.sp.material.opacity = 0; continue; }
      w.life += dt;
      const k = w.life / 2.2;
      w.sp.scale.set(1.6 + k * 5.5, 0.7 + k * 2.2, 1);
      w.sp.material.opacity = 0.68 * (1 - k);
    }
  }
  function poseBoatRider(hero) {
    hero.legL.rotation.set(-1.35, 0, 0.12); hero.legR.rotation.set(-1.35, 0, -0.12);
    hero.armL.rotation.set(-0.35, 0, 0.3); hero.armR.rotation.set(-0.95, 0, -0.15);
    hero.cloakMesh.rotation.x = 0.3;
  }
  // A plank dock reaching into the water so the boat can be boarded dry.
  function buildDock(scene, x, z, heading, length) {
    const g = new THREE.Group();
    const steps = Math.floor(length / 1.7);
    for (let i = 0; i <= steps; i++) {
      const px = x + Math.sin(heading) * i * 1.7, pz = z + Math.cos(heading) * i * 1.7;
      g.add(box(2.6, 0.3, 1.85, 0x8a6238, px, Vale.WATER_Y + 0.95, pz, heading));
      for (const s of [-1, 1]) {
        const ox = Math.cos(heading) * s * 1.1, oz = -Math.sin(heading) * s * 1.1;
        g.add(cyl(0.17, 0.17, 2.6, 0x6d4a2a, px + ox, Vale.WATER_Y + 0.1, pz + oz, 6));
      }
      if (i % 2 === 0) Extras.circle(px, pz, 0.45);
    }
    const ex = x + Math.sin(heading) * length, ez = z + Math.cos(heading) * length;
    g.add(cyl(0.08, 0.1, 2.6, 0x4a3421, ex, Vale.WATER_Y + 2.2, ez, 6));
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    lamp.position.set(ex, Vale.WATER_Y + 3.6, ez); g.add(lamp);
    scene.add(g);
    return { x: ex, z: ez };
  }

  // ---- the ember glider ---------------------------------------------------
  // A canvas wing on a wooden frame, carried folded on the traveller's back
  // and snapped open in a fall: slow sink, long forward glide, banked turns.
  function buildGlider(scene) {
    const g = new THREE.Group();
    const canvasMat = new THREE.MeshLambertMaterial({ color: 0xc94f4f, side: THREE.DoubleSide });
    const creamMat = new THREE.MeshLambertMaterial({ color: 0xf7ecd4, side: THREE.DoubleSide });
    const wings = [];
    for (const s of [-1, 1]) {
      const wing = new THREE.Group();
      const panel = new THREE.Mesh(new THREE.BufferGeometry(), canvasMat);
      panel.geometry.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 1.15, s * 3.1, 0.32, -0.55, s * 1.15, 0.1, -1.25,
        0, 0, 1.15, s * 1.15, 0.1, -1.25, 0, 0, -1.35], 3));
      panel.geometry.computeVertexNormals(); panel.castShadow = true; wing.add(panel);
      const tip = new THREE.Mesh(new THREE.BufferGeometry(), creamMat);
      tip.geometry.setAttribute('position', new THREE.Float32BufferAttribute([
        s * 2.15, 0.24, -0.28, s * 3.1, 0.32, -0.55, s * 1.9, 0.16, -1.05], 3));
      tip.geometry.computeVertexNormals(); wing.add(tip);
      const spar = cyl(0.045, 0.045, 3.6, 0x5d3d22, s * 1.55, 0.14, 0.28, 5);
      spar.rotation.z = s * Math.PI / 2 - s * 0.1; spar.rotation.y = s * 0.5; wing.add(spar);
      g.add(wing); wings.push(wing);
    }
    const keel = cyl(0.05, 0.05, 2.9, 0x5d3d22, 0, 0, -0.1, 5);
    keel.rotation.x = Math.PI / 2; g.add(keel);
    g.add(cyl(0.04, 0.04, 0.85, 0x5d3d22, 0, 0.42, 0.1, 5));        // kingpost
    for (const s of [-1, 1]) {                                       // rigging cables
      const cable = cyl(0.016, 0.016, 3.3, 0x3d3d44, s * 1.55, 0.45, -0.1, 4);
      cable.rotation.z = s * 1.32; g.add(cable);
      const strut = cyl(0.035, 0.035, 1.5, 0x5d3d22, s * 0.62, -0.72, 0.35, 5);
      strut.rotation.z = s * 0.62; g.add(strut);                     // control-frame uprights
    }
    const bar = cyl(0.04, 0.04, 1.7, 0x5d3d22, 0, -1.38, 0.55, 5);  // control bar
    bar.rotation.z = Math.PI / 2; g.add(bar);
    const tail = box(0.06, 0.85, 0.9, 0xf2c14e, 0, 0.3, -1.55); g.add(tail);
    const pennants = [];
    for (const s of [-1, 1]) {
      const p = box(0.05, 0.3, 1.1, 0xffd166, s * 3.05, 0.1, -1.05);
      g.add(p); pennants.push(p);
    }
    g.visible = false;
    scene.add(g);
    return { group: g, wings, pennants };
  }
  function deployGlider(glider) { glider.group.visible = true; }
  function stowGlider(glider) { glider.group.visible = false; }
  function updateGlider(glider, x, y, z, heading, bank, t) {
    const g = glider.group;
    g.position.set(x, y + 3.15 + Math.sin(t * 2.1) * 0.08, z);
    g.rotation.set(0.06 + Math.sin(t * 1.6) * 0.03, heading, bank);
    const flex = Math.sin(t * 3.4) * 0.035;
    glider.wings[0].rotation.z = flex; glider.wings[1].rotation.z = -flex;
    glider.pennants.forEach((p, i) => { p.rotation.y = Math.sin(t * 9 + i * 2) * 0.5; });
  }
  function poseGliderRider(hero, t) {
    hero.armL.rotation.set(-2.35, 0, 0.5); hero.armR.rotation.set(-2.35, 0, -0.5);
    hero.legL.rotation.x = 0.45 + Math.sin(t * 3) * 0.08;
    hero.legR.rotation.x = 0.55 - Math.sin(t * 3) * 0.08;
    hero.cloakMesh.rotation.x = 0.95;
  }

  // ---- ambient density: gulls, butterflies, mist, distant sails ----------
  const ambient = { gulls: [], butterflies: [], mist: [], distant: [] };
  function buildAmbient(scene) {
    // Gulls wheeling over the harbour and the lighthouse cliff.
    for (let i = 0; i < 8; i++) {
      const bird = new THREE.Group();
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), mat(0xf7f4ec));
      body.scale.set(0.8, 0.7, 1.5); bird.add(body);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 6), mat(0xe8a33d));
      beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.05, 0.75); bird.add(beak);
      const wingMat = new THREE.MeshBasicMaterial({ color: 0xe8e2d4, side: THREE.DoubleSide });
      const pivots = [];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.65), wingMat);
        wing.position.x = s * 1.2; wing.rotation.x = -Math.PI / 2;
        pivot.add(wing); bird.add(pivot); pivots.push(pivot);
      }
      scene.add(bird);
      const harbourSide = i < 5;
      ambient.gulls.push({ bird, pivots, cx: harbourSide ? 112 : 168, cz: harbourSide ? 146 : -34,
        r: 22 + i * 5, h: 26 + i * 3.5, speed: 0.14 + i * 0.016, phase: i * 1.9 });
    }
    // Butterflies over the flower meadows by the village and the lake.
    const bCols = [0xff8fab, 0xffd166, 0xc77dff, 0x8ecae6];
    for (let i = 0; i < 22; i++) {
      const b = new THREE.Group();
      const wingMat = new THREE.MeshBasicMaterial({ color: bCols[i % 4], side: THREE.DoubleSide });
      const pivots = [];
      for (const s of [-1, 1]) {
        const pivot = new THREE.Group();
        const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.34), wingMat);
        wing.position.x = s * 0.21; wing.rotation.x = -Math.PI / 2;
        pivot.add(wing); b.add(pivot); pivots.push(pivot);
      }
      scene.add(b);
      const nearLake = i >= 13;
      ambient.butterflies.push({ b, pivots, cx: nearLake ? 30 : -58, cz: nearLake ? 52 : 66,
        r: 6 + (i % 7) * 2.4, phase: i * 2.7, speed: 0.25 + (i % 5) * 0.06 });
    }
    // Mist sprites breathing over the waterfall plunge pool.
    for (let i = 0; i < 7; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: puffTex, color: 0xeaf6ff, transparent: true, opacity: 0.3, depthWrite: false }));
      sp.position.set(77 + (i % 3 - 1) * 2.6, Vale.WATER_Y + 1.6 + (i % 4) * 1.1, -24 + (i % 2) * 3);
      scene.add(sp);
      ambient.mist.push({ sp, phase: i * 1.3, baseY: sp.position.y });
    }
    // Distant sailboats on the horizon, harbour crates and pier lanterns.
    for (const [x, z, ry, col] of [[-300, 150, 0.8, 0xf7f1de], [320, 60, -1.2, 0xc94f4f], [180, 330, 2.4, 0xf2c14e]]) {
      const b = new THREE.Group();
      b.add(box(3.4, 1.4, 10, 0x6d4a2a, 0, 0.6, 0));
      b.add(cyl(0.14, 0.18, 11, 0x5d3d22, 0, 6, 0.5, 6));
      const sail = new THREE.Mesh(new THREE.BufferGeometry(),
        new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide }));
      sail.geometry.setAttribute('position', new THREE.Float32BufferAttribute(
        [0, 11, 0.5, 0, 2, 0.5, 0, 2, -4.6], 3));
      sail.geometry.computeVertexNormals(); b.add(sail);
      b.position.set(x, Vale.WATER_Y, z); b.rotation.y = ry;
      scene.add(b);
      ambient.distant.push({ b, phase: x * 0.01 });
    }
    for (const [x, z] of [[101, 133], [104, 136], [99, 137], [90, 124]]) {
      const y = H(x, z);
      scene.add(box(1.25, 1.25, 1.25, 0xc9a86a, x, y + 0.63, z, x * 0.07));
      scene.add(box(1.05, 1.05, 1.05, 0xa8895a, x + 0.2, y + 1.78, z - 0.15, x * 0.13));
      scene.add(cyl(0.55, 0.62, 1.25, 0x9a6b3a, x + 1.6, y + 0.63, z + 0.7, 10));
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.16, 7, 16), mat(0xcbbd93));
      coil.rotation.x = Math.PI / 2; coil.position.set(x - 1.4, y + 0.18, z + 0.9);
      coil.castShadow = true; scene.add(coil);
      Extras.circle(x, z, 0.95); Extras.circle(x + 1.6, z + 0.7, 0.7);
    }
    for (const [x, z] of [[104, 132], [114, 139], [124, 145]]) {
      scene.add(cyl(0.09, 0.12, 3.4, 0x4a3421, x, Vale.WATER_Y + 2.6, z, 6));
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffd98a }));
      lamp.position.set(x, Vale.WATER_Y + 4.45, z); scene.add(lamp);
    }
  }
  function tickAmbient(t, dt) {
    for (const g of ambient.gulls) {
      const a = t * g.speed + g.phase;
      g.bird.position.set(g.cx + Math.cos(a) * g.r, g.h + Math.sin(t * 0.8 + g.phase) * 2,
        g.cz + Math.sin(a) * g.r);
      g.bird.rotation.y = -a;
      const flap = Math.sin(t * 6.5 + g.phase) * 0.5;
      g.pivots[0].rotation.z = flap; g.pivots[1].rotation.z = -flap;
    }
    for (const bf of ambient.butterflies) {
      const a = t * bf.speed + bf.phase;
      const x = bf.cx + Math.cos(a) * bf.r, z = bf.cz + Math.sin(a * 1.3) * bf.r * 0.8;
      bf.b.position.set(x, H(x, z) + 1.5 + Math.sin(t * 2.2 + bf.phase) * 0.55, z);
      bf.b.rotation.y = -a;
      const flap = Math.sin(t * 16 + bf.phase) * 0.95;
      bf.pivots[0].rotation.z = flap; bf.pivots[1].rotation.z = -flap;
    }
    for (const m of ambient.mist) {
      const k = 0.5 + 0.5 * Math.sin(t * 0.9 + m.phase);
      m.sp.position.y = m.baseY + k * 1.6;
      const s = 5 + k * 4.5;
      m.sp.scale.set(s, s * 0.62, 1);
      m.sp.material.opacity = 0.16 + k * 0.2;
    }
    for (const d of ambient.distant) {
      d.b.position.y = Vale.WATER_Y + Math.sin(t * 0.7 + d.phase) * 0.35;
      d.b.rotation.z = Math.sin(t * 0.55 + d.phase) * 0.03;
    }
  }

  return { buildStable, buildHorse, animateHorse, poseHorseRider,
    buildSailboat, sailBoat, tickBoat, poseBoatRider, buildDock,
    buildGlider, deployGlider, stowGlider, updateGlider, poseGliderRider,
    buildAmbient, tickAmbient };
})();
