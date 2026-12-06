import * as THREE from 'three';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bd9e8);
scene.fog = new THREE.Fog(0x9bd9e8, 42, 105);

const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.1, 250);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;
document.querySelector('#game').prepend(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xc9f3ff, 0x59734a, 2.0));
const sun = new THREE.DirectionalLight(0xfff0ce, 2.4);
sun.position.set(-20, 35, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(3072, 3072);
sun.shadow.camera.left = -28;
sun.shadow.camera.right = 28;
sun.shadow.camera.top = 28;
sun.shadow.camera.bottom = -28;
sun.shadow.bias = -0.00015;
scene.add(sun);

const materials = {
  grass: new THREE.MeshStandardMaterial({ color: 0x69a85d, roughness: 1 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xe7ce8c, roughness: 1 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x80512f }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x28794a }),
  rock: new THREE.MeshStandardMaterial({ color: 0x858f91, roughness: 1 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xb66b3d, roughness: .8 }),
  water: new THREE.MeshStandardMaterial({ color: 0x42b6ca, roughness: .35, metalness: .05 }),
  house: new THREE.MeshStandardMaterial({ color: 0xb96f42 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x733f32 })
};

const islandData = [
  { name: 'Starter Island', trees: 25, rocks: 0, copper: 0, cost: null, note: 'Wood and sunshine' },
  { name: 'Stone Shore', trees: 35, rocks: 10, copper: 0, cost: { scrap: 18 }, note: 'Wood + stone' },
  { name: 'Copper Cove', trees: 30, rocks: 14, copper: 8, cost: { scrap: 35, stone: 12 }, note: 'Copper deposits' },
  { name: 'Ironwood Isle', trees: 34, rocks: 18, copper: 12, cost: { scrap: 55, stone: 25, copper: 10 }, note: 'Rich mineral ground' },
  { name: 'Crystal Highlands', trees: 28, rocks: 22, copper: 16, cost: { scrap: 85, stone: 40, copper: 25 }, note: 'Rare crystal country' },
  { name: 'Frostpine Island', trees: 40, rocks: 20, copper: 20, cost: { scrap: 125, stone: 65, copper: 45 }, note: 'A cold, tough frontier' },
  { name: 'Empire Heart', trees: 45, rocks: 28, copper: 25, cost: { scrap: 180, stone: 100, copper: 75 }, note: 'Build your empire' }
];

const state = {
  island: 0, unlocked: 1, wood: 0, scrap: 0, stone: 0, copper: 0,
  house: 1, machine: 1, workers: 0, factories: 0, storage: 0,
  settlements: Array(7).fill(1), productionClock: 0,
  trees: [], rocks: [], resources: [], keys: {},
  player: null, yaw: 0, pitch: .08, dragging: false, lastX: 0, lastY: 0,
 firstPerson: true, quality: 'high',
cameraDistance: 8
};

const islandGroup = new THREE.Group();
scene.add(islandGroup);
const water = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), materials.water);
water.rotation.x = -Math.PI / 2;
water.position.y = -0.65;
scene.add(water);

function makeTree(x, z, group) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(.22, .34, 2.1, 7), materials.trunk);
  trunk.position.y = 1.05; trunk.castShadow = true; tree.add(trunk);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(1.25, 2.7, 7), materials.leaves);
  crown.position.y = 2.9; crown.castShadow = true; tree.add(crown);
  tree.userData = { type: 'tree', active: true, regrowAt: 0 };
  group.add(tree); state.trees.push(tree);
}

function makeRock(x, z, group, isCopper = false) {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(.72, 0), isCopper ? materials.copper : materials.rock);
  rock.position.set(x, .5, z);
  rock.scale.set(1.2, .8, 1);
  rock.rotation.set(Math.random(), Math.random(), Math.random());
  rock.castShadow = true;
  rock.userData = { type: isCopper ? 'copper' : 'rock', active: true };
  group.add(rock); state.rocks.push(rock);
}

function clearIsland() {
  while (islandGroup.children.length) {
    const obj = islandGroup.children.pop();
    if (obj.geometry) obj.geometry.dispose();
  }
  state.trees = []; state.rocks = []; state.resources = [];
}

