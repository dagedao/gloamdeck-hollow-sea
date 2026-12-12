// Gloamdeck — Lanterns of the Hollow Sea.
// A complete roguelike deckbuilder: choose a keeper, climb a branching map
// of battles, elites, rests, shops and strange events, draft cards and
// relics, and face the thing that extinguishes lights.
import { HEROES, CARDS, RELICS, POTIONS, ENEMIES, ENCOUNTERS, EVENTS, NODE_INFO } from "./data.js";
import { icon, enemyArt, heroArt } from "./art.js";
import { sfx, setMuted, isMuted } from "./audio.js";

const app = document.getElementById("app");
const fxLayer = document.getElementById("fx-layer");
const SAVE_KEY = "gloamdeck-save-v1";
const BEST_KEY = "gloamdeck-best-v1";

// ---------------------------------------------------------------- RNG
function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
let rngState = 1;
function rng() {
  rngState |= 0; rngState = (rngState + 0x6D2B79F5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const ri = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = (arr) => arr[Math.floor(rng() * arr.length)];
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// ---------------------------------------------------------------- state
let screen = "title"; // title | map | combat | reward | rest | shop | event | treasure | end
let run = null;
let combat = null;
let reward = null;
let shopStock = null;
let currentEvent = null;
let eventResult = null;
let endInfo = null;
let overlay = null; // "deck" | "help" | null
let uidCounter = 1;
const uid = () => uidCounter++;

function hero() { return HEROES.find((h) => h.id === run.heroId); }
function hasRelic(id) { return run.relics.includes(id); }

function saveRun() {
  if (!run || screen === "end") return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ run, rngState, uidCounter }));
  } catch { /* storage unavailable: the run simply will not persist */ }
}
function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } }

// ---------------------------------------------------------------- cards
function cardDef(inst) {
  const base = CARDS[inst.id];
  if (!inst.up || !base.up) return base;
  return { ...base, ...base.up };
}
function cardCost(inst) { return cardDef(inst).cost; }
function cardText(inst) {
  const def = cardDef(inst);
  const strBonus = combat ? combat.str + combat.tempStr : 0;
  let d = "", b = "", n = "", m = "";
  for (const fx of def.fx) {
    if (["dmg", "dmgAll", "dmgChain", "dmgDrain", "dmgExecute"].includes(fx.t) && d === "") d = fx.v + strBonus;
    else if (fx.t === "dmgBlock" && d === "") d = combat ? combat.block : 0;
    else if (fx.t === "block" && b === "") b = fx.v;
    else if (n === "") n = fx.v;
    else if (m === "") m = fx.v;
  }
  if (def.id === "chain-lightning") { /* second number is the arc */ }
  const chain = def.fx.find((f) => f.t === "dmgChain");
  if (chain) m = chain.v2;
  return def.text
    .replace("{d}", `<b>${d}</b>`).replace("{b}", `<b>${b}</b>`)
    .replace("{n}", `<b>${n}</b>`).replace("{m}", `<b>${m}</b>`);
}
function rarityPool(rarity) {
  // The curse is never drafted or sold — it only arrives by bargain.
  return Object.keys(CARDS).filter((id) => CARDS[id].rarity === rarity && !CARDS[id].unplayable);
}
function randomCardId(forceRarity = null) {
  let rarity = forceRarity;
  if (!rarity) {
    const roll = rng();
    rarity = roll < 0.58 ? "common" : roll < 0.9 ? "uncommon" : "rare";
  }
  return pick(rarityPool(rarity));
}
function randomRelicId() {
  const pool = Object.keys(RELICS).filter((id) => !run.relics.includes(id));
  return pool.length ? pick(pool) : null;
}
function gainRelic(id, silent = false) {
  if (!id || run.relics.includes(id)) return;
  run.relics.push(id);
  if (id === "iron-lung") { run.maxHp += 12; run.hp = Math.min(run.maxHp, run.hp + 12); }
  if (id === "phoenix-feather") run.hp = Math.min(run.maxHp, run.hp + 25);
  if (!silent) { toast(`Relic gained: ${RELICS[id].name}`); sfx.buff(); }
}

// ---------------------------------------------------------------- map
const MAP_ROWS = 12;
function generateMap() {
  const rows = [];
  for (let r = 0; r < MAP_ROWS; r++) {
    const count = r === 0 ? 3 : ri(3, 4);
    const nodes = [];
    for (let c = 0; c < count; c++) {
      const x = count === 1 ? 50 : 14 + (72 * c) / (count - 1) + ri(-4, 4);
      nodes.push({ id: `n${r}-${c}`, row: r, col: c, x, type: "battle", next: [], visited: false });
    }
    rows.push(nodes);
  }
  rows.push([{ id: "boss", row: MAP_ROWS, col: 0, x: 50, type: "boss", next: [], visited: false }]);
  // Edges: each node links to the nearest node(s) in the next row.
  for (let r = 0; r < rows.length - 1; r++) {
    const nextRow = rows[r + 1];
    for (const node of rows[r]) {
      const sorted = [...nextRow].sort((a, b) => Math.abs(a.x - node.x) - Math.abs(b.x - node.x));
      node.next.push(sorted[0].id);
      if (sorted[1] && rng() < 0.55) node.next.push(sorted[1].id);
    }
    // Guarantee every next-row node is reachable.
    for (const target of nextRow) {
      if (!rows[r].some((n) => n.next.includes(target.id))) {
        const nearest = [...rows[r]].sort((a, b) => Math.abs(a.x - target.x) - Math.abs(b.x - target.x))[0];
        nearest.next.push(target.id);
      }
    }
  }
  // Node types by row, with the usual deckbuilder rhythm.
  const typeFor = (r) => {
    if (r === 0) return "battle";
    if (r === MAP_ROWS - 1) return "rest";
    if (r === 5) return pick(["treasure", "battle", "event"]);
    const roll = rng();
    if (r >= 4 && roll < 0.16) return "elite";
    if (roll < 0.30) return "event";
    if (roll < 0.42) return "rest";
    if (roll < 0.52) return "shop";
    return "battle";
  };
  for (let r = 0; r < MAP_ROWS; r++) {
    for (const node of rows[r]) node.type = typeFor(r);
    if (r === 5 && !rows[r].some((n) => n.type === "treasure")) rows[r][0].type = "treasure";
    if (r >= 4 && r < MAP_ROWS - 1 && rows[r].every((n) => n.type === "elite")) rows[r][0].type = "battle";
  }
  return rows;
}
function nodeById(id) {
  for (const row of run.map) for (const node of row) if (node.id === id) return node;
  return null;
}
function availableNodes() {
  if (!run.currentNodeId) return run.map[0];
  const current = nodeById(run.currentNodeId);
  return current.next.map(nodeById).filter(Boolean);
}

// ---------------------------------------------------------------- run flow
function startRun(heroId, seedText) {
  const h = HEROES.find((x) => x.id === heroId);
  const seed = seedText && seedText.trim() ? seedText.trim() : `sea-${ri(1000, 9999)}-${Date.now() % 100000}`;
  rngState = hashSeed(seed);
  run = {
    heroId, seed, hp: h.hp, maxHp: h.hp, gold: h.gold,
    deck: h.deck.map((id) => ({ id, up: false })),
    relics: [], potions: ["fire-flask"],
    map: generateMap(), currentNodeId: null, floor: 0,
    stats: { kills: 0, combats: 0, cardsPlayed: 0, goldEarned: 0, elites: 0, damageDealt: 0 },
    candleUsed: false,
  };
  gainRelic(h.relic, true);
  combat = null; reward = null; endInfo = null;
  screen = "map";
  saveRun();
  render();
}

