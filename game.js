'use strict';

const $ = id => document.getElementById(id);
const canvas = $('world');
const ctx = canvas.getContext('2d');
const background = document.createElement('canvas');
let state, width = 0, height = 0, pixelRatio = 1, zoom = 1;
let selected = null, pendingPlacement = null, cursor = { x: .5, y: .7 }, inspected = null, toastTimer, audio, sound = false;
let previousEvent, lastUI = 0, lastSave = 0;

function showToast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3500);
}

function save(manual = false) {
  try {
    localStorage.setItem(Kingdom.SAVE_KEY, Kingdom.serialize(state));
    $('saveStatus').textContent = 'Guardado en este navegador';
    if (manual) showToast('Partida guardada');
  } catch {
    $('saveStatus').textContent = 'Guardado no disponible';
    if (manual) showToast('No se pudo guardar. Comprueba el almacenamiento del navegador.');
  }
}

try {
  const saved = localStorage.getItem(Kingdom.SAVE_KEY);
  state = saved ? Kingdom.restore(saved) : Kingdom.create();
  if (saved) showToast('Tu reino te esperaba. Partida recuperada.');
} catch {
  state = Kingdom.create();
  showToast('No se pudo recuperar la partida. Comienza un nuevo reino.');
}

function tone(frequency = 440) {
  if (!sound || !audio) return;
  const oscillator = audio.createOscillator(), gain = audio.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(.05, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .25);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + .25);
}

function ellipse(context, x, y, rx, ry, color) {
  context.fillStyle = color;
  context.beginPath();
  context.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  context.fill();
}

function makeTerrain() {
  background.width = width * pixelRatio;
  background.height = height * pixelRatio;
  const c = background.getContext('2d');
  c.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  const gradient = c.createLinearGradient(0, 0, width, height);
  gradient.addColorStop(0, '#b7c99a');
  gradient.addColorStop(1, '#8fa875');
  c.fillStyle = gradient;
  c.fillRect(0, 0, width, height);
  // Named biomes make navigation and resource locations readable at a glance.
  ellipse(c, width * .23, height * .28, width * .22, height * .25, '#54724748'); // forest
  ellipse(c, width * .29, height * .72, width * .27, height * .2, '#d0c87136'); // orchards
  ellipse(c, width * .56, height * .28, width * .19, height * .22, '#88918a4d'); // ridge
  ellipse(c, width * .46, height * .51, width * .2, height * .16, '#d7d49332'); // settlement meadow
  c.fillStyle = '#e9eed69c';
  c.font = `700 ${Math.max(9, width / 95)}px Manrope, sans-serif`;
  c.textAlign = 'center';
  c.fillText('BOSQUE DE ROBLE', width * .23, height * .12);
  c.fillText('CORDILLERA DE PIEDRA', width * .55, height * .12);
  c.fillText('HUERTOS DEL SUR', width * .28, height * .88);
  // Fixed patches prevent the terrain from flickering every animation frame.
  for (let i = 0; i < 35; i++) {
    ellipse(c, (i * .618 % 1) * width, (i * .381 % 1) * height,
      30 + i % 7 * 9, 20 + i % 5 * 8, i % 2 ? '#d0d6a533' : '#74956822');
  }
  c.beginPath();
  for (let y = -.1; y <= 1.1; y += .01) c.lineTo(Kingdom.riverX(y) * width, y * height);
  c.lineWidth = width * .056;
  c.strokeStyle = '#718d83';
  c.stroke();
  c.lineWidth = width * .044;
  c.strokeStyle = '#9bbab0';
  c.stroke();
  c.lineWidth = 1;
  c.setLineDash([4, 10]);
  c.strokeStyle = '#e0eee088';
  c.stroke();
  c.setLineDash([]);
  c.beginPath();
  c.moveTo(width * .08, height * .85);
  c.bezierCurveTo(width * .38, height * .68, width * .23, height * .48, width * .53, height * .55);
  c.bezierCurveTo(width * .68, height * .59, width * .62, height * .34, width * .92, height * .32);
  c.lineWidth = 15;
  c.strokeStyle = '#baa880';
  c.stroke();
  c.lineWidth = 10;
  c.strokeStyle = '#d4c49d';
  c.stroke();
  const bridgeX = Kingdom.riverX(.34) * width;
  c.save();
  c.translate(bridgeX, height * .34);
  c.rotate(-.23);
  c.fillStyle = '#94734e';
  c.fillRect(-width * .044, -10, width * .088, 20);
  c.strokeStyle = '#d8bb8a';
  c.lineWidth = 2;
  for (let x = -width * .04; x < width * .04; x += 6) {
    c.beginPath(); c.moveTo(x, -9); c.lineTo(x, 9); c.stroke();
  }
  c.restore();
  // The kingdom boundary is an actual visual and mechanical limit.
  c.save();
  c.beginPath();
  c.moveTo(width * .07, height * .1);
  c.lineTo(width * .07, height * .9);
  c.lineTo(Kingdom.kingdomEdge(.9) * width, height * .9);
  for (let y = .9; y >= .1; y -= .015) c.lineTo(Kingdom.kingdomEdge(y) * width, y * height);
  c.closePath();
  c.strokeStyle = '#f4e6b18c';
  c.lineWidth = 2;
  c.setLineDash([7, 8]);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = '#f3e2ab';
  c.font = `700 ${Math.max(9, width / 105)}px Manrope, sans-serif`;
  c.textAlign = 'left';
  c.fillText('FRONTERA DEL REINO', width * .09, height * .15);
  c.restore();
  for (let i = 0; i < 400; i++) {
    const x = (i * .75487 % 1) * width, y = (i * .56984 % 1) * height;
    if (Math.abs(x / width - Kingdom.riverX(y / height)) < .04) continue;
    c.fillStyle = i % 3 ? '#e3e5bd88' : '#617e5b55';
    c.fillRect(x, y, 1.5, 2);
  }
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  width = rect.width;
  height = rect.height;
  pixelRatio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * pixelRatio);
  canvas.height = Math.round(height * pixelRatio);
  makeTerrain();
  draw();
}