function buildIsland(index) {
  clearIsland();
  const data = islandData[index];
  const base = new THREE.Mesh(new THREE.CylinderGeometry(15, 16.5, 2.4, 64), materials.sand);
  base.position.y = -0.1; base.receiveShadow = true; islandGroup.add(base);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(14.8, 15.2, .22, 64), materials.grass);
  top.position.y = 1.05; top.receiveShadow = true; islandGroup.add(top);

  // Soft shoreline rim and scattered grass details add depth to the island.
  const rim = new THREE.Mesh(new THREE.TorusGeometry(14.9, .18, 8, 96), new THREE.MeshStandardMaterial({ color: 0xffe6ad, roughness: 1 }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 1.12; islandGroup.add(rim);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x3d8d4e, roughness: 1 });
  for (let i = 0; i < 85; i++) {
    const a = Math.random() * Math.PI * 2, r = 3.5 + Math.random() * 10.5;
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(.12, .45, 4), grassMat);
    tuft.position.set(Math.cos(a) * r, 1.2, Math.sin(a) * r);
    tuft.rotation.z = (Math.random() - .5) * .35;
    islandGroup.add(tuft);
  }

  // A small camp and house.
  const house = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(3.3, 2.2, 3), materials.house);
  body.position.y = 2.15; body.castShadow = true; house.add(body);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.7, 1.8, 4), materials.roof);
  roof.position.y = 4.1; roof.rotation.y = Math.PI / 4; roof.castShadow = true; house.add(roof);
  house.position.set(0, 1.1, -5.5); islandGroup.add(house);
  const door = new THREE.Mesh(new THREE.BoxGeometry(.75, 1.35, .12), new THREE.MeshStandardMaterial({ color: 0x4b3024 }));
  door.position.set(0, 1.78, -3.98); islandGroup.add(door);

  const count = data.trees;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const radius = 6.8 + Math.random() * 6.3;
    makeTree(Math.cos(angle) * radius, Math.sin(angle) * radius, islandGroup);
  }
  for (let i = 0; i < data.rocks; i++) {
    const angle = Math.random() * Math.PI * 2, radius = 5 + Math.random() * 8;
    makeRock(Math.cos(angle) * radius, Math.sin(angle) * radius, islandGroup, false);
  }
  for (let i = 0; i < data.copper; i++) {
    const angle = Math.random() * Math.PI * 2, radius = 5 + Math.random() * 8;
    makeRock(Math.cos(angle) * radius, Math.sin(angle) * radius, islandGroup, true);
  }
  state.player.position.set(0, 1.2, 2.5);
  document.querySelector('#islandName').textContent = `Island ${index + 1} · ${data.name}`;
  renderIslandButtons();
  updateUI();
  showMessage(`Welcome to ${data.name}! Explore and collect resources.`);
}

const player = new THREE.Group();
const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.42, .75, 4, 8), new THREE.MeshStandardMaterial({ color: 0x2866a5 }));
torso.position.y = 1.05; torso.castShadow = true; player.add(torso);
const head = new THREE.Mesh(new THREE.SphereGeometry(.32, 16, 12), new THREE.MeshStandardMaterial({ color: 0xf0bd91 }));
head.position.y = 1.85; head.castShadow = true; player.add(head);
const backpack = new THREE.Mesh(new THREE.BoxGeometry(.48, .55, .25), new THREE.MeshStandardMaterial({ color: 0x79533a }));
backpack.position.set(0, 1.1, .42); player.add(backpack);
state.player = player;
scene.add(player);
player.visible = !state.firstPerson;

