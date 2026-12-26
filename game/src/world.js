// Emberfall Vale — terrain, sea, sky and the road network.
// The island is one heightfield: rolling meadows, a lake basin, a castle
// hill in the north, a lighthouse cliff in the east and a harbour cove.
'use strict';
const Vale = (() => {
  const R = 235;                       // island radius in metres
  const WATER_Y = 1.1;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const gauss = (x, z, cx, cz, r, h) => h * Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / (r * r));

  // Landmarks (shared by props, quests, minimap and roads).
  const PLACES = {
    village:   { x: -62, z: 64,  name: 'Ember Village' },
    well:      { x: -58, z: 58,  name: 'Village Well' },
    windmill:  { x: -152, z: -18, name: 'Old Windmill' },
    castle:    { x: -38, z: -152, name: 'Ravenkeep Castle' },
    lighthouse:{ x: 176, z: -46, name: 'Ember Lighthouse' },
    harbour:   { x: 96, z: 128, name: 'Lantern Harbour' },
    lake:      { x: 42, z: 26,  name: 'Mirror Lake' },
    shrine:    { x: 18, z: -96, name: 'Stone Shrine' },
    farm:      { x: -118, z: 108, name: 'Wheat Farm' },
  };
  const SHARDS = [
    { x: -152, z: -30, place: 'the Old Windmill' },
    { x: -38, z: -138, place: 'Ravenkeep Castle gate' },
    { x: 18, z: -96, place: 'the Stone Shrine' },
    { x: 96, z: 116, place: 'Lantern Harbour pier' },
    { x: 58, z: 6, place: 'the Mirror Lake islet' },
  ];
  // Amber roads: village is the hub; routes cross the whole island.
  const ROADS = [
    [[-62, 64], [-30, 52], [6, 44], [44, 52], [82, 84], [96, 120]],                 // to harbour
    [[-62, 64], [-96, 40], [-126, 8], [-148, -14]],                                  // to windmill
    [[-62, 64], [-58, 18], [-50, -34], [-44, -88], [-40, -132]],                     // to castle
    [[44, 52], [86, 30], [122, 2], [152, -28], [170, -42]],                          // to lighthouse
    [[-44, -88], [-12, -92], [14, -96]],                                             // shrine spur
    [[-62, 64], [-92, 88], [-114, 104]],                                             // to farm
  ];

  function heightAt(x, z) {
    const d = Math.hypot(x, z);
    let h = 7.5 * smooth(R, R * 0.45, d);                       // island dome
    h += 2.6 * Math.sin(x * 0.021 + 1.7) * Math.cos(z * 0.017 - 0.6);
    h += 1.5 * Math.sin(x * 0.055) * Math.sin(z * 0.047 + 2.0);
    h += gauss(x, z, -38, -152, 62, 17);                        // castle hill
    h += gauss(x, z, 176, -46, 55, 15);                         // lighthouse cliff
    h += gauss(x, z, -160, -70, 70, 9);                         // western ridge
    h += gauss(x, z, 120, -130, 80, 10);                        // north-east hills
    h -= gauss(x, z, 42, 26, 46, 9.5);                          // lake basin
    h -= gauss(x, z, 118, 150, 60, 8);                          // harbour cove
    // Flatten building plots so houses sit level.
    for (const key of ['village', 'farm', 'harbour']) {
      const p = PLACES[key], dd = Math.hypot(x - p.x, z - p.z);
      const base = key === 'village' ? 8.2 : key === 'farm' ? 7.4 : 3.4;
      h = h * (1 - smooth(46, 18, dd)) + base * smooth(46, 18, dd);
    }
    const lh = PLACES.lighthouse, dl = Math.hypot(x - lh.x, z - lh.z);
    h = h * (1 - smooth(30, 10, dl)) + 19.5 * smooth(30, 10, dl);
    const ca = PLACES.castle, dc = Math.hypot(x - ca.x, z - ca.z);
    h = h * (1 - smooth(38, 14, dc)) + 23.5 * smooth(38, 14, dc);
    if (d > R) h -= (d - R) * 0.55;                             // seabed falloff
    return h;
  }

  // Procedural canvas textures (offline, no assets): grass grain, dirt road,
  // water sparkle. Drawn once, tiled with RepeatWrapping.
  function canvasTex(size, draw, repeat) {
    const cv = document.createElement('canvas'); cv.width = cv.height = size;
    draw(cv.getContext('2d'), size);
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(repeat, repeat);
    if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }
  let _seed = 99; const srnd = () => (_seed = (_seed * 16807) % 2147483647) / 2147483647;
  const grassTex = () => canvasTex(256, (c, s) => {
    c.fillStyle = '#cfe0b8'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 5200; i++) {
      const g = 165 + Math.floor(srnd() * 55);
      c.fillStyle = `rgb(${g - 42},${g},${g - 66})`;
      c.fillRect(srnd() * s, srnd() * s, 1.6, 3.4 + srnd() * 3);
    }
    for (let i = 0; i < 260; i++) { c.fillStyle = 'rgba(120,96,58,.35)'; c.fillRect(srnd() * s, srnd() * s, 2, 2); }
  }, 90);
  const dirtTex = () => canvasTex(256, (c, s) => {
    c.fillStyle = '#c9a86a'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      c.fillStyle = ['#b8945a', '#dbbc7e', '#a8895a', '#e6cc94'][i % 4];
      c.beginPath(); c.ellipse(srnd() * s, srnd() * s, 3 + srnd() * 7, 2 + srnd() * 4, srnd() * 3, 0, 6.29); c.fill();
    }
    c.fillStyle = 'rgba(90,64,34,.28)';
    c.fillRect(s * 0.18, 0, 7, s); c.fillRect(s * 0.78, 0, 7, s);   // cart ruts
  }, 1);
  const waterTex = () => canvasTex(256, (c, s) => {
    c.fillStyle = '#2e7fa8'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 340; i++) {
      c.strokeStyle = `rgba(190,230,255,${0.12 + srnd() * 0.3})`; c.lineWidth = 1.4;
      const x = srnd() * s, y = srnd() * s, w = 8 + srnd() * 26;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y - 2.5, x + w, y); c.stroke();
    }
  }, 46);

  // ---- Ember restoration -------------------------------------------------
  // The vale starts ashen grey-blue away from the village. Each ember shard
  // gathered restores colour to its region: terrain warms, saturation
  // returns and the land visibly blooms. Lighting the beacon restores all.
  const REGIONS = [
    { x: -62, z: 64, r: 78, name: 'Ember Village' },
    { x: -152, z: -24, r: 82, name: 'Old Windmill' },
    { x: -38, z: -146, r: 86, name: 'Ravenkeep Castle' },
    { x: 18, z: -96, r: 78, name: 'Stone Shrine' },
    { x: 96, z: 122, r: 82, name: 'Lantern Harbour' },
    { x: 52, z: 18, r: 82, name: 'Mirror Lake' },
    { x: 176, z: -46, r: 84, name: 'Ember Lighthouse' },
  ];
  const restored = REGIONS.map((_, i) => (i === 0 ? 1 : 0));
  const restoredTarget = restored.slice();
  let terrainGeo = null, baseColors = null, regionDist = null;
  function paintTerrain() {
    if (!terrainGeo) return;
    const colors = terrainGeo.attributes.color, tmp = new THREE.Color(), ash = new THREE.Color(), warmC = new THREE.Color();
    for (let i = 0; i < colors.count; i++) {
      let warm = 0;
      for (let r = 0; r < REGIONS.length; r++) {
        if (restored[r] <= 0) continue;
        const d = regionDist[i * REGIONS.length + r];
        warm = Math.max(warm, restored[r] * smooth(REGIONS[r].r, REGIONS[r].r * 0.42, d));
      }
      tmp.setRGB(baseColors[i * 3], baseColors[i * 3 + 1], baseColors[i * 3 + 2]);
      // Ashen form: desaturated, cooled toward slate blue, slightly darker.
      const lum = tmp.r * 0.32 + tmp.g * 0.52 + tmp.b * 0.16;
      ash.setRGB(lum * 0.82, lum * 0.92, lum * 1.14);
      warmC.setRGB(baseColors[i * 3], baseColors[i * 3 + 1], baseColors[i * 3 + 2]);
      tmp.copy(ash).lerp(warmC, 0.16 + 0.84 * warm);
      colors.setXYZ(i, tmp.r, tmp.g, tmp.b);
    }
    colors.needsUpdate = true;
  }
  function restoreRegion(i) { if (REGIONS[i]) restoredTarget[i] = 1; }
  function restoreAll() { restoredTarget.fill(1); }
  function setRestored(list) {
    REGIONS.forEach((_, i) => { restored[i] = restoredTarget[i] = list.includes(i) ? 1 : 0; });
    paintTerrain();
  }
  function tickRestore(dt) {
    let dirty = false;
    for (let i = 0; i < REGIONS.length; i++) {
      if (restored[i] < restoredTarget[i]) {
        restored[i] = Math.min(restoredTarget[i], restored[i] + dt * 0.22);
        dirty = true;
      }
    }
    if (dirty) paintTerrain();
    return dirty;
  }
  function restoredCount() { return restoredTarget.filter((v) => v > 0).length; }

  function buildTerrain(scene) {
    const size = 560, seg = 190;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const cSand = new THREE.Color(0xeed9a4), cGrass = new THREE.Color(0x438a38),
      cMeadow = new THREE.Color(0x74b04c), cForest = new THREE.Color(0x2f6330),
      cRock = new THREE.Color(0x8d8272), cSnow = new THREE.Color(0xf7f3e8),
      cWheat = new THREE.Color(0xe8c95e), cFoam = new THREE.Color(0xf6ecd2), tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z);
      pos.setY(i, h);
      const slope = Math.abs(heightAt(x + 3, z) - h) + Math.abs(heightAt(x, z + 3) - h);
      if (h < WATER_Y + 0.28) tmp.copy(cFoam);
      else if (h < WATER_Y + 0.85) tmp.copy(cSand);
      else if (h > 30) tmp.copy(cSnow);
      else if (slope > 2.6) tmp.copy(cRock);
      else {
        tmp.copy(cGrass).lerp(cMeadow, 0.5 + 0.5 * Math.sin(x * 0.05 + z * 0.04) * Math.cos(z * 0.033 - x * 0.02));
        tmp.offsetHSL(0, 0, 0.028 * Math.sin(x * 0.35) * Math.sin(z * 0.31));
        if (h > 13) tmp.lerp(cForest, smooth(13, 22, h));
        const farmD = Math.hypot(x + 118, z - 108);
        if (farmD < 34 && x < -96) tmp.lerp(cWheat, smooth(34, 16, farmD) * 0.9);
      }
      const n = 0.94 + 0.1 * Math.abs(Math.sin(x * 12.9898 + z * 78.233));
      colors[i * 3] = tmp.r * n; colors[i * 3 + 1] = tmp.g * n; colors[i * 3 + 2] = tmp.b * n;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo = geo;
    baseColors = colors.slice();
    regionDist = new Float32Array(pos.count * REGIONS.length);
    for (let i = 0; i < pos.count; i++) {
      for (let r = 0; r < REGIONS.length; r++) {
        regionDist[i * REGIONS.length + r] = Math.hypot(pos.getX(i) - REGIONS[r].x, pos.getZ(i) - REGIONS[r].z);
      }
    }
    paintTerrain();
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, map: grassTex() }));
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }

  function buildSeaAndSky(scene) {
    const sea = new THREE.Mesh(
      new THREE.CircleGeometry(900, 48),
      new THREE.MeshPhongMaterial({ color: 0x9fd4e8, map: waterTex(), transparent: true, opacity: 0.9, shininess: 220, specular: 0xffe0b0 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = WATER_Y;
    scene.add(sea);
    // Gradient sky dome with a warm horizon.
    const skyGeo = new THREE.SphereGeometry(950, 24, 14);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(0x3d7fc4) }, mid: { value: new THREE.Color(0x9fcbe8) }, low: { value: new THREE.Color(0xffcf96) } },
      vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 mid; uniform vec3 low; varying vec3 vP;' +
        'void main(){ float t=normalize(vP).y; vec3 c=t>0.25?mix(mid,top,smoothstep(0.25,0.75,t)):mix(low,mid,smoothstep(-0.05,0.25,t));' +
        ' gl_FragColor=vec4(c,1.0); }',
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));
    scene.fog = new THREE.Fog(0xd8e2e4, 240, 760);
    // Drifting low-poly clouds.
    const cloudMat = new THREE.MeshLambertMaterial({ color: 0xfff6e8, transparent: true, opacity: 0.94, emissive: 0x554433 });
    const clouds = new THREE.Group();
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 26; i++) {
      const cloud = new THREE.Group();
      const puffs = 3 + Math.floor(rnd() * 4);
      for (let j = 0; j < puffs; j++) {
        const s = new THREE.Mesh(new THREE.SphereGeometry(6 + rnd() * 9, 10, 8), cloudMat);
        s.position.set(j * 8 - puffs * 4 + rnd() * 4, rnd() * 3, rnd() * 6 - 3);
        s.scale.y = 0.45; cloud.add(s);
      }
      cloud.position.set(rnd() * 760 - 380, 95 + rnd() * 55, rnd() * 760 - 380);
      clouds.add(cloud);
    }
    scene.add(clouds);
    // Low golden sun with a soft halo, matching the directional light.
    const sunCv = document.createElement('canvas'); sunCv.width = sunCv.height = 256;
    const sc2 = sunCv.getContext('2d');
    const grad = sc2.createRadialGradient(128, 128, 8, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255,246,214,1)'); grad.addColorStop(0.22, 'rgba(255,214,140,.95)');
    grad.addColorStop(0.55, 'rgba(255,180,96,.32)'); grad.addColorStop(1, 'rgba(255,170,90,0)');
    sc2.fillStyle = grad; sc2.fillRect(0, 0, 256, 256);
    const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(sunCv), transparent: true, depthWrite: false, fog: false }));
    sunSprite.position.set(-560, 300, 330); sunSprite.scale.set(340, 340, 1);
    scene.add(sunSprite);
    return { sea, clouds };
  }

  function buildRoads(scene) {
    const mat = new THREE.MeshLambertMaterial({ map: dirtTex() });
    const edgeMat = new THREE.MeshLambertMaterial({ color: 0x9a7c4e });
    for (const road of ROADS) {
      const pts = road.map(([x, z]) => new THREE.Vector3(x, 0, z));
      const curve = new THREE.CatmullRomCurve3(pts);
      for (const [width, material, lift] of [[5.4, edgeMat, 0.1], [4.4, mat, 0.18]]) {
        const steps = 90, verts = [], idx = [], uvs = [];
        for (let i = 0; i <= steps; i++) {
          const p = curve.getPoint(i / steps), t = curve.getTangent(i / steps);
          const nx = -t.z, nz = t.x;
          for (const s of [-1, 1]) {
            const x = p.x + nx * width / 2 * s, z = p.z + nz * width / 2 * s;
            verts.push(x, heightAt(x, z) + lift, z);
            uvs.push(s < 0 ? 0 : 1, i * 0.55);
          }
          if (i < steps) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        g.setIndex(idx); g.computeVertexNormals();
        const m = new THREE.Mesh(g, material); m.receiveShadow = true; scene.add(m);
      }
    }
  }

  return { R, WATER_Y, PLACES, SHARDS, ROADS, REGIONS, heightAt, buildTerrain, buildSeaAndSky, buildRoads, clamp, smooth,
    restoreRegion, restoreAll, setRestored, tickRestore, restoredCount };
})();
