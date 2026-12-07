import * as THREE from 'three';

// ------------------------------------
// SCENE AND CAMERA
// ------------------------------------

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9bd9e8);
scene.fog = new THREE.Fog(0x9bd9e8, 42, 105);

const camera = new THREE.PerspectiveCamera(
  65,
  window.innerWidth / window.innerHeight,
  0.1,
  250
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;

document.querySelector('#game').prepend(renderer.domElement);

// ------------------------------------
// LIGHTING
// ------------------------------------

scene.add(new THREE.HemisphereLight(0xc9f3ff, 0x59734a, 2.0));

const sun = new THREE.DirectionalLight(0xfff0ce, 2.4);
sun.position.set(-20, 35, 18);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -28;
sun.shadow.camera.right = 28;
sun.shadow.camera.top = 28;
sun.shadow.camera.bottom = -28;
sun.shadow.bias = -0.00015;
scene.add(sun);

// ------------------------------------
// MATERIALS
// ------------------------------------

const materials = {
  grass: new THREE.MeshStandardMaterial({ color: 0x69a85d, roughness: 1 }),
  sand: new THREE.MeshStandardMaterial({ color: 0xe7ce8c, roughness: 1 }),
  trunk: new THREE.MeshStandardMaterial({ color: 0x80512f }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x28794a }),
  rock: new THREE.MeshStandardMaterial({ color: 0x858f91, roughness: 1 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xb66b3d, roughness: 0.8 }),
  water: new THREE.MeshStandardMaterial({ color: 0x42b6ca, roughness: 0.35, metalness: 0.05 }),
  house: new THREE.MeshStandardMaterial({ color: 0xb96f42 }),
  roof: new THREE.MeshStandardMaterial({ color: 0x733f32 })
};

// ------------------------------------
// ISLAND INFORMATION
// ------------------------------------

const islandData = [
  { name: 'Starter Island', trees: 25, rocks: 0, copper: 0, cost: null, note: 'Wood and sunshine' },
  { name: 'Stone Shore', trees: 35, rocks: 10, copper: 0, cost: { scrap: 18 }, note: 'Wood + stone' },
  { name: 'Copper Cove', trees: 30, rocks: 14, copper: 8, cost: { scrap: 35, stone: 12 }, note: 'Copper deposits' },
  { name: 'Ironwood Isle', trees: 34, rocks: 18, copper: 12, cost: { scrap: 55, stone: 25, copper: 10 }, note: 'Rich mineral ground' },
  { name: 'Crystal Highlands', trees: 28, rocks: 22, copper: 16, cost: { scrap: 85, stone: 40, copper: 25 }, note: 'Rare crystal country' },
  { name: 'Frostpine Island', trees: 40, rocks: 20, copper: 20, cost: { scrap: 125, stone: 65, copper: 45 }, note: 'A cold, tough frontier' },
  { name: 'Empire Heart', trees: 45, rocks: 28, copper: 25, cost: { scrap: 180, stone: 100, copper: 75 }, note: 'Build your empire' }
];

// ------------------------------------
// GAME STATE
// ------------------------------------

const state = {
  island: 0,
  unlocked: 1,

  wood: 0,
  scrap: 0,
  stone: 0,
  copper: 0,

  house: 1,
  machine: 1,
  workers: 0,
  factories: 0,
  storage: 0,

  settlements: Array(7).fill(1),

  productionClock: 0,
  workerTick: 0,
  factoryTick: 0,

  trees: [],
  rocks: [],
  resources: [],
  keys: {},

  player: null,

  yaw: 0,
  pitch: 0.08,
  dragging: false,
  lastX: 0,
  lastY: 0,

  firstPerson: true,
  quality: 'high',
  cameraDistance: 8,
  speed: 5
};

// ------------------------------------
// WORLD OBJECTS
// ------------------------------------

const islandGroup = new THREE.Group();
scene.add(islandGroup);

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(260, 260),
  materials.water
);

water.rotation.x = -Math.PI / 2;
water.position.y = -0.65;
scene.add(water);

// ------------------------------------
// PLAYER
// ------------------------------------

const player = new THREE.Group();

const torso = new THREE.Mesh(
  new THREE.CapsuleGeometry(0.42, 0.75, 4, 8),
  new THREE.MeshStandardMaterial({ color: 0x2866a5 })
);