function showMessage(message) {
  const el = document.querySelector('#message');
  el.textContent = message;
  clearTimeout(showMessage.timer);
  showMessage.timer = setTimeout(() => { el.textContent = 'Explore, collect, upgrade and expand your empire.'; }, 3500);
}
function storageCapacity() { return 100 + state.storage * 100; }
function addResource(key, amount) {
  state[key] = Math.min(storageCapacity(), state[key] + amount);
}
function updateUI() {
  for (const key of ['wood', 'scrap', 'stone', 'copper']) document.querySelector('#' + key).textContent = state[key];
  document.querySelector('#houseLevel').textContent = state.house;
  document.querySelector('#machineLevel').textContent = state.machine;
  document.querySelector('#workerCount').textContent = state.workers;
  document.querySelector('#factoryCount').textContent = state.factories;
  document.querySelector('#storageCap').textContent = storageCapacity();
  document.querySelector('#settlementBtn').textContent = `Upgrade settlement (level ${state.settlements[state.island]}): ${20 * state.settlements[state.island]} scrap, ${10 * state.settlements[state.island]} wood`;
  const houseCost = { scrap: 10 * state.house, stone: Math.max(0, (state.house - 1) * 4) };
  const machineCost = { scrap: 12 * state.machine, stone: 3 * state.machine, copper: Math.max(0, (state.machine - 2) * 2) };
  document.querySelector('#houseBtn').textContent = `Upgrade house (${houseCost.scrap} scrap${houseCost.stone ? ', ' + houseCost.stone + ' stone' : ''})`;
  document.querySelector('#machineBtn').textContent = `Upgrade machinery (${machineCost.scrap} scrap, ${machineCost.stone} stone${machineCost.copper ? ', ' + machineCost.copper + ' copper' : ''})`;
  document.querySelector('#houseBtn').disabled = !canAfford(houseCost);
  document.querySelector('#machineBtn').disabled = !canAfford(machineCost);
}
function canAfford(cost) { return Object.entries(cost).every(([k, v]) => state[k] >= v); }
function pay(cost) { for (const [k, v] of Object.entries(cost)) state[k] -= v; }
function renderIslandButtons() {
  const list = document.querySelector('#islandList'); list.innerHTML = '';
  islandData.forEach((island, i) => {
    const btn = document.createElement('button');
    btn.className = 'island-button' + (i >= state.unlocked ? ' locked' : '');
    if (i < state.unlocked) btn.textContent = `${i + 1}. ${island.name}${i === state.island ? ' · HERE' : ''}`;
    else {
      const c = island.cost;
      btn.textContent = `${i + 1}. Unlock: ${Object.entries(c).map(([k,v]) => `${v} ${k}`).join(', ')}`;
      btn.classList.add('locked');
    }
    btn.disabled = i >= state.unlocked && (i !== state.unlocked || !canAfford(island.cost));
    btn.addEventListener('click', () => {
      if (i < state.unlocked) travel(i);
      else if (i === state.unlocked && canAfford(island.cost)) {
        pay(island.cost); state.unlocked++; updateUI(); renderIslandButtons();
        showMessage(`${island.name} unlocked! You can now travel there whenever you want.`);
      }
    });
    list.appendChild(btn);
  });
}
function travel(index) {
  state.island = index; buildIsland(index); updateUI();
}
document.querySelector('#convertBtn').addEventListener('click', () => {
  if (state.wood < 5) return showMessage('You need 5 wood to make 3 wood scrap.');
  state.wood -= 5; addResource('scrap', 3); updateUI(); showMessage('You turned 5 wood into 3 wood scrap.');
});
document.querySelector('#houseBtn').addEventListener('click', () => {
  const cost = { scrap: 10 * state.house, stone: Math.max(0, (state.house - 1) * 4) };
  if (!canAfford(cost)) return;
  pay(cost); state.house++; updateUI(); showMessage(`House upgraded to level ${state.house}!`);
});
document.querySelector('#machineBtn').addEventListener('click', () => {
  const cost = { scrap: 12 * state.machine, stone: 3 * state.machine, copper: Math.max(0, (state.machine - 2) * 2) };
  if (!canAfford(cost)) return;
  pay(cost); state.machine++; updateUI(); showMessage(`Machinery upgraded to level ${state.machine}. Collection is now faster!`);
});