function enterNode(node) {
  node.visited = true;
  run.currentNodeId = node.id;
  run.floor = node.row + 1;
  sfx.click();
  if (node.type === "battle" || node.type === "elite" || node.type === "boss") {
    startCombat(node.type);
  } else if (node.type === "rest") {
    screen = "rest"; render();
  } else if (node.type === "shop") {
    openShop();
  } else if (node.type === "event") {
    currentEvent = pick(EVENTS);
    eventResult = null;
    screen = "event"; render();
  } else if (node.type === "treasure") {
    const relicId = randomRelicId();
    const gold = ri(25, 45);
    run.gold += gold; run.stats.goldEarned += gold;
    reward = { kind: "treasure", gold, relicId, taken: false };
    screen = "treasure"; render();
  }
  saveRun();
}

function backToMap() {
  combat = null; reward = null; shopStock = null; currentEvent = null; eventResult = null;
  screen = "map";
  saveRun();
  render();
}

// ---------------------------------------------------------------- combat setup
function encounterFor(kind) {
  if (kind === "boss") return pick(ENCOUNTERS.boss);
  if (kind === "elite") return pick(ENCOUNTERS.elite);
  if (run.floor <= 3) return pick(ENCOUNTERS.early);
  if (run.floor <= 7) return pick(ENCOUNTERS.mid);
  return pick(ENCOUNTERS.late);
}
function makeEnemy(id) {
  const def = ENEMIES[id];
  const hp = ri(def.hp[0], def.hp[1]) + (run.floor > 8 && !def.boss && !def.elite ? 6 : 0);
  return {
    id, name: def.name, art: def.art, hue: def.hue, elite: !!def.elite, boss: !!def.boss,
    hp, maxHp: hp, block: 0, str: 0, poison: 0, vuln: 0, weak: 0,
    intent: null, lastMove: -1, repeat: 0,
  };
}
function chooseIntent(enemy) {
  const moves = ENEMIES[enemy.id].moves;
  let idx = Math.floor(rng() * moves.length);
  if (idx === enemy.lastMove && enemy.repeat >= 2) idx = (idx + 1) % moves.length;
  enemy.repeat = idx === enemy.lastMove ? enemy.repeat + 1 : 0;
  enemy.lastMove = idx;
  enemy.intent = moves[idx];
}
function startCombat(kind) {
  const pack = encounterFor(kind);
  combat = {
    kind, turn: 1, energy: 3, maxEnergy: 3, block: 0, str: 0, tempStr: 0,
    poison: 0, vuln: 0, weak: 0, powers: {}, energyNext: 0,
    hand: [], drawPile: shuffle(run.deck.map((c) => ({ ...c, uid: uid() }))),
    discard: [], exhaustPile: [], enemies: pack.map(makeEnemy),
    selected: null, selectedPotion: null, busy: false, firstAttackUsed: false,
    log: kind === "boss" ? "The light itself seems to lean away." :
         kind === "elite" ? "Something old and patient blocks the way." : "Shapes move in the gloom.",
  };
  run.stats.combats++;
  // Relic openers.
  if (hasRelic("ninth-lantern")) combat.block += 6;
  if (hasRelic("cold-anvil")) combat.str += 1;
  if (hasRelic("drowned-bell")) combat.enemies.forEach((e) => { e.poison += 4; });
  if (hasRelic("storm-glass")) combat.enemies.forEach((e) => { e.hp -= 8; });
  if (hasRelic("tide-pearl")) combat.energy += 1;
  combat.enemies.forEach(chooseIntent);
  const opening = 5 + (hasRelic("moon-mirror") ? 1 : 0) + (hasRelic("brass-compass") ? 1 : 0);
  drawCards(opening);
  screen = "combat";
  render();
}
function drawCards(n) {
  for (let i = 0; i < n; i++) {
    if (combat.hand.length >= 10) return;
    if (!combat.drawPile.length) {
      if (!combat.discard.length) return;
      combat.drawPile = shuffle(combat.discard);
      combat.discard = [];
    }
    combat.hand.push(combat.drawPile.pop());
  }
  sfx.draw();
}
const aliveEnemies = () => combat.enemies.filter((e) => e.hp > 0);

// ---------------------------------------------------------------- damage
function floatText(anchorEl, text, cls) {
  if (!anchorEl) return;
  const rect = anchorEl.getBoundingClientRect();
  const el = document.createElement("div");
  el.className = `float-num ${cls}`;
  el.textContent = text;
  el.style.left = `${rect.left + rect.width / 2 + ri(-26, 26)}px`;
  el.style.top = `${rect.top + rect.height * 0.32}px`;
  fxLayer.appendChild(el);
  setTimeout(() => el.remove(), 1100);
}
function enemyEl(index) { return app.querySelector(`[data-enemy="${index}"]`); }
function heroEl() { return app.querySelector("[data-hero]"); }

function damageEnemy(enemy, base, opts = {}) {
  if (enemy.hp <= 0) return 0;
  let amount = base + (opts.fromCard ? combat.str + combat.tempStr : 0);
  if (opts.fromCard && combat.weak > 0) amount = Math.floor(amount * 0.75);
  if (enemy.vuln > 0) amount = Math.floor(amount * 1.5);
  amount = Math.max(0, amount);
  const blocked = Math.min(enemy.block, amount);
  enemy.block -= blocked;
  const dealt = amount - blocked;
  enemy.hp -= dealt;
  run.stats.damageDealt += dealt;
  const idx = combat.enemies.indexOf(enemy);
  floatText(enemyEl(idx), dealt > 0 ? `-${dealt}` : "Blocked", dealt > 0 ? "dmg" : "block");
  const el = enemyEl(idx);
  if (el) { el.classList.remove("hit-flash"); void el.offsetWidth; el.classList.add("hit-flash"); }
  if (dealt >= 18) sfx.bigHit(); else if (dealt > 0) sfx.hit(); else sfx.block();
  if (enemy.hp <= 0) { run.stats.kills++; sfx.death(); combat.log = `${enemy.name} goes dark.`; }
  return dealt;
}
function damagePlayer(base, attacker = null) {
  let amount = base + (attacker ? attacker.str : 0);
  if (attacker && attacker.weak > 0) amount = Math.floor(amount * 0.75);
  if (combat.vuln > 0) amount = Math.floor(amount * 1.5);
  amount = Math.max(0, amount);
  const blocked = Math.min(combat.block, amount);
  combat.block -= blocked;
  const dealt = amount - blocked;
  run.hp -= dealt;
  floatText(heroEl(), dealt > 0 ? `-${dealt}` : "Blocked", dealt > 0 ? "dmg" : "block");
  if (dealt > 0) sfx.hit(); else sfx.block();
  const thorns = (combat.powers.thorns || 0) + (hasRelic("thorn-crown") ? 2 : 0);
  if (attacker && thorns > 0 && attacker.hp > 0) damageEnemy(attacker, thorns);
  if (run.hp <= 0) {
    if (hasRelic("grave-candle") && !run.candleUsed) {
      run.candleUsed = true;
      run.hp = 1;
      combat.log = "The Grave Candle flares — you refuse to go out.";
      toast("The Grave Candle saved you!");
      sfx.heal();
    } else {
      run.hp = 0;
    }
  }
  return dealt;
}

