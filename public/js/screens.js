// One render function per screen, S00 to S12. Copy comes from content.js, never typed here.
import { content, FIRST_SELECTABLE } from './content.js';
import { state, go, reset, answeredCount } from './state.js';
import * as scene from './scene.js';
import * as physics from './physics.js';

const { questions, plans, calendar, ui } = content;
const card = document.getElementById('card');
let timer = 0; // the only screen timer (S07), cleared on every step change

// ---- Shared parts ----

function h(tag, attributes = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith('on')) element.addEventListener(name.slice(2), value);
    else if (value === true) element.setAttribute(name, '');
    else if (value !== false && value != null) element.setAttribute(name, value);
  }
  element.append(...children);
  return element;
}

/** Fills {placeholders} from the values given, and {her} and {him} from content.names. */
const fillIn = (text, values = {}) =>
  text.replace(/\{(\w+)\}/g, (_, key) => ({ ...content.names, ...values })[key]);

const button = (className, label, onclick, attributes = {}) =>
  h('button', { type: 'button', class: className, onclick, ...attributes }, label);

const heading = (text) => h('h2', { tabindex: -1 }, text);
const replyLine = () => h('p', { class: 'reply', 'aria-live': 'polite' });
const rows = (pairs) =>
  h('dl', {}, ...pairs.map(([label, value]) => h('div', {}, h('dt', {}, label), h('dd', {}, value))));

const option = (label, pressed, onclick) =>
  button(null, label, onclick, { 'aria-pressed': String(pressed) });
const setPressed = (element, pressed) => element.setAttribute('aria-pressed', String(pressed));

const show = (...children) => card.replaceChildren(...children);

// ---- S00 ----

function intro() {
  const { title, text, start, hint } = ui.intro;
  show(
    h('h1', { tabindex: -1 }, title),
    h('p', {}, text),
    button('primary', start, () => go(0), { id: 'start' }),
    h('p', { class: 'hint' }, hint),
  );
}

/** S00 is already in the HTML on page load and only needs its button connected. */
export function bindIntro() {
  document.getElementById('start').addEventListener('click', () => go(0));
}

// ---- S01 to S06 ----

function sliderReply(question, value) {
  const text = question.exact[value]
    ?? question.bands.find((band) => value >= band.from && value <= band.to).reply;
  return `${value}%. ${text}`;
}