document.querySelector('#workerBtn').addEventListener('click', () => {
  const cost = { scrap: 15 + state.workers * 8, stone: 3 + state.workers };
  if (!canAfford(cost)) return showMessage(`A worker costs ${cost.scrap} scrap and ${cost.stone} stone.`);
  pay(cost); state.workers++; updateUI();
  showMessage('Worker hired! Your workers gather wood automatically.');
});
document.querySelector('#factoryBtn').addEventListener('click', () => {
  const cost = { scrap: 30 + state.factories * 20, stone: 10 + state.factories * 5 };
  if (!canAfford(cost)) return showMessage(`A factory costs ${cost.scrap} scrap and ${cost.stone} stone.`);
  pay(cost); state.factories++; updateUI();
  showMessage('Scrap factory built! It will convert wood into scrap automatically.');
});
document.querySelector('#storageBtn').addEventListener('click', () => {
  const cost = { scrap: 20 + state.storage * 15, stone: 8 + state.storage * 5 };
  if (!canAfford(cost)) return showMessage(`Storage expansion costs ${cost.scrap} scrap and ${cost.stone} stone.`);
  pay(cost); state.storage++; updateUI();
  showMessage(`Storage expanded. New capacity: ${storageCapacity()} of each resource.`);
});
document.querySelector('#settlementBtn').addEventListener('click', () => {
  const level = state.settlements[state.island];
  const cost = { scrap: 20 * level, wood: 10 * level };
  if (!canAfford(cost)) return showMessage(`Settlement upgrade costs ${cost.scrap} scrap and ${cost.wood} wood.`);
  pay(cost); state.settlements[state.island]++; updateUI();
  showMessage(`${islandData[state.island].name} settlement upgraded to level ${state.settlements[state.island]}!`);
});

document.querySelector('#viewBtn').addEventListener('click', () => {
  state.firstPerson = !state.firstPerson;
  player.visible = !state.firstPerson;
  document.querySelector('#viewBtn').textContent = state.firstPerson ? 'Switch to third person' : 'Switch to first person';
  showMessage(state.firstPerson ? 'First-person view enabled.' : 'Third-person view enabled.');
});
  const settings = {
    performance: { pixel: 1, shadows: 1024, exposure: 1.1 },
    high: { pixel: 1.5, shadows: 2048, exposure: 1.22 },
    ultra: { pixel: 2, shadows: 3072, exposure: 1.3 }
  };

  const selected = settings[state.quality];

  renderer.setPixelRatio(Math.min(devicePixelRatio, selected.pixel));
  sun.shadow.mapSize.set(selected.shadows, selected.shadows);
  sun.shadow.map?.dispose();
  sun.shadow.map = null;
  sun.shadow.needsUpdate = true;
  renderer.toneMappingExposure = selected.exposure;

  document.querySelector('#qualityBtn').textContent =
    `Graphics: ${state.quality.toUpperCase()}`;

  showMessage(`${state.quality.toUpperCase()} graphics enabled!`);
});

function nearestResource() {
  let nearest = null, best = 2.7;
  for (const obj of [...state.trees, ...state.rocks]) {
    if (!obj.userData.active || !obj.visible) continue;
    const d = player.position.distanceTo(obj.position);
    if (d < best) { best = d; nearest = obj; }
  }
  return nearest;
}
function collect() {
  const obj = nearestResource();
  if (!obj) return showMessage('Move closer to a tree or rock to collect it.');
  const type = obj.userData.type;
  if (type === 'tree') {
    addResource('wood', 1 + Math.floor((state.machine - 1) / 2));
    obj.userData.active = false; obj.visible = false; obj.userData.regrowAt = performance.now() + 14000;
    showMessage('Chopped a tree! It will grow back in 14 seconds.');
  } else if (type === 'rock') {
    addResource('stone', 1); obj.userData.active = false; obj.visible = false;
    setTimeout(() => { if (obj.parent) { obj.visible = true; obj.userData.active = true; } }, 22000);
    showMessage('Collected stone.');
  } else {
    addResource('copper', 1); obj.userData.active = false; obj.visible = false;
    setTimeout(() => { if (obj.parent) { obj.visible = true; obj.userData.active = true; } }, 26000);
    showMessage('Collected copper ore.');
  }
  updateUI(); renderIslandButtons();
}