// ---------------------------------------------------------------- playing cards
function applyEffect(fx, target) {
  const foes = aliveEnemies();
  switch (fx.t) {
    case "dmg": {
      let bonus = 0;
      if (hasRelic("whetstone") && !combat.firstAttackUsed) { bonus = 6; combat.firstAttackUsed = true; }
      damageEnemy(target, fx.v + bonus, { fromCard: true });
      if (combat.powers.venomCoat && target.hp > 0) target.poison += combat.powers.venomCoat;
      break;
    }
    case "dmgAll": foes.forEach((e) => damageEnemy(e, fx.v, { fromCard: true })); break;
    case "dmgBlock": damageEnemy(target, combat.block, { fromCard: false }); break;
    case "dmgExecute": damageEnemy(target, target.hp * 2 < target.maxHp ? fx.v * 2 : fx.v, { fromCard: true }); break;
    case "dmgDrain": {
      const dealt = damageEnemy(target, fx.v, { fromCard: true });
      if (dealt > 0) { run.hp = Math.min(run.maxHp, run.hp + dealt); floatText(heroEl(), `+${dealt}`, "heal"); }
      break;
    }
    case "dmgChain": {
      damageEnemy(target, fx.v, { fromCard: true });
      const other = aliveEnemies().find((e) => e !== target);
      if (other) damageEnemy(other, fx.v2, { fromCard: true });
      break;
    }
    case "block": combat.block += fx.v; floatText(heroEl(), `+${fx.v} Block`, "block"); sfx.block(); break;
    case "draw": drawCards(fx.v); break;
    case "energy": combat.energy += fx.v; floatText(heroEl(), `+${fx.v} Energy`, "buff"); sfx.buff(); break;
    case "energyNext": combat.energyNext += fx.v; break;
    case "heal": run.hp = Math.min(run.maxHp, run.hp + fx.v); floatText(heroEl(), `+${fx.v}`, "heal"); sfx.heal(); break;
    case "loseHp": run.hp = Math.max(1, run.hp - fx.v); floatText(heroEl(), `-${fx.v}`, "dmg"); break;
    case "str": combat.str += fx.v; floatText(heroEl(), `+${fx.v} Strength`, "buff"); sfx.buff(); break;
    case "tempStr": combat.tempStr += fx.v; floatText(heroEl(), `+${fx.v} Strength`, "buff"); sfx.buff(); break;
    case "power":
      combat.powers[fx.id] = (combat.powers[fx.id] || 0) + fx.v;
      floatText(heroEl(), "Power!", "buff"); sfx.buff();
      break;
    case "poison": target.poison += fx.v; floatText(enemyEl(combat.enemies.indexOf(target)), `+${fx.v} Poison`, "poison"); sfx.poison(); break;
    case "poisonAll": foes.forEach((e) => { e.poison += fx.v; }); sfx.poison(); break;
    case "poisonTriple": target.poison *= 3; sfx.poison(); break;
    case "vuln": target.vuln += fx.v; sfx.debuff(); break;
    case "vulnAll": foes.forEach((e) => { e.vuln += fx.v; }); sfx.debuff(); break;
    case "weak": target.weak += fx.v; sfx.debuff(); break;
    case "weakAll": foes.forEach((e) => { e.weak += fx.v; }); sfx.debuff(); break;
    default: break;
  }
}
function playCard(handIndex, targetEnemy = null) {
  if (!combat || combat.busy) return;
  const inst = combat.hand[handIndex];
  if (!inst) return;
  const def = cardDef(inst);
  if (def.unplayable) { toast("Curse of Ash cannot be played."); return; }
  if (def.cost > combat.energy) { toast("Not enough Energy."); return; }
  const foes = aliveEnemies();
  let target = targetEnemy;
  if (def.target === "enemy") {
    if (!target && foes.length === 1) target = foes[0];
    if (!target) { combat.selected = handIndex; combat.selectedPotion = null; sfx.select(); render(); return; }
  }
  combat.energy -= def.cost;
  combat.hand.splice(handIndex, 1);
  combat.selected = null;
  run.stats.cardsPlayed++;
  sfx.cardPlay();
  for (const fx of def.fx) {
    if (aliveEnemies().length === 0 && !["block", "draw", "energy", "heal", "str", "tempStr", "power", "energyNext"].includes(fx.t)) continue;
    applyEffect(fx, target && target.hp > 0 ? target : aliveEnemies()[0]);
  }
  if (def.exhaust || def.kind === "power") combat.exhaustPile.push(inst);
  else combat.discard.push(inst);
  combat.log = `You play ${def.name}${inst.up ? "+" : ""}.`;
  render();
  checkCombatEnd();
}
function usePotion(index, targetEnemy = null) {
  if (!combat || combat.busy) return;
  const id = run.potions[index];
  if (!id) return;
  const def = POTIONS[id];
  const foes = aliveEnemies();
  let target = targetEnemy;
  if (def.target === "enemy") {
    if (!target && foes.length === 1) target = foes[0];
    if (!target) { combat.selectedPotion = index; combat.selected = null; sfx.select(); render(); return; }
  }
  run.potions.splice(index, 1);
  combat.selectedPotion = null;
  sfx.cardPlay();
  if (id === "fire-flask") damageEnemy(target, 20);
  else if (id === "swift-tonic") { combat.energy += 2; floatText(heroEl(), "+2 Energy", "buff"); }
  else if (id === "stone-skin") { combat.block += 14; floatText(heroEl(), "+14 Block", "block"); }
  else if (id === "venom-vial") { target.poison += 10; sfx.poison(); }
  else if (id === "clarity") drawCards(3);
  else if (id === "giant-strength") { combat.str += 3; floatText(heroEl(), "+3 Strength", "buff"); }
  combat.log = `You use ${def.name}.`;
  render();
  checkCombatEnd();
}

function checkCombatEnd() {
  if (!combat) return false;
  if (run.hp <= 0) { endRun(false); return true; }
  if (aliveEnemies().length === 0) {
    combat.busy = true;
    setTimeout(winCombat, 650);
    return true;
  }
  return false;
}
function winCombat() {
  const kind = combat.kind;
  // The lantern's warmth knits a little after every fight; Ember Heart more.
  run.hp = Math.min(run.maxHp, run.hp + 2 + (hasRelic("ember-heart") ? 4 : 0));
  if (kind === "elite") run.stats.elites++;
  if (kind === "boss") { endRun(true); return; }
  let gold = kind === "elite" ? ri(35, 55) : ri(12, 28);
  if (hasRelic("miser-purse")) gold = Math.round(gold * 1.4);
  run.gold += gold; run.stats.goldEarned += gold;
  const choices = [];
  const count = hasRelic("gambler-die") ? 4 : 3;
  const seen = new Set();
  while (choices.length < count) {
    const id = randomCardId(kind === "elite" && choices.length === 0 ? pick(["uncommon", "rare"]) : null);
    if (!seen.has(id)) { seen.add(id); choices.push(id); }
  }
  reward = {
    kind, gold, choices,
    relicId: kind === "elite" ? randomRelicId() : null, relicTaken: false,
    potionId: rng() < 0.42 && run.potions.length < 3 ? pick(Object.keys(POTIONS)) : null, potionTaken: false,
  };
  combat = null;
  screen = "reward";
  sfx.coin();
  saveRun();
  render();
}

