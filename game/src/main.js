// Emberfall Vale — game loop, controls, quest chain and camera.
// Quest: speak with 玛拉长老, gather five ember shards from the island's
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
  const { sea, clouds, skyMat, sunSprite, cloudMat } = Vale.buildSeaAndSky(scene);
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
  Traversal.buildDock(scene, 36, 47, Math.PI, 8.5);        // 明镜湖 dock
  const boats = [
    Traversal.buildSailboat(scene, 30.5, 37, -2.7, 0xf7f1de),   // 明镜湖
    Traversal.buildSailboat(scene, 132, 155, 2.5, 0x4f7fc9),    // 提灯港
  ];
  const glider = Traversal.buildGlider(scene);
  const noticeBoard = Contracts.buildNoticeBoard(scene);
  Traversal.buildAmbient(scene);

  const hero = Player.makePerson({ tunic: 0x3e6b8a, cloak: 0xb5502f, hair: 0x2e2018 });
  hero.group.scale.setScalar(0.94);   // fits the 2.85 m doorways
  scene.add(hero.group);
  // Ember sword in the right hand + a lantern that wakes at night.
  const sword = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.35, 0.2),
    new THREE.MeshPhongMaterial({ color: 0xdfe6ee, emissive: 0x664411, shininess: 160 }));
  blade.position.y = -1.62; sword.add(blade);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.3),
    new THREE.MeshPhongMaterial({ color: 0xffd166, emissive: 0x775500, shininess: 120 }));
  guard.position.y = -0.98; sword.add(guard);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.34, 7),
    new THREE.MeshLambertMaterial({ color: 0x4a3220 }));
  grip.position.y = -0.82; sword.add(grip);
  sword.rotation.x = 0.5;
  hero.armR.add(sword);
  const heroLantern = new THREE.PointLight(0xffc978, 0, 17, 1.3);
  heroLantern.position.set(0, 2.6, 0.8); hero.group.add(heroLantern);
  // 莉娅 waits by the village well: the obvious first companion. Any other
  // villager (except the elder) can be recruited instead.
  const liya = Player.makePerson({ tunic: 0x2e8a7a, cloak: 0xe8a33d, hair: 0x6d3a1e, hat: 0x2e8a7a });
  liya.group.scale.setScalar(0.92);
  liya.group.position.set(-52.5, Vale.heightAt(-52.5, 71), 71);
  scene.add(liya.group);
  villagers.push({ name: '莉娅', x: -52.5, z: 71, person: liya, homeX: -52.5, homeZ: 71,
    tx: -52.5, tz: 71, wait: 2, marker: null, recruitable: true,
    lines: ['莉娅：“我眼尖，附近的金币和宝箱逃不过我。跟着你，路上不无聊。”',
      '莉娅：“史莱姆怕火，我的余烬弹能帮你打。按 J 挥剑，C 让我跟随或等待。”',
      '莉娅：“鸦堡大厅的宝库在楼上，钥匙好像在壁炉台上。”',
      '莉娅：“下雨天鱼更容易咬钩，夜里我陪你看灯塔。”'] });
  for (const v of villagers) if (!v.elder && !v.lines)
    v.lines = [`${v.name}：“好，我跟你走！路上我帮你留意金币、宝箱和史莱姆。”`,
      `${v.name}：“按 C 我就原地等你，再按 C 继续跟上。按 X 我就回家。”`];
  const state = {
    started: !!shot, stage: 0, shards: 0, riding: false, won: false,
    x: -58, z: 74, y: 0, vy: 0, heading: Math.PI, speed: 0,
    camYaw: 0.4, camPitch: 0.34, camDist: 17, time: 0, startTime: 0, coins: 0, fish: 0, fishing: 0, achievements: {},
    inside: null, room: null, ix: 0, iz: 0, doorCooldown: 0, transitioning: false,
    horseRiding: false, sailing: false, boat: null, gliding: false, glideBank: 0,
    stats: { homes: new Set(), glide: 0, sail: 0, gallop: 0 }, contractsDone: {},
    hp: 5, maxHp: 5, keys: 0, gems: 0, chestsOpened: 0, attackCd: 0, hurtCd: 0, swing: 0,
    companion: null, compMode: 'follow', compTalk: 0, compHintCd: 0, compBoltCd: 0,
    dayTime: 10.2, weather: '晴', weatherTimer: 75, rainAmt: 0,
  };
  state.y = Vale.heightAt(state.x, state.z);

  // ---- input -------------------------------------------------------------
  const keys = {};
  addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (e.code === 'KeyE') interact();
    if (e.code === 'KeyF') tryDeployGlider();
    if (e.code === 'KeyN') toggleMap();
    if (e.code === 'KeyM') Hud.toast(Hud.toggleMute() ? '声音已关' : '声音已开', 1400);
    if (e.code === 'KeyJ') attack();
    if (e.code === 'KeyC') toggleCompanionMode();
    if (e.code === 'KeyX') dismissCompanion();
    if (e.code === 'KeyT') { state.dayTime = (state.dayTime + 3) % 24; Hud.toast('⏰ 时间快进到 ' + clockLabel(), 4200); }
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
    Hud.toast('欢迎来到余烬谷。玛拉长老在水井边等你，莉娅也在附近——靠近她按 E 就能招募伴侣。', 5200);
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
  document.getElementById('btnAtk').addEventListener('touchstart', (e) => { e.preventDefault(); attack(); }, { passive: false });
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
      if (state.companion) {
        state.room.scene.add(state.companion.person.group);
        state.companion.person.group.position.set(1.8, 0, state.room.D / 2 - 2.4);
      }
      Hud.regionBanner(entry.name, entry.kind === 'hall' ? '王座 · 壁炉 · 楼梯上是宝库' : '走到门口即可回到屋外');
      if (entry.npc !== false) Hud.toast(state.room.line, 5600);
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
      if (state.companion) {
        scene.add(state.companion.person.group);
        state.companion.person.group.position.set(state.x + 2.2, state.y, state.z + 1.5);
      }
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
    if (state.stage === 0) Hud.setQuest('余烬碎片',
      '玛拉长老在村口水井边、集市遮阳棚下等你。',
      '与玛拉长老交谈（按 E）');
    else if (state.stage === 1) {
      const s = nearestShard();
      Hud.setQuest('收集余烬碎片',
        '五块碎片散落在山谷各处。骑马、在明镜湖航行、从悬崖滑翔——也别忘了水井边的契约公告板。',
        s ? `最近的碎片：${s.place}（${Math.round(Math.hypot(s.x - state.x, s.z - state.z))} 米）` : '');
    } else if (state.stage === 2) Hud.setQuest('点亮灯塔',
      '五块碎片在你的行囊里嗡嗡作响。沿琥珀色道路向东，把它们带到余烬灯塔。',
      `前往灯塔（${Math.round(Math.hypot(176 - state.x, -46 - state.z))} 米），到达后按 E`);
    else Hud.setQuest('灯塔已燃',
      '余烬谷又平安了一年。这座岛随你漫游。',
      '自由探索——按 N 打开地图');
    Hud.setShards(state.shards);
    Contracts.render(state);
    refreshInventory();
  }
  function refreshInventory() { Hud.setInventory(state, Vale.restoredCount()); }
  let currentRegion = '余烬村';
  function trackRegion() {
    let best = null, bd = 1e9;
    for (const r of Vale.REGIONS) {
      const d = Math.hypot(r.x - state.x, r.z - state.z);
      if (d < bd) { bd = d; best = r; }
    }
    if (best && bd < 46 && best.name !== currentRegion) {
      currentRegion = best.name;
      Hud.regionBanner(best.name, Vale.restoredCount() >= 7 ? '已完全复苏 ✦' : '收集这里的余烬碎片，恢复色彩');
    }
  }
  function achieve(id, label) {
    if (state.achievements[id]) return;
    state.achievements[id] = true;
    Hud.chime([784, 1046, 1568]);
    Hud.achieveToast(label); Hud.toast(`🏆 成就解锁：${label}`, 4600);
  }
  // ---- mounts: horse, sailboats, glider ----------------------------------
  function mountHorse() {
    state.horseRiding = true;
    state.x = horse.x; state.z = horse.z; state.heading = horse.heading;
    state.y = Vale.heightAt(state.x, state.z); state.vy = 0; state.speed = 0;
    state.camDist = 20;
    Hud.toast('🐴 你骑上了马厩的马。WASD 骑行，Shift 疾驰，E 下马。');
  }
  function dismountHorse() {
    state.horseRiding = false;
    horse.x = state.x; horse.z = state.z; horse.heading = state.heading;
    state.x += Math.cos(state.heading) * 2.6; state.z -= Math.sin(state.heading) * 2.6;
    state.y = Vale.heightAt(state.x, state.z); state.speed = 0; state.camDist = 17;
    Hud.toast('你拍拍马，跳了下来。它会在这里等你。', 2600);
  }
  function boardBoat(boat) {
    state.sailing = true; state.boat = boat;
    state.x = boat.x; state.z = boat.z; state.heading = boat.heading;
    state.y = Vale.WATER_Y; state.vy = 0; state.speed = 0; state.camDist = 26;
    Hud.toast('⛵ 你解缆起航。W 扬帆加速，S 收帆减速，A/D 转向，靠近陆地时按 E 上岸。');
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
    if (!best) { Hud.toast('离岸太远——把船开近陆地或码头再上岸。', 3000); return; }
    state.sailing = false; state.boat = null;
    boat.speed = 0;
    [state.x, state.z] = Extras.resolve(best[0], best[1], 0.62);
    state.y = Vale.heightAt(state.x, state.z); state.speed = 0; state.camDist = 17;
    Hud.toast('你系好船，走上了岸。', 2600);
  }
  function tryDeployGlider() {
    if (!state.started || state.inside || state.riding || state.horseRiding
        || state.sailing || state.gliding) return false;
    const ground = Math.max(Vale.heightAt(state.x, state.z), Vale.WATER_Y - 0.55);
    if (state.y - ground < 1.9 || state.vy > 1.2) return false;
    state.gliding = true; state.vy = Math.max(state.vy, -2.1);
    state.speed = Math.max(state.speed, 11);
    Traversal.deployGlider(glider);
    Hud.toast('🪂 余烬滑翔翼唰地展开！A/D 压坡转向，乘风滑翔。', 3200);
    return true;
  }
  function landGlider() {
    state.gliding = false; state.glideBank = 0;
    Traversal.stowGlider(glider);
  }

  // ---- companion: recruit, follow/wait, dialogue, help ------------------
  function recruit(v) {
    if (state.companion === v) return;
    if (state.companion) dismissCompanion(true);
    state.companion = v; state.compMode = 'follow'; state.compTalk = 0;
    Hud.chime([880, 1174, 1568]);
    Hud.toast(`🧑‍🤝‍🧑 ${v.name} 成了你的伴侣！${v.lines[0]}`, 5600);
    Hud.setCompanion(v.name, '· 跟随中（C 等待 · X 解散）', '我会帮你捡附近的金币、提示宝物、打史莱姆。');
    achieve('companion', '不再独行');
  }
  function dismissCompanion(silent = false) {
    const v = state.companion; if (!v) return;
    state.companion = null;
    if (state.inside) { scene.add(v.person.group); }
    v.person.group.position.set(v.homeX, Vale.heightAt(v.homeX, v.homeZ), v.homeZ);
    v.tx = v.homeX; v.tz = v.homeZ;
    Hud.setCompanion(null);
    if (!silent) Hud.toast(`${v.name}：“那我先回家了，需要时再来找我。”`, 3600);
  }
  function toggleCompanionMode() {
    if (!state.companion) { Hud.toast('还没有伴侣——靠近村民或莉娅按 E 招募。', 3000); return; }
    state.compMode = state.compMode === 'follow' ? 'wait' : 'follow';
    Hud.toast(state.compMode === 'follow'
      ? `${state.companion.name}：“来了来了，跟上你！”`
      : `${state.companion.name}：“好，我在这儿等你。”`, 2800);
    Hud.setCompanion(state.companion.name,
      state.compMode === 'follow' ? '· 跟随中（C 等待 · X 解散）' : '· 原地等待（C 跟随 · X 解散）',
      state.compMode === 'follow' ? '我会帮你捡附近的金币、提示宝物、打史莱姆。' : '我在原地等你，附近的金币我也会帮你捡。');
  }
  function companionTalk() {
    const v = state.companion; if (!v) return;
    state.compTalk = (state.compTalk + 1) % v.lines.length;
    Hud.toast(v.lines[state.compTalk], 4800);
  }
  function nearestVillager(maxD) {
    let best = null, bd = maxD;
    for (const v of villagers) {
      if (v.elder) continue;
      const p = v.person.group.position;
      const d = Math.hypot(p.x - state.x, p.z - state.z);
      if (d < bd) { bd = d; best = v; }
    }
    return best;
  }

  // ---- treasure chests + brass keys (world) ------------------------------
  const goldMat = new THREE.MeshPhongMaterial({ color: 0xffd166, emissive: 0x775500, shininess: 120 });
  function makeChest(x, z, ry, label, reward) {
    const g = new THREE.Group();
    const y = Vale.heightAt(x, z);
    g.position.set(x, y, z); g.rotation.y = ry; scene.add(g);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 1.35),
      new THREE.MeshLambertMaterial({ color: 0x6d4a2a }));
    base.position.y = 0.55; base.castShadow = true; g.add(base);
    for (const bx of [-0.85, 0, 0.85]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.12, 1.42),
        new THREE.MeshLambertMaterial({ color: 0x3d3d44 }));
      band.position.set(bx, 0.56, 0); g.add(band);
    }
    const lidPivot = new THREE.Group(); lidPivot.position.set(0, 1.08, -0.67); g.add(lidPivot);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.55, 1.4),
      new THREE.MeshLambertMaterial({ color: 0x7a5230 }));
    lid.position.set(0, 0.27, 0.67); lid.castShadow = true; lidPivot.add(lid);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.16), goldMat);
    lock.position.set(0, 0.92, 0.72); g.add(lock);
    const glow = new THREE.PointLight(0xffd166, 0.55, 10, 1.4);
    glow.position.set(0, 1.8, 0); g.add(glow);
    Extras.circle(x, z, 1.25);
    return { x, z, y, group: g, lidPivot, glow, opened: false, label, reward };
  }
  const chests = [
    makeChest(-30, -138, 0.4, '鸦堡庭院宝箱', { coins: 4, gems: 1 }),
    makeChest(22, -104, -0.6, '石阵神殿宝箱', { coins: 3, gems: 2 }),
    makeChest(104, 126, 0.9, '提灯港宝箱', { coins: 5, gems: 1 }),
  ];
  function makeKey(x, z, label) {
    const g = new THREE.Group();
    const y = Math.max(Vale.heightAt(x, z), Vale.WATER_Y) + 1.35;
    g.position.set(x, y, z); scene.add(g);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 8, 18), goldMat); g.add(bow);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.05, 8), goldMat);
    shaft.position.y = -0.75; g.add(shaft);
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.15, 0.11), goldMat);
    tooth.position.set(0.19, -1.12, 0); g.add(tooth);
    const glow = new THREE.PointLight(0xffd166, 0.8, 9, 1.4); g.add(glow);
    return { x, z, y, group: g, taken: false, label };
  }
  const worldKeys = [
    makeKey(-58, 40, '村口古井边的黄铜钥匙'),
    makeKey(58, 2, '明镜湖小岛的黄铜钥匙'),
    makeKey(-104, 122, '麦田农场的黄铜钥匙'),
  ];
  function openChest(chest) {
    if (chest.opened) { Hud.toast('宝箱已经空了。', 2200); return; }
    if (state.keys <= 0) {
      Hud.toast(`🔒 ${chest.label}锁着——需要一把黄铜钥匙。钥匙散落在古井、湖心岛、农场和鸦堡壁炉台。`, 5200);
      return;
    }
    state.keys--; chest.opened = true; state.chestsOpened++;
    const r = chest.reward || { coins: 5, gems: 2 };
    state.coins += r.coins; state.gems += r.gems;
    if (chest.glow) chest.glow.intensity = 1.6;
    Hud.chime([784, 988, 1318, 1760]);
    burst(chest.x !== undefined ? chest.x : state.x, (chest.y || 0) + 4, chest.z !== undefined ? chest.z : state.z);
    Hud.toast(`🧰 打开${chest.label}！+${r.coins} 金币、+${r.gems} 湖光宝石（宝箱 ${state.chestsOpened}/4）`, 5600);
    if (state.chestsOpened >= 4) achieve('chests', '宝库猎手');
    refreshInventory();
  }

  // ---- slimes: hop, chase, bump; sword + companion bolts fight back -----
  const slimes = [];
  function makeSlime(x, z, col = 0x63c74d, hp = 3) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12),
      new THREE.MeshPhongMaterial({ color: col, transparent: true, opacity: 0.82, shininess: 90, emissive: col, emissiveIntensity: 0.12 }));
    body.scale.set(1, 0.78, 1); body.position.y = 0.72; body.castShadow = true; g.add(body);
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.14, 9, 7),
        new THREE.MeshBasicMaterial({ color: 0x1d2b16 }));
      eye.position.set(s * 0.34, 0.92, 0.82); g.add(eye);
      const shine = new THREE.Mesh(new THREE.SphereGeometry(0.05, 7, 5),
        new THREE.MeshBasicMaterial({ color: 0xffffff }));
      shine.position.set(s * 0.3, 1.0, 0.94); g.add(shine);
    }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 6, 12, Math.PI),
      new THREE.MeshBasicMaterial({ color: 0x1d2b16 }));
    mouth.position.set(0, 0.62, 0.9); mouth.rotation.z = Math.PI; g.add(mouth);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.55, 8),
      new THREE.MeshLambertMaterial({ color: 0x3e8a34 }));
    crown.position.y = 1.55; g.add(crown);
    const y = Vale.heightAt(x, z);
    g.position.set(x, y, z); scene.add(g);
    const slime = { x, z, y, group: g, body, hp, maxHp: hp, homeX: x, homeZ: z,
      phase: Math.random() * 7, hopT: Math.random() * 0.8, vx: 0, vz: 0, dead: 0, flash: 0 };
    slimes.push(slime); return slime;
  }
  makeSlime(14, -96); makeSlime(28, -112, 0x4db8c7); makeSlime(-24, -132);
  makeSlime(-52, -118, 0xb07fd4, 4); makeSlime(96, 108); makeSlime(-96, 84, 0xe8a33d);
  makeSlime(150, -70, 0x4db8c7, 4); makeSlime(-150, -30, 0xb07fd4, 5);
  const bolts = [];
  function hurtHero(fromX, fromZ) {
    if (state.hurtCd > 0 || state.inside || state.gliding || state.sailing) return;
    state.hurtCd = 1.1; state.hp = Math.max(0, state.hp - 1);
    Hud.setVitals(state.hp, state.maxHp);
    Hud.chime([220, 165]);
    const dx = state.x - fromX, dz = state.z - fromZ, d = Math.hypot(dx, dz) || 1;
    state.x += dx / d * 3.2; state.z += dz / d * 3.2;
    if (state.hp <= 0) {
      state.hp = state.maxHp; Hud.setVitals(state.hp, state.maxHp);
      state.x = -58; state.z = 74; state.y = Vale.heightAt(state.x, state.z);
      state.horseRiding = state.riding = false;
      Hud.toast('💫 你被史莱姆撞晕了……在余烬村醒来，生命恢复。带上伴侣再战！', 5600);
    } else Hud.toast(`💥 史莱姆撞了你！生命 ${state.hp}/${state.maxHp}——按 J 挥剑反击。`, 3000);
  }
  function damageSlime(slime, dmg, fromX, fromZ) {
    if (slime.dead > 0) return;
    slime.hp -= dmg; slime.flash = 0.18;
    const dx = slime.x - fromX, dz = slime.z - fromZ, d = Math.hypot(dx, dz) || 1;
    slime.vx += dx / d * 7; slime.vz += dz / d * 7;
    if (slime.hp <= 0) {
      slime.dead = 55; slime.group.visible = false;
      state.coins += 2; refreshInventory();
      burst(slime.x, slime.y + 3, slime.z);
      Hud.chime([659, 880, 1318]);
      Hud.toast('⚔️ 打败史莱姆！+2 金币。它过一会儿会在原地重新凝聚。', 3600);
      achieve('slime', '史莱姆猎手');
    }
  }
  function attack() {
    if (!state.started || state.attackCd > 0 || state.sailing) return;
    state.attackCd = 0.42; state.swing = 1;
    Hud.chime([1174, 880]);
    if (state.inside) return;
    let hit = false;
    for (const slime of slimes) {
      if (slime.dead > 0) continue;
      const dx = slime.x - state.x, dz = slime.z - state.z, d = Math.hypot(dx, dz);
      const facing = d < 0.01 || (Math.sin(state.heading) * dx + Math.cos(state.heading) * dz) / d > 0.25;
      if (d < 3.6 && facing) { damageSlime(slime, 1, state.x, state.z); hit = true; }
    }
    if (!hit && slimes.some((s) => s.dead <= 0 && Math.hypot(s.x - state.x, s.z - state.z) < 9))
      Hud.toast('挥空了——靠近史莱姆再按 J。', 1800);
  }

  // ---- day / night + weather ---------------------------------------------
  const stars = (() => {
    const n = 700, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI * 0.48 + 0.05, r = 880;
      pos.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xffffff, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    scene.add(pts); return pts;
  })();
  const rain = (() => {
    const n = 900, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * 90, Math.random() * 42, (Math.random() - 0.5) * 90], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      color: 0xbfe0f2, size: 0.48, transparent: true, opacity: 0, depthWrite: false }));
    pts.visible = false; scene.add(pts); return pts;
  })();
  function clockLabel() {
    const h = Math.floor(state.dayTime), m = Math.floor((state.dayTime - h) * 60);
    const part = h < 5 ? '深夜' : h < 8 ? '清晨' : h < 11 ? '上午' : h < 14 ? '中午' : h < 17 ? '下午' : h < 19.5 ? '黄昏' : '夜晚';
    const icon = state.weather === '雨' ? '🌧️' : state.weather === '多云' ? '⛅' : (h >= 19.5 || h < 5.5) ? '🌙' : '☀️';
    return `${icon} ${part} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} · ${state.weather}`;
  }
  const SKY_KEYS = [
    [0, 0x0b1633, 0x16264d, 0x2a3550, 0.12], [5, 0x1c2c52, 0x3a4a72, 0x8a6a72, 0.3],
    [7, 0x3d7fc4, 0x9fcbe8, 0xffcf96, 1.0], [12, 0x2f74c2, 0x8fc3ea, 0xd8ecf4, 1.15],
    [17, 0x3d7fc4, 0x9fcbe8, 0xffcf96, 1.0], [19, 0x35507e, 0x7a6a9a, 0xff9a5e, 0.55],
    [20.5, 0x101c3d, 0x22335e, 0x4a3a55, 0.18], [24, 0x0b1633, 0x16264d, 0x2a3550, 0.12],
  ];
  function updateSky(dt) {
    if (state.started && !shot) state.dayTime = (state.dayTime + dt / 45) % 24;  // 1 game hour ≈ 45 s
    const t = state.dayTime;
    let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1];
    for (let i = 0; i < SKY_KEYS.length - 1; i++)
      if (t >= SKY_KEYS[i][0] && t <= SKY_KEYS[i + 1][0]) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
    const f = (t - a[0]) / Math.max(0.001, b[0] - a[0]);
    const mix = (ca, cb) => new THREE.Color(ca).lerp(new THREE.Color(cb), f);
    let daylight = a[4] + (b[4] - a[4]) * f;
    // Weather drift: clear <-> cloudy <-> rain.
    if (state.started && !shot) {
      state.weatherTimer -= dt;
      if (state.weatherTimer <= 0) {
        state.weatherTimer = 70 + Math.random() * 70;
        const roll = Math.random();
        const next = roll < 0.45 ? '晴' : roll < 0.75 ? '多云' : '雨';
        if (next !== state.weather) {
          state.weather = next;
          Hud.toast(next === '雨' ? '🌧️ 下雨了——鱼更容易咬钩，史莱姆也更活跃。'
            : next === '多云' ? '⛅ 云层飘过来了。' : '☀️ 天放晴了。', 3400);
          if (state.companion) Hud.setCompanion(state.companion.name,
            state.compMode === 'follow' ? '· 跟随中（C 等待 · X 解散）' : '· 原地等待（C 跟随 · X 解散）',
            next === '雨' ? '下雨啦，我陪你去湖边钓鱼吧。' : '天气不错，继续探索！');
        }
      }
    }
    const rainTarget = state.weather === '雨' ? 1 : 0;
    state.rainAmt += (rainTarget - state.rainAmt) * Math.min(1, dt * 1.7);
    const cloudAmt = state.weather === '晴' ? 0 : state.weather === '多云' ? 0.55 : 1;
    daylight *= 1 - cloudAmt * 0.38;
    skyMat.uniforms.top.value.copy(mix(a[1], b[1])).lerp(new THREE.Color(0x5a6a7a), cloudAmt * 0.45);
    skyMat.uniforms.mid.value.copy(mix(a[2], b[2])).lerp(new THREE.Color(0x8a97a3), cloudAmt * 0.5);
    skyMat.uniforms.low.value.copy(mix(a[3], b[3])).lerp(new THREE.Color(0xa8b2b8), cloudAmt * 0.45);
    scene.fog.color.copy(skyMat.uniforms.mid.value);
    scene.fog.near = 240 - state.rainAmt * 110;
    scene.fog.far = 760 - state.rainAmt * 330;
    const sunAngle = (t - 6) / 12 * Math.PI;
    sun.position.set(state.x + Math.cos(sunAngle) * -260, Math.max(28, Math.sin(sunAngle) * 230), state.z + 150);
    sun.intensity = 0.12 + daylight * 1.25;
    sun.color.set(t > 17.5 && t < 20 ? 0xff9a5e : 0xffc98a);
    sunSprite.position.set(Math.cos(sunAngle) * -560, Math.sin(sunAngle) * 420 - 40, 330);
    sunSprite.material.opacity = Math.max(0, Math.min(1, daylight)) * (1 - cloudAmt * 0.75);
    cloudMat.color.set(0xfff6e8).lerp(new THREE.Color(0x6a7684), cloudAmt * 0.75 + (1 - daylight) * 0.35);
    cloudMat.opacity = 0.82 + cloudAmt * 0.16;
    stars.material.opacity = Math.max(0, 0.9 - daylight * 1.6) * (1 - cloudAmt * 0.85);
    heroLantern.intensity = daylight < 0.45 ? 1.25 : 0;
    lighthouse.beam.material.opacity = daylight < 0.45 ? Math.max(lighthouse.beam.material.opacity, 0.22) : (state.won ? 0.34 : 0.1);
    // Rain falls around the hero.
    rain.visible = state.rainAmt > 0.03 && !state.inside;
    if (rain.visible) {
      rain.material.opacity = state.rainAmt * 0.75;
      rain.position.set(state.x, state.y, state.z);
      const pos = rain.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - dt * 34;
        if (y < 0) y = 42;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }
    Hud.setClock(clockLabel());
  }

  function interact() {
    if (!state.started) return;
    if (state.sailing) { leaveBoat(); return; }
    if (state.horseRiding) { dismountHorse(); return; }
    if (state.inside) {
      const room = state.room;
      if (room.chest && Math.hypot(room.chest.x - state.ix, room.chest.z - state.iz) < 3.4
          && Math.abs((room.floorHeight ? room.floorHeight(state.ix, state.iz) : 0) - room.chest.y) < 1.2) {
        openChest(room.chest); return;
      }
      if (Math.abs(state.ix) < 1.3 && state.iz > room.D / 2 - 1.6) { exitInterior(); return; }
      if (room.npc.group.visible) {
        const np = room.npc.group.position;
        if (Math.hypot(np.x - state.ix, np.z - state.iz) < 3.2) { Hud.toast(room.line, 4600); return; }
      }
      Hud.toast('走到门口即可回到屋外。', 2200);
      return;
    }
    if (!state.riding && !state.gliding) {
      const v = nearestVillager(6.2);
      if (v && v !== state.companion) { recruit(v); return; }
      if (v && v === state.companion) { companionTalk(); return; }
      for (const chest of chests)
        if (Math.hypot(chest.x - state.x, chest.z - state.z) < 4.2) { openChest(chest); return; }
    }
    if (state.won) return;
    if (!state.riding && !state.gliding
        && Math.hypot(horse.x - state.x, horse.z - state.z) < 5.2) { mountHorse(); return; }
    if (!state.riding && !state.gliding) for (const boat of boats)
      if (Math.hypot(boat.x - state.x, boat.z - state.z) < 7.5) { boardBoat(boat); return; }
    if (!state.riding && Math.hypot(noticeBoard.x - state.x, noticeBoard.z - state.z) < 4.2) {
      const done = Contracts.doneCount(state);
      const next = Contracts.LIST.find((c) => !state.contractsDone[c.id]);
      Hud.toast(done >= 6 ? '📜 全部契约完成——山谷感谢你，契约大师！'
        : `📜 契约 ${done}/6。下一份：${next.name}——${next.goal}。进度在屏幕上。`, 5200);
      return;
    }
    if (!state.riding) for (const e of Extras.interiors)
      if (Math.hypot(e.x - state.x, e.z - state.z) < 3.2) { enterInterior(e); return; }
    const dElder = Math.hypot(elder.person.group.position.x - state.x, elder.person.group.position.z - state.z);
    if (state.stage === 0 && dElder < 5) {
      state.stage = 1; elder.marker.visible = false;
      Hud.chime([659, 880, 1108]);
      Hud.toast('玛拉：“五块余烬碎片，旅人。在夜幕降临前点亮我们的灯塔。”', 5200);
      refreshQuest(); return;
    }
    // Fishing spots at the lake islet and harbour pier: timing mini-game.
    const nearWater = Math.hypot(58 - state.x, 6 - state.z) < 9 || Math.hypot(112 - state.x, 138 - state.z) < 10;
    if (!state.riding && !state.gliding && nearWater) {
      if (!state.fishing) {
        state.fishing = performance.now() + (state.weather === '雨' ? 700 + Math.random() * 1300 : 1400 + Math.random() * 2600);
        Hud.toast('🎣 你抛出了鱼线……水面泛起涟漪时按 E！', 3000);
      } else if (performance.now() >= state.fishing && performance.now() < state.fishing + 900) {
        state.fishing = 0; state.fish++; refreshInventory();
        Hud.chime([988, 1318]);
        Hud.toast(`🐟 钓到一条金鳟鱼！已钓 ${state.fish} 条${state.fish >= 3 ? '——钓鱼大师成就！' : ''}`, 4200);
        if (state.fish >= 3) achieve('fisher', '钓鱼大师');
      } else {
        state.fishing = 0;
        Hud.toast('太早了——鱼跑掉了。按 E 重新抛竿。', 2800);
      }
      return;
    }
    const dCart = Math.hypot(cart.group.position.x - state.x, cart.group.position.z - state.z);
    if (!state.riding && dCart < 6) {
      state.riding = true; state.camDist = 24;
      Hud.toast('你爬上马车。WASD 驾驶，E 下车。');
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
    state.stage = 3; state.won = true; Vale.restoreAll(); Hud.regionBanner('余烬灯塔', '✦ 整座山谷已复苏 ✦'); refreshInventory();
    lighthouse.lamp.material.color.set(0xffe9a8);
    lighthouse.beam.material.opacity = 0.34;
    const mins = Math.max(1, Math.round((performance.now() - state.startTime) / 60000));
    Hud.chime([784, 988, 1175, 1568, 2093]);
    Hud.toast(`✦ 灯塔点亮了！守塔人塞拉在悬崖小路上欢呼。本次旅程用时 ${mins} 分钟 ✦`, 9000);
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
    } else if (name === 'sail') {    // under sail on 明镜湖 toward the village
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
    else if (name === 'castle') {   // 鸦堡大厅: carpet, throne, fireplace, stairs
      state.stage = 1; state.shards = 2; state.coins = 9; state.keys = 1;
      Vale.setRestored([0, 1, 5]);
      const hall = Extras.interiors.find((e) => e.kind === 'hall');
      enterInterior(hall, true);
      state.ix = 0; state.iz = 1.6; state.heading = Math.PI;
      state.camYaw = 0.05; state.camPitch = 0.24; state.camDist = 12;
      recruit(villagers[villagers.length - 1]);
      state.companion.person.group.position.set(2.3, 0, 3.1);
    } else if (name === 'companion') {  // 莉娅同行 + 史莱姆 + 宝箱钥匙
      state.stage = 1; state.shards = 1; state.coins = 5; state.keys = 1;
      Vale.setRestored([0, 5]);
      state.x = -58; state.z = 96; state.heading = Math.PI;
      state.camYaw = 0.32; state.camPitch = 0.3; state.camDist = 16;
      recruit(villagers[villagers.length - 1]);
      state.companion.person.group.position.set(-54.8, Vale.heightAt(-54.8, 92.5), 92.5);
      state.companion.person.group.rotation.y = Math.PI;
      slimes[5].x = -52; slimes[5].z = 87; slimes[5].homeX = -52; slimes[5].homeZ = 87;
      slimes[5].y = Vale.heightAt(-52, 87);
      slimes[5].group.position.set(-52, slimes[5].y + 0.4, 87); slimes[5].group.rotation.y = Math.PI;
    } else if (name === 'night') {  // 夜晚 + 雨 + 灯笼
      state.stage = 1; state.shards = 3; state.coins = 11; state.keys = 2;
      Vale.setRestored([0, 1, 4, 5]);
      state.dayTime = 21.4; state.weather = '雨'; state.rainAmt = 1;
      state.x = -52; state.z = 78; state.heading = Math.PI;
      state.camYaw = 0.35; state.camPitch = 0.3; state.camDist = 18;
      recruit(villagers[villagers.length - 1]);
      state.companion.person.group.position.set(-55.5, Vale.heightAt(-55.5, 74), 74);
    }
    if (!state.inside && !state.sailing)
      state.y = Vale.heightAt(state.x, state.z) + (state.gliding ? 17 : 0);
    if (state.sailing) state.y = Vale.WATER_Y;
    refreshQuest();
    Contracts.render(state);
    const banner = { castle: ['鸦堡大厅', '王座 · 壁炉 · 楼梯上是宝库'],
      companion: ['余烬村', '🧑‍🤝‍🧑 莉娅与你同行'],
      night: ['余烬村', '🌧️ 雨夜 · 灯笼已亮'],
      sail: ['明镜湖', '⛵ 正在湖面航行'],
      interior: ["玛拉长老的小屋", '17 栋可进入建筑之一'],
      beacon: ['余烬灯塔', '✦ 整座山谷已复苏 ✦'] }[name];
    if (banner) Hud.regionBanner(banner[0], banner[1], 60000);
    if (name === 'beacon') Hud.achieveToast('灯塔守护者', '山谷已复苏', 60000);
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
    const ground = state.inside
      ? (state.room.floorHeight ? state.room.floorHeight(state.ix, state.iz) : 0)
      : Math.max(Vale.heightAt(state.x, state.z), Vale.WATER_Y - 0.55);
    if (!state.sailing && !shot) {
      if (!state.riding && !state.horseRiding && !state.gliding
          && keys.Space && state.y <= ground + 0.05) state.vy = 8.6;
      if (state.gliding) {
        state.vy += (-2.05 - state.vy) * Math.min(1, dt * 2.6);   // gentle sink
        state.y += state.vy * dt;
        if (state.y <= ground + 0.04) { state.y = ground; state.vy = 0; landGlider();
          Hud.toast('你稳稳落地，收起了滑翔翼。', 2400); }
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
        Hud.regionBanner(Vale.REGIONS[regionIdx].name, '✦ 余烬色彩已恢复 ✦');
        burst(s.x, state.y + 9, s.z);
        Hud.chime();
        if (state.shards >= 5) { state.stage = 2; Hud.toast('五块碎片集齐了！向东骑往余烬灯塔。', 5200); }
        else Hud.toast(`◆ 获得余烬碎片（${state.shards} / 5）——还剩 ${5 - state.shards} 块。`);
        refreshQuest();
      }
    }

    // Golden coin hidden in this home's interior scene.
    if (state.inside && state.room.coin.visible) {
      const cp = state.room.coin.position;
      if (Math.hypot(cp.x - state.ix, cp.z - state.iz) < 2.3) {
        state.inside.coinTaken = true; state.room.coin.visible = false;
        state.coins++; refreshInventory(); Hud.chime([1318, 1760]);
        Hud.toast(`🪙 金币！已收集 ${state.coins} 枚${state.coins >= 8 ? '——寻宝猎手成就！' : ''}`, 3200);
        if (state.coins >= 8) achieve('coins', '寻宝猎手');
      }
    }
    // Golden coins: landmarks and the lake islet.
    if (!state.inside) for (const c of Extras.coins) {
      if (c.taken) continue;
      const wp = new THREE.Vector3(); c.mesh.getWorldPosition(wp);
      if (state.started && !shot && Math.hypot(wp.x - state.x, wp.z - state.z) < 2.1 && Math.abs(wp.y - (state.y + 1.4)) < 2.6) {
        c.taken = true; c.mesh.visible = false; state.coins++; refreshInventory();
        Hud.chime([1318, 1760]);
        Hud.toast(`🪙 金币！已收集 ${state.coins} 枚${state.coins >= 8 ? '——寻宝猎手成就！' : ''}`, 3200);
        if (state.coins >= 8) achieve('coins', '寻宝猎手');
      }
    }
    if (state.fishing && performance.now() >= state.fishing && performance.now() < state.fishing + 900
        && Math.random() < dt * 6) Hud.toast('💧 水面泛起涟漪——按 E！', 850);
    // ---- cooldowns, sword swing, slow regen -------------------------------
    state.attackCd = Math.max(0, state.attackCd - dt);
    state.hurtCd = Math.max(0, state.hurtCd - dt);
    if (state.swing > 0) {
      state.swing = Math.max(0, state.swing - dt * 3.2);
      hero.armR.rotation.x = -2.2 * Math.sin(state.swing * Math.PI);
      sword.rotation.x = 0.5 - Math.sin(state.swing * Math.PI) * 1.5;
    }
    if (state.started && !shot && state.hp < state.maxHp && state.hurtCd <= 0) {
      state.regenT = (state.regenT || 0) + dt;
      if (state.regenT > 14) { state.regenT = 0; state.hp++; Hud.setVitals(state.hp, state.maxHp); }
    }
    // ---- keys + chests (world) ---------------------------------------------
    if (!state.inside) {
      for (const key of worldKeys) {
        if (key.taken) continue;
        key.group.rotation.y += dt * 2.2;
        key.group.position.y = key.y + Math.sin(t * 2.4 + key.x) * 0.18;
        if (state.started && !shot && Math.hypot(key.x - state.x, key.z - state.z) < 2.6) {
          key.taken = true; key.group.visible = false; state.keys++;
          Hud.chime([1318, 1760, 2093]);
          Hud.toast(`🗝️ 拿到${key.label}！现在有 ${state.keys} 把钥匙，靠近宝箱按 E 打开。`, 4600);
          refreshInventory();
        }
      }
      for (const chest of chests) {
        if (chest.opened && chest.lidPivot.rotation.x > -1.85) chest.lidPivot.rotation.x -= dt * 2.4;
        if (!chest.opened) chest.glow.intensity = 0.45 + Math.sin(t * 3 + chest.x) * 0.2;
      }
    }
    // ---- castle / interior pickups ------------------------------------------
    if (state.inside && state.room.pickups) {
      const fy = state.room.floorHeight ? state.room.floorHeight(state.ix, state.iz) : 0;
      for (const pk of state.room.pickups) {
        if (pk.taken) continue;
        if (Math.hypot(pk.x - state.ix, pk.z - state.iz) < 2.0 && Math.abs(pk.y - (fy + 1.6)) < 3.3) {
          pk.taken = true; pk.group.visible = false;
          if (pk.kind === 'key') { state.keys++; Hud.toast('🗝️ 拿到壁炉台上的黄铜钥匙！上楼梯去阳台宝库，靠近宝箱按 E。', 5200); }
          else if (pk.kind === 'gem') { state.gems++; Hud.toast(`💎 拿到${pk.label}！已有 ${state.gems} 颗。`, 3600); }
          else { state.coins++; Hud.toast(`🪙 金币！已收集 ${state.coins} 枚。`, 3000); }
          Hud.chime([1318, 1760]);
          refreshInventory();
        }
      }
    }
    // ---- slimes ---------------------------------------------------------------
    if (!state.inside) for (const slime of slimes) {
      if (slime.dead > 0) {
        slime.dead -= dt;
        if (slime.dead <= 0) {
          slime.hp = slime.maxHp; slime.x = slime.homeX; slime.z = slime.homeZ;
          slime.group.visible = true;
        }
        continue;
      }
      slime.flash = Math.max(0, slime.flash - dt);
      slime.body.material.emissiveIntensity = slime.flash > 0 ? 0.85 : 0.12;
      const dx = state.x - slime.x, dz = state.z - slime.z, dist = Math.hypot(dx, dz);
      const aggro = state.started && !shot && dist < (state.weather === '雨' ? 24 : 18)
        && !state.sailing && !state.gliding;
      slime.hopT -= dt;
      let mvx = slime.vx, mvz = slime.vz;
      slime.vx *= Math.max(0, 1 - dt * 5); slime.vz *= Math.max(0, 1 - dt * 5);
      if (aggro && dist > 1.7) {
        const sp = state.weather === '雨' ? 4.6 : 3.7;
        mvx += dx / dist * sp; mvz += dz / dist * sp;
        slime.group.rotation.y = Math.atan2(dx, dz);
      } else if (slime.hopT <= 0) {
        slime.hopT = 1.2 + Math.random() * 2;
        slime.wx = slime.homeX + (Math.random() - 0.5) * 22;
        slime.wz = slime.homeZ + (Math.random() - 0.5) * 22;
      } else if (slime.wx !== undefined) {
        const wx = slime.wx - slime.x, wz = slime.wz - slime.z, wd = Math.hypot(wx, wz);
        if (wd > 1) { mvx += wx / wd * 1.5; mvz += wz / wd * 1.5; slime.group.rotation.y = Math.atan2(wx, wz); }
      }
      slime.x += mvx * dt; slime.z += mvz * dt;
      const [sxr, szr] = Extras.resolve(slime.x, slime.z, 0.85);
      slime.x = sxr; slime.z = szr;
      slime.y = Math.max(Vale.heightAt(slime.x, slime.z), Vale.WATER_Y - 0.2);
      const hop = Math.abs(Math.sin(t * (aggro ? 7.5 : 4.2) + slime.phase));
      slime.group.position.set(slime.x, slime.y + hop * (aggro ? 0.85 : 0.45), slime.z);
      slime.body.scale.set(1 + hop * 0.14, 0.78 - hop * 0.1 + (1 - hop) * 0.12, 1 + hop * 0.14);
      if (aggro && dist < 1.95 && state.y - slime.y < 2.2) hurtHero(slime.x, slime.z);
    }
    // Companion ember bolts.
    for (let i = bolts.length - 1; i >= 0; i--) {
      const bolt = bolts[i];
      bolt.life -= dt;
      const target = bolt.target;
      if (target.dead > 0 || bolt.life <= 0) { scene.remove(bolt.mesh); bolts.splice(i, 1); continue; }
      const tx = target.x, ty = target.y + 1.0, tz = target.z;
      const dx = tx - bolt.mesh.position.x, dy = ty - bolt.mesh.position.y, dz = tz - bolt.mesh.position.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 1.1) {
        damageSlime(target, 1, bolt.mesh.position.x, bolt.mesh.position.z);
        scene.remove(bolt.mesh); bolts.splice(i, 1); continue;
      }
      bolt.mesh.position.x += dx / d * dt * 36;
      bolt.mesh.position.y += dy / d * dt * 36;
      bolt.mesh.position.z += dz / d * dt * 36;
    }
    // ---- companion follow / help ---------------------------------------------
    if (state.companion) {
      const v = state.companion, p = v.person;
      state.compBoltCd -= dt; state.compHintCd -= dt;
      if (state.inside) {
        const tx = state.ix + Math.cos(state.heading) * 1.9, tz = state.iz - Math.sin(state.heading) * 1.9;
        const dx = tx - p.group.position.x, dz = tz - p.group.position.z, d = Math.hypot(dx, dz);
        if (state.compMode === 'follow' && d > 1.5) {
          const sp = Math.min(7.5, 2.5 + d * 1.6);
          p.group.position.x += dx / d * dt * sp;
          p.group.position.z += dz / d * dt * sp;
          const [rx, rz] = Extras.resolveLocal(state.room, p.group.position.x, p.group.position.z, 0.5);
          p.group.position.x = rx; p.group.position.z = rz;
          p.group.rotation.y = Math.atan2(dx, dz);
          Player.animateWalk(p, sp, dt);
        }
        p.group.position.y = state.room.floorHeight
          ? state.room.floorHeight(p.group.position.x, p.group.position.z) : 0;
      } else if (state.compMode === 'follow') {
        const back = state.horseRiding || state.riding || state.sailing ? 4.6 : 3.1;
        const tx = state.x - Math.sin(state.heading) * back + Math.cos(state.heading) * 1.7;
        const tz = state.z - Math.cos(state.heading) * back - Math.sin(state.heading) * 1.7;
        const dx = tx - p.group.position.x, dz = tz - p.group.position.z, d = Math.hypot(dx, dz);
        if (d > 38 && !shot) {   // left far behind (mounts / glider): catch up
          p.group.position.set(tx, Vale.heightAt(tx, tz), tz);
        } else if (d > 1.4) {
          const sp = Math.min(26, 3.2 + d * 2.1 + state.speed * 0.85);
          p.group.position.x += dx / d * dt * sp;
          p.group.position.z += dz / d * dt * sp;
          const [rx, rz] = Extras.resolve(p.group.position.x, p.group.position.z, 0.55);
          p.group.position.x = rx; p.group.position.z = rz;
          p.group.rotation.y = Math.atan2(dx, dz);
          Player.animateWalk(p, Math.min(sp, 13), dt);
        } else {
          p.group.rotation.y = state.heading;
          p.legL.rotation.x *= 0.8; p.legR.rotation.x *= 0.8;
          p.armR.rotation.x = Math.sin(t * 1.6) * 0.12;
        }
        p.group.position.y = Math.max(Vale.heightAt(p.group.position.x, p.group.position.z), Vale.WATER_Y - 0.3);
      }
      // Help: collect coins near the companion, hint at treasure, bolt slimes.
      if (!state.inside && state.started && !shot) {
        for (const c of Extras.coins) {
          if (c.taken) continue;
          const wp = new THREE.Vector3(); c.mesh.getWorldPosition(wp);
          if (Math.hypot(wp.x - p.group.position.x, wp.z - p.group.position.z) < 5.5
              && Math.hypot(wp.x - state.x, wp.z - state.z) > 2.4) {
            c.taken = true; c.mesh.visible = false; state.coins++; refreshInventory();
            Hud.toast(`🧑‍🤝‍🧑 ${v.name}帮你捡到一枚金币！已收集 ${state.coins} 枚。`, 3400);
            Hud.chime([1318, 1760]);
            break;
          }
        }
        if (state.compBoltCd <= 0) {
          const target = slimes.filter((sl) => sl.dead <= 0
            && Math.hypot(sl.x - state.x, sl.z - state.z) < 20)
            .sort((a2, b2) => Math.hypot(a2.x - state.x, a2.z - state.z) - Math.hypot(b2.x - state.x, b2.z - state.z))[0];
          if (target) {
            state.compBoltCd = 2.2;
            const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8),
              new THREE.MeshBasicMaterial({ color: 0xffa63d }));
            mesh.position.set(p.group.position.x, p.group.position.y + 2.2, p.group.position.z);
            const light = new THREE.PointLight(0xff9a3d, 0.9, 9, 1.4); mesh.add(light);
            scene.add(mesh);
            bolts.push({ mesh, target, life: 5 });
            p.armR.rotation.x = -1.7;
          }
        }
        if (state.compHintCd <= 0 && state.compMode === 'follow') {
          state.compHintCd = 26;
          const spots = [];
          for (const chest of chests) if (!chest.opened)
            spots.push({ label: chest.label, x: chest.x, z: chest.z });
          for (const key of worldKeys) if (!key.taken)
            spots.push({ label: '黄铜钥匙', x: key.x, z: key.z });
          const near = spots.sort((a2, b2) =>
            Math.hypot(a2.x - state.x, a2.z - state.z) - Math.hypot(b2.x - state.x, b2.z - state.z))[0];
          if (near && Math.hypot(near.x - state.x, near.z - state.z) < 85) {
            const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
            const ang = Math.atan2(near.x - state.x, near.z - state.z);
            const dir = dirs[Math.round(((ang % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8];
            Hud.setCompanion(v.name, '· 跟随中（C 等待 · X 解散）',
              `${near.label}在${dir}边约 ${Math.round(Math.hypot(near.x - state.x, near.z - state.z))} 米，我带你去。`);
          }
        }
      }
    }
    // Villagers amble around their homes; the elder stays by the well.
    for (const v of villagers) {
      if (v === state.companion) continue;
      const p = v.person;
      if (v.marker) v.marker.position.y = 4.1 + Math.sin(t * 2.6) * 0.22;
      if (v.elder) { p.group.rotation.y = Math.atan2(state.x - v.homeX, state.z - v.homeZ); continue; }
      v.wait -= dt;
      const dx = v.tx - p.group.position.x, dz = v.tz - p.group.position.z, dist = Math.hypot(dx, dz);
      if (dist < 0.6) {
        if (v.wait <= 0) { const range = v.recruitable ? 7 : 22; v.tx = v.homeX + (Math.random() - 0.5) * range; v.tz = v.homeZ + (Math.random() - 0.5) * range; v.wait = 2 + Math.random() * 5; }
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
        Hud.achieveToast('契约完成', c.name);
        Hud.toast(`📜 契约完成：${c.name}（${Contracts.doneCount(state)}/6）`, 4600);
        Contracts.render(state);
        if (Contracts.doneCount(state) >= 6) achieve('contracts', '山谷契约大师');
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
      const dist = Math.min(state.camDist, room.kind === 'hall' ? 12.5 : 9);
      const ox = Math.sin(state.camYaw), oz = Math.cos(state.camYaw);
      let cx = Vale.clamp(state.ix + ox * Math.cos(state.camPitch) * dist,
        -room.W / 2 + 0.7, room.W / 2 - 0.7);
      let cz = Vale.clamp(state.iz + oz * Math.cos(state.camPitch) * dist,
        -room.D / 2 + 0.7, room.D / 2 - 0.55);
      let cy = Vale.clamp(1.7 + Math.sin(state.camPitch) * dist, 2.4, (room.H || 4.7) - 0.35);
      // Near a wall the clamped orbit would sit on the hero's head; pull
      // back to the best room corner instead so the whole room reads.
      if (room.kind === 'hall') { cx = state.ix + ox * 5.5; cz = Math.min(room.D / 2 - 0.7, state.iz + oz * 6.2); cy = 4.55; }
      else if (Math.hypot(cx - state.ix, cz - state.iz) < 5.2) {
        let best = null, bestScore = -1e9;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const kx = sx * (room.W / 2 - 0.85), kz = sz * (room.D / 2 - 0.85);
          const score = (kx - state.ix) * ox + (kz - state.iz) * oz
            + Math.hypot(kx - state.ix, kz - state.iz) * 0.35 + kx * 0.03;   // east corner frames the hearth
          if (score > bestScore) { bestScore = score; best = [kx, kz]; }
        }
        cx = best[0]; cz = best[1]; cy = Math.min(6.4, (room.H || 4.7) - 0.5);
      }
      camera.position.lerp(new THREE.Vector3(cx, cy, cz), shot ? 1 : Math.min(1, dt * 8));
      camera.lookAt(state.ix * 0.78, 1.5 + (room.floorHeight ? room.floorHeight(state.ix, state.iz) * 0.55 : 0), state.iz * 0.78 - 0.35);
    } else {
      const target = new THREE.Vector3(state.x, state.y + 2.9, state.z);
      const cx = state.x + Math.sin(state.camYaw) * Math.cos(state.camPitch) * state.camDist;
      const cz = state.z + Math.cos(state.camYaw) * Math.cos(state.camPitch) * state.camDist;
      const cy = Math.max(state.y + Math.sin(state.camPitch) * state.camDist + 2.2, Vale.heightAt(cx, cz) + 2.4);
      const [rx, rz] = Extras.resolve(cx, cz, 0.7);
      camera.position.lerp(new THREE.Vector3(rx, Math.max(cy, Vale.heightAt(rx, rz) + 1.6), rz), shot ? 1 : Math.min(1, dt * 7));
      camera.lookAt(target);
    }
    sun.target.position.set(state.x, 0, state.z);
    updateSky(dt);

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
  Hud.setVitals(state.hp, state.maxHp);
  Hud.setClock(clockLabel());
  window.__vale = { state, scene, camera, renderer, enterInterior, exitInterior, interiors: Extras.interiors,
    horse, boats, glider, noticeBoard, interact, tryDeployGlider, villagers, recruit, dismissCompanion,
    toggleCompanionMode, attack, slimes, bolts, chests, worldKeys, openChest, clockLabel };
})();