torso.position.y = 1.05;
torso.castShadow = true;
player.add(torso);

const head = new THREE.Mesh(
  new THREE.SphereGeometry(0.32, 16, 12),
  new THREE.MeshStandardMaterial({ color: 0xf0bd91 })
);

head.position.y = 1.85;
head.castShadow = true;
player.add(head);

const backpack = new THREE.Mesh(
  new THREE.BoxGeometry(0.48, 0.55, 0.25),
  new THREE.MeshStandardMaterial({ color: 0x79533a })
);

backpack.position.set(0, 1.1, 0.42);
player.add(backpack);

state.player = player;
scene.add(player);

// Hide the character model while using first-person view.
player.visible = !state.firstPerson;

// ------------------------------------
// MESSAGES AND RESOURCES
// ------------------------------------

function showMessage(message) {
  const el = document.querySelector('#message');
  el.textContent = message;

  clearTimeout(showMessage.timer);

  showMessage.timer = setTimeout(() => {
    el.textContent = 'Explore, collect, upgrade and expand your empire.';
  }, 3500);
}

function storageCapacity() {
  return 100 + state.storage * 100;
}

function addResource(key, amount) {
  state[key] = Math.min(storageCapacity(), state[key] + amount);
}

function canAfford(cost) {
  return Object.entries(cost).every(([key, value]) => state[key] >= value);
}

function pay(cost) {
  for (const [key, value] of Object.entries(cost)) {
    state[key] -= value;
  }
}

// ------------------------------------
// SAVE SYSTEM
// ------------------------------------

const SAVE_KEY = 'islandEmpireSaveV2';

function saveGame() {
  const save = {
    island: state.island,
    unlocked: state.unlocked,
    wood: state.wood,
    scrap: state.scrap,
    stone: state.stone,
    copper: state.copper,
    house: state.house,
    machine: state.machine,
    workers: state.workers,
    factories: state.factories,
    storage: state.storage,
    settlements: state.settlements
  };

  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (error) {
    console.warn('Could not save game:', error);
  }
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;

    const save = JSON.parse(raw);

    const numberKeys = [
      'unlocked', 'wood', 'scrap', 'stone', 'copper',
      'house', 'machine', 'workers', 'factories', 'storage'
    ];

    for (const key of numberKeys) {
      if (Number.isFinite(save[key])) {
        state[key] = Math.max(0, save[key]);
      }
    }

    if (Array.isArray(save.settlements) && save.settlements.length === 7) {
      state.settlements = save.settlements;
    }

    state.unlocked = THREE.MathUtils.clamp(state.unlocked, 1, 7);
    state.island = THREE.MathUtils.clamp(
      save.island || 0,
      0,
      state.unlocked - 1
    );

  } catch (error) {
    console.warn('Could not load saved game:', error);
  }
}

// Load saved progress before building the island.
loadGame();

// ------------------------------------
// UI
// ------------------------------------

function updateUI() {
  for (const key of ['wood', 'scrap', 'stone', 'copper']) {
    document.querySelector('#' + key).textContent = state[key];
  }

  document.querySelector('#houseLevel').textContent = state.house;
  document.querySelector('#machineLevel').textContent = state.machine;
  document.querySelector('#workerCount').textContent = state.workers;
  document.querySelector('#factoryCount').textContent = state.factories;
  document.querySelector('#storageCap').textContent = storageCapacity();

  const level = state.settlements[state.island];

  document.querySelector('#settlementBtn').textContent =
    `Upgrade settlement (level ${level}): ${20 * level} scrap, ${10 * level} wood`;

  const houseCost = {
    scrap: 10 * state.house,
    stone: Math.max(0, (state.house - 1) * 4)
  };

  const machineCost = {
    scrap: 12 * state.machine,
    stone: 3 * state.machine,
    copper: Math.max(0, (state.machine - 2) * 2)
  };

  document.querySelector('#houseBtn').textContent =
    `Upgrade house (${houseCost.scrap} scrap${houseCost.stone ? ', ' + houseCost.stone + ' stone' : ''})`;

  document.querySelector('#machineBtn').textContent =
    `Upgrade machinery (${machineCost.scrap} scrap, ${machineCost.stone} stone${machineCost.copper ? ', ' + machineCost.copper + ' copper' : ''})`;

  document.querySelector('#houseBtn').disabled = !canAfford(houseCost);
  document.querySelector('#machineBtn').disabled = !canAfford(machineCost);

  saveGame();
}