function endTurn() {
  if (!combat || combat.busy) return;
  combat.busy = true;
  combat.selected = null; combat.selectedPotion = null;
  if (combat.powers.furnace) {
    aliveEnemies().forEach((e) => damageEnemy(e, combat.powers.furnace));
    combat.log = "The Furnace Soul exhales.";
  }
  combat.discard.push(...combat.hand);
  combat.hand = [];
  render();
  if (checkCombatEnd()) return;
  const foes = [...aliveEnemies()];
  let i = 0;
  const stepEnemy = () => {
    if (run.hp <= 0) { endRun(false); return; }
    if (i >= foes.length) { startPlayerTurn(); return; }
    const enemy = foes[i++];
    if (enemy.hp > 0) {
      // Poison ticks at the start of the enemy's turn, ignoring Block.
      if (enemy.poison > 0) {
        enemy.hp -= enemy.poison;
        floatText(enemyEl(combat.enemies.indexOf(enemy)), `-${enemy.poison}`, "poison");
        sfx.poison();
        enemy.poison = Math.max(0, enemy.poison - 1);
        if (enemy.hp <= 0) { run.stats.kills++; combat.log = `Poison finishes ${enemy.name}.`; render(); setTimeout(stepEnemy, 520); return; }
      }
      enemy.block = 0;
      const move = enemy.intent;
      combat.log = `${enemy.name}: ${move.label}.`;
      if (move.kind === "atk") {
        const hits = move.hits || 1;
        for (let h = 0; h < hits; h++) damagePlayer(move.v, enemy);
      } else if (move.kind === "block") {
        enemy.block += move.v; sfx.block();
      } else if (move.kind === "buff") {
        enemy.str += move.str || 0; floatText(enemyEl(combat.enemies.indexOf(enemy)), `+${move.str} Strength`, "buff"); sfx.buff();
      } else if (move.kind === "debuff") {
        combat.weak += move.weak || 0; combat.vuln += move.vuln || 0; sfx.debuff();
      } else if (move.kind === "poison") {
        combat.poison += move.v; floatText(heroEl(), `+${move.v} Poison`, "poison"); sfx.poison();
      } else if (move.kind === "heal") {
        enemy.hp = Math.min(enemy.maxHp, enemy.hp + move.v);
        floatText(enemyEl(combat.enemies.indexOf(enemy)), `+${move.v}`, "heal"); sfx.heal();
      }
      if (enemy.vuln > 0) enemy.vuln--;
      if (enemy.weak > 0) enemy.weak--;
      chooseIntent(enemy);
    }
    render();
    if (run.hp <= 0) { endRun(false); return; }
    setTimeout(stepEnemy, 560);
  };
  setTimeout(stepEnemy, 420);
}
function startPlayerTurn() {
  combat.turn++;
  combat.tempStr = 0;
  combat.block = hasRelic("anchor-charm") ? Math.min(combat.block, 10) : 0;
  if (combat.vuln > 0) combat.vuln--;
  if (combat.weak > 0) combat.weak--;
  if (combat.poison > 0) {
    run.hp -= combat.poison;
    combat.poison = Math.max(0, combat.poison - 1);
    if (run.hp <= 0) {
      if (hasRelic("grave-candle") && !run.candleUsed) { run.candleUsed = true; run.hp = 1; toast("The Grave Candle saved you!"); }
      else { run.hp = 0; endRun(false); return; }
    }
  }
  combat.energy = combat.maxEnergy + combat.energyNext + (combat.powers.engine || 0);
  combat.energyNext = 0;
  if (combat.powers.bulwark) combat.block += combat.powers.bulwark;
  drawCards(5 + (combat.powers.drawPlus || 0));
  combat.busy = false;
  combat.log = `Turn ${combat.turn}. The lantern steadies.`;
  sfx.turn();
  render();
}

// ---------------------------------------------------------------- shop / rest / events
function price(base) { return hasRelic("velvet-glove") ? Math.round(base * 0.75) : base; }
function openShop() {
  const cards = [];
  const seen = new Set();
  while (cards.length < 4) {
    const id = randomCardId();
    if (seen.has(id)) continue;
    seen.add(id);
    const rarity = CARDS[id].rarity;
    cards.push({ id, sold: false, cost: price(rarity === "rare" ? ri(140, 175) : rarity === "uncommon" ? ri(68, 92) : ri(42, 60)) });
  }
  shopStock = {
    cards,
    relic: { id: randomRelicId(), sold: false, cost: price(ri(135, 165)) },
    potion: { id: pick(Object.keys(POTIONS)), sold: false, cost: price(ri(42, 58)) },
    removeCost: price(75), removed: false,
  };
  screen = "shop";
  render();
}
const eventApi = {
  heal: (n) => { run.hp = Math.min(run.maxHp, run.hp + n); },
  loseHp: (n) => { run.hp = Math.max(1, run.hp - n); },
  randomCard: (rarity) => randomCardId(rarity),
  randomRelic: () => randomRelicId(),
  gainRelic: (id) => gainRelic(id),
  randomPotion: () => pick(Object.keys(POTIONS)),
  gainPotion: (id) => { if (run.potions.length < 3) run.potions.push(id); },
  coin: () => rng() < 0.5,
  upgradeRandom: () => {
    const pool = run.deck.filter((c) => !c.up && CARDS[c.id].up && Object.keys(CARDS[c.id].up).length);
    if (pool.length) pick(pool).up = true;
  },
  removeRandom: () => {
    if (run.deck.length > 5) run.deck.splice(Math.floor(rng() * run.deck.length), 1);
  },
};

// ---------------------------------------------------------------- end of run
function runScore(won) {
  return run.floor * 100 + run.stats.kills * 25 + run.stats.elites * 150 +
    run.relics.length * 120 + run.gold + (won ? 1000 + run.hp * 8 : 0);
}
function endRun(won) {
  const score = runScore(won);
  let best = 0;
  try {
    best = Number(localStorage.getItem(BEST_KEY) || 0);
    if (score > best) { best = score; localStorage.setItem(BEST_KEY, String(score)); }
  } catch { /* ignore */ }
  endInfo = { won, score, best };
  combat = null;
  screen = "end";
  clearSave();
  if (won) sfx.victory(); else sfx.defeat();
  render();
}

// ---------------------------------------------------------------- rendering helpers
function esc(text) { return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }
let toastTimer = null;
function toast(message) {
  document.querySelector(".toast")?.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 2600);
}
function topBar() {
  if (!run) return "";
  const hpPct = Math.max(0, (run.hp / run.maxHp) * 100);
  const relics = run.relics.map((id) =>
    `<div class="relic-chip" data-tip="${esc(RELICS[id].name)} — ${esc(RELICS[id].text)}">${icon(RELICS[id].icon, 19)}</div>`).join("");
  const potions = [0, 1, 2].map((i) => {
    const id = run.potions[i];
    if (!id) return `<button class="potion-chip" disabled title="Empty potion slot">${icon("drop", 16)} —</button>`;
    return `<button class="potion-chip" data-action="potion" data-i="${i}" data-tip="${esc(POTIONS[id].name)} — ${esc(POTIONS[id].text)}">${icon(POTIONS[id].icon, 16)} ${esc(POTIONS[id].name.split(" ")[0])}</button>`;
  }).join("");
  return `<header class="topbar">
    <div class="logo">Gloamdeck<small>Lanterns of the Hollow Sea</small></div>
    <div class="stat"><span style="color:var(--red)">${icon("heart", 20)}</span>
      <div><div>${run.hp} / ${run.maxHp}</div><div class="hpbar"><div style="width:${hpPct}%"></div></div></div></div>
    <div class="stat"><span style="color:var(--amber)">${icon("coin", 20)}</span> ${run.gold}</div>
    <div class="stat"><span class="lbl">Floor</span> ${run.floor} / ${MAP_ROWS + 1}</div>
    <div class="stat"><span class="lbl">Deck</span> ${run.deck.length}</div>
    <div class="spacer"></div>
    <div class="relic-row">${relics}</div>
    <div class="relic-row">${potions}</div>
    <button class="icon-btn" data-action="deck" title="View deck">${icon("book", 19)}</button>
    <button class="icon-btn" data-action="help" title="How to play">?</button>
    <button class="icon-btn" data-action="mute" title="Sound on/off">${isMuted() ? "♪̸" : "♪"}</button>
  </header>`;
}
function cardHtml(inst, attrs = "", extraClass = "") {
  const def = cardDef(inst);
  const classes = ["card", def.kind, def.rarity, extraClass,
    combat && def.cost > combat.energy ? "unaffordable" : "",
    def.unplayable ? "unplayable" : ""].join(" ");
  return `<button class="${classes}" ${attrs}>
    <span class="cost">${def.cost}</span>
    ${inst.up ? '<span class="upgraded-star">★</span>' : ""}
    <span class="card-name">${esc(def.name)}${inst.up ? "+" : ""}</span>
    <span class="card-kind">${def.kind} · ${def.rarity}${def.exhaust ? " · exhaust" : ""}</span>
    <span class="card-art">${icon(def.icon, 40)}</span>
    <span class="card-text">${cardText(inst)}</span>
  </button>`;
}
function statusChips(f) {
  const chips = [];
  if (f.poison > 0) chips.push(`<span class="status-chip poison">Poison ${f.poison}</span>`);
  if (f.vuln > 0) chips.push(`<span class="status-chip vuln">Vulnerable ${f.vuln}</span>`);
  if (f.weak > 0) chips.push(`<span class="status-chip weak">Weak ${f.weak}</span>`);
  if (f.str > 0) chips.push(`<span class="status-chip str">Strength +${f.str}</span>`);
  return chips.join("");
}
function intentHtml(enemy) {
  const move = enemy.intent;
  if (!move) return "";
  let cls = "intent", label = "";
  if (move.kind === "atk") {
    let dmg = move.v + enemy.str;
    if (enemy.weak > 0) dmg = Math.floor(dmg * 0.75);
    cls += " atk";
    label = `${icon("swords", 17)} ${dmg}${move.hits ? ` × ${move.hits}` : ""}`;
  } else if (move.kind === "block") { cls += " def"; label = `${icon("shield", 17)} ${move.v}`; }
  else if (move.kind === "buff") { cls += " buff"; label = `${icon("spark", 17)} +${move.str} Str`; }
  else if (move.kind === "debuff") {
    cls += " buff";
    const parts = [];
    if (move.weak) parts.push(`Weak ${move.weak}`);
    if (move.vuln) parts.push(`Vuln ${move.vuln}`);
    label = `${icon("mist", 17)} ${parts.join(" + ") || "Debuff"}`;
  }
  else if (move.kind === "poison") { cls += " buff"; label = `${icon("venom", 17)} ${move.v} Poison`; }
  else if (move.kind === "heal") { cls += " def"; label = `${icon("heart", 17)} Heal ${move.v}`; }
  return `<div class="${cls}" data-tip="${esc(enemy.name)} intends: ${esc(move.label)}">${label}</div>`;
}

