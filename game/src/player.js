// Emberfall Vale — the traveller, villagers and the horse cart.
// Characters are articulated low-poly figures: swinging arms and legs,
// a cloak that trails behind, and a lantern that glows at dusk.
'use strict';
const Player = (() => {
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  function limb(w, h, d, c) {
    const pivot = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.y = -h / 2; m.castShadow = true; pivot.add(m);
    return pivot;
  }
  function makePerson({ tunic, cloak, skin = 0xe8b88a, hair = 0x4a3220, hat = null }) {
    const g = new THREE.Group();
    const legL = limb(0.34, 0.95, 0.38, 0x5a4632); legL.position.set(-0.24, 0.98, 0);
    const legR = limb(0.34, 0.95, 0.38, 0x5a4632); legR.position.set(0.24, 0.98, 0);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.15, 0.55), mat(tunic));
    torso.position.y = 1.55; torso.castShadow = true;
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.2, 0.59), mat(0x4a3220));
    belt.position.y = 1.12;
    const armL = limb(0.3, 0.95, 0.34, tunic); armL.position.set(-0.62, 2.02, 0);
    const armR = limb(0.3, 0.95, 0.34, tunic); armR.position.set(0.62, 2.02, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), mat(skin));
    head.position.y = 2.52; head.castShadow = true;
    const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat(hair));
    hairCap.position.y = 2.58;
    const cloakMesh = new THREE.Mesh(new THREE.ConeGeometry(0.82, 2.0, 12, 1, true),
      new THREE.MeshLambertMaterial({ color: cloak, side: THREE.DoubleSide }));
    cloakMesh.position.set(0, 1.32, -0.36); cloakMesh.rotation.x = 0.16;
    // Face, scarf, backpack, boots and hands for a finished character read.
    for (const ex of [-0.15, 0.15]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mat(0x2b2118));
      eye.position.set(ex, 2.56, 0.39); g.add(eye);
    }
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(skin));
    nose.position.set(0, 2.46, 0.42); g.add(nose);
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.13, 8, 16), mat(cloak));
    scarf.position.y = 2.14; scarf.rotation.x = Math.PI / 2; g.add(scarf);
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.85, 0.36), mat(0x8a6238));
    pack.position.set(0, 1.62, -0.48); pack.castShadow = true; g.add(pack);
    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.72, 9), mat(0xc94f4f));
    bedroll.rotation.z = Math.PI / 2; bedroll.position.set(0, 2.14, -0.48); g.add(bedroll);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.06),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    buckle.position.set(0, 1.12, 0.31); g.add(buckle);
    g.add(legL, legR, torso, belt, armL, armR, head, hairCap, cloakMesh);
    for (const leg of [legL, legR]) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.24, 0.58), mat(0x4a3220));
      boot.position.set(0, -0.92, 0.09); boot.castShadow = true; leg.add(boot);
    }
    for (const arm of [armL, armR]) {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.17, 9, 7), mat(skin));
      hand.position.y = -0.98; arm.add(hand);
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.23, 0.24, 9), mat(cloak));
      cuff.position.y = -0.8; arm.add(cuff);
    }
    if (hat) {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.1, 14), mat(hat));
      brim.position.y = 2.82;
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.75, 12), mat(hat));
      top.position.y = 3.2;
      g.add(brim, top);
    }
    return { group: g, legL, legR, armL, armR, cloakMesh, phase: 0 };
  }
  function animateWalk(p, speed, dt) {
    p.phase += dt * (2.2 + speed * 1.15);
    const swing = Math.min(1, speed / 6) * 0.75;
    const s = Math.sin(p.phase) * swing;
    p.legL.rotation.x = s; p.legR.rotation.x = -s;
    p.armL.rotation.x = -s * 0.8; p.armR.rotation.x = s * 0.8;
    p.group.position.y += Math.abs(Math.cos(p.phase)) * 0.05 * Math.min(1, speed / 6);
    p.cloakMesh.rotation.x = 0.16 + Math.min(0.5, speed * 0.045);
  }

  function makeCart(scene) {
    const g = new THREE.Group();
    const wood = 0x8a6238, dark = 0x6d4a2a;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.35, 3.6), mat(wood));
    bed.position.y = 1.25; bed.castShadow = true; g.add(bed);
    for (const sx of [-1.15, 1.15]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 3.6), mat(dark));
      side.position.set(sx, 1.8, 0); side.castShadow = true; g.add(side);
    }
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.7), mat(dark));
    bench.position.set(0, 1.95, 1.55); g.add(bench);
    // Canvas canopy hoops, barrels and a hanging lantern.
    for (const hz of [-1.5, -0.4, 0.7]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.07, 7, 18, Math.PI), mat(dark));
      hoop.position.set(0, 2.15, hz); hoop.castShadow = true; g.add(hoop);
    }
    // Rolled canvas cover lashed along the cart side.
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.6, 10), mat(0xf0e2c4));
    roll.rotation.x = Math.PI / 2; roll.position.set(-1.28, 2.35, -0.4); roll.castShadow = true; g.add(roll);
    for (const [bx, bz] of [[-0.72, 0.55], [0.72, 0.55]]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 12), mat(0x9a6b3a));
      barrel.position.set(bx, 1.92, bz); barrel.castShadow = true; g.add(barrel);
      for (const ry of [-0.3, 0.3]) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.045, 6, 18), mat(0x3d3d44));
        band.rotation.x = Math.PI / 2; band.position.set(bx, 1.92 + ry, bz); g.add(band);
      }
    }
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), mat(dark));
    lampPost.position.set(1.25, 2.6, 1.7); g.add(lampPost);
    const cartLamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    cartLamp.position.set(1.25, 3.42, 1.7); g.add(cartLamp);
    const cartLight = new THREE.PointLight(0xffc978, 0.9, 15);
    cartLight.position.copy(cartLamp.position); g.add(cartLight);
    for (let i = 0; i < 4; i++) {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), mat([0xc9a86a, 0xa8895a, 0xb5502f][i % 3]));
      crate.position.set(-0.55 + (i % 2) * 1.1, 1.85, -0.9 + Math.floor(i / 2) * 1.0);
      crate.castShadow = true; g.add(crate);
    }
    const wheels = [];
    for (const sx of [-1.35, 1.35]) {
      const wheel = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.13, 8, 20), mat(dark));
      rim.castShadow = true; wheel.add(rim);
      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.8, 0.12), mat(wood));
        spoke.rotation.z = i * Math.PI / 4; wheel.add(spoke);
      }
      wheel.position.set(sx, 0.98, -0.4); wheel.rotation.y = Math.PI / 2;
      g.add(wheel); wheels.push(wheel);
    }
    for (const sx of [-0.7, 0.7]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 6), mat(dark));
      shaft.rotation.x = Math.PI / 2 - 0.1; shaft.position.set(sx, 1.25, 3.2); g.add(shaft);
    }
    // The horse: body, neck, head, legs, mane and tail.
    const horse = new THREE.Group(), coat = 0x7a4a28;
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.15, 2.5), mat(coat));
    body.position.y = 1.75; body.castShadow = true; horse.add(body);
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.3, 0.7), mat(coat));
    neck.position.set(0, 2.45, 1.45); neck.rotation.x = -0.6; neck.castShadow = true; horse.add(neck);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.55, 1.15), mat(coat));
    head.position.set(0, 3.05, 2.05); head.rotation.x = 0.35; head.castShadow = true; horse.add(head);
    for (const sx of [-0.18, 0.18]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.4, 6), mat(0x5d3a20));
      ear.position.set(sx, 3.5, 1.7); horse.add(ear);
    }
    const mane = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.5), mat(0x3d2817));
    mane.position.set(0, 2.7, 1.25); mane.rotation.x = -0.6; horse.add(mane);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.5, 7), mat(0x3d2817));
    tail.position.set(0, 1.85, -1.45); tail.rotation.x = 0.5; horse.add(tail);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 1.0), mat(0xb5502f));
    saddle.position.set(0, 2.42, 0.1); horse.add(saddle);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.62, 1.25), mat(0x51627e));
    blanket.position.set(0, 2.12, 0.1); horse.add(blanket);
    for (const ex of [-0.27, 0.27]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), mat(0x201812));
      eye.position.set(ex, 3.22, 2.28); horse.add(eye);
    }
    const bridle = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 6, 14), mat(0x4a3220));
    bridle.position.set(0, 2.92, 2.42); bridle.rotation.x = 0.35; horse.add(bridle);
    const blaze = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.06), mat(0xf4efe4));
    blaze.position.set(0, 3.18, 2.56); blaze.rotation.x = 0.35; horse.add(blaze);
    const horseLegs = [];
    for (const [lx, lz] of [[-0.36, 0.95], [0.36, 0.95], [-0.36, -0.95], [0.36, -0.95]]) {
      const leg = limb(0.3, 1.35, 0.34, coat);
      leg.position.set(lx, 1.35, lz); horse.add(leg); horseLegs.push(leg);
    }
    horse.position.set(0, 0, 5.4);
    g.add(horse);
    scene.add(g);
    return { group: g, wheels, horseLegs, phase: 0 };
  }

  function makeVillagers(scene) {
    const defs = [
      { name: 'Elder Mara', x: -55, z: 55, tunic: 0x7a4a8a, cloak: 0x5a3570, hair: 0xd8d3c8, elder: true },
      { name: 'Bram the baker', x: -52, z: 68, tunic: 0xc9a86a, cloak: 0x8a6238 },
      { name: 'Fisher Wren', x: 92, z: 118, tunic: 0x4f7fc9, cloak: 0x35598f, hat: 0xe3c565 },
      { name: 'Smith Odal', x: -70, z: 66, tunic: 0x6b6b72, cloak: 0x4a3220 },
      { name: 'Herbalist Ilya', x: 14, z: -88, tunic: 0x53a05a, cloak: 0x35703c, hat: 0x53a05a },
      { name: 'Farmer Tobin', x: -110, z: 100, tunic: 0xb5502f, cloak: 0x7a3a22, hat: 0xe3c565 },
      { name: 'Keeper Sella', x: 168, z: -36, tunic: 0xc94f4f, cloak: 0x8a3b2e },
    ];
    return defs.map((d) => {
      const p = makePerson(d);
      p.group.scale.setScalar(0.92);
      p.group.position.set(d.x, Vale.heightAt(d.x, d.z), d.z);
      p.group.rotation.y = Math.random() * 6.28;
      scene.add(p.group);
      let marker = null;
      if (d.elder) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 96;
        const ctx = cv.getContext('2d');
        ctx.font = 'bold 72px Georgia'; ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd98a'; ctx.strokeStyle = 'rgba(60,35,5,.9)'; ctx.lineWidth = 8;
        ctx.strokeText('!', 48, 74); ctx.fillText('!', 48, 74);
        marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false }));
        marker.scale.set(1.5, 1.5, 1); marker.position.y = 4.1;
        p.group.add(marker);
      }
      return { ...d, person: p, homeX: d.x, homeZ: d.z, tx: d.x, tz: d.z, wait: Math.random() * 4, marker };
    });
  }

  return { makePerson, animateWalk, makeCart, makeVillagers };
})();
