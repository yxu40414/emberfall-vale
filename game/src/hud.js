// Emberfall Vale — parchment maps, quest panel, toasts and gentle audio.
// Both maps draw the real island: coastline from the heightfield, the amber
// roads, labelled landmarks, shard diamonds and the traveller's arrow.
'use strict';
const Hud = (() => {
  const $ = (id) => document.getElementById(id);
  let toastTimer = 0, regionTimer = 0, achieveTimer = 0;
  const hiddenPanels = new Set();
  function syncShowHud() { $('showHud').style.display = hiddenPanels.size ? 'block' : 'none'; }
  function hidePanel(id) {
    const el = $(id); if (!el) return;
    el.style.display = 'none';
    if (id === 'toast') clearTimeout(toastTimer);
    if (id === 'region') clearTimeout(regionTimer);
    if (id === 'achieve') clearTimeout(achieveTimer);
    if (['quest','contracts','controls','vitals','clock','companion'].includes(id)) hiddenPanels.add(id);
    syncShowHud();
  }
  function showPanel(id, display = 'block') {
    const el = $(id); if (!el) return;
    if (hiddenPanels.has(id)) return;      // user closed it: stay out of the way
    el.style.display = display;
  }
  // Every tip window can be dismissed: its × button, or clicking the
  // toast / banner itself. Closed panels stay closed until 显示提示.
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', (e) => { e.stopPropagation(); hidePanel(btn.dataset.close); });
    btn.addEventListener('touchstart', (e) => { e.stopPropagation(); }, { passive: true });
  });
  for (const id of ['toast', 'region', 'achieve'])
    $(id).addEventListener('click', () => hidePanel(id));
  $('bigmap').addEventListener('click', (e) => { if (e.target.id === 'bigmap') hidePanel('bigmap'); });
  $('showHud').addEventListener('click', () => {
    for (const id of hiddenPanels) $(id).style.display = id === 'inventory' ? 'flex' : 'block';
    hiddenPanels.clear(); syncShowHud();
  });
  function toast(text, ms = 3400) {
    const el = $('toast'); $('toastText').textContent = text; el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, ms);
  }
  function setQuest(title, text, objective) {
    $('questTitle').textContent = title;
    $('questText').textContent = text;
    $('questObj').textContent = objective;
  }
  function setShards(n) { $('shardCount').textContent = n + ' / 5'; }
  function setInventory(state, regions) {
    $('invShards').textContent = state.shards + '/5';
    $('invCoins').textContent = state.coins + '/17';
    $('invFish').textContent = state.fish;
    $('invRegions').textContent = regions + '/7';
    if ($('invKeys')) $('invKeys').textContent = state.keys || 0;
    if ($('invChests')) $('invChests').textContent = (state.chestsOpened || 0) + '/4';
    const pct = Math.round(regions / 7 * 100);
    $('progressPct').textContent = pct + '%';
    $('progressFill').style.width = pct + '%';
  }
  function regionBanner(name, sub, ms = 4200) {
    $('regionName').textContent = name.toUpperCase();
    $('regionSub').textContent = sub || '余烬的色彩正在归来';
    showPanel('region');
    clearTimeout(regionTimer);
    regionTimer = setTimeout(() => { $('region').style.display = 'none'; }, ms);
  }
  function achieveToast(label, sub, ms = 5200) {
    $('achieveTitle').textContent = label;
    $('achieveSub').textContent = sub || '成就已解锁';
    showPanel('achieve');
    clearTimeout(achieveTimer);
    achieveTimer = setTimeout(() => { $('achieve').style.display = 'none'; }, ms);
  }
  function setCompass(heading) {
    const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    const i = Math.round(((heading % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8;
    $('compass').textContent = '✦ ' + dirs[i] + ' ✦';
  }

  function drawMap(canvas, player, shards, big) {
    const ctx = canvas.getContext('2d'), S = canvas.width, scale = S / 560;
    const px = (x) => S / 2 + x * scale, pz = (z) => S / 2 + z * scale;
    ctx.fillStyle = '#7fb2cf'; ctx.fillRect(0, 0, S, S);                    // sea
    const step = big ? 7 : 5;
    for (let gy = 0; gy < S; gy += step) for (let gx = 0; gx < S; gx += step) {
      const x = (gx - S / 2) / scale, z = (gy - S / 2) / scale, h = Vale.heightAt(x, z);
      if (h < Vale.WATER_Y) continue;
      ctx.fillStyle = h < 2.2 ? '#e6d29a' : h > 24 ? '#cfc8b8' : h > 14 ? '#5d9450' : '#84b95e';
      ctx.fillRect(gx, gy, step, step);
    }
    ctx.strokeStyle = '#c9a86a'; ctx.lineCap = 'round';                     // amber roads
    for (const road of Vale.ROADS) {
      ctx.lineWidth = big ? 5 : 3; ctx.beginPath();
      road.forEach(([x, z], i) => i ? ctx.lineTo(px(x), pz(z)) : ctx.moveTo(px(x), pz(z)));
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    for (const key in Vale.PLACES) {
      const p = Vale.PLACES[key];
      ctx.fillStyle = '#5d3d22';
      ctx.beginPath(); ctx.arc(px(p.x), pz(p.z), big ? 4.5 : 3, 0, 6.29); ctx.fill();
      if (big || key === 'village' || key === 'lighthouse' || key === 'castle') {
        ctx.font = (big ? 'bold 15px' : 'bold 10px') + ' sans-serif';
        ctx.fillStyle = 'rgba(255,248,225,.85)';
        const label = p.name;
        ctx.fillText(label, px(p.x) + 1, pz(p.z) - (big ? 9 : 6) + 1);
        ctx.fillStyle = '#3d2817';
        ctx.fillText(label, px(p.x), pz(p.z) - (big ? 9 : 6));
      }
    }
    for (const s of shards) {                                               // shard diamonds
      if (s.taken) continue;
      const x = px(s.x), y = pz(s.z), r = big ? 8 : 5.5;
      ctx.fillStyle = '#ff9a3d'; ctx.strokeStyle = '#8a4a00'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.7, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.7, y);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    const x = px(player.x), y = pz(player.z);                               // traveller arrow
    ctx.save(); ctx.translate(x, y); ctx.rotate(-player.heading + Math.PI);
    ctx.fillStyle = '#fff7e0'; ctx.strokeStyle = '#5d3d22'; ctx.lineWidth = 1.6;
    const r = big ? 11 : 8;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.62, r * 0.8); ctx.lineTo(0, r * 0.35); ctx.lineTo(-r * 0.62, r * 0.8);
    ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }

  // Soft WebAudio ambience: wind, birdsong and quest chimes, all synthesised.
  let audioCtx = null, muted = false;
  function startAudio() {
    if (audioCtx) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const len = audioCtx.sampleRate * 2, buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; data[i] = last * 3.2; }
      const wind = audioCtx.createBufferSource(); wind.buffer = buf; wind.loop = true;
      const gain = audioCtx.createGain(); gain.gain.value = 0.045;
      const filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
      wind.connect(filter).connect(gain).connect(audioCtx.destination); wind.start();
      const chirp = () => {
        if (!muted && audioCtx.state === 'running') {
          const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
          o.type = 'sine'; o.frequency.setValueAtTime(2400 + Math.random() * 900, t);
          o.frequency.exponentialRampToValueAtTime(1800 + Math.random() * 600, t + 0.16);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.028, t + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
          o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 0.22);
        }
        setTimeout(chirp, 1800 + Math.random() * 4200);
      };
      setTimeout(chirp, 900);
    } catch (e) { /* audio is optional */ }
  }
  function chime(notes = [880, 1174, 1568]) {
    if (!audioCtx || muted) return;
    notes.forEach((freq, i) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + i * 0.13;
      o.type = 'triangle'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
      o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 0.75);
    });
  }
  function toggleMute() { muted = !muted; return muted; }

  function setVitals(hp, maxHp) {
    $('hearts').textContent = '❤️'.repeat(Math.max(0, hp)) + '🖤'.repeat(Math.max(0, maxHp - hp));
  }
  function setClock(text) { $('clockText').textContent = text; }
  function setCompanion(name, stateText, hint) {
    if (!name) { $('companion').style.display = 'none'; return; }
    $('compName').textContent = '🧑‍🤝‍🧑 ' + name;
    $('compState').textContent = stateText || '';
    $('compHint').textContent = hint || '';
    showPanel('companion');
  }
  return { toast, setQuest, setShards, setCompass, drawMap, startAudio, chime, toggleMute, setInventory, regionBanner, achieveToast, hidePanel, setVitals, setClock, setCompanion };
})();
