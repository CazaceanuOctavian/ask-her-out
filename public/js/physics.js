// The three loose props: Matter.js world, opening drop, dragging, tidy and kick.
// Units are the scene's SVG units. The values are tuned to Matter.js 0.19.0.

// Rest position (image centre), size, bounce, opening drop height and tilt.
// Outlines are fractions of width and height from the image centre.
const PROPS = {
  reindeer: {
    x: 180, y: 506, w: 116, h: 172, restitution: 0.5, dropY: -480, tilt: -0.3,
    hull: [[-0.368, -0.434], [-0.228, -0.481], [0.218, -0.491], [0.343, -0.462], [0.483, -0.236], [0.483, 0.404], [0.385, 0.479], [-0.152, 0.488], [-0.214, 0.46], [-0.368, 0.309], [-0.486, -0.199]],
  },
  books: {
    x: 628, y: 531, w: 152, h: 123, restitution: 0.28, dropY: -150, tilt: 0.18,
    hull: [[-0.49, 0.12], [-0.451, -0.293], [-0.303, -0.464], [-0.195, -0.488], [0.404, -0.415], [0.453, -0.378], [0.483, -0.147], [0.483, 0.278], [0.399, 0.485], [-0.456, 0.448], [-0.485, 0.375]],
  },
  cup: {
    x: 628, y: 430, w: 120, h: 79, restitution: 0.28, dropY: -950, tilt: 0.2,
    hull: [[-0.462, 0.009], [-0.289, -0.369], [-0.069, -0.485], [0.203, -0.442], [0.376, -0.325], [0.49, 0.111], [0.433, 0.315], [0.141, 0.475], [-0.146, 0.475], [-0.337, 0.402], [-0.486, 0.213]],
  },
};

const STEP = 1000 / 120; // ms
const MAX_SPEED = 26;
const MAX_SPIN = 0.35;
const SETTLE_STEPS = 150;
const STILL_STEPS = 60; // 0.5 s without visible movement counts as rest
const WOBBLE_AFTER = 2000; // ms after the last touch: leftover wobbling is damped
const REST_AFTER = 4500; // ms after the last touch: whatever is barely moving stops
const STUCK_STEPS = 90; // 0.75 s without visible movement: at rest even if it looks out of balance
const TOPPLE_LIMIT = 8000; // ms after the last touch: from then on Matter.js alone decides
const LOAD_LIMIT = 8000; // ms: the opening drop does not wait longer than this for images
const UPRIGHT_STEPS = 420; // 3.5 s
const DEGREES = 180 / Math.PI;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const zero = () => ({ x: 0, y: 0 });

// Stays null until Matter.js has arrived, or for good if it never does. What happens in the
// meantime is remembered, so the world can start at any step.
let world = null;
let sarmale = 0;
let mayDrop = true;

/** Raises the hidden floor inside the pot to match n sarmale. */
export function fill(n) {
  sarmale = n;
  world?.fill(n);
}

/** Leaving S00 before the opening drop (M-01) has begun: the props are at rest instead. */
export function skipDrop() {
  mayDrop = false;
  world?.skipDrop();
}

/** Throws every loose prop upward (M-09). */
export const kick = () => world?.kick();

/** Call once, when Matter.js is there. `shown`: the props are already visible at rest. */
export function init({ scene, tidy, shown }) {
  if (shown) mayDrop = false;
  world = createWorld(window.Matter, scene, tidy);
}

