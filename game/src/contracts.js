// Emberfall Vale — the village notice board and its six side contracts.
// Each contract tracks a real system in the vale: fishing, coin hunting,
// visiting homes, gliding, sailing and galloping. Progress lives on the HUD
// panel; completing all six earns the Vale Contract Master achievement.
'use strict';
const Contracts = (() => {
  const H = Vale.heightAt;
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  const box = (w, h, d, c, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; return m;
  };

  // progress(state) returns [current, target]; done when current >= target.
  const LIST = [
    { id: 'trout', name: 'Trout for Fisher Wren', goal: 'catch 3 fish',
      progress: (s) => [Math.min(s.fish, 3), 3] },
    { id: 'coins', name: 'The Coin Collector', goal: 'gather 8 golden coins',
      progress: (s) => [Math.min(s.coins, 8), 8] },
    { id: 'hearths', name: 'Hearth & Home', goal: 'step inside 3 different homes',
      progress: (s) => [Math.min(s.stats.homes.size, 3), 3] },
    { id: 'flight', name: 'First Flight', goal: 'glide 150 m from a high place',
      progress: (s) => [Math.min(Math.floor(s.stats.glide), 150), 150] },
    { id: 'sail', name: 'Sail the Vale Waters', goal: 'sail 200 m by boat',
      progress: (s) => [Math.min(Math.floor(s.stats.sail), 200), 200] },
    { id: 'gallop', name: 'Gallop the Amber Road', goal: 'ride the horse 250 m',
      progress: (s) => [Math.min(Math.floor(s.stats.gallop), 250), 250] },
  ];
  const doneCount = (state) => LIST.filter((c) => state.contractsDone[c.id]).length;

  // The notice board by the village well: roofed board, six pinned contract
  // notes, a hanging lantern and a bench for reading them.
  function buildNoticeBoard(scene) {
    const x = -50.5, z = 64.5, ry = 0.85, y = H(x, z);
    const g = new THREE.Group();
    for (const s of [-1, 1])
      g.add(box(0.24, 3.4, 0.24, 0x6d4a2a, s * 1.55, 1.7, 0));
    g.add(box(3.9, 2.3, 0.18, 0x8a6238, 0, 2.15, 0));
    g.add(box(3.55, 1.95, 0.1, 0x6d4a2a, 0, 2.15, 0.1));
    const roof = box(4.5, 0.16, 1.5, 0xb5502f, 0, 3.55, 0.25); roof.rotation.x = 0.32; g.add(roof);
    const noteCols = [0xf7ecd4, 0xf2dfae, 0xe8f0d8, 0xf7ecd4, 0xf2dfae, 0xe8f0d8];
    LIST.forEach((c, i) => {
      const nx = -1.18 + (i % 3) * 1.18, ny = 2.62 - Math.floor(i / 3) * 0.95;
      const note = box(0.95, 0.78, 0.05, noteCols[i], nx, ny, 0.19);
      note.rotation.z = (i % 2 ? -1 : 1) * 0.05; g.add(note);
      for (let line = 0; line < 3; line++)
        g.add(box(0.68 - line * 0.14, 0.07, 0.03, 0x8a7a5a, nx - 0.05, ny + 0.2 - line * 0.19, 0.23));
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xc94f4f }));
      pin.position.set(nx, ny + 0.36, 0.24); g.add(pin);
    });
    g.add(box(1.7, 0.5, 0.08, 0x4a3421, 0, 3.28, 0.14));            // title plank
    const lampArm = box(0.1, 0.1, 0.9, 0x4a3421, 1.9, 3.3, 0.45); g.add(lampArm);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffd98a }));
    lamp.position.set(1.9, 2.95, 0.85); g.add(lamp);
    const lampLight = new THREE.PointLight(0xffc978, 0.7, 11);
    lampLight.position.copy(lamp.position); g.add(lampLight);
    g.add(box(2.2, 0.16, 0.6, 0x8a6238, 0, 0.62, 1.15));            // bench
    g.add(box(0.2, 0.62, 0.5, 0x6d4a2a, -0.9, 0.31, 1.15));
    g.add(box(0.2, 0.62, 0.5, 0x6d4a2a, 0.9, 0.31, 1.15));
    g.position.set(x, y, z); g.rotation.y = ry;
    scene.add(g);
    Extras.circle(x, z, 1.15);
    return { x, z, group: g };
  }

  // HUD panel: one line per contract with a tick and live progress.
  function render(state) {
    const list = document.getElementById('contractList');
    const head = document.getElementById('contractHead');
    if (!list || !head) return;
    head.textContent = `📜 Contracts ${doneCount(state)}/${LIST.length}`;
    list.innerHTML = LIST.map((c) => {
      const [cur, target] = c.progress(state);
      const done = !!state.contractsDone[c.id];
      return `<li class="${done ? 'done' : ''}">${done ? '✓' : '○'} ${c.name} <span>${cur}/${target}</span></li>`;
    }).join('');
  }

  // Called every frame by main; returns contracts completed since last call.
  function update(state) {
    const newly = [];
    for (const c of LIST) {
      if (state.contractsDone[c.id]) continue;
      const [cur, target] = c.progress(state);
      if (cur >= target) { state.contractsDone[c.id] = true; newly.push(c); }
    }
    return newly;
  }

  return { LIST, buildNoticeBoard, render, update, doneCount };
})();
