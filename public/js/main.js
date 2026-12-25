// Boot. The scene and S00 are already in the HTML.
import { content } from './content.js';
import * as physics from './physics.js';
import { bindIntro } from './screens.js';

const tidy = document.getElementById('tidy');
tidy.textContent = content.ui.scene.tidy;

bindIntro();

// The quiz never waits for Matter.js. Physics joins in when the library arrives, at whatever
// step that is. If it never does, the props stay drawn at rest.
function startPhysics() {
  const { classList } = document.documentElement;
  try {
    physics.init({ scene: document.getElementById('scene'), tidy, shown: !classList.contains('booting') });
  } finally {
    classList.remove('booting');
  }
}
if (window.Matter) startPhysics();
else document.getElementById('matter').addEventListener('load', startPhysics, { once: true });
