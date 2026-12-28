/* Simulation shared by the browser and the dependency-free Node tests. */
'use strict';

const Kingdom = (() => {
  const DAY_LENGTH = 30;
  const SAVE_KEY = 'dawn.kingdom.v1';
  const definitions = {
    cabin: { label: 'Choza', cost: { wood: 50 }, detail: '+4 plazas de población' },
    farm: { label: 'Granja', cost: { wood: 40 }, detail: '+6 comida cada 8 s' },
    tower: { label: 'Atalaya', cost: { wood: 70, stone: 30 }, detail: 'Dispara a enemigos cercanos' },
    mine: { label: 'Cantera', cost: { wood: 45 }, detail: '+4 piedra y +1 oro cada 8 s' },
  };
  const starters = [
    { type: 'hall', x: .47, y: .47 },
    { type: 'farm', x: .59, y: .53 },
    { type: 'cabin', x: .39, y: .6 },
  ];
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const riverX = y => .79 + Math.sin(y * 8) * .065 - y * .1;
  const kingdomEdge = y => riverX(y) - .065;
  const isKingdom = (x, y) => x >= .07 && y >= .1 && y <= .9 && x <= kingdomEdge(y);
  // Resources belong to recognisable regions rather than being scattered uniformly.
  const nodes = [
    // Bosque de roble, noroeste
    [.17,.22,'tree'], [.23,.18,'tree'], [.28,.24,'tree'], [.18,.31,'tree'], [.31,.33,'tree'], [.25,.39,'tree'], [.12,.39,'tree'], [.34,.16,'tree'],
    // Huertos y praderas del sur
    [.18,.65,'berry'], [.27,.7,'berry'], [.36,.68,'berry'], [.2,.78,'berry'], [.34,.81,'berry'], [.44,.75,'berry'], [.12,.73,'berry'],
    // Cordillera de piedra, noreste
    [.5,.18,'rock'], [.57,.23,'rock'], [.62,.29,'rock'], [.54,.34,'rock'], [.64,.38,'rock'], [.47,.3,'rock'], [.59,.44,'rock'],
    // Arboleda próxima al poblado
    [.4,.46,'tree'], [.32,.51,'tree'], [.23,.5,'tree'], [.38,.59,'tree'], [.47,.62,'tree'],
  ].map(([x, y, type], i) => ({ x, y, type, size: .8 + (i % 3) * .18 }));

  function random(s) {
    s.seed = (s.seed * 1664525 + 1013904223) >>> 0;
    return s.seed / 4294967296;
  }

  function log(s, title, desc, type = 'green') {
    s.events.unshift({ title, desc, type, day: s.day });
    s.events.length = Math.min(s.events.length, 4);
  }

  function task(s, v) {
    const type = { wood: 'tree', food: 'berry', stone: 'rock' }[v.job];
    const options = nodes.filter(n => n.type === type);
    const n = options[Math.floor(random(s) * options.length)];
    v.tx = n.x;
    v.ty = n.y;
    v.returning = false;
    v.wait = 0;
  }

  function villager(s, job) {
    const v = { x: .47, y: .52, tx: .47, ty: .52, job, wait: 0, returning: false };
    task(s, v);
    s.villagers.push(v);
  }

  function create(seed = Date.now() >>> 0) {
    const s = {
      version: 1, seed, day: 1, time: 0, dayTime: 0, productionTime: 0,
      wave: 120, waveNumber: 0, victories: 0, xp: 0, health: 100,
      revealed: false, paused: false, gameOver: false,
      res: { wood: 120, food: 85, stone: 40, gold: 25 },
      villagers: [], guards: [{ x: .5, y: .48 }, { x: .5, y: .57 }],
      buildings: [], enemies: [], events: [],
    };
    ['wood', 'wood', 'food', 'food', 'stone', 'food'].forEach(job => villager(s, job));
    log(s, 'El reino despierta', 'Construye, recluta y prepara la frontera.');
    return s;
  }

  const population = s => s.villagers.length + s.guards.length;
  const capacity = s => 12 + s.buildings.filter(b => b.type === 'cabin').length * 4;
  const canPay = (s, cost) => Object.entries(cost).every(([k, v]) => s.res[k] >= v);
  function pay(s, cost) {
    for (const [key, amount] of Object.entries(cost)) s.res[key] -= amount;
  }

  function placementError(s, type, x, y) {
    if (!Object.hasOwn(definitions, type)) return 'Edificio desconocido.';
    if (!Number.isFinite(x) || !Number.isFinite(y) || !isKingdom(x, y))
      return 'Construye dentro de las fronteras de tu reino.';
    if (Math.abs(x - riverX(y)) < .065) return 'No puedes construir sobre el río.';
    if ([...starters, ...s.buildings].some(b => distance(b, { x, y }) < .085))
      return 'Deja espacio entre los edificios.';
    if (nodes.some(n => distance(n, { x, y }) < .045)) return 'Ese lugar tiene recursos naturales.';
    return '';
  }

  function build(s, type, x, y) {
    if (s.paused || s.gameOver) return 'Reanuda la partida para construir.';
    const error = placementError(s, type, x, y);
    if (error) return error;
    const def = definitions[type];
    if (!canPay(s, def.cost)) return 'No hay suficientes recursos.';
    pay(s, def.cost);
    s.buildings.push({ type, x, y });
    s.xp += 20;
    log(s, `${def.label} construida`, def.detail);
    return '';
  }

  function recruit(s, guard = false) {
    if (s.paused || s.gameOver) return 'Reanuda la partida para reclutar.';
    if (population(s) >= capacity(s)) return 'No hay plazas. Construye una choza.';
    const cost = guard ? { food: 25, gold: 15 } : { food: 20, gold: 10 };
    if (!canPay(s, cost)) return guard ? 'Necesitas 25 comida y 15 oro.' : 'Necesitas 20 comida y 10 oro.';
    pay(s, cost);
    if (guard) s.guards.push({ x: .5, y: .5 });
    else villager(s, ['wood', 'food', 'stone'][s.villagers.length % 3]);
    log(s, guard ? 'Nuevo guardia' : 'Nuevo aldeano', guard ? 'La frontera está mejor protegida.' : 'Un trabajador se une al reino.');
    return '';
  }

  function repair(s) {
    if (s.paused || s.gameOver) return 'Reanuda la partida para reparar.';
    if (s.health >= 100) return 'El reino ya está en buen estado.';
    if (!canPay(s, { wood: 25, stone: 10 })) return 'Necesitas 25 madera y 10 piedra.';
    pay(s, { wood: 25, stone: 10 });
    s.health = Math.min(100, s.health + 30);
    log(s, 'Murallas reparadas', '+30 de integridad del reino.');
    return '';
  }

  function move(actor, target, speed, dt) {
    const d = distance(actor, target);
    const step = Math.min(d, speed * dt);
    if (d > 0) {
      actor.x += (target.x - actor.x) / d * step;
      actor.y += (target.y - actor.y) / d * step;
    }
    return d <= speed * dt;
  }

  function nearest(actor, enemies, range) {
    let target = null;
    for (const e of enemies) {
      const d = distance(actor, e);
      if (e.hp > 0 && d < range) { target = e; range = d; }
    }
    return target;
  }

  function update(s, dt) {
    if (s.paused || s.gameOver || !Number.isFinite(dt) || dt <= 0) return;
    // Small simulation steps keep combat and harvesting independent of frame rate.
    dt = Math.min(dt, .1);
    s.time += dt;
    s.dayTime += dt;
    s.productionTime += dt;
    for (const v of s.villagers) {
      if (!move(v, { x: v.tx, y: v.ty }, .045, dt)) continue;
      if (v.returning) {
        s.res[v.job] += v.job === 'stone' ? 4 : 7;
        s.xp += 2;
        task(s, v);
      } else {
        v.wait += dt;
        if (v.wait >= 2) { v.returning = true; v.tx = .47; v.ty = .52; v.wait = 0; }
      }
    }
    if (s.productionTime >= 8) {
      s.productionTime -= 8;
      for (const b of [...starters, ...s.buildings]) {
        if (b.type === 'farm') s.res.food += 6;
        if (b.type === 'mine') { s.res.stone += 4; s.res.gold += 1; }
      }
    }
    if (!s.revealed && s.time >= 20) {
      s.revealed = true;
      s.res.stone += 12;
      s.xp += 15;
      log(s, 'Veta descubierta', 'Los exploradores traen 12 de piedra.', 'blue');
    }
    if (s.dayTime >= DAY_LENGTH) {
      s.dayTime -= DAY_LENGTH;
      s.day++;
      const food = population(s) * 2;
      const shortage = Math.max(0, food - s.res.food);
      s.res.food = Math.max(0, s.res.food - food);
      s.res.gold += Math.max(2, Math.floor(population(s) / 3));
      if (shortage) {
        s.health = Math.max(0, s.health - 8);
        log(s, 'Faltan alimentos', 'El hambre resta 8 de integridad. Construye granjas.', 'red');
      }
    }
    if (!s.enemies.length) {
      s.wave -= dt;
      if (s.wave <= 0) {
        s.wave = 0;
        s.waveNumber++;
        s.enemies = Array.from({ length: Math.min(18, 3 + s.waveNumber) }, () => ({
          x: .96, y: .18 + random(s) * .6, hp: 24 + s.waveNumber * 3,
        }));
        log(s, `¡Oleada ${s.waveNumber}!`, 'Enemigos avanzan desde el este.', 'red');
      }
    }
    for (const [i, g] of s.guards.entries()) {
      const target = nearest(g, s.enemies, .5);
      if (target) {
        move(g, target, .075, dt);
        if (distance(g, target) < .055) target.hp -= 6 * dt;
      } else {
        const angle = s.time * .25 + i * Math.PI * 2 / s.guards.length;
        move(g, { x: .5 + Math.cos(angle) * .09, y: .52 + Math.sin(angle) * .1 }, .075, dt);
      }
    }
    for (const b of s.buildings.filter(b => b.type === 'tower')) {
      const target = nearest(b, s.enemies, .24);
      if (target) target.hp -= 9 * dt;
    }
    const fighting = s.enemies.length > 0;
    for (const e of s.enemies) {
      if (e.hp <= 0) { s.res.gold += 2; s.xp += 5; continue; }
      move(e, starters[0], .025 + Math.min(.015, s.waveNumber * .001), dt);
      if (distance(e, starters[0]) < .055) s.health = Math.max(0, s.health - 2.5 * dt);
    }
    s.enemies = s.enemies.filter(e => e.hp > 0);
    if (fighting && !s.enemies.length) {
      s.victories++;
      s.wave = Math.max(70, 125 - s.waveNumber * 5);
      s.res.gold += 10;
      s.xp += 30;
      log(s, 'Ataque repelido', '+10 oro · +30 XP. Refuerza tus defensas.', 'gold');
    }
    if (s.health <= 0) {
      s.health = 0;
      s.gameOver = true;
      log(s, 'El reino ha caído', `Resististe ${s.day} días y ${s.victories} oleadas.`, 'red');
    }
  }

  function serialize(s) { return JSON.stringify(s); }

  function restore(text) {
    const s = JSON.parse(text);
    const number = (v, max = 1e9) => Number.isFinite(v) && v >= 0 && v <= max;
    const position = p => p && number(p.x, 1) && number(p.y, 1);
    const list = (v, max, check) => Array.isArray(v) && v.length <= max && v.every(check);
    const valid = s && s.version === 1
      && ['day', 'waveNumber', 'victories', 'xp', 'seed'].every(k => Number.isInteger(s[k]) && number(s[k], 4294967295))
      && s.day >= 1 && number(s.time) && number(s.dayTime, DAY_LENGTH)
      && number(s.productionTime, 8) && number(s.wave, 150) && number(s.health, 100)
      && ['paused', 'revealed', 'gameOver'].every(k => typeof s[k] === 'boolean')
      && s.gameOver === (s.health === 0)
      && s.res && ['wood', 'food', 'stone', 'gold'].every(k => number(s.res[k]))
      && list(s.buildings, 200, b => position(b) && Object.hasOwn(definitions, b.type))
      && list(s.guards, 812, position)
      && list(s.villagers, 812, v => position(v) && number(v.tx, 1) && number(v.ty, 1)
        && ['wood', 'food', 'stone'].includes(v.job) && number(v.wait, 2.1) && typeof v.returning === 'boolean')
      && list(s.enemies, 18, e => position(e) && number(e.hp, 1e6) && e.hp > 0)
      && list(s.events, 4, e => e && typeof e.title === 'string' && e.title.length < 200
        && typeof e.desc === 'string' && e.desc.length < 300 && ['green', 'red', 'blue', 'gold'].includes(e.type)
        && Number.isInteger(e.day) && e.day >= 1 && e.day <= s.day);
    if (!valid || population(s) > capacity(s)) throw new Error('Partida guardada no válida.');
    return s;
  }

  return { create, update, build, recruit, repair, placementError, population, capacity,
    canPay, serialize, restore, definitions, starters, nodes, riverX, kingdomEdge, isKingdom, SAVE_KEY, DAY_LENGTH };
})();

if (typeof module !== 'undefined') module.exports = Kingdom;
