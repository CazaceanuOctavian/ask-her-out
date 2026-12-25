// The one state object, and the only two ways to change screen: go() and reset().
import { render } from './screens.js';
import * as scene from './scene.js';

const initial = () => ({
  step: -1, // -1..11, screen number minus one
  answers: {}, // question index -> option index, or 0..100 for the slider
  escapes: 0, // how many times "Nu" has run away
  plans: [], // indexes into content.plans, any order
  day: null, // [year, monthIndex, date]
  monthOffset: 0, // 0..6, month shown in the calendar
});

export const state = initial();

export const answeredCount = () => Object.keys(state.answers).length;

export function go(step) {
  state.step = step;
  const heading = render(step);
  scene.setMode(step < 0 ? 'intro' : step === 11 ? 'done' : 'quiz');
  scene.setPot(answeredCount());
  heading.focus({ preventScroll: true });
  scrollTo({ top: 0 });
}

export function reset() {
  Object.assign(state, initial());
  go(-1);
}