// ------------------------------------
// TREES AND ROCKS
// ------------------------------------

function makeTree(x, z, group) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.34, 2.1, 7),
    materials.trunk
  );

  trunk.position.y = 1.05;
  trunk.castShadow = true;
  tree.add(trunk);

  const crown = new THREE.Mesh(
    new THREE.ConeGeometry(1.25, 2.7, 7),
    materials.leaves
  );

  crown.position.y = 2.9;
  crown.castShadow = true;
  tree.add(crown);

  tree.userData = {
    type: 'tree',
    active: true,
    regrowAt: 0
  };

  group.add(tree);
  state.trees.push(tree);
}

function makeRock(x, z, group, isCopper = false) {
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.72, 0),
    isCopper ? materials.copper : materials.rock
  );

  rock.position.set(x, 0.5, z);
  rock.scale.set(1.2, 0.8, 1);
  rock.rotation.set(Math.random(), Math.random(), Math.random());
  rock.castShadow = true;

  rock.userData = {
    type: isCopper ? 'copper' : 'rock',
    active: true
  };

  group.add(rock);
  state.rocks.push(rock);
}

// ------------------------------------
// BUILD ISLAND
// ------------------------------------

function clearIsland() {
  while (islandGroup.children.length > 0) {
    const obj = islandGroup.children[0];
    islandGroup.remove(obj);

    obj.traverse(child => {
      if (child.geometry) child.geometry.dispose();
    });
  }

  state.trees = [];
  state.rocks = [];
  state.resources = [];
}

function buildIsland(index) {
  clearIsland();

  const data = islandData[index];

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(15, 16.5, 2.4, 64),
    materials.sand
  );

  base.position.y = -0.1;
  base.receiveShadow = true;
  islandGroup.add(base);

  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(14.8, 15.2, 0.22, 64),
    materials.grass
  );

  top.position.y = 1.05;
  top.receiveShadow = true;
  islandGroup.add(top);

  // Shoreline rim.
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(14.9, 0.18, 8, 96),
    new THREE.MeshStandardMaterial({ color: 0xffe6ad, roughness: 1 })
  );

  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.12;
  islandGroup.add(rim);

  // Grass details.
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0x3d8d4e,
    roughness: 1
  });

  for (let i = 0; i < 85; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 3.5 + Math.random() * 10.5;

    const tuft = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.45, 4),
      grassMat
    );

    tuft.position.set(
      Math.cos(angle) * radius,
      1.2,
      Math.sin(angle) * radius
    );

    tuft.rotation.z = (Math.random() - 0.5) * 0.35;
    islandGroup.add(tuft);
  }

  // House.
  const house = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(3.3, 2.2, 3),
    materials.house
  );

  body.position.y = 2.15;
  body.castShadow = true;
  house.add(body);

  const roof = new THREE.Mesh(
    new THREE.ConeGeometry(2.7, 1.8, 4),
    materials.roof
  );

  roof.position.y = 4.1;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  house.add(roof);

  house.position.set(0, 1.1, -5.5);
  islandGroup.add(house);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 1.35, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x4b3024 })
  );

  door.position.set(0, 1.78, -3.98);
  islandGroup.add(door);

  // Trees.
  for (let i = 0; i < data.trees; i++) {
    const angle = (i / data.trees) * Math.PI * 2;
    const radius = 6.8 + Math.random() * 6.3;

    makeTree(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      islandGroup
    );
  }

  // Rocks.
  for (let i = 0; i < data.rocks; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 5 + Math.random() * 8;

    makeRock(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      islandGroup,
      false
    );
  }

  // Copper.
  for (let i = 0; i < data.copper; i++) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 5 + Math.random() * 8;

    makeRock(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius,
      islandGroup,
      true
    );
  }

  state.player.position.set(0, 1.2, 2.5);

  document.querySelector('#islandName').textContent =
    `Island ${index + 1} · ${data.name}`;

  renderIslandButtons();
  updateUI();

  showMessage(`Welcome to ${data.name}! Explore and collect resources.`);
}
// ------------------------------------
// ISLAND BUTTONS AND TRAVEL
// ------------------------------------