window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  state.keys[k] = true;
  if (k === 'e' && !e.repeat) collect();
});
window.addEventListener('keyup', e => state.keys[e.key.toLowerCase()] = false);
renderer.domElement.addEventListener('pointerdown', e => { state.dragging = true; state.lastX = e.clientX; state.lastY = e.clientY; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointerup', () => state.dragging = false);
renderer.domElement.addEventListener('wheel', (e) => {
  if (!state.firstPerson) {
    state.cameraDistance = THREE.MathUtils.clamp(
      state.cameraDistance - e.deltaY * 0.01,
      3,
      18
    );
  }
});
renderer.domElement.addEventListener('pointermove', e => {
  if (!state.dragging) return;
  state.yaw -= (e.clientX - state.lastX) * .0035;
  state.pitch = THREE.MathUtils.clamp(state.pitch - (e.clientY - state.lastY) * .003, -.65, .85);
  state.lastX = e.clientX; state.lastY = e.clientY;
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), .05);
  state.productionClock += dt;
  // Every 10 seconds, each worker gathers one wood.
  // Every 12 seconds, each factory converts 5 wood into 3 scrap.
  if (state.productionClock >= 1) {
    state.productionClock -= 1;
    state._workerTick = (state._workerTick || 0) + 1;
    state._factoryTick = (state._factoryTick || 0) + 1;
    if (state._workerTick >= 10) {
      state._workerTick = 0;
      if (state.workers > 0) addResource('wood', state.workers);
    }
    if (state._factoryTick >= 12) {
      state._factoryTick = 0;
      const batches = Math.min(state.factories, Math.floor(state.wood / 5));
      if (batches > 0) { state.wood -= batches * 5; addResource('scrap', batches * 3); }
    }
    updateUI();
  }
  const direction = new THREE.Vector3();
  if (state.keys.w) direction.z -= 1;
  if (state.keys.s) direction.z += 1;
  if (state.keys.a) direction.x -= 1;
  if (state.keys.d) direction.x += 1;
  if (direction.lengthSq()) {
    direction.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), state.yaw);
    const speed = 5 + (state.machine - 1) * .35;
    player.position.addScaledVector(direction, speed * dt);
    player.rotation.y = Math.atan2(direction.x, direction.z);
  }
  // Keep the player on the island.
  const radius = Math.hypot(player.position.x, player.position.z);
  if (radius > 13.2) { player.position.x *= 13.2 / radius; player.position.z *= 13.2 / radius; }

  // Trees regrow exactly 14 seconds after being chopped.
  const now = performance.now();
  for (const tree of state.trees) {
    if (!tree.userData.active && tree.userData.regrowAt && now >= tree.userData.regrowAt) {
      tree.userData.active = true; tree.visible = true; tree.userData.regrowAt = 0;
    }
  }
  const eye = player.position.clone().add(new THREE.Vector3(0, 1.72, 0));
  const lookDirection = new THREE.Vector3(
    Math.sin(state.yaw) * Math.cos(state.pitch),
    Math.sin(state.pitch),
    -Math.cos(state.yaw) * Math.cos(state.pitch)
  ).normalize();
  if (state.firstPerson) {
    camera.position.copy(eye);
    camera.lookAt(eye.clone().add(lookDirection));
  } else {
    const target = player.position.clone().add(new THREE.Vector3(0, 1.45, 0));
   const offset = new THREE.Vector3(
  -Math.sin(state.yaw) * state.cameraDistance,
  3.6 + state.pitch * 2,
  Math.cos(state.yaw) * state.cameraDistance
);
    camera.position.lerp(target.clone().add(offset), .14);
    camera.lookAt(target);
  }
  renderer.render(scene, camera);
}
buildIsland(state.island); updateUI(); animate();

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});


// Save the empire automatically so progress survives a page refresh.
const SAVE_KEY = 'islandEmpireSaveV2';
function saveGame() {
  const save = {
    island: state.island, unlocked: state.unlocked, wood: state.wood, scrap: state.scrap,
    stone: state.stone, copper: state.copper, house: state.house, machine: state.machine,
    workers: state.workers, factories: state.factories, storage: state.storage,
    settlements: state.settlements
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (_) {}
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const save = JSON.parse(raw);
    for (const key of ['unlocked','wood','scrap','stone','copper','house','machine','workers','factories','storage']) {
      if (Number.isFinite(save[key])) state[key] = Math.max(0, save[key]);
    }
    if (Array.isArray(save.settlements) && save.settlements.length === 7) state.settlements = save.settlements;
    state.unlocked = THREE.MathUtils.clamp(state.unlocked, 1, 7);
    state.island = THREE.MathUtils.clamp(save.island || 0, 0, state.unlocked - 1);
  } catch (_) {}
}
loadGame();
const originalUpdateUI = updateUI;
updateUI = function() { originalUpdateUI(); saveGame(); };