function createWorld({ Engine, Bodies, Body, Composite, Constraint, Vertices, Sleeping }, scene, tidy) {
  const svg = scene.querySelector('svg');
  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const engine = Engine.create({ enableSleeping: true, positionIterations: 10, velocityIterations: 8 });
  engine.gravity.y = 1.5;

  // ---- Fixed bodies ----
  const box = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.8 });
  const polygon = (points) => {
    const vertices = points.map(([x, y]) => ({ x, y }));
    const centre = Vertices.centre(vertices);
    return Bodies.fromVertices(centre.x, centre.y, [vertices], { isStatic: true, friction: 0.6 });
  };
  const sauceY = (n) => 607 - 7 * n;
  const leftWall = box(-1100, 0, 600, 6000);
  const rightWall = box(1900, 0, 600, 6000);
  const sauce = box(400, sauceY(sarmale), 212, 180);
  Composite.add(engine.world, [
    leftWall, rightWall, sauce,
    box(400, 892, 9000, 600), // table
    box(400, -1700, 9000, 600), // ceiling
    polygon([[279, 441], [293, 441], [308, 592], [298, 592]]), // pot sides
    polygon([[507, 441], [521, 441], [502, 592], [492, 592]]),
    box(268, 480, 20, 14), // pot handles
    box(532, 480, 20, 14),
  ]);

  // ---- Props ----
  // Matter.js places a polygon by its centroid, so `offset` (image centre to centroid) is
  // added when a body is placed and taken off again when it is drawn.
  const items = [...svg.querySelectorAll('.prop')].map((element) => {
    const prop = PROPS[element.dataset.prop];
    const vertices = prop.hull.map(([x, y]) => ({ x: x * prop.w, y: y * prop.h }));
    const offset = Vertices.centre(vertices);
    const rest = { x: prop.x + offset.x, y: prop.y + offset.y };
    const body = Bodies.fromVertices(rest.x, rest.y, [vertices], {
      friction: 0.7, frictionStatic: 1, frictionAir: 0.008, restitution: prop.restitution,
    });
    return { element, prop, offset, rest, body, targetX: rest.x, balanced: false };
  });
  Composite.add(engine.world, items.map((item) => item.body));

  const place = (body, position, angle = 0) => {
    Sleeping.set(body, false);
    Body.setPosition(body, position);
    Body.setAngle(body, angle);
    Body.setVelocity(body, zero());
    Body.setAngularVelocity(body, 0);
  };

  const draw = () => {
    for (const { element, body, offset } of items) {
      const { position, angle } = body;
      element.setAttribute('transform',
        `translate(${position.x.toFixed(1)} ${position.y.toFixed(1)}) rotate(${(angle * DEGREES).toFixed(1)}) translate(${(-offset.x).toFixed(1)} ${(-offset.y).toFixed(1)})`);
    }
  };

  // ---- Simulation ----
  const held = new Map(); // pointerId -> { item, constraint }
  const isHeld = (item) => [...held.values()].some((hold) => hold.item === item);
  let left = -800; // visible edges
  let right = 1600;
  let upright = 0; // steps left of the opening drop's help
  let started = false; // false until the window has loaded
  let frame = 0;
  let last = null;
  let lag = 0;
  let untouched = 0; // real ms since the last touch, kick, resize or new sarma
  let still = 0; // steps since anything visibly moved
  let seen = []; // where the props were at that moment

  function limit(body) {
    const speed = Math.hypot(body.velocity.x, body.velocity.y);
    if (speed > MAX_SPEED) {
      Body.setVelocity(body, { x: body.velocity.x * MAX_SPEED / speed, y: body.velocity.y * MAX_SPEED / speed });
    }
    if (Math.abs(body.angularVelocity) > MAX_SPIN) {
      Body.setAngularVelocity(body, MAX_SPIN * Math.sign(body.angularVelocity));
    }
  }

  function step() {
    for (const { body, targetX } of items) {
      limit(body);
      if (upright > 0) {
        Body.setAngularVelocity(body, body.angularVelocity * 0.93 - body.angle * 0.012);
        Body.setVelocity(body, { x: body.velocity.x * 0.9 + (targetX - body.position.x) * 0.004, y: body.velocity.y });
      }
    }
    if (upright > 0) upright--;
    else if (untouched > WOBBLE_AFTER) calm();
    Engine.update(engine, STEP);
    for (const item of items) {
      // Matter.js drops the contacts of sleeping bodies, so what they had last still counts.
      if (!item.body.isSleeping) item.balanced = isBalanced(item.body);
      // It also puts a prop to sleep in the middle of a slow topple. Let it finish.
      else if (!item.balanced && still < STUCK_STEPS && untouched < TOPPLE_LIMIT) Sleeping.set(item.body, false);
    }
  }

  // Whether a prop would stay where it is: something carries it, and its weight falls between
  // its contact points. Things lying on top of it do not count.
  function isBalanced(body) {
    let carried = false;
    let min = Infinity;
    let max = -Infinity;
    for (const pair of engine.pairs.list) {
      const { bodyA, bodyB, normal } = pair.collision;
      if (!pair.isActive || (bodyA !== body && bodyB !== body)) continue;
      const push = bodyA === body ? -normal.y : normal.y; // 1 is straight up, 0 sideways
      if (push < -0.2) continue;
      if (push > 0.3) carried = true;
      for (const { vertex } of pair.activeContacts) {
        min = Math.min(min, vertex.x);
        max = Math.max(max, vertex.x);
      }
    }
    return carried && body.position.x > min + 1 && body.position.x < max - 1;
  }

  // A prop on the rim or on its round side can rock for several seconds. Slow it down, so that
  // the page is at rest 5 s after the last touch. Anything flying or toppling is left alone.
  function calm() {
    for (const { body, balanced } of items) {
      const { x, y } = body.velocity;
      if (body.isSleeping || Math.hypot(x, y) > 4 || !balanced) continue;
      Body.setVelocity(body, { x: x * 0.8, y });
      Body.setAngularVelocity(body, body.angularVelocity * 0.8);
    }
  }

  // Matter.js can take another second or two to put bodies to sleep after they look still.
  // Do it sooner: once no prop has moved a unit or a degree for a while, or late on,
  // once all of them are slow. A prop that is out of balance is never stopped here.
  function rest(steps) {
    const now = items.map(({ body }) => ({ x: body.position.x, y: body.position.y, angle: body.angle }));
    const moved = held.size > 0 || now.some((p, i) => {
      const old = seen[i];
      return !old || Math.hypot(p.x - old.x, p.y - old.y) > 1 || Math.abs(p.angle - old.angle) * DEGREES > 1;
    });
    const limitSpeed = untouched > REST_AFTER ? 0.6 : 0.25;
    const slow = items.every(({ body }) => body.speed < limitSpeed && Math.abs(body.angularVelocity) < limitSpeed / 60);
    if (moved) {
      still = 0;
      seen = now;
    } else {
      still += steps;
    }
    if ((still >= STILL_STEPS || (untouched > WOBBLE_AFTER && slow)) && items.every((item) => item.balanced)) {
      for (const { body } of items) Sleeping.set(body, true);
    }
  }

  // Nothing may disappear for good.
  function rescue() {
    for (const item of items) {
      const { x, y } = item.body.position;
      if ((y > 720 || x < left - 60 || x > right + 60) && !isHeld(item)) {
        place(item.body, { x: clamp(x, left + 90, right - 90), y: 200 }, item.body.angle);
      }
    }
  }

  function tick(time) {
    const elapsed = time - (last ?? time);
    lag += Math.min(50, elapsed);
    untouched = held.size ? 0 : untouched + elapsed;
    last = time;
    let steps = 0;
    while (lag >= STEP) {
      step();
      steps++;
      lag -= STEP;
    }
    rescue();
    rest(steps);
    draw();
    const moving = held.size > 0 || items.some((item) => !item.body.isSleeping);
    frame = moving ? requestAnimationFrame(tick) : 0;
  }

  function wake() {
    if (!started) return;
    for (const { body } of items) Sleeping.set(body, false);
    untouched = 0;
    seen = [];
    if (!frame) {
      last = null;
      lag = 0;
      frame = requestAnimationFrame(tick);
    }
  }

  const settle = (steps = SETTLE_STEPS) => {
    for (let i = 0; i < steps; i++) step();
    draw();
  };

  // ---- Visible edges ----
  /** Moves the walls to the visible edges. Returns whether they moved. */
  function measure() {
    const scale = svg.getBoundingClientRect().height / 640;
    if (!(scale > 0)) return false;
    const before = [left, right];
    const half = scene.clientWidth / 2 / scale;
    left = Math.max(-800, 400 - half);
    right = Math.min(1600, 400 + half);
    Body.setPosition(leftWall, { x: left - 300, y: 0 });
    Body.setPosition(rightWall, { x: right + 300, y: 0 });
    for (const { body } of items) {
      const { x, y } = body.position;
      if (x < left || x > right) Body.setPosition(body, { x: clamp(x, left + 80, right - 80), y });
    }
    return left !== before[0] || right !== before[1];
  }

  // ---- Dragging (M-03) ----
  const toScene = (event) => {
    const rect = svg.getBoundingClientRect();
    const scale = rect.height / 640;
    return { x: -800 + (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
  };

  function grab(event, item) {
    if (event.button) return;
    event.preventDefault();
    upright = 0;
    const point = toScene(event);
    const { position } = item.body;
    const constraint = Constraint.create({
      pointA: point,
      bodyB: item.body,
      pointB: { x: point.x - position.x, y: point.y - position.y },
      length: 0, stiffness: 0.09, damping: 0.12,
    });
    Composite.add(engine.world, constraint);
    held.set(event.pointerId, { item, constraint });
    scene.classList.add('held');
    tidy.hidden = false;
    wake();
  }

  function drag(event) {
    const hold = held.get(event.pointerId);
    if (!hold) return;
    const { x, y } = toScene(event);
    hold.constraint.pointA.x = clamp(x, left + 5, right - 5);
    hold.constraint.pointA.y = Math.min(585, y);
    // A prop held still falls asleep, and would then ignore the pointer.
    Sleeping.set(hold.item.body, false);
  }

  function release(event) {
    const hold = held.get(event.pointerId);
    if (!hold) return;
    Composite.remove(engine.world, hold.constraint);
    held.delete(event.pointerId);
    if (!held.size) scene.classList.remove('held');
    wake();
  }

  for (const item of items) {
    item.element.addEventListener('pointerdown', (event) => grab(event, item));
    item.element.addEventListener('dragstart', (event) => event.preventDefault());
    // Backs up touch-action:none, so a finger on a prop never scrolls the page.
    item.element.addEventListener('touchstart', (event) => event.preventDefault(), { passive: false });
  }
  addEventListener('pointermove', drag);
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);

  // ---- Tidy button (C-04) ----
  tidy.addEventListener('click', () => {
    for (const { constraint } of held.values()) Composite.remove(engine.world, constraint);
    held.clear();
    scene.classList.remove('held');
    upright = 0;
    for (const { body, rest } of items) place(body, { ...rest });
    measure();
    settle();
    tidy.hidden = true;
  });

  // ---- Start ----
  measure();
  settle();
  const start = () => {
    if (started) return;
    started = true;
    upright = UPRIGHT_STEPS;
    wake();
  };
  if (reducedMotion || !mayDrop) {
    settle(600); // fully at rest, so nothing shifts when an answer wakes the physics
    started = true;
  } else {
    // M-01: the books land first, then the reindeer, then the cup.
    for (const item of items) {
      item.targetX = item.body.position.x;
      place(item.body, { x: item.targetX, y: item.prop.dropY }, item.prop.tilt);
    }
    draw();
    if (document.readyState === 'complete') start();
    else {
      addEventListener('load', start, { once: true });
      setTimeout(start, LOAD_LIMIT);
    }
  }
  new ResizeObserver(() => {
    if (measure()) wake();
  }).observe(scene);

  return {
    skipDrop() {
      if (started) return;
      for (const { body, rest: position } of items) place(body, { ...position });
      settle(600);
      started = true;
    },
    fill(n) {
      const y = sauceY(n);
      if (sauce.position.y === y) return;
      Body.setPosition(sauce, { x: 400, y });
      wake();
    },
    kick() {
      if (reducedMotion) return;
      upright = 0;
      wake();
      for (const item of items) {
        if (isHeld(item)) continue;
        Body.setVelocity(item.body, { x: (Math.random() - 0.5) * 14, y: -14 - Math.random() * 9 });
        Body.setAngularVelocity(item.body, (Math.random() - 0.5) * 0.3);
      }
    },
  };
}