function renderIslandButtons() {
  const list = document.querySelector('#islandList');
  list.innerHTML = '';

  islandData.forEach((island, i) => {
    const btn = document.createElement('button');

    btn.className = 'island-button' + (i >= state.unlocked ? ' locked' : '');

    if (i < state.unlocked) {
      btn.textContent =
        `${i + 1}. ${island.name}${i === state.island ? ' · HERE' : ''}`;
    } else {
      const cost = island.cost;

      btn.textContent =
        `${i + 1}. Unlock: ${Object.entries(cost).map(([key, value]) => `${value} ${key}`).join(', ')}`;

      btn.classList.add('locked');
    }

    btn.disabled =
      i >= state.unlocked &&
      (i !== state.unlocked || !canAfford(island.cost));

    btn.addEventListener('click', () => {
      if (i < state.unlocked) {
        travel(i);
      } else if (i === state.unlocked && canAfford(island.cost)) {
        pay(island.cost);
        state.unlocked++;

        updateUI();
        renderIslandButtons();

        showMessage(`${island.name} unlocked! You can now travel there whenever you want.`);
      }
    });

    list.appendChild(btn);
  });
}

function travel(index) {
  state.island = index;
  buildIsland(index);
}

// ------------------------------------
// RESOURCE COLLECTION
// ------------------------------------

function nearestResource() {
  let nearest = null;
  let best = 2.7;

  for (const obj of [...state.trees, ...state.rocks]) {
    if (!obj.userData.active || !obj.visible) continue;

    const distance = player.position.distanceTo(obj.position);

    if (distance < best) {
      best = distance;
      nearest = obj;
    }
  }

  return nearest;
}

function collect() {
  const obj = nearestResource();

  if (!obj) {
    return showMessage('Move closer to a tree or rock to collect it.');
  }

  const type = obj.userData.type;

  if (type === 'tree') {
    addResource('wood', 1 + Math.floor((state.machine - 1) / 2));

    obj.userData.active = false;
    obj.visible = false;
    obj.userData.regrowAt = performance.now() + 14000;

    showMessage('Chopped a tree! It will grow back in 14 seconds.');

  } else if (type === 'rock') {
    addResource('stone', 1);

    obj.userData.active = false;
    obj.visible = false;

    setTimeout(() => {
      if (obj.parent) {
        obj.visible = true;
        obj.userData.active = true;
      }
    }, 22000);

    showMessage('Collected stone.');

  } else {
    addResource('copper', 1);

    obj.userData.active = false;
    obj.visible = false;

    setTimeout(() => {
      if (obj.parent) {
        obj.visible = true;
        obj.userData.active = true;
      }
    }, 26000);

    showMessage('Collected copper ore.');
  }

  updateUI();
  renderIslandButtons();
}

// ------------------------------------
// CAMP UPGRADES
// ------------------------------------

document.querySelector('#convertBtn').addEventListener('click', () => {
  if (state.wood < 5) {
    return showMessage('You need 5 wood to make 3 wood scrap.');
  }

  state.wood -= 5;
  addResource('scrap', 3);

  updateUI();
  showMessage('You turned 5 wood into 3 wood scrap.');
});

document.querySelector('#houseBtn').addEventListener('click', () => {
  const cost = {
    scrap: 10 * state.house,
    stone: Math.max(0, (state.house - 1) * 4)
  };

  if (!canAfford(cost)) return;

  pay(cost);
  state.house++;

  updateUI();
  showMessage(`House upgraded to level ${state.house}!`);
});

document.querySelector('#machineBtn').addEventListener('click', () => {
  const cost = {
    scrap: 12 * state.machine,
    stone: 3 * state.machine,
    copper: Math.max(0, (state.machine - 2) * 2)
  };

  if (!canAfford(cost)) return;

  pay(cost);
  state.machine++;

  updateUI();
  showMessage(`Machinery upgraded to level ${state.machine}. Collection is now faster!`);
});

// ------------------------------------
// EMPIRE BUILDING
// ------------------------------------

document.querySelector('#workerBtn').addEventListener('click', () => {
  const cost = {
    scrap: 15 + state.workers * 8,
    stone: 3 + state.workers
  };

  if (!canAfford(cost)) {
    return showMessage(`A worker costs ${cost.scrap} scrap and ${cost.stone} stone.`);
  }

  pay(cost);
  state.workers++;

  updateUI();
  showMessage('Worker hired! Your workers gather wood automatically.');
});