// ---------------------------------------------------------------- screens
function renderTitle() {
  const save = loadSave();
  const params = new URLSearchParams(location.search);
  const seedParam = params.get("seed") || "";
  app.innerHTML = `
    <div style="padding-top:26px">
      <h1 class="title">Gloamdeck</h1>
      <div class="subtitle">Lanterns of the Hollow Sea</div>
      <p class="story">The Hollow Sea drowned nine lighthouses. Eight went dark. You carry the
      <b style="color:var(--amber)">Ninth Lantern</b> up the last stair — through rats and rust-knights,
      drowned priests and bell-keepers — drafting a deck from whatever the dark throws at you.
      Reach the top. Face <b style="color:var(--amber)">what extinguishes lights</b>.</p>
      ${save ? `<div style="text-align:center;margin-top:20px">
        <button class="btn teal" data-action="continue">Continue the climb — Floor ${save.run.floor}, ${save.run.hp} HP</button></div>` : ""}
      <div class="hero-grid">
        ${HEROES.map((h) => `
          <div class="hero-card">
            ${heroArt(h.hue, 132)}
            <h3>${esc(h.name)}</h3>
            <div class="hero-title">${esc(h.title)}</div>
            <p>${esc(h.blurb)}</p>
            <div class="hero-meta"><span style="color:var(--red)">${icon("heart", 17)} ${h.hp}</span>
              <span style="color:var(--amber)">${icon("coin", 17)} ${h.gold}</span>
              <span>${icon("book", 17)} ${h.deck.length} cards</span></div>
            <div class="hero-relic">${icon(RELICS[h.relic].icon, 16)} ${esc(RELICS[h.relic].name)}</div>
            <div style="margin-top:14px"><button class="btn" data-action="start" data-hero="${h.id}">Begin as ${esc(h.name.split(",")[0])}</button></div>
          </div>`).join("")}
      </div>
      <div class="seed-row">
        <label for="seed-input" style="color:var(--muted);font-weight:700;letter-spacing:1px">RUN SEED (OPTIONAL)</label>
        <input id="seed-input" placeholder="e.g. hollow-sea-7" value="${esc(seedParam)}" maxlength="40">
        <button class="btn ghost" data-action="help">How to play</button>
        <button class="btn ghost" data-action="mute">${isMuted() ? "Sound: off" : "Sound: on"}</button>
      </div>
      <p class="howto"><b>How a run works:</b> pick a glowing room on the map. In combat you draw 5 cards and
      spend <b>Energy</b> to play them — enemies telegraph their <b>intent</b> above their heads, so plan your
      <b>Block</b> before you end the turn. Win fights to <b>draft</b> new cards, beat <b>elites</b> for relics,
      rest to heal or upgrade, and spend gold at merchants. Keys <b>1–9</b> play cards, <b>E</b> ends the turn.</p>
    </div>${overlayHtml()}`;
}
function renderMap() {
  const avail = new Set(availableNodes().map((n) => n.id));
  const rows = run.map;
  const yFor = (row) => 95 - (row / MAP_ROWS) * 89; // percent, boss at top
  let edges = "";
  for (const row of rows) for (const node of row) {
    for (const nextId of node.next) {
      const target = nodeById(nextId);
      const walked = node.visited && target.visited;
      const open = run.currentNodeId === node.id && avail.has(target.id) || (!run.currentNodeId && node.row === 0);
      edges += `<line x1="${node.x}%" y1="${yFor(node.row)}%" x2="${target.x}%" y2="${yFor(target.row)}%"
        stroke="${walked ? "#7ee08a" : open ? "#3fd0c0" : "rgba(184,196,187,0.34)"}"
        stroke-width="${walked || open ? 3.2 : 2}" stroke-dasharray="${walked ? "0" : "5 6"}" stroke-linecap="round"/>`;
    }
  }
  const nodes = rows.flat().map((node) => {
    const info = NODE_INFO[node.type];
    const cls = ["map-node", node.type,
      node.visited ? "done" : "",
      run.currentNodeId === node.id ? "current" : "",
      avail.has(node.id) ? "avail" : ""].join(" ");
    return `<button class="${cls}" style="left:${node.x}%;top:${yFor(node.row)}%"
      ${avail.has(node.id) ? `data-action="node" data-id="${node.id}"` : "disabled"}
      data-tip="${info.label}${node.type === "elite" ? " — a hard fight, a relic if you win" : node.type === "boss" ? " — the end of the stair" : ""}">
      ${icon(node.visited && run.currentNodeId !== node.id ? "heart" : info.icon, node.type === "boss" ? 30 : 21)}
      <span class="node-lbl">${info.label}</span></button>`;
  }).join("");
  app.innerHTML = `${topBar()}
    <div class="map-wrap">
      <div class="map-title">The Last Stair</div>
      <div class="map-sub">${run.currentNodeId ? "Choose your next room — the lantern only lights so far." : "Choose where the climb begins."}
        Seed <b style="color:var(--amber)">${esc(run.seed)}</b> · ${esc(hero().name)}</div>
      <div class="map-board"><svg class="edges">${edges}</svg>${nodes}</div>
    </div>${overlayHtml()}`;
}
function renderCombat() {
  const h = hero();
  const targeting = combat.selected !== null || combat.selectedPotion !== null;
  const handCards = combat.hand.map((inst, i) => {
    const n = combat.hand.length;
    const rot = n > 1 ? (i - (n - 1) / 2) * Math.min(5, 26 / n) : 0;
    const lift = n > 1 ? Math.abs(i - (n - 1) / 2) * 5 : 0;
    return cardHtml(inst,
      `data-action="card" data-i="${i}" style="transform:rotate(${rot}deg) translateY(${lift}px)"`,
      combat.selected === i ? "selected" : "");
  }).join("");
  const enemies = combat.enemies.map((enemy, i) => `
    <div class="fighter ${enemy.hp <= 0 ? "dead" : ""} ${targeting && enemy.hp > 0 ? "targetable" : ""}"
         data-enemy="${i}" ${targeting && enemy.hp > 0 ? `data-action="target" data-i="${i}"` : ""}>
      ${enemy.hp > 0 ? intentHtml(enemy) : '<div class="intent">Dark</div>'}
      <div>${enemyArt(enemy.art, enemy.hue, enemy.boss ? 216 : enemy.elite ? 196 : 172)}</div>
      <div class="fighter-name">${esc(enemy.name)}${enemy.elite ? ' <span style="color:var(--red)">★ ELITE</span>' : ""}${enemy.boss ? ' <span style="color:var(--amber)">★ BOSS</span>' : ""}</div>
      <div class="fighter-hp"><div class="bar"><div style="width:${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%"></div>
        <span>${Math.max(0, enemy.hp)} / ${enemy.maxHp}</span></div></div>
      ${enemy.block > 0 ? `<div class="block-chip">${icon("shield", 15)} ${enemy.block}</div>` : ""}
      <div class="status-row">${statusChips(enemy)}</div>
    </div>`).join("");
  const powerChips = Object.entries(combat.powers).map(([id, v]) =>
    `<span class="status-chip power">${{ bulwark: `Bulwark ${v}`, engine: `Engine +${v}`, drawPlus: `Quicksilver +${v}`, furnace: `Furnace ${v}`, thorns: `Thorns ${v}`, venomCoat: `Venom Coat ${v}` }[id] || id}</span>`).join("");
  app.innerHTML = `${topBar()}
    <section class="battlefield">
      <svg class="battle-bg" viewBox="0 0 1200 380" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <circle cx="1010" cy="64" r="40" fill="rgba(255,227,174,0.85)"/>
        <circle cx="994" cy="54" r="36" fill="rgba(22,46,58,0.9)"/>
        <path d="M0 380 L0 300 L140 262 L300 292 L470 244 L650 286 L830 238 L1000 282 L1200 246 L1200 380Z" fill="rgba(6,16,20,0.55)"/>
        <path d="M540 380 L560 150 L600 150 L620 380Z" fill="rgba(6,16,20,0.5)"/>
        <path d="M548 150 L612 150 L600 112 L560 112Z" fill="rgba(6,16,20,0.55)"/>
        <rect x="572" y="122" width="16" height="20" fill="rgba(255,184,77,0.75)"/>
        <path d="M120 380 L150 300 L210 300 L240 380Z M920 380 L950 292 L1020 292 L1050 380Z" fill="rgba(6,16,20,0.45)"/>
        <circle cx="210" cy="70" r="2.4" fill="#ffe9c4"/><circle cx="420" cy="44" r="2" fill="#ffe9c4"/>
        <circle cx="700" cy="82" r="2.4" fill="#ffe9c4"/><circle cx="860" cy="40" r="2" fill="#ffe9c4"/>
        <circle cx="90" cy="120" r="2" fill="#ffe9c4"/><circle cx="1120" cy="150" r="2.2" fill="#ffe9c4"/>
      </svg>
      <div class="floor-lbl">Floor ${run.floor} · ${combat.kind === "boss" ? "The Top of the Stair" : combat.kind === "elite" ? "Elite" : "Battle"}</div>
      <div class="turn-lbl">Turn ${combat.turn}</div>
      <div class="combatants">
        <div class="hero-side">
          <div class="fighter" data-hero>
            <div>${heroArt(h.hue, 178)}</div>
            <div class="fighter-name">${esc(h.name.split(",")[0])}</div>
            <div class="fighter-hp"><div class="bar"><div style="width:${Math.max(0, (run.hp / run.maxHp) * 100)}%"></div>
              <span>${run.hp} / ${run.maxHp}</span></div></div>
            ${combat.block > 0 ? `<div class="block-chip">${icon("shield", 15)} ${combat.block} Block</div>` : ""}
            <div class="status-row">${statusChips({ poison: combat.poison, vuln: combat.vuln, weak: combat.weak, str: combat.str + combat.tempStr })}${powerChips}</div>
          </div>
        </div>
        <div class="enemy-side">${enemies}</div>
      </div>
      <div class="combat-log">${esc(combat.log)}</div>
    </section>
    <div class="target-hint">${targeting ? "Choose a target — click an enemy (Esc to cancel)" : ""}</div>
    <section class="hand-zone">
      <div class="pile"><div class="pile-stack">${combat.drawPile.length}</div><div class="pile-lbl">Draw pile</div></div>
      <div class="energy-orb"><div><b>${combat.energy}</b><span>Energy</span></div></div>
      <div class="hand">${handCards || '<div style="color:var(--muted);font-size:18px;padding-bottom:70px">No cards in hand.</div>'}</div>
      <div class="end-turn">
        <button class="btn" data-action="end-turn" ${combat.busy ? "disabled" : ""}>End Turn</button>
        <small>or press E · hand discards</small>
      </div>
      <div class="pile"><div class="pile-stack" style="border-color:rgba(255,255,255,0.3);color:var(--muted)">${combat.discard.length}</div><div class="pile-lbl">Discard</div></div>
    </section>${overlayHtml()}`;
}
function renderReward() {
  const r = reward;
  app.innerHTML = `${topBar()}
    <div class="center-col">
      <h2>${r.kind === "elite" ? "Elite Vanquished" : "Victory"}</h2>
      <p class="lead">The gloom pulls back a step. Take what it dropped.</p>
      <div class="reward-lines">
        <div>${icon("coin", 20)} <b>+${r.gold} gold</b></div>
        ${r.relicId ? `<div>${icon(RELICS[r.relicId].icon, 20)} Relic: <b>${esc(RELICS[r.relicId].name)}</b> — ${esc(RELICS[r.relicId].text)}
          ${r.relicTaken ? " ✓" : ` <button class="btn teal" style="padding:7px 18px;font-size:15px" data-action="take-relic">Take relic</button>`}</div>` : ""}
        ${r.potionId ? `<div>${icon(POTIONS[r.potionId].icon, 20)} Potion: <b>${esc(POTIONS[r.potionId].name)}</b> — ${esc(POTIONS[r.potionId].text)}
          ${r.potionTaken ? " ✓" : ` <button class="btn teal" style="padding:7px 18px;font-size:15px" data-action="take-potion">Take potion</button>`}</div>` : ""}
      </div>
      <p class="lead" style="margin-top:22px"><b style="color:var(--ink)">Draft a card</b> — or skip and keep the deck lean.</p>
      <div class="draft-row">${r.choices.map((id, i) => cardHtml({ id, up: false }, `data-action="draft" data-i="${i}"`)).join("")}</div>
      <button class="btn ghost" data-action="skip-draft">Skip — take no card</button>
    </div>${overlayHtml()}`;
}
function renderTreasure() {
  const r = reward;
  app.innerHTML = `${topBar()}
    <div class="center-col">
      <div class="event-art">${icon("chest", 84)}</div>
      <h2>A Drowned Strongbox</h2>
      <p class="lead">Barnacles, black water, and inside — something that still remembers being treasure.</p>
      <div class="reward-lines">
        <div>${icon("coin", 20)} <b>+${r.gold} gold</b></div>
        ${r.relicId ? `<div>${icon(RELICS[r.relicId].icon, 20)} Relic: <b>${esc(RELICS[r.relicId].name)}</b> — ${esc(RELICS[r.relicId].text)}</div>` : ""}
      </div>
      <div style="margin-top:26px"><button class="btn" data-action="take-treasure">${r.relicId ? "Take it all" : "Take the gold"}</button></div>
    </div>${overlayHtml()}`;
}
function renderRest() {
  const healAmt = Math.round(run.maxHp * 0.35 * (hasRelic("sailor-knot") ? 1.5 : 1));
  const upgradable = run.deck.map((c, i) => ({ c, i })).filter(({ c }) => !c.up && CARDS[c.id].up && Object.keys(CARDS[c.id].up).length);
  app.innerHTML = `${topBar()}
    <div class="center-col">
      <div class="event-art">${icon("camp", 80)}</div>
      <h2>Rest Site</h2>
      <p class="lead">A dry ledge, a small fire, the sea muttering below. The lantern dims to a companionable glow.</p>
      <div class="choice-grid" style="max-width:760px;margin-left:auto;margin-right:auto">
        <button class="choice-card" data-action="rest-heal"><h3>${icon("heart", 20)} Rest</h3>
          <p>Heal <b style="color:var(--green)">${healAmt} HP</b> (35% of max${hasRelic("sailor-knot") ? ", Sailor's Knot included" : ""}).</p></button>
        <button class="choice-card" data-action="rest-smith" ${upgradable.length ? "" : "disabled"}><h3>${icon("hammer", 20)} Smith</h3>
          <p>Upgrade one card in your deck — permanently stronger, marked with a ★.</p></button>
      </div>
      <div id="smith-zone"></div>
    </div>${overlayHtml()}`;
}
function renderShop() {
  const s = shopStock;
  app.innerHTML = `${topBar()}
    <div class="center-col" style="max-width:1120px">
      <h2>The Merchant of Low Water</h2>
      <p class="lead">"Coin spends the same drowned or dry, keeper." You have <b style="color:var(--amber)">${run.gold} gold</b>.</p>
      <div class="shop-cards">
        ${s.cards.map((item, i) => `<div class="shop-item ${item.sold ? "sold" : ""}">
          ${cardHtml({ id: item.id, up: false }, `data-action="buy-card" data-i="${i}"`)}
          <div class="price">${icon("coin", 16)} ${item.cost} gold</div></div>`).join("")}
      </div>
      <div class="choice-grid" style="max-width:900px;margin-left:auto;margin-right:auto">
        ${s.relic.id ? `<button class="choice-card" data-action="buy-relic" ${s.relic.sold || run.gold < s.relic.cost ? "disabled" : ""}>
          <h3>${icon(RELICS[s.relic.id].icon, 20)} ${esc(RELICS[s.relic.id].name)}</h3><p>${esc(RELICS[s.relic.id].text)}</p>
          <div class="price">${s.relic.sold ? "Sold" : `${s.relic.cost} gold`}</div></button>` : ""}
        <button class="choice-card" data-action="buy-potion" ${s.potion.sold || run.gold < s.potion.cost || run.potions.length >= 3 ? "disabled" : ""}>
          <h3>${icon(POTIONS[s.potion.id].icon, 20)} ${esc(POTIONS[s.potion.id].name)}</h3><p>${esc(POTIONS[s.potion.id].text)}</p>
          <div class="price">${s.potion.sold ? "Sold" : run.potions.length >= 3 ? "Potion belt full" : `${s.potion.cost} gold`}</div></button>
        <button class="choice-card" data-action="buy-remove" ${s.removed || run.gold < s.removeCost ? "disabled" : ""}>
          <h3>${icon("mist", 20)} Card Removal</h3><p>The merchant burns one card from your deck. Leaner decks draw their best cards more often.</p>
          <div class="price">${s.removed ? "Done" : `${s.removeCost} gold`}</div></button>
      </div>
      <div id="remove-zone"></div>
      <div style="margin-top:28px"><button class="btn" data-action="leave-shop">Leave the merchant</button></div>
    </div>${overlayHtml()}`;
}
function renderEvent() {
  const ev = currentEvent;
  app.innerHTML = `${topBar()}
    <div class="center-col" style="max-width:860px">
      <div class="event-art">${icon(ev.art, 84)}</div>
      <h2>${esc(ev.title)}</h2>
      <p class="lead" style="font-size:19px">${esc(ev.body)}</p>
      ${eventResult ? `<p class="lead" style="color:var(--ink);font-style:italic;margin-top:20px">${esc(eventResult)}</p>
        <div style="margin-top:26px"><button class="btn" data-action="event-continue">Climb on</button></div>`
      : `<div class="choice-grid">
          ${ev.choices.map((choice, i) => `<button class="choice-card" data-action="event-choice" data-i="${i}"
            ${choice.can && !choice.can(run) ? "disabled" : ""}>
            <h3>${esc(choice.label)}</h3><p>${esc(choice.detail)}</p></button>`).join("")}
        </div>`}
    </div>${overlayHtml()}`;
}
function renderEnd() {
  const { won, score, best } = endInfo;
  app.innerHTML = `
    <div class="center-col" style="padding-top:34px">
      <div class="event-art">${icon(won ? "sun" : "mist", 92)}</div>
      <h1 class="title" style="font-size:46px">${won ? "Dawn, Kept" : "The Light Goes Out"}</h1>
      <p class="story">${won
        ? "The Extinguisher folds into ordinary darkness, and the Ninth Lantern answers the sunrise in kind. Ships you will never see turn, one by one, toward home."
        : `On floor ${run.floor} of the last stair, the gloom closes over ${esc(hero().name.split(",")[0])} — and somewhere below, the sea keeps the lantern for the next keeper.`}</p>
      <div class="end-stats">
        <div class="end-stat"><b>${score}</b><span>Score</span></div>
        <div class="end-stat"><b>${best}</b><span>Best score</span></div>
        <div class="end-stat"><b>${run.floor}</b><span>Floor reached</span></div>
        <div class="end-stat"><b>${run.stats.kills}</b><span>Enemies darkened</span></div>
        <div class="end-stat"><b>${run.deck.length}</b><span>Cards in deck</span></div>
        <div class="end-stat"><b>${run.relics.length}</b><span>Relics carried</span></div>
        <div class="end-stat"><b>${run.stats.cardsPlayed}</b><span>Cards played</span></div>
        <div class="end-stat"><b>${run.stats.damageDealt}</b><span>Damage dealt</span></div>
      </div>
      <p class="lead" style="margin-top:18px">Seed <b style="color:var(--amber)">${esc(run.seed)}</b> · ${esc(hero().name)} · ${run.stats.elites} elites beaten</p>
      <div style="margin-top:26px;display:flex;gap:14px;justify-content:center;flex-wrap:wrap">
        <button class="btn" data-action="again">Climb again</button>
        <button class="btn ghost" data-action="deck">View final deck</button>
      </div>
    </div>${overlayHtml()}`;
}
function overlayHtml() {
  if (!overlay) return "";
  if (overlay === "help") {
    return `<div class="overlay" data-action="close-overlay"><div class="panel" data-stop>
      <h2 style="letter-spacing:2px;text-transform:uppercase">How to play Gloamdeck</h2>
      <div class="howto" style="text-align:left;max-width:760px">
        <p><b>The climb.</b> Thirteen floors of branching rooms end at a boss. Battles draft cards, elites drop relics,
        rests heal or upgrade, merchants sell power, and unknown rooms bargain. Death is permanent; the seed is not —
        share it and the same sea rises for anyone.</p>
        <p style="margin-top:10px"><b>Combat.</b> Draw 5 cards, gain 3 Energy each turn. Click a card to play it;
        attacks ask for a target when several enemies stand. <b>Block</b> absorbs damage and fades at your next turn.
        Enemy <b>intents</b> show exactly what they will do — block the big hits, race the buffers.</p>
        <p style="margin-top:10px"><b>Keywords.</b> <b>Vulnerable</b>: takes 50% more attack damage.
        <b>Weak</b>: deals 25% less. <b>Poison</b>: loses that much HP each turn, ignoring Block, then fades by 1.
        <b>Strength</b>: +damage on every attack. <b>Exhaust</b>: gone for the rest of the fight.
        <b>Powers</b> stay in play all combat.</p>
        <p style="margin-top:10px"><b>Keys.</b> 1–9 play the card in that slot, E or Enter ends the turn, Esc cancels targeting.</p>
      </div>
      <div style="margin-top:22px"><button class="btn" data-action="close-overlay">Back to the sea</button></div>
    </div></div>`;
  }
  if (overlay === "deck" && run) {
    const sorted = [...run.deck].sort((a, b) => CARDS[a.id].name.localeCompare(CARDS[b.id].name));
    return `<div class="overlay" data-action="close-overlay"><div class="panel" data-stop>
      <h2 style="letter-spacing:2px;text-transform:uppercase">Your Deck — ${run.deck.length} cards</h2>
      <div class="deck-grid">${sorted.map((inst) => cardHtml(inst)).join("")}</div>
      <div style="margin-top:24px"><button class="btn" data-action="close-overlay">Close</button></div>
    </div></div>`;
  }
  return "";
}
function render() {
  if (screen === "title") renderTitle();
  else if (screen === "map") renderMap();
  else if (screen === "combat") renderCombat();
  else if (screen === "reward") renderReward();
  else if (screen === "treasure") renderTreasure();
  else if (screen === "rest") renderRest();
  else if (screen === "shop") renderShop();
  else if (screen === "event") renderEvent();
  else if (screen === "end") renderEnd();
}