function tree(x, y, size = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  ellipse(ctx, 3, 10, 14, 6, '#31432a22');
  ctx.fillStyle = '#66513a'; ctx.fillRect(-2, 0, 5, 15);
  ellipse(ctx, -5, -4, 10, 12, '#526d48');
  ellipse(ctx, 6, -7, 10, 11, '#526d48');
  ellipse(ctx, 0, -14, 10, 11, '#617d50');
  ellipse(ctx, -3, -16, 6, 7, '#809761');
  ctx.restore();
}

function rock(x, y, size = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  ctx.fillStyle = '#758078'; ctx.beginPath();
  ctx.moveTo(-10, 5); ctx.lineTo(-7, -5); ctx.lineTo(2, -10);
  ctx.lineTo(11, -3); ctx.lineTo(12, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#abb3a4'; ctx.beginPath();
  ctx.moveTo(-7, -4); ctx.lineTo(2, -10); ctx.lineTo(7, -4); ctx.fill();
  ctx.restore();
}

function house(x, y, type, size = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
  ellipse(ctx, 0, 12, 23, 8, '#27372425');
  if (type === 'mine') {
    rock(-8, 2, 1.3); rock(10, 6, .8);
    ctx.fillStyle = '#4e5147'; ctx.fillRect(-5, -1, 12, 12);
    ctx.strokeStyle = '#a88254'; ctx.lineWidth = 3;
    ctx.strokeRect(-6, -3, 14, 15);
    ctx.fillStyle = '#d3b66b'; ctx.fillRect(10, 5, 4, 3);
  } else if (type === 'tower') {
    ctx.fillStyle = '#817b68'; ctx.fillRect(-11, -18, 22, 31);
    ctx.fillStyle = '#bbb59b'; ctx.fillRect(-11, -18, 6, 31);
    ctx.fillStyle = '#73634e'; ctx.beginPath();
    ctx.moveTo(-16, -18); ctx.lineTo(0, -34); ctx.lineTo(16, -18); ctx.fill();
    ctx.fillStyle = '#4e5043'; ctx.fillRect(-3, -12, 6, 8);
    ctx.fillStyle = '#d0c6a2'; ctx.fillRect(-3, 3, 6, 10);
    ctx.strokeStyle = '#69553e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -34); ctx.lineTo(0, -46); ctx.stroke();
    ctx.fillStyle = '#a65f46'; ctx.fillRect(1, -46, 10, 6);
  } else {
    if (type === 'farm') {
      ctx.fillStyle = '#9b8051'; ctx.fillRect(-24, 4, 48, 25);
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = '#dbbf70'; ctx.fillRect(-20 + i * 7, 8, 3, 17);
      }
    }
    ctx.fillStyle = type === 'hall' ? '#bdad86' : '#a58358';
    ctx.fillRect(-15, -7, 30, 21);
    ctx.fillStyle = type === 'hall' ? '#695448' : '#705640';
    ctx.beginPath(); ctx.moveTo(-21, -7); ctx.lineTo(0, -25); ctx.lineTo(21, -7); ctx.fill();
    ctx.fillStyle = '#d9c18d'; ctx.fillRect(-4, 3, 8, 11);
    ctx.fillStyle = '#4d6155'; ctx.fillRect(7, -2, 5, 5);
    if (type === 'hall') {
      ctx.fillStyle = '#66533f'; ctx.fillRect(0, -44, 2, 21);
      ctx.fillStyle = '#e5d49c'; ctx.fillRect(2, -44, 15, 9);
    }
  }
  ctx.restore();
}