document.querySelector('#factoryBtn').addEventListener('click', () => {
  const cost = {
    scrap: 30 + state.factories * 20,
    stone: 10 + state.factories * 5
  };

  if (!canAfford(cost)) {
    return showMessage(`A factory costs ${cost.scrap} scrap and ${cost.stone} stone.`);
  }

  pay(cost);
  state.factories++;

  updateUI();
  showMessage('Scrap factory built! It will convert wood into scrap automatically.');
});

document.querySelector('#storageBtn').addEventListener('click', () => {
  const cost = {
    scrap: 20 + state.storage * 15,
    stone: 8 + state.storage * 5
  };

  if (!canAfford(cost)) {
    return showMessage(`Storage expansion costs ${cost.scrap} scrap and ${cost.stone} stone.`);
  }

  pay(cost);
  state.storage++;

  updateUI();
  showMessage(`Storage expanded. New capacity: ${storageCapacity()} of each resource.`);
});

document.querySelector('#settlementBtn').addEventListener('click', () => {
  const level = state.settlements[state.island];

  const cost = {
    scrap: 20 * level,
    wood: 10 * level
  };

  if (!canAfford(cost)) {
    return showMessage(`Settlement upgrade costs ${cost.scrap} scrap and ${cost.wood} wood.`);
  }

  pay(cost);
  state.settlements[state.island]++;

  updateUI();

  showMessage(
    `${islandData[state.island].name} settlement upgraded to level ${state.settlements[state.island]}!`
  );
});

// ------------------------------------
// FIRST-PERSON AND THIRD-PERSON VIEW
// ------------------------------------

document.querySelector('#viewBtn').addEventListener('click', () => {
  state.firstPerson = !state.firstPerson;

  player.visible = !state.firstPerson;

  if (!state.firstPerson && document.pointerLockElement) {
    document.exitPointerLock();
  }

  document.querySelector('#viewBtn').textContent =
    state.firstPerson
      ? 'Switch to third person'
      : 'Switch to first person';

  showMessage(
    state.firstPerson
      ? 'First-person view enabled. Click the game to look around.'
      : 'Third-person view enabled.'
  );
});

// ------------------------------------
// GRAPHICS SETTINGS
// ------------------------------------

function applyGraphics() {
  const settings = {
    performance: {
      pixel: 1,
      shadows: 1024,
      exposure: 1.1
    },
    high: {
      pixel: 1.5,
      shadows: 2048,
      exposure: 1.22
    },
    ultra: {
      pixel: 2,
      shadows: 3072,
      exposure: 1.3
    }
  };

  const selected = settings[state.quality];

  renderer.setPixelRatio(
    Math.min(window.devicePixelRatio, selected.pixel)
  );

  sun.shadow.mapSize.set(selected.shadows, selected.shadows);

  if (sun.shadow.map) {
    sun.shadow.map.dispose();
    sun.shadow.map = null;
  }

  sun.shadow.needsUpdate = true;
  renderer.toneMappingExposure = selected.exposure;

  document.querySelector('#qualityBtn').textContent =
    `Graphics: ${state.quality.toUpperCase()}`;

  showMessage(`${state.quality.toUpperCase()} graphics enabled!`);
}

document.querySelector('#qualityBtn').addEventListener('click', () => {
  const levels = ['performance', 'high', 'ultra'];

  const current = levels.indexOf(state.quality);
  state.quality = levels[(current + 1) % levels.length];

  applyGraphics();
});

// Apply the starting graphics setting.
applyGraphics();
// ------------------------------------
// MINECRAFT-STYLE KEYBOARD CONTROLS
// ------------------------------------

window.addEventListener('keydown', event => {
  const key = event.key.toLowerCase();

  if (['w', 'a', 's', 'd', ' '].includes(key)) {
    event.preventDefault();
  }

  state.keys[key] = true;

  if (key === 'e' && !event.repeat) {
    collect();
  }
});

window.addEventListener('keyup', event => {
  state.keys[event.key.toLowerCase()] = false;
});

window.addEventListener('blur', () => {
  state.keys = {};
});

// ------------------------------------
// MINECRAFT-STYLE MOUSE LOOK
// ------------------------------------

// Click the 3D game to hide and lock the mouse cursor.
renderer.domElement.addEventListener('click', () => {
  if (state.firstPerson && document.pointerLockElement !== renderer.domElement) {
    renderer.domElement.requestPointerLock();
  }
});

