// Emberfall Vale — game loop, controls, quest chain and camera.
// Quest: speak with Elder Mara, gather five ember shards from the island's
// landmarks, then light the lighthouse beacon. Cross the vale on foot, by
// horse cart, on the stable horse, under sail, or gliding from the heights;
// six side contracts on the village notice board track it all.
'use strict';
(() => {
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 2200);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(innerWidth, innerHeight);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // Cinematic colour: ACES filmic curve + sRGB output for a golden-hour grade.
  if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  document.getElementById('app').appendChild(renderer.domElement);

  const sun = new THREE.DirectionalLight(0xffc98a, 1.38);
  sun.position.set(-260, 190, 150);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -90; sun.shadow.camera.right = 90;
  sun.shadow.camera.top = 90; sun.shadow.camera.bottom = -90;
  sun.shadow.camera.far = 800;
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.6; sun.shadow.radius = 2;
  scene.add(sun, sun.target);
  scene.add(new THREE.HemisphereLight(0xbfd9ff, 0x7a9a52, 0.62));
  const bounce = new THREE.DirectionalLight(0xffd9a8, 0.28);
  bounce.position.set(220, 90, -180); scene.add(bounce);

  Vale.buildTerrain(scene);
  const { sea, clouds } = Vale.buildSeaAndSky(scene);
  Vale.buildRoads(scene);
  Vale.buildVegetation ? null : null;
  Props.buildVillage(scene);
  const lighthouse = Props.buildLighthouse(scene);
  const windmill = Props.buildWindmill(scene);
  const castle = Props.buildCastle(scene);
  const harbour = Props.buildHarbour(scene);
  Props.buildShrineAndFarm(scene);
  Props.buildVegetation(scene);
  Extras.buildExtras(scene);
  const shards = Props.buildShards(scene);
  const villagers = Player.makeVillagers(scene);
  const cart = Player.makeCart(scene);
  cart.group.position.set(-50, Vale.heightAt(-50, 74), 74);
  cart.group.rotation.y = -0.9;
  // Traversal mounts: stable horse, two sailboats, the ember glider.
  Traversal.buildStable(scene);
  const horse = Traversal.buildHorse(scene);
  Traversal.buildDock(scene, 36, 47, Math.PI, 8.5);        // Mirror Lake dock
  const boats = [
    Traversal.buildSailboat(scene, 30.5, 37, -2.7, 0xf7f1de),   // Mirror Lake
    Traversal.buildSailboat(scene, 132, 155, 2.5, 0x4f7fc9),    // Lantern Harbour
  ];
  const glider = Traversal.buildGlider(scene);
  const noticeBoard = Contracts.buildNoticeBoard(scene);
  Traversal.buildAmbient(scene);

  const hero = Player.makePerson({ tunic: 0x3e6b8a, cloak: 0xb5502f, hair: 0x2e2018 });
  hero.group.scale.setScalar(0.94);   // fits the 2.85 m doorways
  scene.add(hero.group);
  const state = {
    started: !!shot, stage: 0, shards: 0, riding: false, won: false,
    x: -58, z: 74, y: 0, vy: 0, heading: Math.PI, speed: 0,
    camYaw: 0.4, camPitch: 0.34, camDist: 17, time: 0, startTime: 0, coins: 0, fish: 0, fishing: 0, achievements: {},
    inside: null, room: null, ix: 0, iz: 0, doorCooldown: 0, transitioning: false,
    horseRiding: false, sailing: false, boat: null, gliding: false, glideBank: 0,
    stats: { homes: new Set(), glide: 0, sail: 0, gallop: 0 }, contractsDone: {},
  };
  state.y = Vale.heightAt(state.x, state.z);

  // ---- input -------------------------------------------------------------
  const keys = {};
  addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyE') interact();
    if (e.code === 'KeyF') tryDeployGlider();
    if (e.code === 'KeyN') toggleMap();
    if (e.code === 'KeyM') Hud.toast(Hud.toggleMute() ? 'Sound off' : 'Sound on', 1400);
    if (e.code === 'Space') e.preventDefault();
  });
  addEventListener('keyup', (e) => { keys[e.code] = false; });
  let dragging = false, lastMX = 0, lastMY = 0;
  renderer.domElement.addEventListener('mousedown', (e) => { dragging = true; lastMX = e.clientX; lastMY = e.clientY; });
  addEventListener('mouseup', () => { dragging = false; });
  addEventListener('mousemove', (e) => {
    if (!dragging) return;
    state.camYaw -= (e.clientX - lastMX) * 0.005;
    state.camPitch = Vale.clamp(state.camPitch + (e.clientY - lastMY) * 0.004, 0.06, 1.15);
    lastMX = e.clientX; lastMY = e.clientY;
  });
  addEventListener('wheel', (e) => {
    state.camDist = Vale.clamp(state.camDist + Math.sign(e.deltaY) * 2.2, 8, 42);
  });
  function fitCamera() {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = camera.aspect < 0.8 ? 74 : camera.aspect < 1.15 ? 66 : 58;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', fitCamera); fitCamera();
  document.getElementById('quest').addEventListener('click', (e) => {
    e.currentTarget.classList.toggle('open');
  });
  document.getElementById('play').addEventListener('click', () => {
    document.getElementById('title').style.display = 'none';
    state.started = true; state.startTime = performance.now();
    Hud.startAudio();
    Hud.toast('Welcome to Emberfall Vale. Elder Mara waits by the well.');
  });
  // Touch: left stick moves, drag elsewhere orbits, buttons interact.
  const touchMove = { x: 0, y: 0 };
  const stick = document.getElementById('stick'), knob = document.getElementById('knob');
  let stickId = null;
  stick.addEventListener('touchstart', (e) => { stickId = e.changedTouches[0].identifier; e.preventDefault(); }, { passive: false });
  addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === stickId) {
        const r = stick.getBoundingClientRect();
        let dx = (t.clientX - (r.left + 64)) / 52, dy = (t.clientY - (r.top + 64)) / 52;
        const len = Math.hypot(dx, dy); if (len > 1) { dx /= len; dy /= len; }
        touchMove.x = dx; touchMove.y = -dy;
        knob.style.left = (39 + dx * 38) + 'px'; knob.style.top = (39 + dy * 38) + 'px';
      }
    }
  }, { passive: false });
  addEventListener('touchend', (e) => {
    for (const t of e.changedTouches) if (t.identifier === stickId) {
      stickId = null; touchMove.x = touchMove.y = 0;
      knob.style.left = '39px'; knob.style.top = '39px';
    }
  });
  let camTouch = null;
  renderer.domElement.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0]; camTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
  }, { passive: true });
  renderer.domElement.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) if (camTouch && t.identifier === camTouch.id) {
      state.camYaw -= (t.clientX - camTouch.x) * 0.006;
      state.camPitch = Vale.clamp(state.camPitch + (t.clientY - camTouch.y) * 0.005, 0.06, 1.15);
      camTouch.x = t.clientX; camTouch.y = t.clientY;
    }
    e.preventDefault();
  }, { passive: false });
  document.getElementById('btnE').addEventListener('touchstart', (e) => { e.preventDefault(); interact(); }, { passive: false });
  document.getElementById('btnMap').addEventListener('touchstart', (e) => { e.preventDefault(); toggleMap(); }, { passive: false });
  const jumpBtn = document.getElementById('btnJump');
  jumpBtn.addEventListener('touchstart', (e) => { e.preventDefault(); keys.Space = true; }, { passive: false });
  jumpBtn.addEventListener('touchend', () => { keys.Space = false; });
  let mapOpen = false;
  function toggleMap() {
    mapOpen = !mapOpen;
    document.getElementById('bigmap').style.display = mapOpen ? 'flex' : 'none';
    if (mapOpen) Hud.drawMap(document.getElementById('bigmapCanvas'),
      { x: state.x, z: state.z, heading: state.heading }, shards, true);
  }

  // ---- interior scenes: fade through the door into a complete room -----
  const fadeEl = document.getElementById('fade');
  function fadeTo(apply) {
    if (state.transitioning) return;
    state.transitioning = true;
    fadeEl.style.opacity = '1';
    setTimeout(() => {
      apply();
      fadeEl.style.opacity = '0';
      setTimeout(() => { state.transitioning = false; }, 260);
    }, 250);
  }
  function enterInterior(entry, instant = false) {
    const apply = () => {
      state.inside = entry;
      state.stats.homes.add(entry.id);
      state.room = Extras.buildInterior(entry);
      state.ix = 0; state.iz = state.room.D / 2 - 1.7;
      state.heading = Math.PI; state.y = 0; state.vy = 0; state.speed = 0;
      state.camYaw = 0; state.camPitch = 0.3; state.camDist = 8.5;
      state.room.scene.add(hero.group);
      Hud.regionBanner(entry.name, 'walk to the door to step back outside');
      if (entry.npc !== false) Hud.toast(state.room.line, 4600);
    };
    if (instant) apply(); else fadeTo(apply);
  }
  function exitInterior(instant = false) {
    const entry = state.inside; if (!entry) return;
    const apply = () => {
      state.inside = null; state.room = null;
      state.x = entry.spawnX; state.z = entry.spawnZ;
      state.heading = entry.spawnHeading;
      state.y = Vale.heightAt(state.x, state.z); state.vy = 0; state.speed = 0;
      state.camYaw = entry.spawnHeading + Math.PI + 0.85;   // side-back: clear of the roof
      state.camPitch = 0.34; state.camDist = 12.5;
      state.doorCooldown = state.time + 1.4;
      scene.add(hero.group);
    };
    if (instant) apply(); else fadeTo(apply);
  }

  // ---- quest chain -------------------------------------------------------
  const elder = villagers[0];
  function nearestShard() {
    return shards.filter((s) => !s.taken)
      .sort((a, b) => Math.hypot(a.x - state.x, a.z - state.z) - Math.hypot(b.x - state.x, b.z - state.z))[0];
  }
  function refreshQuest() {
    if (state.stage === 0) Hud.setQuest('The Emberfall Shards',
      'Elder Mara waits by the village well, beneath the market awnings.',
      'Talk to Elder Mara (E)');
    else if (state.stage === 1) {
      const s = nearestShard();
      Hud.setQuest('Gather the Ember Shards',
        'Five shards fell across the vale. Ride the stable horse, sail Mirror Lake, glide from the cliffs — and mind the contracts board by the well.',
        s ? `Nearest shard: ${s.place} (${Math.round(Math.hypot(s.x - state.x, s.z - state.z))} m)` : '');
    } else if (state.stage === 2) Hud.setQuest('Light the Beacon',
      'Every shard hums in your satchel. Carry them east along the amber road to the Ember Lighthouse.',
      `Reach the lighthouse (${Math.round(Math.hypot(176 - state.x, -46 - state.z))} m) and press E`);
    else Hud.setQuest('The Beacon Burns',
      'Emberfall Vale is safe for another year. The island is yours to wander.',
      'Explore freely — N opens the map');
    Hud.setShards(state.shards);
    Contracts.render(state);
    refreshInventory();
  }
  function refreshInventory() { Hud.setInventory(state, Vale.restoredCount()); }
  let currentRegion = 'Ember Village';
  function trackRegion() {
    let best = null, bd = 1e9;
    for (const r of Vale.REGIONS) {
      const d = Math.hypot(r.x - state.x, r.z - state.z);
      if (d < bd) { bd = d; best = r; }
    }
    if (best && bd < 46 && best.name !== currentRegion) {
      currentRegion = best.name;
      Hud.regionBanner(best.name, Vale.restoredCount() >= 7 ? 'fully restored ✦' : 'gather its ember shard to restore the colour');
    }
  }
  function achieve(id, label) {
    if (state.achievements[id]) return;
    state.achievements[id] = true;
    Hud.chime([784, 1046, 1568]);
    Hud.achieveToast(label); Hud.toast(`🏆 Achievement: ${label}`, 4600);
  }
  // ---- mounts: horse, sailboats, glider ----------------------------------
  function mountHorse() {
    state.horseRiding = true;
    state.x = horse.x; state.z = horse.z; state.heading = horse.heading;
    state.y = Vale.heightAt(state.x, state.z); state.vy = 0; state.speed = 0;
    state.camDist = 20;
    Hud.toast('🐴 You mount the stable horse. WASD rides, Shift gallops, E dismounts.');
  }
  function dismountHorse() {
    state.horseRiding = false;
    horse.x = state.x; horse.z = state.z; horse.heading = state.heading;
    state.x += Math.cos(state.heading) * 2.6; state.z -= Math.sin(state.heading) * 2.6;
    state.y = Vale.heightAt(state.x, state.z); state.speed = 0; state.camDist = 17;
    Hud.toast('You pat the horse and hop down. It will wait here for you.', 2600);
  }
  function boardBoat(boat) {
    state.sailing = true; state.boat = boat;
    state.x = boat.x; state.z = boat.z; state.heading = boat.heading;
    state.y = Vale.WATER_Y; state.vy = 0; state.speed = 0; state.camDist = 26;
    Hud.toast('⛵ You cast off. W fills the sail, S spills wind, A/D steer, E steps ashore near land.');
  }
  function leaveBoat() {
    const boat = state.boat;
    // Step ashore: search a ring around the boat for dry land or the dock.
    let best = null, bestScore = -1e9;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * Math.PI * 2;
      for (const r of [4.5, 6.5, 9]) {
        const x = boat.x + Math.sin(a) * r, z = boat.z + Math.cos(a) * r;
        const h = Vale.heightAt(x, z);
        if (h > Vale.WATER_Y - 0.15 && h - r * 0.35 > bestScore) { bestScore = h - r * 0.35; best = [x, z]; }
      }
    }
    if (!best) { Hud.toast('Too far from shore — sail closer to land or a dock to step ashore.', 3000); return; }
    state.sailing = false; state.boat = null;
    boat.speed = 0;
    [state.x, state.z] = Extras.resolve(best[0], best[1], 0.62);
    state.y = Vale.heightAt(state.x, state.z); state.speed = 0; state.camDist = 17;
    Hud.toast('You moor the boat and step ashore.', 2600);
  }
  function tryDeployGlider() {
    if (!state.started || state.inside || state.riding || state.horseRiding
        || state.sailing || state.gliding) return false;
    const ground = Math.max(Vale.heightAt(state.x, state.z), Vale.WATER_Y - 0.55);
    if (state.y - ground < 1.9 || state.vy > 1.2) return false;
    state.gliding = true; state.vy = Math.max(state.vy, -2.1);
    state.speed = Math.max(state.speed, 11);
    Traversal.deployGlider(glider);
    Hud.toast('🪂 The ember glider snaps open! A/D bank, ride the wind down.', 3200);
    return true;
  }
  function landGlider() {
    state.gliding = false; state.glideBank = 0;
    Traversal.stowGlider(glider);
  }

  function interact() {
    if (!state.started) return;
    if (state.sailing) { leaveBoat(); return; }
    if (state.horseRiding) { dismountHorse(); return; }
    if (state.inside) {
      const room = state.room;
      if (Math.abs(state.ix) < 1.3 && state.iz > room.D / 2 - 1.6) { exitInterior(); return; }
      if (room.npc.group.visible) {
        const np = room.npc.group.position;
        if (Math.hypot(np.x - state.ix, np.z - state.iz) < 3.2) { Hud.toast(room.line, 4600); return; }
      }
      Hud.toast('Walk to the door to step back outside.', 2200);
      return;
    }
    if (state.won) return;
    if (!state.riding && !state.gliding
        && Math.hypot(horse.x - state.x, horse.z - state.z) < 5.2) { mountHorse(); return; }
    if (!state.riding && !state.gliding) for (const boat of boats)
      if (Math.hypot(boat.x - state.x, boat.z - state.z) < 7.5) { boardBoat(boat); return; }
    if (!state.riding && Math.hypot(noticeBoard.x - state.x, noticeBoard.z - state.z) < 4.2) {
      const done = Contracts.doneCount(state);
      const next = Contracts.LIST.find((c) => !state.contractsDone[c.id]);
      Hud.toast(done >= 6 ? '📜 Every contract complete — the vale thanks you, Contract Master!'
        : `📜 Contracts ${done}/6. Next: ${next.name} — ${next.goal}. Progress is on your HUD.`, 5200);
      return;
    }
    if (!state.riding) for (const e of Extras.interiors)
      if (Math.hypot(e.x - state.x, e.z - state.z) < 3.2) { enterInterior(e); return; }
    const dElder = Math.hypot(elder.person.group.position.x - state.x, elder.person.group.position.z - state.z);
    if (state.stage === 0 && dElder < 5) {
      state.stage = 1; elder.marker.visible = false;
      Hud.chime([659, 880, 1108]);
      Hud.toast('Mara: “Five ember shards, traveller. Light our lighthouse before nightfall.”', 5200);
      refreshQuest(); return;
    }
    // Fishing spots at the lake islet and harbour pier: timing mini-game.
    const nearWater = Math.hypot(58 - state.x, 6 - state.z) < 9 || Math.hypot(112 - state.x, 138 - state.z) < 10;
    if (!state.riding && !state.gliding && nearWater) {
      if (!state.fishing) {
        state.fishing = performance.now() + 1400 + Math.random() * 2600;
        Hud.toast('🎣 You cast your line… press E when the water ripples!', 3000);
      } else if (performance.now() >= state.fishing && performance.now() < state.fishing + 900) {
        state.fishing = 0; state.fish++; refreshInventory();
        Hud.chime([988, 1318]);
        Hud.toast(`🐟 Caught a golden trout! Fish: ${state.fish}${state.fish >= 3 ? ' — Master Fisher achievement!' : ''}`, 4200);
        if (state.fish >= 3) achieve('fisher', 'Master Fisher');
      } else {
        state.fishing = 0;
        Hud.toast('Too soon — the fish darted away. Cast again with E.', 2800);
      }
      return;
    }
    const dCart = Math.hypot(cart.group.position.x - state.x, cart.group.position.z - state.z);
    if (!state.riding && dCart < 6) {
      state.riding = true; state.camDist = 24;
      Hud.toast('You climb onto the cart. WASD drives, E hops off.');
      return;
    }
    if (state.riding) {
      state.riding = false; state.camDist = 17;
      state.x += Math.sin(state.heading) * 3; state.z += Math.cos(state.heading) * 3;
      return;
    }
    if (state.stage === 2 && Math.hypot(176 - state.x, -46 - state.z) < 11) win();
  }
  const fireworks = [];
  function win() {
    state.stage = 3; state.won = true; Vale.restoreAll(); Hud.regionBanner('Ember Lighthouse', '✦ the whole vale is restored ✦'); refreshInventory();
    lighthouse.lamp.material.color.set(0xffe9a8);
    lighthouse.beam.material.opacity = 0.34;
    const mins = Math.max(1, Math.round((performance.now() - state.startTime) / 60000));
    Hud.chime([784, 988, 1175, 1568, 2093]);
    Hud.toast(`✦ The beacon is lit! Keeper Sella cheers from the cliff path. Journey time: ${mins} min ✦`, 9000);
    for (let i = 0; i < 7; i++) setTimeout(() => burst(176 + (Math.random() - 0.5) * 60, 46 + Math.random() * 22, -46 + (Math.random() - 0.5) * 60), i * 650);
    refreshQuest();
  }
  function burst(x, y, z) {
    const n = 130, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) {
      pos.set([x, y, z], i * 3);
      const a = Math.random() * 6.28, b = Math.acos(2 * Math.random() - 1), s = 9 + Math.random() * 10;
      vel.push([Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s]);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color: [0xffd166, 0xff8fab, 0x8ecae6, 0xb7f07a][Math.floor(Math.random() * 4)],
      size: 1.15, transparent: true, opacity: 1 }));
    scene.add(pts);
    fireworks.push({ pts, vel, life: 0 });
  }

  // ---- screenshot staging (real gameplay states, posed for the camera) ---
  function stageShot(name) {
    document.getElementById('title').style.display = 'none';
    state.started = true; state.startTime = performance.now() - 240000;
    elder.marker.visible = false;
    if (name === 'cover') {           // galloping to the village: castle + windmill beyond
      state.stage = 1; state.shards = 2;
      shards[0].taken = shards[1].taken = true;
      shards[0].group.visible = shards[1].group.visible = false;
      state.horseRiding = true; state.speed = 19;
      state.x = -45; state.z = 93; state.heading = -2.78;
      state.camYaw = 0.30; state.camPitch = 0.37; state.camDist = 24;
      state.coins = 6; state.fish = 2; Vale.setRestored([0, 1, 2]);
      state.stats.gallop = 312; state.stats.homes = new Set([0, 3, 5]);
      state.contractsDone = { gallop: true, hearths: true };
    } else if (name === 'sail') {    // under sail on Mirror Lake toward the village
      state.stage = 1; state.shards = 2;
      shards[3].taken = shards[4].taken = true;
      shards[3].group.visible = shards[4].group.visible = false;
      const boat = boats[0];
      boat.x = 34; boat.z = 26; boat.heading = -1.9; boat.speed = 8.5;
      state.sailing = true; state.boat = boat;
      state.x = boat.x; state.z = boat.z; state.heading = boat.heading; state.speed = 8.5;
      state.camYaw = 0.39; state.camPitch = 0.24; state.camDist = 24;
      state.coins = 9; state.fish = 3; Vale.setRestored([0, 4, 5]);
      state.stats.sail = 146; state.contractsDone = { trout: true };
    } else if (name === 'interior') {  // inside a village cottage: hearth, table, occupant
      state.stage = 1; state.shards = 2;
      shards[0].taken = shards[3].taken = true; shards[0].group.visible = shards[3].group.visible = false;
      state.x = -76; state.z = 58; state.coins = 8; Vale.setRestored([0, 5]);
      enterInterior(Extras.interiors[0], true);
      state.ix = -0.7; state.iz = 1.15; state.heading = -2.25;
      state.camYaw = 0.42; state.camPitch = 0.3; state.camDist = 8.5;
      state.contractsDone = { hearths: true }; state.stats.homes = new Set([0, 2, 4]);
    } else if (name === 'beacon') {   // gliding in to the lit lighthouse, vale restored
      state.stage = 3; state.shards = 5; state.won = true;
      shards.forEach((s) => { s.taken = true; s.group.visible = false; });
      lighthouse.lamp.material.color.set(0xffe9a8);
      lighthouse.beam.material.opacity = 0.34;
      state.gliding = true; state.speed = 13.5; state.glideBank = 0.18;
      Traversal.deployGlider(glider);
      state.x = 138; state.z = -24; state.heading = 2.09;
      state.camYaw = -0.51; state.camPitch = 0.12; state.camDist = 18;
      state.coins = 17; state.fish = 4; Vale.setRestored([0,1,2,3,4,5,6]);
      state.stats = { homes: new Set([0,1,2,3,4]), glide: 420, sail: 260, gallop: 480 };
      state.contractsDone = { trout: true, coins: true, hearths: true, flight: true, sail: true, gallop: true };
      burst(188, 54, -62); burst(162, 60, -6);
    }
    if (!state.inside && !state.sailing)
      state.y = Vale.heightAt(state.x, state.z) + (state.gliding ? 17 : 0);
    if (state.sailing) state.y = Vale.WATER_Y;
    refreshQuest();
    Contracts.render(state);
    const banner = { sail: ['Mirror Lake', '⛵ under sail on the lake'],
      interior: ["Elder Mara's Cottage", 'one of 17 enterable buildings'],
      beacon: ['Ember Lighthouse', '✦ the whole vale is restored ✦'] }[name];
    if (banner) Hud.regionBanner(banner[0], banner[1], 60000);
    if (name === 'beacon') Hud.achieveToast('Beacon Keeper', 'the vale is restored', 60000);
  }
  if (shot) stageShot(shot); else refreshQuest();

  // ---- main loop ---------------------------------------------------------
  // Distant mountain ring and circling birds for a deeper horizon.
  const mountainMat = new THREE.MeshLambertMaterial({ color: 0x7d94ad });
  const snowMat = new THREE.MeshLambertMaterial({ color: 0xf4f1e8 });
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * Math.PI * 2 + 0.22, d = 620 + (i % 3) * 90;
    const hgt = 120 + (i % 4) * 42;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(150, hgt, 6), mountainMat);
    peak.position.set(Math.cos(a) * d, hgt / 2 - 14, Math.sin(a) * d);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(52, hgt * 0.34, 6), snowMat);
    cap.position.set(peak.position.x, hgt - 14 - hgt * 0.17, peak.position.z);
    scene.add(peak, cap);
  }
  const birds = [];
  for (let i = 0; i < 9; i++) {
    const bird = new THREE.Group();
    const wingMat = new THREE.MeshBasicMaterial({ color: 0x33404d, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.8), wingMat);
      wing.position.x = s * 1.3; wing.rotation.x = -Math.PI / 2;
      const pivot = new THREE.Group(); pivot.add(wing); bird.add(pivot);
      bird.userData[s < 0 ? 'wl' : 'wr'] = pivot;
    }
    scene.add(bird);
    birds.push({ bird, r: 90 + i * 16, h: 62 + i * 4, speed: 0.05 + i * 0.006, phase: i * 1.7 });
  }
  // Ambient particles: golden ember motes drifting on the breeze.
  const moteSeed = [];
  const motePos = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) moteSeed.push({
    a: Math.random() * 6.28, r: 4 + Math.random() * 34,
    h: Math.random() * 7, sp: 0.05 + Math.random() * 0.12, rise: 0.25 + Math.random() * 0.5 });
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteCv = document.createElement('canvas'); moteCv.width = moteCv.height = 64;
  const mc = moteCv.getContext('2d');
  const mg = mc.createRadialGradient(32, 32, 1, 32, 32, 32);
  mg.addColorStop(0, 'rgba(255,244,205,1)'); mg.addColorStop(0.4, 'rgba(255,205,120,.55)');
  mg.addColorStop(1, 'rgba(255,190,100,0)');
  mc.fillStyle = mg; mc.fillRect(0, 0, 64, 64);
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(moteCv), color: 0xffcf87, size: 0.55, transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(motes);
  const clock = new THREE.Clock();
  let mapTick = 0, questTick = 0, contractTick = 0;
  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    state.time += dt;
    const t = state.time;

    // Movement: camera-relative WASD on foot and on mounts; the cart and
    // horse turn wider, the boat answers to sail and rudder, the glider
    // banks with A/D. Screenshot staging freezes travel so poses hold.
    let mx = 0, mz = 0;
    const prevX = state.x, prevZ = state.z;
    if (state.started && !mapOpen && !state.transitioning) {
      if (keys.KeyW || keys.ArrowUp) mz += 1;
      if (keys.KeyS || keys.ArrowDown) mz -= 1;
      if (keys.KeyA || keys.ArrowLeft) mx -= 1;
      if (keys.KeyD || keys.ArrowRight) mx += 1;
    }
    if (Math.hypot(touchMove.x, touchMove.y) > 0.18) { mx = touchMove.x; mz = touchMove.y; }
    const moving = mx !== 0 || mz !== 0;
    const sprint = keys.ShiftLeft || keys.ShiftRight;
    const groundHere = Math.max(Vale.heightAt(state.x, state.z), Vale.WATER_Y - 0.55);
    // Holding Space (or the touch jump button) in a fall snaps the glider
    // open; F does the same on keyboard.
    if (!shot && keys.Space && !state.gliding && state.started && !state.inside
        && state.y - groundHere > 1.9 && state.vy < 1.2) tryDeployGlider();
    if (state.sailing && state.boat) {
      const boat = state.boat;
      if (!shot) {
        const throttle = mz > 0.15 ? 1 : mz < -0.15 ? -1 : 0;
        const rudder = mx < -0.15 ? 1 : mx > 0.15 ? -1 : 0;   // A turns to port (screen left)
        const [nx, nz] = Traversal.sailBoat(boat, dt, throttle, rudder);
        // Shoreline: the hull needs water under it; slide along the shore
        // instead of beaching, and never sail through the islet or pier.
        const deepEnough = (x, z) => Vale.heightAt(x, z) < Vale.WATER_Y - 0.35;
        if (deepEnough(nx, nz)) { boat.x = nx; boat.z = nz; }
        else if (deepEnough(nx, boat.z)) { boat.x = nx; boat.speed *= 0.82; }
        else if (deepEnough(boat.x, nz)) { boat.z = nz; boat.speed *= 0.82; }
        else boat.speed *= 0.55;
        const d = Math.hypot(boat.x, boat.z);
        if (d > 330) { boat.x *= 330 / d; boat.z *= 330 / d; }
      }
      state.x = boat.x; state.z = boat.z; state.heading = boat.heading;
      state.speed = Math.abs(boat.speed); state.y = Vale.WATER_Y; state.vy = 0;
    } else if (state.gliding) {
      const bank = mx < -0.15 ? 1 : mx > 0.15 ? -1 : 0;       // A banks left
      state.glideBank += ((bank * 0.5) - state.glideBank) * Math.min(1, dt * 4);
      if (!shot) {
        state.heading += bank * dt * 1.05;
        state.speed += (13.5 - state.speed) * Math.min(1, dt * 1.6);
        state.x += Math.sin(state.heading) * state.speed * dt;
        state.z += Math.cos(state.heading) * state.speed * dt;
        const d = Math.hypot(state.x, state.z);
        if (d > 248) { state.x *= 248 / d; state.z *= 248 / d; }
      }
    } else {
      const topSpeed = state.inside ? (sprint ? 7 : 5.2)
        : state.riding ? 21
        : state.horseRiding ? (sprint ? 23 : 15.5)
        : sprint ? 13.5 : 8;
      if (!shot) state.speed += ((moving ? topSpeed : 0) - state.speed)
        * Math.min(1, dt * (state.riding || state.horseRiding ? 1.7 : 7));
      if (moving && !shot) {
        // Screen-space mapping: D / stick-right must move toward screen right.
        const want = Math.atan2(-mx, mz) + state.camYaw + Math.PI;
        let diff = want - state.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        state.heading += diff * Math.min(1, dt * (state.riding ? 2.2 : state.horseRiding ? 2.6 : 9));
      }
      if (!shot && state.speed > 0.05 && state.inside) {
        state.ix += Math.sin(state.heading) * state.speed * dt;
        state.iz += Math.cos(state.heading) * state.speed * dt;
      } else if (!shot && state.speed > 0.05) {
        state.x += Math.sin(state.heading) * state.speed * dt;
        state.z += Math.cos(state.heading) * state.speed * dt;
        const d = Math.hypot(state.x, state.z);
        if (d > 248) { state.x *= 248 / d; state.z *= 248 / d; }
      }
    }
    // Collision: walls, trees, rocks, fences and furniture block movement;
    // doorways stay passable. Mounts have wider bodies than the hero, the
    // glider only collides near the ground, and the boat uses the shoreline.
    // Indoors, local furniture colliders and the room bounds apply instead.
    if (state.inside) {
      const [rx, rz] = Extras.resolveLocal(state.room, state.ix, state.iz, 0.55);
      state.ix = rx; state.iz = rz;
      if (!state.transitioning && Math.abs(state.ix) < 0.85 && state.iz > state.room.D / 2 - 0.12)
        exitInterior();
    } else if (!state.sailing) {
      const bodyR = state.riding ? 1.85 : state.horseRiding ? 1.05 : 0.62;
      if (!state.gliding || state.y - groundHere < 3.2) {
        const [rx, rz] = Extras.resolve(state.x, state.z, bodyR);
        state.x = rx; state.z = rz;
      }
      // Mounts cannot squeeze through doorways: keep horse and cart clear
      // of every door trigger so they never wedge inside a house shell.
      if (state.riding || state.horseRiding) for (const e of Extras.interiors) {
        const dx = state.x - e.x, dz = state.z - e.z, d = Math.hypot(dx, dz);
        if (d < 2.4 && d > 0.01) { state.x = e.x + dx / d * 2.4; state.z = e.z + dz / d * 2.4; }
      }
      // Stepping up to a door fades into its interior scene (no hollow shell,
      // no squeezing through the doorway, no roof ever hidden).
      if (state.started && !state.riding && !state.horseRiding && !state.gliding
          && !state.transitioning && !shot && state.time > state.doorCooldown) {
        for (const e of Extras.interiors) {
          const dx = e.x - state.x, dz = e.z - state.z, dist = Math.hypot(dx, dz);
          const toward = dist > 0.01 && (Math.sin(state.heading) * dx + Math.cos(state.heading) * dz) / dist > 0.25;
          if (dist < 1.3 || (dist < 2.1 && toward && state.speed > 0.5)) { enterInterior(e); break; }
        }
      }
    }
    // Contract distances count real ground covered, not speed against a wall.
    if (!shot && !state.inside) {
      const step = Math.hypot(state.x - prevX, state.z - prevZ);
      if (step < 3) {
        if (state.horseRiding) state.stats.gallop += step;
        else if (state.sailing) state.stats.sail += step;
        else if (state.gliding) state.stats.glide += step;
      }
    }
    const ground = state.inside ? 0 : Math.max(Vale.heightAt(state.x, state.z), Vale.WATER_Y - 0.55);
    if (!state.sailing && !shot) {
      if (!state.riding && !state.horseRiding && !state.gliding
          && keys.Space && state.y <= ground + 0.05) state.vy = 8.6;
      if (state.gliding) {
        state.vy += (-2.05 - state.vy) * Math.min(1, dt * 2.6);   // gentle sink
        state.y += state.vy * dt;
        if (state.y <= ground + 0.04) { state.y = ground; state.vy = 0; landGlider();
          Hud.toast('You touch down and fold the glider away.', 2400); }
      } else {
        state.vy -= 24 * dt;
        state.y = Math.max(ground, state.y + state.vy * dt);
        if (state.y <= ground) state.vy = 0;
      }
    }

    // Place hero and mounts.
    if (state.horseRiding) { horse.x = state.x; horse.z = state.z; horse.heading = state.heading; }
    horse.group.position.set(horse.x, Vale.heightAt(horse.x, horse.z), horse.z);
    horse.group.rotation.y = horse.heading;
    const horseBob = Traversal.animateHorse(horse, state.horseRiding ? state.speed : 0, dt, t);
    for (const boat of boats) Traversal.tickBoat(boat, t, dt, state.sailing && state.boat === boat);
    if (state.gliding) Traversal.updateGlider(glider, state.x, state.y, state.z,
      state.heading, state.glideBank, t);
    if (state.sailing && state.boat) {
      const boat = state.boat;
      hero.group.position.set(boat.x - Math.sin(boat.heading) * 2.3,
        Vale.WATER_Y + 1.55 + Math.sin(t * 1.25 + boat.x) * 0.09,
        boat.z - Math.cos(boat.heading) * 2.3);
      hero.group.rotation.y = boat.heading;
      Traversal.poseBoatRider(hero);
    } else if (state.horseRiding) {
      hero.group.position.set(state.x - Math.sin(state.heading) * 0.1,
        ground + 2.62 + horseBob, state.z - Math.cos(state.heading) * 0.1);
      hero.group.rotation.y = state.heading;
      Traversal.poseHorseRider(hero);
    } else if (state.gliding) {
      hero.group.position.set(state.x, state.y, state.z);
      hero.group.rotation.y = state.heading;
      hero.group.rotation.z = state.glideBank * 0.55;
      Traversal.poseGliderRider(hero, t);
    } else if (state.riding) {
      cart.group.position.set(state.x, ground, state.z);
      cart.group.rotation.y = state.heading;
      cart.wheels.forEach((w) => { w.rotation.x += state.speed * dt / 0.95; });
      cart.phase += dt * state.speed * 0.85;
      cart.horseLegs.forEach((leg, i) => { leg.rotation.x = Math.sin(cart.phase + (i % 2) * Math.PI) * Math.min(0.65, state.speed / 22); });
      hero.group.position.set(state.x + Math.sin(state.heading) * 1.4, ground + 2.05, state.z + Math.cos(state.heading) * 1.4);
      hero.group.rotation.y = state.heading;
      hero.group.rotation.z = 0;
      hero.legL.rotation.x = hero.legR.rotation.x = -1.25;
      hero.armL.rotation.x = hero.armR.rotation.x = -0.7;
    } else if (state.inside) {
      hero.group.rotation.z = 0;
      hero.group.position.set(state.ix, state.y, state.iz);
      hero.group.rotation.y = state.heading;
      if (state.speed > 0.4) Player.animateWalk(hero, state.speed, dt);
      else { hero.legL.rotation.x *= 0.8; hero.legR.rotation.x *= 0.8; hero.armL.rotation.x = Math.sin(t * 1.4) * 0.06; hero.armR.rotation.x = -Math.sin(t * 1.4) * 0.06; }
    } else {
      hero.group.rotation.z = 0;
      hero.group.position.set(state.x, state.y, state.z);
      hero.group.rotation.y = state.heading;
      if (state.speed > 0.4) Player.animateWalk(hero, state.speed, dt);
      else { hero.legL.rotation.x *= 0.8; hero.legR.rotation.x *= 0.8; hero.armL.rotation.x = Math.sin(t * 1.4) * 0.06; hero.armR.rotation.x = -Math.sin(t * 1.4) * 0.06; }
    }

    // Shard pickup by touch, with a chime and a quest refresh.
    if (!state.inside && state.stage >= 1) for (const s of shards) {
      if (s.taken) continue;
      s.gem.rotation.y += dt * 2.2; s.ring.rotation.z += dt * 1.4;
      s.group.position.y = s.baseY + Math.sin(t * 2 + s.x) * 0.35;
      if (Math.hypot(s.x - state.x, s.z - state.z) < 3.4 && state.started && !shot) {
        s.taken = true; s.group.visible = false; state.shards++;
        const regionIdx = shards.indexOf(s) + 1;
        Vale.restoreRegion(regionIdx);
        Hud.regionBanner(Vale.REGIONS[regionIdx].name, '✦ ember colour restored ✦');
        burst(s.x, state.y + 9, s.z);
        Hud.chime();
        if (state.shards >= 5) { state.stage = 2; Hud.toast('All five shards gathered! Ride east to the Ember Lighthouse.', 5200); }
        else Hud.toast(`◆ Ember shard gathered (${state.shards} / 5) — ${5 - state.shards} remain.`);
        refreshQuest();
      }
    }

    // Golden coin hidden in this home's interior scene.
    if (state.inside && state.room.coin.visible) {
      const cp = state.room.coin.position;
      if (Math.hypot(cp.x - state.ix, cp.z - state.iz) < 2.3) {
        state.inside.coinTaken = true; state.room.coin.visible = false;
        state.coins++; refreshInventory(); Hud.chime([1318, 1760]);
        Hud.toast(`🪙 Golden coin! ${state.coins} collected${state.coins >= 8 ? ' — Treasure Hunter achievement!' : ''}`, 3200);
        if (state.coins >= 8) achieve('coins', 'Treasure Hunter');
      }
    }
    // Golden coins: landmarks and the lake islet.
    if (!state.inside) for (const c of Extras.coins) {
      if (c.taken) continue;
      const wp = new THREE.Vector3(); c.mesh.getWorldPosition(wp);
      if (state.started && !shot && Math.hypot(wp.x - state.x, wp.z - state.z) < 2.1 && Math.abs(wp.y - (state.y + 1.4)) < 2.6) {
        c.taken = true; c.mesh.visible = false; state.coins++; refreshInventory();
        Hud.chime([1318, 1760]);
        Hud.toast(`🪙 Golden coin! ${state.coins} collected${state.coins >= 8 ? ' — Treasure Hunter achievement!' : ''}`, 3200);
        if (state.coins >= 8) achieve('coins', 'Treasure Hunter');
      }
    }
    if (state.fishing && performance.now() >= state.fishing && performance.now() < state.fishing + 900
        && Math.random() < dt * 6) Hud.toast('💧 The water ripples — press E!', 850);
    // Villagers amble around their homes; the elder stays by the well.
    for (const v of villagers) {
      const p = v.person;
      if (v.marker) v.marker.position.y = 4.1 + Math.sin(t * 2.6) * 0.22;
      if (v.elder) { p.group.rotation.y = Math.atan2(state.x - v.homeX, state.z - v.homeZ); continue; }
      v.wait -= dt;
      const dx = v.tx - p.group.position.x, dz = v.tz - p.group.position.z, dist = Math.hypot(dx, dz);
      if (dist < 0.6) {
        if (v.wait <= 0) { v.tx = v.homeX + (Math.random() - 0.5) * 22; v.tz = v.homeZ + (Math.random() - 0.5) * 22; v.wait = 2 + Math.random() * 5; }
      } else {
        p.group.position.x += dx / dist * dt * 2.1;
        p.group.position.z += dz / dist * dt * 2.1;
        p.group.rotation.y = Math.atan2(dx, dz);
        Player.animateWalk(p, 2.1, dt);
      }
      { const [rx, rz] = Extras.resolve(p.group.position.x, p.group.position.z, 0.55);
        p.group.position.x = rx; p.group.position.z = rz; }
      p.group.position.y = Vale.heightAt(p.group.position.x, p.group.position.z);
    }

    // Living world: windmill sails, boats bobbing, clouds, sea shimmer, flag.
    windmill.sails.rotation.z += dt * 0.55;
    harbour.boats.forEach((b, i) => { b.position.y = Vale.WATER_Y + 0.15 + Math.sin(t * 1.3 + i * 2) * 0.14; b.rotation.z = Math.sin(t + i) * 0.035; });
    clouds.children.forEach((c, i) => { c.position.x += dt * (1.1 + i % 3 * 0.35); if (c.position.x > 430) c.position.x = -430; });
    sea.material.opacity = 0.86 + Math.sin(t * 0.8) * 0.03;
    if (sea.material.map) { sea.material.map.offset.set(t * 0.006, t * 0.004); }
    if (Props.tick) Props.tick(t, dt);
    Extras.tick(t, dt, state.x, state.z);
    Traversal.tickAmbient(t, dt);
    if (!shot && state.started) {
      for (const c of Contracts.update(state)) {
        Hud.chime([880, 1174, 1568]);
        Hud.achieveToast('Contract complete', c.name);
        Hud.toast(`📜 Contract complete: ${c.name} (${Contracts.doneCount(state)}/6)`, 4600);
        Contracts.render(state);
        if (Contracts.doneCount(state) >= 6) achieve('contracts', 'Vale Contract Master');
      }
      contractTick += dt;
      if (contractTick > 0.5) { contractTick = 0; Contracts.render(state); }
    }
    Vale.tickRestore(dt);
    if (state.started && !shot && !state.inside) trackRegion();
    if (state.inside) Extras.tickInterior(state.room, t, state.ix, state.iz);
    // Drifting ember motes / petals around the traveller.
    {
      const pos = motes.geometry.attributes.position;
      for (let i = 0; i < moteSeed.length; i++) {
        const s = moteSeed[i];
        const px = state.x + Math.sin(s.a + t * s.sp) * s.r;
        const pz = state.z + Math.cos(s.a * 1.3 + t * s.sp * 0.8) * s.r;
        const py = state.y + 1 + ((s.h + t * s.rise) % 7);
        pos.setXYZ(i, px, py, pz);
      }
      pos.needsUpdate = true;
    }
    castle.flag.rotation.y = Math.sin(t * 3.2) * 0.28;
    if (state.won) lighthouse.beamPivot.rotation.y += dt * 0.5;
    for (const b of birds) {
      const a = t * b.speed + b.phase;
      b.bird.position.set(Math.cos(a) * b.r, b.h + Math.sin(t * 0.9 + b.phase) * 2.5, Math.sin(a) * b.r);
      b.bird.rotation.y = -a;
      const flap = Math.sin(t * 7 + b.phase) * 0.55;
      b.bird.userData.wl.rotation.z = flap; b.bird.userData.wr.rotation.z = -flap;
    }
    for (let i = fireworks.length - 1; i >= 0; i--) {
      const f = fireworks[i]; f.life += dt;
      const pos = f.pts.geometry.attributes.position;
      for (let j = 0; j < f.vel.length; j++) {
        f.vel[j][1] -= 5.5 * dt;
        pos.setXYZ(j, pos.getX(j) + f.vel[j][0] * dt, pos.getY(j) + f.vel[j][1] * dt, pos.getZ(j) + f.vel[j][2] * dt);
      }
      pos.needsUpdate = true;
      f.pts.material.opacity = Math.max(0, 1 - f.life / 2.4);
      if (f.life > 2.4) { scene.remove(f.pts); fireworks.splice(i, 1); }
    }

    // Third-person camera with terrain clearance; sun shadow follows.
    // Indoors the camera stays inside the room, framed on the hero.
    if (state.inside) {
      const room = state.room;
      const dist = Math.min(state.camDist, 9);
      const ox = Math.sin(state.camYaw), oz = Math.cos(state.camYaw);
      let cx = Vale.clamp(state.ix + ox * Math.cos(state.camPitch) * dist,
        -room.W / 2 + 0.7, room.W / 2 - 0.7);
      let cz = Vale.clamp(state.iz + oz * Math.cos(state.camPitch) * dist,
        -room.D / 2 + 0.7, room.D / 2 - 0.55);
      let cy = Vale.clamp(1.7 + Math.sin(state.camPitch) * dist, 2.4, 4.35);
      // Near a wall the clamped orbit would sit on the hero's head; pull
      // back to the best room corner instead so the whole room reads.
      if (Math.hypot(cx - state.ix, cz - state.iz) < 5.2) {
        let best = null, bestScore = -1e9;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const kx = sx * (room.W / 2 - 0.85), kz = sz * (room.D / 2 - 0.85);
          const score = (kx - state.ix) * ox + (kz - state.iz) * oz
            + Math.hypot(kx - state.ix, kz - state.iz) * 0.35 + kx * 0.03;   // east corner frames the hearth
          if (score > bestScore) { bestScore = score; best = [kx, kz]; }
        }
        cx = best[0]; cz = best[1]; cy = 4.2;
      }
      camera.position.lerp(new THREE.Vector3(cx, cy, cz), shot ? 1 : Math.min(1, dt * 8));
      camera.lookAt(state.ix * 0.78, 1.5, state.iz * 0.78 - 0.35);
    } else {
      const target = new THREE.Vector3(state.x, state.y + 2.9, state.z);
      const cx = state.x + Math.sin(state.camYaw) * Math.cos(state.camPitch) * state.camDist;
      const cz = state.z + Math.cos(state.camYaw) * Math.cos(state.camPitch) * state.camDist;
      const cy = Math.max(state.y + Math.sin(state.camPitch) * state.camDist + 2.2, Vale.heightAt(cx, cz) + 2.4);
      const [rx, rz] = Extras.resolve(cx, cz, 0.7);
      camera.position.lerp(new THREE.Vector3(rx, Math.max(cy, Vale.heightAt(rx, rz) + 1.6), rz), shot ? 1 : Math.min(1, dt * 7));
      camera.lookAt(target);
    }
    sun.position.set(state.x - 260, 190, state.z + 150);
    sun.target.position.set(state.x, 0, state.z);

    mapTick += dt; questTick += dt;
    if (mapTick > 0.12) {
      mapTick = 0;
      Hud.drawMap(document.getElementById('minimap'), { x: state.x, z: state.z, heading: state.heading }, shards, false);
      Hud.setCompass(state.heading);
    }
    if (questTick > 1.2 && (state.stage === 1 || state.stage === 2)) { questTick = 0; refreshQuest(); }
    renderer.render(state.inside ? state.room.scene : scene, camera);
  }
  frame();
  window.__vale = { state, scene, camera, renderer, enterInterior, exitInterior, interiors: Extras.interiors, horse, boats, glider, noticeBoard, interact, tryDeployGlider };
})();