function person(x, y, color, guard, carrying) {
  ctx.save(); ctx.translate(x, y);
  ellipse(ctx, 0, 7, 6, 3, '#0003');
  ctx.fillStyle = color; ctx.fillRect(-4, 0, 8, 9);
  ellipse(ctx, 0, -3, 4, 4, '#e1bf8a');
  ctx.fillStyle = guard ? '#6c716a' : '#775b3e'; ctx.fillRect(-4, -7, 8, 3);
  ctx.fillStyle = '#554c3c'; ctx.fillRect(-3, 8, 2, 3); ctx.fillRect(1, 8, 2, 3);
  if (guard) {
    ctx.strokeStyle = '#e5e1cd'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(8, -9); ctx.stroke();
    ellipse(ctx, -5, 4, 3, 4, '#9d8b64');
  }
  if (carrying) { ctx.fillStyle = '#b98c4e'; ctx.fillRect(4, 0, 5, 6); }
  ctx.restore();
}

function draw() {
  if (!width) return;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.fillStyle = '#849b74'; ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-width / 2, -height / 2);
  ctx.drawImage(background, 0, 0, width, height);
  const size = Math.max(.72, Math.min(1.15, width / 780));
  if (state.revealed) {
    ellipse(ctx, width * .85, height * .22, 30, 20, '#e1e6bd55');
    rock(width * .85, height * .22, size * 1.2);
  }
  // A visible rival camp explains the threat before the first raid starts.
  ctx.save();
  ctx.translate(width * .88, height * .55);
  ellipse(ctx, 0, 15, 38, 13, '#29332235');
  ctx.fillStyle = '#6f3f38';
  ctx.beginPath(); ctx.moveTo(-24, 10); ctx.lineTo(0, -21); ctx.lineTo(24, 10); ctx.fill();
  ctx.fillStyle = '#45372f'; ctx.fillRect(-20, 9, 40, 8);
  ctx.fillStyle = '#b85145'; ctx.fillRect(-2, -40, 3, 19);
  ctx.fillRect(1, -40, 13, 7);
  ctx.fillStyle = '#f3d6a3'; ctx.font = `700 ${Math.max(8, width / 110)}px Manrope, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText('CAMPAMENTO RIVAL', 0, 30);
  ctx.restore();
  person(width * .83, height * .61, '#a64e43', true);
  person(width * .93, height * .61, '#a64e43', true);
  for (const b of state.buildings.filter(b => b.type === 'tower')) {
    const target = state.enemies.find(e => Math.hypot(e.x - b.x, e.y - b.y) < .24);
    if (target && Math.floor(state.time * 5) % 3 === 0) {
      ctx.strokeStyle = '#f7e6ac'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(b.x * width, b.y * height - 20 * size);
      ctx.lineTo(target.x * width, target.y * height); ctx.stroke();
    }
  }
  const objects = [
    ...Kingdom.nodes.map(n => ({ ...n, kind: 'node' })),
    ...[...Kingdom.starters, ...state.buildings].map(b => ({ ...b, kind: 'building' })),
    ...state.villagers.map(v => ({ ...v, kind: 'villager' })),
    ...state.guards.map(g => ({ ...g, kind: 'guard' })),
    ...state.enemies.map(e => ({ ...e, kind: 'enemy' })),
  ].sort((a, b) => a.y - b.y);
  for (const o of objects) {
    const x = o.x * width, y = o.y * height;
    if (o.kind === 'building') house(x, y, o.type, size * (o.type === 'hall' ? 1.35 : 1));
    else if (o.kind === 'node') {
      if (o.type === 'tree') tree(x, y, o.size * size);
      else if (o.type === 'rock') rock(x, y, o.size * size);
      else {
        ellipse(ctx, x, y, 9 * size, 6 * size, '#6a8453');
        ellipse(ctx, x - 3, y - 2, 2, 2, '#ad6656');
        ellipse(ctx, x + 3, y + 1, 2, 2, '#ad6656');
      }
    } else {
      ctx.save(); ctx.translate(x, y); ctx.scale(size, size);
      person(0, 0, o.kind === 'enemy' ? '#a64e43' : o.kind === 'guard' ? '#616c72' : '#758956',
        o.kind !== 'villager', o.returning);
      if (o.kind === 'enemy') {
        ctx.fillStyle = '#583d35'; ctx.fillRect(-9, -14, 18, 3);
        ctx.fillStyle = '#d29170'; ctx.fillRect(-9, -14, 18 * o.hp / (24 + state.waveNumber * 3), 3);
      }
      ctx.restore();
    }
  }
  if (selected) {
    const site = pendingPlacement || cursor;
    const valid = !Kingdom.placementError(state, selected, site.x, site.y);
    if (selected === 'tower') ellipse(ctx, site.x * width, site.y * height, width * .24, height * .24, '#f8f4d52a');
    ellipse(ctx, site.x * width, site.y * height, width * .045, height * .045,
      pendingPlacement && valid ? '#d7eeb080' : '#87908775');
    ctx.filter = 'grayscale(1)';
    ctx.globalAlpha = pendingPlacement && valid ? .68 : .42;
    house(site.x * width, site.y * height, selected, size);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function renderEvents() {
  $('events').replaceChildren(...state.events.map(e => {
    const row = document.createElement('div'); row.className = 'event';
    const icon = document.createElement('span'); icon.className = `event-icon ${e.type}`;
    icon.textContent = { green: '♣', blue: '⌖', gold: '✧', red: '⚔' }[e.type];
    const text = document.createElement('span'), title = document.createElement('b'), desc = document.createElement('small');
    title.textContent = e.title; desc.textContent = e.desc; text.append(title, desc);
    const time = document.createElement('time'); time.textContent = `día ${e.day}`;
    row.append(icon, text, time);
    return row;
  }));
}

function paintStats() {
  for (const k of Object.keys(state.res)) $(k).textContent = Math.floor(state.res[k]);
  $('day').textContent = state.day;
  $('level').textContent = 1 + Math.floor(state.xp / 100);
  $('xpBar').style.width = `${state.xp % 100}%`;
  $('xpText').textContent = `${state.xp % 100} / 100 XP`;
  $('pop').textContent = Kingdom.population(state);
  $('populationBadge').textContent = Kingdom.population(state);
  $('capacity').textContent = Kingdom.capacity(state);
  $('villagerCount').textContent = state.villagers.length;
  $('workerCount').textContent = `${state.villagers.length} recolectando`;
  $('guardCount').textContent = state.guards.length;
  $('healthText').textContent = `${Math.ceil(state.health)}%`;
  $('healthBar').style.width = `${state.health}%`;
  $('healthBar').classList.toggle('danger', state.health < 35);
  $('victories').textContent = state.victories;
  $('dailyFood').textContent = Kingdom.population(state) * 2;
  $('waveTimer').textContent = state.enemies.length ? `${state.enemies.length} enemigos`
    : `${String(Math.floor(Math.ceil(state.wave) / 60)).padStart(2, '0')}:${String(Math.ceil(state.wave) % 60).padStart(2, '0')}`;
  $('waveLabel').textContent = state.enemies.length ? 'EN COMBATE' : 'PRÓXIMA AMENAZA';
  const locked = state.paused || state.gameOver;
  for (const btn of document.querySelectorAll('.build-option')) {
    btn.disabled = locked || !Kingdom.canPay(state, Kingdom.definitions[btn.dataset.build].cost);
    btn.classList.toggle('selected', selected === btn.dataset.build);
    btn.setAttribute('aria-pressed', String(selected === btn.dataset.build));
  }
  $('hireBtn').disabled = locked || Kingdom.population(state) >= Kingdom.capacity(state) || !Kingdom.canPay(state, { food: 20, gold: 10 });
  $('guardBtn').disabled = locked || Kingdom.population(state) >= Kingdom.capacity(state) || !Kingdom.canPay(state, { food: 25, gold: 15 });
  $('repairBtn').disabled = locked || state.health >= 100 || !Kingdom.canPay(state, { wood: 25, stone: 10 });
  $('pauseBtn').disabled = state.gameOver;
  $('pauseBtn').textContent = state.paused ? '▶' : 'Ⅱ';
  $('pauseBtn').title = state.paused ? 'Reanudar' : 'Pausar';
  $('pauseBtn').setAttribute('aria-label', $('pauseBtn').title);
  $('pauseBtn').setAttribute('aria-pressed', String(state.paused));
  $('liveText').textContent = state.gameOver ? 'REINO CAÍDO' : state.paused ? 'EN PAUSA' : 'EN VIVO';
  $('pauseOverlay').classList.toggle('on', locked);
  $('overlayTitle').textContent = state.gameOver ? 'EL REINO HA CAÍDO' : 'PAUSADO';
  $('overlayDetail').textContent = state.gameOver ? `${state.day} días · ${state.victories} oleadas resistidas` : 'El reino espera tu regreso';
  $('resumeBtn').textContent = state.gameOver ? 'Fundar otro reino' : 'Reanudar';
  $('objective').textContent = state.gameOver ? 'Cada frontera es un nuevo comienzo.'
    : !state.buildings.length ? 'Primer paso: construye una granja o una cantera.'
      : !state.buildings.some(b => b.type === 'tower') ? 'Prepara la frontera: construye tu primera atalaya.'
        : `Defiende tu legado · ${state.victories} oleadas resistidas.`;
  if (state.events[0] !== previousEvent) {
    if (previousEvent && state.events[0]) { showToast(state.events[0].title); tone(state.enemies.length ? 220 : 520); }
    previousEvent = state.events[0];
    renderEvents();
  }
}

function chooseBuilding(type) {
  selected = type;
  pendingPlacement = null;
  if (type) { inspected = null; $('inspectPanel').hidden = true; }
  canvas.classList.toggle('placing', Boolean(type));
  $('placementBar').hidden = !type;
  $('placementHint').textContent = type ? `${Kingdom.definitions[type].label}: elige un lugar en gris.` : '';
  $('confirmBuild').disabled = true;
  if (type) {
    $('world').scrollIntoView({ behavior: 'smooth', block: 'center' });
    canvas.focus({ preventScroll: true });
  }
  paintStats(); draw();
}

function action(fn) {
  const error = fn();
  if (error) showToast(error);
  else save();
  paintStats(); draw();
  return !error;
}

function place() {
  if (!selected || !pendingPlacement) return;
  const type = selected;
  if (action(() => Kingdom.build(state, type, pendingPlacement.x, pendingPlacement.y))) {
    chooseBuilding(null);
    showInspection({ kind: 'building', value: state.buildings.at(-1) });
  }
}

function previewPlacement() {
  if (!selected) return;
  pendingPlacement = { ...cursor };
  const error = Kingdom.placementError(state, selected, cursor.x, cursor.y);
  $('confirmBuild').disabled = Boolean(error);
  $('placementHint').textContent = error || `${Kingdom.definitions[selected].label} lista aquí. Confirma la construcción.`;
  draw();
}

function pointerPosition(e) {
  const rect = canvas.getBoundingClientRect();
  cursor = { x: .5 + ((e.clientX - rect.left) / rect.width - .5) / zoom,
    y: .5 + ((e.clientY - rect.top) / rect.height - .5) / zoom };
}

function assignVillager(villager, job, node) {
  const options = Kingdom.nodes.filter(n => n.type === ({ wood: 'tree', food: 'berry', stone: 'rock' }[job]));
  const target = node && options.includes(node) ? node : options.reduce((best, current) =>
    !best || Math.hypot(current.x - villager.x, current.y - villager.y) < Math.hypot(best.x - villager.x, best.y - villager.y) ? current : best, null);
  villager.job = job;
  villager.tx = target.x;
  villager.ty = target.y;
  villager.returning = false;
  villager.wait = 0;
  save();
  showToast(`Aldeano enviado a recoger ${job === 'wood' ? 'madera' : job === 'food' ? 'comida' : 'piedra'}.`);
  showInspection({ kind: 'villager', value: villager });
}

function showInspection(hit) {
  inspected = hit;
  const panel = $('inspectPanel'), actions = $('inspectActions');
  panel.hidden = false;
  actions.replaceChildren();
  const button = (label, handler) => {
    const el = document.createElement('button'); el.type = 'button'; el.textContent = label;
    el.onclick = handler; actions.append(el);
  };
  const content = (icon, kind, title, text) => {
    $('inspectIcon').textContent = icon; $('inspectKind').textContent = kind;
    $('inspectTitle').textContent = title; $('inspectText').textContent = text;
  };
  if (hit.kind === 'villager') {
    const v = hit.value;
    content('♟', 'ALDEANO', 'Trabajador de la frontera', `Tarea actual: ${v.job === 'wood' ? 'madera' : v.job === 'food' ? 'comida' : 'piedra'}. Ordena su próxima expedición.`);
    button('♣ Madera', () => assignVillager(v, 'wood'));
    button('✦ Comida', () => assignVillager(v, 'food'));
    button('⬟ Piedra', () => assignVillager(v, 'stone'));
  } else if (hit.kind === 'guard') {
    content('⚔', 'GUARDIA', 'Guardia de la frontera', 'Patrulla el asentamiento e intercepta a los invasores que se aproximen.');
    button('Ver defensas', () => { $('defenseNav').click(); panel.hidden = true; });
  } else if (hit.kind === 'node') {
    const data = hit.value;
    const info = { tree: ['♣', 'BOSQUE', 'Arboleda salvaje', 'Una fuente de madera. Envía a un aldeano para talarla.'], berry: ['✦', 'RECOLECCIÓN', 'Matorral de bayas', 'Una fuente de comida para las reservas del reino.'], rock: ['⬟', 'CANTERA NATURAL', 'Afloramiento de piedra', 'Una fuente de piedra para las defensas y construcciones.'] }[data.type];
    content(...info);
    const job = { tree: 'wood', berry: 'food', rock: 'stone' }[data.type];
    button('Enviar aldeano', () => {
      const v = state.villagers.reduce((best, current) => !best || Math.hypot(current.x - data.x, current.y - data.y) < Math.hypot(best.x - data.x, best.y - data.y) ? current : best, null);
      assignVillager(v, job, data);
    });
  } else if (hit.kind === 'building') {
    const type = hit.value.type;
    const detail = type === 'farm' ? 'Produce 6 de comida cada 8 segundos.' : type === 'mine' ? 'Produce 4 de piedra y 1 de oro cada 8 segundos.' : type === 'tower' ? 'Dispara automáticamente a enemigos dentro de su alcance.' : type === 'cabin' ? 'Aumenta la capacidad de población en 4.' : 'El corazón de tu frontera.';
    content(type === 'tower' ? '♜' : type === 'farm' ? '♧' : type === 'mine' ? '⬟' : '⌂', 'EDIFICIO', Kingdom.definitions[type]?.label || 'Salón del reino', detail);
    if (type === 'tower') button('Reparar reino', () => action(() => Kingdom.repair(state)) && showInspection(hit));
    if (type === 'farm') button('Reclutar aldeano', () => action(() => Kingdom.recruit(state)) && showInspection(hit));
  } else if (hit.kind === 'enemy') {
    const e = hit.value;
    content('⚔', 'INVASOR', 'Explorador enemigo', `Vitalidad: ${Math.ceil(e.hp)}. Los guardias y atalayas lo combatirán automáticamente.`);
    button('Ver defensas', () => { $('defenseNav').click(); panel.hidden = true; });
  } else {
    content('⌖', 'FRONTERA', 'Tierra sin reclamar', 'Selecciona un edificio abajo y pulsa aquí para construirlo.');
  }
}

function hitTest(point) {
  const objects = [
    ...state.enemies.map(value => ({ kind: 'enemy', value, radius: .03 })),
    ...state.villagers.map(value => ({ kind: 'villager', value, radius: .028 })),
    ...state.guards.map(value => ({ kind: 'guard', value, radius: .032 })),
    ...[...Kingdom.starters, ...state.buildings].map(value => ({ kind: 'building', value, radius: value.type === 'hall' ? .065 : .05 })),
    ...Kingdom.nodes.map(value => ({ kind: 'node', value, radius: .034 })),
  ];
  return objects.find(item => Math.hypot(point.x - item.value.x, point.y - item.value.y) <= item.radius) || { kind: 'ground' };
}

canvas.addEventListener('pointermove', e => { if (selected) { pointerPosition(e); draw(); } });
canvas.addEventListener('click', e => {
  pointerPosition(e);
  if (selected) previewPlacement();
  else showInspection(hitTest(cursor));
});
canvas.addEventListener('keydown', e => {
  if (!selected) return;
  if (e.key === 'Enter') { e.preventDefault(); pendingPlacement ? place() : previewPlacement(); }
  const delta = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[e.key];
  if (delta) {
    e.preventDefault();
    cursor.x = Math.max(.08, Math.min(.92, cursor.x + delta[0]));
    cursor.y = Math.max(.12, Math.min(.87, cursor.y + delta[1]));
    draw();
  }
});

for (const btn of document.querySelectorAll('.build-option')) {
  const type = btn.dataset.build;
  btn.title = Kingdom.definitions[type].detail;
  btn.onclick = () => chooseBuilding(selected === type ? null : type);
}
$('cancelBuild').onclick = () => chooseBuilding(null);
$('confirmBuild').onclick = place;
$('closeInspect').onclick = () => { inspected = null; $('inspectPanel').hidden = true; };
$('hireBtn').onclick = () => action(() => Kingdom.recruit(state));
$('guardBtn').onclick = () => action(() => Kingdom.recruit(state, true));
$('repairBtn').onclick = () => action(() => Kingdom.repair(state));
function togglePause() {
  if (state.gameOver) return;
  state.paused = !state.paused;
  chooseBuilding(null);
  save();
}
$('pauseBtn').onclick = togglePause;
$('resumeBtn').onclick = () => state.gameOver ? $('restartModal').showModal() : togglePause();
function setZoom(value) {
  zoom = Math.max(.8, Math.min(1.6, value));
  $('zoomLabel').textContent = `${Math.round(zoom * 100)}%`;
  $('zoomIn').disabled = zoom >= 1.6;
  $('zoomOut').disabled = zoom <= .8;
  draw();
}
$('zoomIn').onclick = () => setZoom(Math.round((zoom + .1) * 10) / 10);
$('zoomOut').onclick = () => setZoom(Math.round((zoom - .1) * 10) / 10);
$('centerBtn').onclick = () => setZoom(1);
$('kingdomNav').onclick = () => { $('world').scrollIntoView({ behavior: 'smooth', block: 'center' }); setZoom(1); };
$('peopleNav').onclick = () => document.querySelector('.people-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
$('defenseNav').onclick = () => { document.querySelector('.defense-card').scrollIntoView({ behavior: 'smooth', block: 'center' }); showToast('Las atalayas disparan y los guardias interceptan enemigos.'); };
$('fullscreenBtn').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { showToast('La pantalla completa no está disponible aquí. Usa F11 en tu navegador.'); }
};
document.addEventListener('fullscreenchange', () => {
  const on = Boolean(document.fullscreenElement);
  $('fullscreenBtn').title = on ? 'Salir de pantalla completa' : 'Pantalla completa';
  $('fullscreenBtn').setAttribute('aria-label', $('fullscreenBtn').title);
});
$('saveBtn').onclick = () => save(true);
$('newGameBtn').onclick = () => $('restartModal').showModal();
$('cancelRestart').onclick = () => $('restartModal').close();
$('confirmRestart').onclick = () => {
  state = Kingdom.create(); previousEvent = null; zoom = 1;
  $('restartModal').close(); chooseBuilding(null); setZoom(1); save();
  showToast('Un nuevo amanecer. Tu reino comienza hoy.');
};
$('helpBtn').onclick = () => $('modal').showModal();
$('closeModal').onclick = $('gotIt').onclick = () => $('modal').close();
for (const id of ['modal', 'restartModal']) {
  $(id).addEventListener('close', () => { last = performance.now(); });
}
$('soundBtn').onclick = async () => {
  try {
    if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
    await audio.resume(); sound = !sound;
    $('soundBtn').setAttribute('aria-pressed', String(sound));
    $('soundBtn').title = sound ? 'Silenciar efectos' : 'Activar efectos';
    tone(); showToast(sound ? 'Efectos de sonido activados' : 'Efectos de sonido desactivados');
  } catch { showToast('El sonido no está disponible en este navegador.'); }
};
document.addEventListener('keydown', e => {
  if ($('modal').open || $('restartModal').open) return;
  if (e.key === 'Escape' && selected) { chooseBuilding(null); return; }
  if (e.code === 'Space' && !['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A'].includes(e.target.tagName)) {
    e.preventDefault(); togglePause();
  }
});
document.addEventListener('visibilitychange', () => {
  last = performance.now();
  if (document.hidden) save();
});
window.addEventListener('pagehide', () => save());
window.addEventListener('resize', resize);
new ResizeObserver(resize).observe(canvas);

let last = performance.now();
function loop(t) {
  const dt = Math.min(.1, (t - last) / 1000); last = t;
  if (!document.hidden && !$('modal').open && !$('restartModal').open) Kingdom.update(state, dt);
  if (t - lastUI >= 150) { paintStats(); lastUI = t; }
  if (t - lastSave >= 15000 && !document.hidden) { save(); lastSave = t; }
  draw();
  requestAnimationFrame(loop);
}
paintStats(); resize(); requestAnimationFrame(loop);