// Mouse movement turns the camera while the cursor is locked.
document.addEventListener('mousemove', event => {
  if (document.pointerLockElement === renderer.domElement && state.firstPerson) {
    state.yaw += event.movementX * 0.0025;

    state.pitch = THREE.MathUtils.clamp(
      state.pitch - event.movementY * 0.0025,
      -1.45,
      1.45
    );
  }
});

// Release the mouse when switching out of first-person view.
document.addEventListener('pointerlockchange', () => {
  if (document.pointerLockElement !== renderer.domElement) {
    state.dragging = false;
  }
});

// Zoom in and out in third-person view.
renderer.domElement.addEventListener('wheel', event => {
  if (!state.firstPerson) {
    state.cameraDistance = THREE.MathUtils.clamp(
      state.cameraDistance + event.deltaY * 0.01,
      3,
      18
    );
  }
});

// ------------------------------------
// GAME LOOP
// ------------------------------------

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);

  // Automatic production.
  state.productionClock += dt;

  if (state.productionClock >= 1) {
    state.productionClock -= 1;

    state.workerTick++;
    state.factoryTick++;

    // Workers gather wood every 10 seconds.
    if (state.workerTick >= 10) {
      state.workerTick = 0;

      if (state.workers > 0) {
        addResource('wood', state.workers);
      }
    }

    // Factories convert wood into scrap every 12 seconds.
    if (state.factoryTick >= 12) {
      state.factoryTick = 0;

      const batches = Math.min(
        state.factories,
        Math.floor(state.wood / 5)
      );

      if (batches > 0) {
        state.wood -= batches * 5;
        addResource('scrap', batches * 3);
      }
    }

    updateUI();
  }

  // Minecraft-style movement relative to the direction the camera faces.
  const forward = new THREE.Vector3(
    Math.sin(state.yaw),
    0,
    -Math.cos(state.yaw)
  );

  const right = new THREE.Vector3(
    Math.cos(state.yaw),
    0,
    Math.sin(state.yaw)
  );

  const direction = new THREE.Vector3();

  if (state.keys['w']) direction.add(forward);
  if (state.keys['s']) direction.sub(forward);
  if (state.keys['d']) direction.add(right);
  if (state.keys['a']) direction.sub(right);

  if (direction.lengthSq() > 0) {
    direction.normalize();
    player.position.addScaledVector(direction, state.speed * dt);
  }

  // Turn the visible character to face the same direction as the camera.
  if (!state.firstPerson) {
    player.rotation.y = -state.yaw;
  }

  // Keep player on the island.
  const radius = Math.hypot(player.position.x, player.position.z);

  if (radius > 13.2) {
    player.position.x *= 13.2 / radius;
    player.position.z *= 13.2 / radius;
  }

  // Regrow chopped trees.
  const now = performance.now();

  for (const tree of state.trees) {
    if (
      !tree.userData.active &&
      tree.userData.regrowAt &&
      now >= tree.userData.regrowAt
    ) {
      tree.userData.active = true;
      tree.visible = true;
      tree.userData.regrowAt = 0;
    }
  }

  // Camera position.
  const eye = player.position.clone().add(
    new THREE.Vector3(0, 1.55, 0)
  );

  const lookDirection = new THREE.Vector3(
    Math.sin(state.yaw) * Math.cos(state.pitch),
    Math.sin(state.pitch),
    -Math.cos(state.yaw) * Math.cos(state.pitch)
  ).normalize();

  if (state.firstPerson) {
    camera.position.copy(eye);
    camera.lookAt(eye.clone().add(lookDirection));

  } else {
    const target = player.position.clone().add(
      new THREE.Vector3(0, 1.45, 0)
    );

    const offset = new THREE.Vector3(
      -Math.sin(state.yaw) * state.cameraDistance,
      3.6 + state.pitch * 2,
      Math.cos(state.yaw) * state.cameraDistance
    );

    camera.position.lerp(target.clone().add(offset), 0.14);
    camera.lookAt(target);
  }

  renderer.render(scene, camera);
}

// ------------------------------------
// START GAME
// ------------------------------------

buildIsland(state.island);
updateUI();
animate();

// ------------------------------------
// RESIZE
// ------------------------------------

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
});