function question(index) {
  const q = questions[index];
  const isRange = q.type === 'range';
  const reply = replyLine();
  const next = button('primary', index === questions.length - 1 ? ui.quiz.last : ui.quiz.next, () => go(index + 1));

  const update = () => {
    const answer = state.answers[index];
    next.hidden = answer == null;
    if (answer != null) reply.textContent = isRange ? sliderReply(q, answer) : q.options[answer].reply;
  };
  const answer = (value) => {
    const first = state.answers[index] == null;
    state.answers[index] = value;
    update();
    if (!first) return;
    scene.setPot(answeredCount());
    const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
    next.scrollIntoView({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
  };

  let control;
  if (isRange) {
    control = [
      h('label', { for: 'slider' }, q.label),
      h('input', {
        type: 'range', id: 'slider', min: q.min, max: q.max, value: state.answers[index] ?? q.initial,
        oninput: (event) => answer(Number(event.target.value)),
      }),
    ];
  } else {
    const options = q.options.map((o, i) => option(o.answer, state.answers[index] === i, () => {
      options.forEach((other, j) => setPressed(other, i === j));
      answer(i);
    }));
    control = [h('div', { class: 'options' }, ...options)];
  }

  show(
    h('div', { class: 'counter' }, fillIn(ui.quiz.counter, { i: index + 1, n: questions.length })),
    heading(q.question),
    ...(q.subtitle ? [h('p', {}, q.subtitle)] : []),
    ...control,
    reply,
    h('div', { class: 'nav' }, next, button('text', ui.quiz.back, () => go(index - 1))),
  );
  update();
}

// ---- S07 ----

function deliberation() {
  const stages = content.deliberation;
  const fill = h('i');
  const reply = replyLine();
  show(heading(ui.deliberation.title), h('div', { class: 'bar' }, fill), reply);

  let stage = 0;
  const tick = () => {
    if (stage === stages.length) return go(7);
    reply.textContent = stages[stage];
    stage++;
    fill.style.width = `${(stage / stages.length) * 100}%`;
    timer = setTimeout(tick, 1500);
  };
  timer = setTimeout(tick, 50);
}

// ---- S08 ----

function results() {
  const { title, score, text, next } = ui.results;
  const pairs = questions.flatMap((q, i) => {
    if (!q.resultLabel) return [];
    const answer = state.answers[i];
    return [[q.resultLabel, q.type === 'range' ? `${answer}%` : q.options[answer].resultText]];
  });
  show(
    heading(fillIn(title)),
    h('div', { class: 'score' }, score),
    rows(pairs),
    h('p', {}, text),
    button('primary', next, () => go(8)),
  );
}

// ---- S09 ----

const NO_POSITIONS = [
  ['calc(50% - 38px)', '0deg'],
  ['14px', '-9deg'],
  ['calc(100% - 94px)', '8deg'],
  ['calc(30% - 38px)', '-5deg'],
  ['calc(75% - 38px)', '10deg'],
];

function ask() {
  const { title, text, yes, no } = ui.ask;
  const lines = content.noReplies;
  const reply = replyLine();
  const place = () => {
    const [left, rotate] = NO_POSITIONS[state.escapes % NO_POSITIONS.length];
    Object.assign(noButton.style, { left, rotate });
    // Line 0 shows only before the first escape, then 1 to 6 repeat.
    reply.textContent = lines[state.escapes ? 1 + ((state.escapes - 1) % (lines.length - 1)) : 0];
  };
  const escape = () => {
    state.escapes++;
    place();
  };
  const noButton = button('no', no, escape, {
    // Mouse only: a tap also fires pointerenter, and would count twice with its click.
    onpointerenter: (event) => {
      if (event.pointerType === 'mouse') escape();
    },
  });
  const accept = () => {
    go(9);
    rain();
    physics.kick();
  };
  show(
    heading(fillIn(title)),
    h('p', {}, text),
    button('primary yes', yes, accept),
    h('div', { class: 'cage' }, noButton),
    reply,
  );
  place();
}

// ---- S10 ----

function plansReply(n) {
  if (n < 2) return '';
  if (n === plans.length) return ui.plans.replyAll;
  return fillIn(n < 4 ? ui.plans.reply2to3 : ui.plans.reply4to10, { n });
}

function choosePlans() {
  const { title, text, next: nextLabel } = ui.plans;
  const reply = replyLine();
  const next = button('primary', nextLabel, () => go(10));
  const update = () => {
    next.hidden = state.plans.length === 0;
    reply.textContent = plansReply(state.plans.length);
  };
  const options = plans.map((plan, i) => option(plan.button, state.plans.includes(i), () => {
    const ticked = !state.plans.includes(i);
    state.plans = ticked ? [...state.plans, i] : state.plans.filter((other) => other !== i);
    setPressed(options[i], ticked);
    update();
  }));
  show(
    heading(title),
    h('p', {}, text),
    h('div', { class: 'options plans' }, ...options),
    reply,
    h('div', { class: 'nav' }, next),
  );
  update();
}

let rainTimer = 0;

/** M-08: 18 pieces fall once, then the layer is removed. */
export function rain() {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const pieces = ['img/d1.png', 'svg/heart.svg', 'img/d2.png', 'img/reindeer.png', 'svg/heart.svg', 'img/d3.png'];
  const layer = document.getElementById('rain');
  layer.replaceChildren(h('div', { class: 'rain' }, ...Array.from({ length: 18 }, (_, i) =>
    h('img', {
      src: pieces[i % pieces.length], alt: '', width: 62, height: 62,
      style: `left:${(i * 37) % 100}%;animation-delay:${(i % 9) * 0.22}s`,
    }))));
  clearTimeout(rainTimer);
  rainTimer = setTimeout(() => layer.replaceChildren(), 6000);
}

// ---- S11 ----

// Local dates only. Parsing an ISO string would read it as UTC and can shift the day.
const chosenDate = () => state.day && new Date(...state.day);
const firstSelectable = () => {
  const [year, month, day] = FIRST_SELECTABLE.split('-').map(Number);
  return new Date(year, month - 1, day);
};
const describeDay = (date) => ({
  weekday: calendar.weekdaysSundayFirst[date.getDay()],
  date: date.getDate(),
  month: calendar.months[date.getMonth()],
});
const dayLabel = (date) => {
  const day = describeDay(date);
  return `${day.weekday}, ${day.date} ${day.month}`;
};
const dayReply = (date) =>
  calendar.specialDates[`${date.getMonth() + 1}-${date.getDate()}`] ?? calendar.weekdayReplies[date.getDay()];

function chooseDay() {
  const text = ui.calendar;
  const turn = (by) => () => {
    state.monthOffset += by;
    update();
  };
  const previous = button(null, '‹', turn(-1), { 'aria-label': text.previousMonth });
  const following = button(null, '›', turn(1), { 'aria-label': text.nextMonth });
  const month = h('b', { 'aria-live': 'polite' });
  const days = h('div', { class: 'days' });
  const reply = replyLine();
  const next = button('primary', text.next, () => go(11));

  function update() {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const first = firstSelectable();
    const chosen = chosenDate();
    const start = new Date(now.getFullYear(), now.getMonth() + state.monthOffset, 1);
    const [year, monthIndex] = [start.getFullYear(), start.getMonth()];

    month.textContent = `${calendar.months[monthIndex]} ${year}`;
    previous.disabled = state.monthOffset <= 0;
    following.disabled = state.monthOffset >= calendar.monthsAhead;

    const length = new Date(year, monthIndex + 1, 0).getDate();
    days.replaceChildren(...Array.from({ length }, (_, i) => {
      const date = new Date(year, monthIndex, i + 1);
      const choose = () => {
        state.day = [year, monthIndex, i + 1];
        update();
        days.children[i].focus({ preventScroll: true });
      };
      return button(+date === +today ? 'today' : null, String(i + 1), choose, {
        'aria-label': dayLabel(date),
        'aria-pressed': String(+date === +chosen),
        disabled: date < today || date < first,
        // Monday first
        style: i === 0 ? `grid-column:${((start.getDay() + 6) % 7) + 1}` : null,
      });
    }));

    reply.textContent = chosen ? dayReply(chosen) : text.empty;
    next.hidden = !chosen;
  }

  show(
    heading(text.title),
    h('div', { class: 'calendar' },
      h('div', { class: 'month' }, previous, month, following),
      h('div', { class: 'days', 'aria-hidden': 'true' }, ...text.weekdayHeads.map((head) => h('span', {}, head))),
      days),
    reply,
    h('div', { class: 'nav' }, next, button('text', text.back, () => go(9))),
  );
  update();
}

// ---- S12 ----

function ticket() {
  const { line, title, team, plan, when, valid, bubble, again } = ui.ticket;
  const values = {
    ...describeDay(chosenDate()),
    plans: plans.filter((_, i) => state.plans.includes(i)).map((p) => p.ticket).join(', '),
  };
  show(
    h('div', { class: 'ticket-box' },
      h('p', { class: 'bubble', role: 'status' }, bubble),
      h('div', { class: 'ticket-fall' },
        h('div', { class: 'ticket' },
          h('b', {}, line),
          heading(title),
          rows([team, plan, when, valid].map(([label, value]) => [label, fillIn(value, values)]))))),
    h('div', { class: 'ticket-shadow' }),
    button('primary', again, reset),
  );
}

// ---- Step to screen ----

const screens = {
  '-1': intro,
  6: deliberation,
  7: results,
  8: ask,
  9: choosePlans,
  10: chooseDay,
  11: ticket,
};

/** Draws the screen for a step and returns its heading. */
export function render(step) {
  clearTimeout(timer);
  if (step in screens) screens[step]();
  else question(step);
  return card.querySelector('h1, h2');
}
