// The scene band: its height per screen, and the sarmale in the pot.
import * as physics from './physics.js';

const SVG = 'http://www.w3.org/2000/svg';

// One slot per question, centre in the pot group's units.
const SLOTS = [[400, 206], [318, 196], [482, 196], [358, 236], [442, 236], [298, 232]];

const sarmale = []; // slot index -> element

function createSarma(index) {
  const [x, y] = SLOTS[index];
  const place = document.createElementNS(SVG, 'g');
  place.setAttribute('transform', `translate(${x} ${y})`);
  // The drop animates its own group, because it would override the transform above.
  const drop = document.createElementNS(SVG, 'g');
  drop.setAttribute('class', 'sarma');
  const image = document.createElementNS(SVG, 'image');
  const attributes = { href: `img/d${(index % 3) + 1}.png`, x: -67, y: -55, width: 135, height: 110 };
  for (const [name, value] of Object.entries(attributes)) image.setAttribute(name, value);
  drop.append(image);
  place.append(drop);
  return place;
}

/** Shows n sarmale. Only the newly added ones drop in. */
export function setPot(n) {
  const pot = document.getElementById('pot');
  while (sarmale.length > n) sarmale.pop().remove();
  while (sarmale.length < n) {
    const index = sarmale.length;
    const y = SLOTS[index][1];
    // Drawn by y, smallest first. Inserting (not re-sorting) leaves a running drop alone.
    const before = sarmale
      .map((element, i) => ({ element, y: SLOTS[i][1], i }))
      .filter((other) => other.y > y)
      .sort((a, b) => a.y - b.y || a.i - b.i)[0];
    const sarma = createSarma(index);
    pot.insertBefore(sarma, before ? before.element : null);
    sarmale.push(sarma);
  }
  physics.fill(n);
}

/** 'intro': full height. 'quiz': 62%. 'done': quiz height plus the ticket layout. */
export function setMode(mode) {
  if (mode !== 'intro') physics.skipDrop();
  document.body.classList.toggle('quiz', mode !== 'intro');
  document.body.classList.toggle('done', mode === 'done');
}