// ---------------------------------------------------------------- input
app.addEventListener("click", (event) => {
  const stopEl = event.target.closest("[data-stop]");
  const el = event.target.closest("[data-action]");
  if (!el) return;
  if (stopEl && el.dataset.action === "close-overlay" && event.target !== el && !event.target.closest("button")) return;
  const action = el.dataset.action;
  const i = Number(el.dataset.i);
  switch (action) {
    case "start": {
      const seed = document.getElementById("seed-input")?.value || "";
      sfx.click(); startRun(el.dataset.hero, seed); break;
    }
    case "continue": {
      const save = loadSave();
      if (save) { run = save.run; rngState = save.rngState; uidCounter = save.uidCounter || 1000; screen = "map"; sfx.click(); render(); }
      break;
    }
    case "again": run = null; combat = null; screen = "title"; render(); break;
    case "mute": setMuted(!isMuted()); render(); break;
    case "help": overlay = "help"; render(); break;
    case "deck": overlay = "deck"; render(); break;
    case "close-overlay": overlay = null; render(); break;
    case "node": { const node = nodeById(el.dataset.id); if (node) enterNode(node); break; }
    case "card": playCard(i); break;
    case "target": {
      const enemy = combat.enemies[i];
      if (combat.selected !== null) playCard(combat.selected, enemy);
      else if (combat.selectedPotion !== null) usePotion(combat.selectedPotion, enemy);
      break;
    }
    case "potion": if (screen === "combat") usePotion(i); else toast("Potions are for combat."); break;
    case "end-turn": endTurn(); break;
    case "draft": {
      run.deck.push({ id: reward.choices[i], up: false });
      toast(`Added ${CARDS[reward.choices[i]].name} to your deck.`);
      sfx.buff(); backToMap(); break;
    }
    case "skip-draft": backToMap(); break;
    case "take-relic": gainRelic(reward.relicId); reward.relicTaken = true; render(); break;
    case "take-potion":
      if (run.potions.length < 3) { run.potions.push(reward.potionId); reward.potionTaken = true; sfx.coin(); }
      render(); break;
    case "take-treasure":
      if (reward.relicId) gainRelic(reward.relicId);
      backToMap(); break;
    case "rest-heal": {
      const amt = Math.round(run.maxHp * 0.35 * (hasRelic("sailor-knot") ? 1.5 : 1));
      run.hp = Math.min(run.maxHp, run.hp + amt);
      sfx.heal(); toast(`Healed ${amt} HP.`); backToMap(); break;
    }
    case "rest-smith": {
      const zone = document.getElementById("smith-zone");
      const pool = run.deck.map((c, idx) => ({ c, idx })).filter(({ c }) => !c.up && CARDS[c.id].up && Object.keys(CARDS[c.id].up).length);
      zone.innerHTML = `<p class="lead" style="margin-top:24px"><b style="color:var(--ink)">Choose a card to upgrade</b> — shown upgraded:</p>
        <div class="deck-grid">${pool.map(({ c, idx }) => cardHtml({ id: c.id, up: true }, `data-action="smith-card" data-i="${idx}"`)).join("")}</div>`;
      break;
    }
    case "smith-card":
      run.deck[i].up = true;
      sfx.buff(); toast(`${CARDS[run.deck[i].id].name} upgraded!`); backToMap(); break;
    case "buy-card": {
      const item = shopStock.cards[i];
      if (item.sold || run.gold < item.cost) { toast("Not enough gold."); break; }
      run.gold -= item.cost; item.sold = true;
      run.deck.push({ id: item.id, up: false });
      sfx.coin(); toast(`Bought ${CARDS[item.id].name}.`); render(); break;
    }
    case "buy-relic": {
      const item = shopStock.relic;
      if (item.sold || run.gold < item.cost) break;
      run.gold -= item.cost; item.sold = true; gainRelic(item.id); sfx.coin(); render(); break;
    }
    case "buy-potion": {
      const item = shopStock.potion;
      if (item.sold || run.gold < item.cost || run.potions.length >= 3) break;
      run.gold -= item.cost; item.sold = true; run.potions.push(item.id); sfx.coin(); render(); break;
    }
    case "buy-remove": {
      const zone = document.getElementById("remove-zone");
      zone.innerHTML = `<p class="lead" style="margin-top:24px"><b style="color:var(--ink)">Choose a card to burn</b> (${shopStock.removeCost} gold):</p>
        <div class="deck-grid">${run.deck.map((c, idx) => cardHtml(c, `data-action="remove-card" data-i="${idx}"`)).join("")}</div>`;
      break;
    }
    case "remove-card":
      if (run.gold < shopStock.removeCost || shopStock.removed) break;
      run.gold -= shopStock.removeCost; shopStock.removed = true;
      toast(`Burned ${CARDS[run.deck[i].id].name}.`);
      run.deck.splice(i, 1); sfx.death(); render(); break;
    case "leave-shop": backToMap(); break;
    case "event-choice": {
      const choice = currentEvent.choices[i];
      eventResult = choice.apply(run, eventApi);
      sfx.click(); saveRun(); render(); break;
    }
    case "event-continue": backToMap(); break;
    default: break;
  }
});
document.addEventListener("keydown", (event) => {
  if (event.target.tagName === "INPUT") return;
  if (event.key === "Escape") {
    if (overlay) { overlay = null; render(); }
    else if (combat && (combat.selected !== null || combat.selectedPotion !== null)) {
      combat.selected = null; combat.selectedPotion = null; render();
    }
    return;
  }
  if (screen !== "combat" || !combat || combat.busy) return;
  if (event.key >= "1" && event.key <= "9") playCard(Number(event.key) - 1);
  else if (event.key === "e" || event.key === "E" || event.key === "Enter") endTurn();
});

// A small public handle: state snapshots for curious players and test rigs.
window.Gloamdeck = {
  version: "1.0.0",
  state: () => ({
    screen,
    floor: run ? run.floor : 0,
    hp: run ? run.hp : 0,
    maxHp: run ? run.maxHp : 0,
    gold: run ? run.gold : 0,
    deckSize: run ? run.deck.length : 0,
    relics: run ? [...run.relics] : [],
    enemies: combat ? combat.enemies.map((e) => ({ name: e.name, hp: e.hp, intent: e.intent?.kind })) : [],
    hand: combat ? combat.hand.map((c) => CARDS[c.id].name) : [],
    energy: combat ? combat.energy : 0,
  }),
  start: (heroId = "warden", seed = "hollow-sea-7") => startRun(heroId, seed),
};

render();
