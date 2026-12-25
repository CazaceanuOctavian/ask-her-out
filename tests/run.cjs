// Acceptance tests AT-01 to AT-29 from the spec, against a running copy of the site.
//   BASE_URL     where the site is served        (default http://localhost:8000/)
//   CHROME_PATH  Chromium or Chrome executable   (default: the one Playwright installed)
// Arguments filter by ID: node tests/run.cjs AT-13 AT-14
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');
const content = require('./fixtures/content.ro.json');
const measurements = require('./fixtures/measurements.json');

const BASE_URL = process.env.BASE_URL || 'http://localhost:8000/';
const executablePath = process.env.CHROME_PATH || undefined;
const PHONE = { width: 390, height: 844 };
const TOUCH = { viewport: PHONE, hasTouch: true, isMobile: true };
const { questions, plans, calendar, ui, names } = content;
const fill = (text, values = {}) => text.replace(/\{(\w+)\}/g, (_, k) => ({ ...names, ...values })[k]);

let browser;
const consoleErrors = []; // every page of every test reports here, for AT-28
const tests = [];
const test = (id, name, run) => tests.push({ id, name, run });

// ---- Helpers ----

/** Opens the site with the clock's date at noon, local time, on the given day. */
async function open({ date = [2026, 11, 25], before, expectErrors = false, wait = true, ...options } = {}) {
  const context = await browser.newContext({ viewport: PHONE, ...options });
  const page = await context.newPage();
  await page.addInitScript(([y, m, d]) => {
    const Real = Date;
    const fixed = new Real(y, m, d, 12).getTime();
    window.Date = class extends Real {
      constructor(...args) { super(...(args.length ? args : [fixed])); }
      static now() { return fixed; }
    };
    // Counts animation frames requested by the page.
    window.frames_ = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => { window.frames_++; return raf(f); };
  }, date);
  if (!expectErrors) {
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) consoleErrors.push(m.text()); });
    page.on('pageerror', (e) => consoleErrors.push(String(e)));
    page.on('response', (r) => { if (r.status() >= 400) consoleErrors.push(`${r.status()} ${r.url()}`); });
  }
  if (before) await before(page);
  await page.goto(BASE_URL, { waitUntil: wait ? 'load' : 'commit' });
  if (!wait) return page;
  await page.evaluate(() => document.fonts.ready);
  return page;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const button = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => button(page, name).click();
const title = (page) => page.locator('#card h1, #card h2').textContent();
const reply = (page) => page.locator('.reply').textContent();
const potCount = (page) => page.locator('#pot image').count();
const rect = (page, selector) => page.locator(selector).first().evaluate((e) => {
  const r = e.getBoundingClientRect();
  return [r.x, r.y, r.width, r.height];
});
const setSlider = (page, value) => page.locator('#slider').evaluate((e, v) => {
  e.value = v;
  e.dispatchEvent(new Event('input', { bubbles: true }));
}, value);
const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual}, expected ${expected} ±${tolerance}`);
const settleHeight = () => sleep(650); // M-04 takes 0.5 s

async function answerAll(page, picks = [0, 1, 2, 0, 1], slider = 73) {
  await click(page, ui.intro.start);
  for (let i = 0; i < 5; i++) {
    await click(page, questions[i].options[picks[i]].answer);
    await click(page, ui.quiz.next);
  }
  await setSlider(page, slider);
}
const toResults = async (page, ...args) => {
  await answerAll(page, ...args);
  await click(page, ui.quiz.last);
  await button(page, ui.results.next).waitFor({ timeout: 9000 });
};
const toAsk = async (page) => { await toResults(page); await click(page, ui.results.next); };
const toPlans = async (page) => { await toAsk(page); await click(page, ui.ask.yes); };
const toCalendar = async (page, picks = [0, 1, 9]) => {
  await toPlans(page);
  for (const i of picks) await click(page, plans[i].button);
  await click(page, ui.plans.next);
};
const toTicket = async (page, picks) => {
  await toCalendar(page, picks);
  await click(page, 'luni, 28 decembrie');
  await click(page, ui.calendar.next);
};

/** Props in scene units, with the angle in degrees, and the visible edges. */
const props = (page) => page.evaluate(() => {
  const svg = document.querySelector('.scene svg');
  const scale = svg.getBoundingClientRect().height / 640;
  const half = document.querySelector('.scene').clientWidth / 2 / scale;
  const result = { left: Math.max(-800, 400 - half), right: Math.min(1600, 400 + half) };
  for (const e of document.querySelectorAll('.prop')) {
    const matrix = e.transform.baseVal.consolidate().matrix;
    result[e.dataset.prop] = { x: matrix.e, y: matrix.f, angle: Math.atan2(matrix.b, matrix.a) * 180 / Math.PI };
    // consolidate() rewrites the list; physics sets the attribute again on its next frame.
  }
  return result;
});
/** Waits until physics has asked for no frames for 300 ms. Returns the ms waited. */
async function untilIdle(page, limit = 15000) {
  const start = Date.now();
  while (Date.now() - start < limit) {
    const before = await page.evaluate(() => window.frames_);
    await sleep(300);
    if (await page.evaluate((n) => window.frames_ === n, before)) return Date.now() - start - 300;
  }
  throw new Error(`still animating after ${limit} ms`);
}
/** Scene units to page pixels. */
const toPixels = (page, x, y) => page.evaluate(([sx, sy]) => {
  const r = document.querySelector('.scene svg').getBoundingClientRect();
  return [r.x + (sx + 800) * r.height / 640, r.y + sy * r.height / 640];
}, [x, y]);
async function dragProp(page, name, to, { steps = 12, hold = 0, grabY = 0 } = {}) {
  const state = (await props(page))[name];
  await page.mouse.move(...await toPixels(page, state.x, state.y + grabY));
  await page.mouse.down();
  await page.mouse.move(...await toPixels(page, ...to), { steps });
  if (hold) await sleep(hold);
  await page.mouse.up();
}

// ---- Scene ----

test('AT-01', 'layout numbers at the seven viewports', async () => {
  for (const [size, m] of Object.entries(measurements)) {
    if (!size.includes('x')) continue;
    const [width, height] = size.split('x').map(Number);
    const page = await open({ viewport: { width, height } });
    const compare = async (selector, expected, label) => {
      const actual = await rect(page, selector);
      ['left', 'top', 'width', 'height'].forEach((side, i) => near(actual[i], expected[i], 2, `${size} ${label} ${side}`));
    };
    await compare('.scene', m.scene, 'scene');
    await compare('.scene svg', m.svg, 'svg');
    await compare('.card', m.card, 'card');
    near(parseFloat(await page.locator('h1').evaluate((e) => getComputedStyle(e).fontSize)), parseFloat(m.h1), 0.1, 'title');
    await click(page, ui.intro.start);
    await settleHeight();
    await compare('.scene', m.sceneQuiz, 'quiz scene');
    await compare('.card', m.cardQuiz, 'quiz card');
    await compare('.options button', m.option, 'option');
    await page.context().close();
  }
});

test('AT-02', 'no horizontal scroll from 320 to 1920', async () => {
  const page = await open({ viewport: { width: 320, height: 640 } });
  const check = async (label) => {
    for (const width of [320, 360, 390, 412, 480, 600, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const bad = await page.evaluate(() => {
        scrollTo(500, 0);
        const scrolled = window.scrollX;
        scrollTo(0, 0);
        const wide = [...document.querySelectorAll('main *')].filter((e) => {
          if (e.closest('.ticket-fall')) return false; // turns while it moves
          const r = e.getBoundingClientRect();
          return r.width && (r.left < -1 || r.right > innerWidth + 1);
        });
        return scrolled || wide.map((e) => e.outerHTML.slice(0, 80)).join();
      });
      assert.ok(!bad, `${label} at ${width}: ${bad}`);
    }
  };
  await check('S00');
  await click(page, ui.intro.start);
  for (let i = 0; i < 5; i++) {
    await click(page, questions[i].options[0].answer);
    await check(`S0${i + 1}`);
    await click(page, ui.quiz.next);
  }
  await setSlider(page, 20);
  await check('S06');
  await click(page, ui.quiz.last);
  await check('S07');
  await click(page, ui.results.next);
  await check('S09');
  await click(page, ui.ask.yes);
  for (const plan of plans) await click(page, plan.button);
  await check('S10');
  await click(page, ui.plans.next);
  await click(page, 'luni, 28 decembrie');
  await check('S11');
  await click(page, ui.calendar.next);
  await sleep(3000);
  await check('S12');

  // A phone may pan or zoom out to anything wider than its screen, even while the ticket turns.
  const phone = await open(TOUCH);
  await toTicket(phone);
  let widest = 0;
  for (let i = 0; i < 30; i++) {
    widest = Math.max(widest, await phone.evaluate(() => Math.max(document.documentElement.scrollWidth, innerWidth)));
    await sleep(60);
  }
  const cdp = await phone.context().newCDPSession(phone);
  widest = Math.max(widest, (await cdp.send('Page.getLayoutMetrics')).cssContentSize.width);
  assert.equal(widest, 390, 'S12 is wider than the phone');
});

test('AT-03', 'props and pot fit the scene at 390 x 844', async () => {
  const page = await open();
  await sleep(4500);
  const width = 390;
  const bottom = (await rect(page, '.scene'))[3];
  for (const selector of ['[data-prop=reindeer]', '[data-prop=books]', '[data-prop=cup]', '#pot + *, g > image[href*="pot-d-front"]']) {
    const [x, y, w, h] = await rect(page, selector);
    // The rectangle is that of the turned image, whose corners are transparent.
    assert.ok(x >= -3 && x + w <= width + 3, `${selector}: ${x} to ${x + w}`);
    assert.ok(y >= 0 && y + h <= bottom, `${selector}: ${y} to ${y + h}`);
  }
});

test('AT-04', 'the pot shows exactly n sarmale after n answers', async () => {
  const page = await open();
  assert.equal(await potCount(page), 0);
  await click(page, ui.intro.start);
  assert.equal(await potCount(page), 0);
  for (let i = 0; i < 5; i++) {
    await click(page, questions[i].options[0].answer);
    assert.equal(await potCount(page), i + 1);
    await click(page, ui.quiz.next);
    assert.equal(await potCount(page), i + 1);
  }
  await setSlider(page, 10);
  assert.equal(await potCount(page), 6);
  const slots = await page.locator('#pot > g').evaluateAll((all) => all.map((e) => e.getAttribute('transform')));
  assert.deepEqual(slots, ['318 196', '482 196', '400 206', '298 232', '358 236', '442 236'].map((s) => `translate(${s})`));
});

test('AT-05', 'changing an answer or going back keeps the pot', async () => {
  const page = await open();
  await click(page, ui.intro.start);
  for (const o of [0, 1, 2, 0]) {
    await click(page, questions[0].options[o].answer);
    assert.equal(await potCount(page), 1);
  }
  await click(page, ui.quiz.next);
  await click(page, questions[1].options[1].answer);
  await sleep(800);
  await page.evaluate(() => { document.querySelectorAll('#pot > g').forEach((e) => { e.kept = true; }); });
  await click(page, ui.quiz.back);
  await click(page, questions[0].options[2].answer);
  await click(page, ui.quiz.back);
  assert.equal(await title(page), ui.intro.title);
  assert.equal(await potCount(page), 2);
  await click(page, ui.intro.start);
  assert.equal(await potCount(page), 2);
  assert.ok(await page.evaluate(() => [...document.querySelectorAll('#pot > g')].every((e) => e.kept)), 'sarmale were redrawn');
});

// ---- Quiz ----

/** The visible strings of the card, in order. */
const strings = (page) => page.evaluate(() => {
  const walker = document.createTreeWalker(document.getElementById('card'), NodeFilter.SHOW_TEXT);
  const found = [];
  while (walker.nextNode()) {
    const { data, parentElement } = walker.currentNode;
    if (data.trim() && !parentElement.closest('[hidden]')) found.push(data);
  }
  return found;
});

test('AT-06', 'every string equals content.ro.json', async () => {
  const introText = [ui.intro.title, ui.intro.text, ui.intro.start, ui.intro.hint];
  const plain = await open({ javaScriptEnabled: false });
  assert.deepEqual(await plain.locator('#card > *').allTextContents(), introText);

  const page = await open();
  const expect = async (expected) => assert.deepEqual(await strings(page), expected);
  assert.equal(await page.title(), ui.documentTitle);
  assert.equal(await page.locator('#tidy').textContent(), ui.scene.tidy);
  const inPage = await page.evaluate(async () => (await import(new URL('js/content.js', document.baseURI).href)).content);
  assert.deepEqual(inPage, content);
  await expect(introText);
  await click(page, ui.intro.start);
  for (let i = 0; i < 5; i++) {
    const q = questions[i];
    const base = [fill(ui.quiz.counter, { i: i + 1, n: 6 }), q.question, ...(q.subtitle ? [q.subtitle] : []), ...q.options.map((o) => o.answer)];
    await expect([...base, ui.quiz.back]);
    for (const o of q.options) {
      await click(page, o.answer);
      await expect([...base, o.reply, ui.quiz.next, ui.quiz.back]);
    }
    await click(page, ui.quiz.next);
  }
  const last = questions[5];
  await expect([fill(ui.quiz.counter, { i: 6, n: 6 }), last.question, last.label, ui.quiz.back]);
  await setSlider(page, 73);
  await expect([fill(ui.quiz.counter, { i: 6, n: 6 }), last.question, last.label, `73%. ${last.bands[3].reply}`, ui.quiz.last, ui.quiz.back]);
  await click(page, ui.quiz.last);
  for (const stage of content.deliberation) {
    await page.waitForFunction((s) => document.querySelector('.reply').textContent === s, stage, { timeout: 3000 });
    await expect([ui.deliberation.title, stage]);
  }
  await button(page, ui.results.next).waitFor();
  const at = (i) => questions[i].options.at(-1).resultText;
  await expect([fill(ui.results.title), ui.results.score, questions[0].resultLabel, at(0), questions[1].resultLabel, at(1),
    questions[4].resultLabel, at(4), questions[5].resultLabel, '73%', ui.results.text, ui.results.next]);
  await click(page, ui.results.next);
  for (let escapes = 0; escapes < 14; escapes++) {
    await expect([fill(ui.ask.title), ui.ask.text, ui.ask.yes, ui.ask.no, content.noReplies[escapes ? 1 + (escapes - 1) % 6 : 0]]);
    await button(page, ui.ask.no).evaluate((e) => e.click());
  }
  await click(page, ui.ask.yes);
  await expect([ui.plans.title, ui.plans.text, ...plans.map((p) => p.button)]);
  // Ticked backwards: the ticket must still use list order.
  for (const i of [9, 1, 0]) await click(page, plans[i].button);
  await click(page, ui.plans.next);
  const days = (n) => Array.from({ length: n }, (_, i) => String(i + 1));
  await expect([ui.calendar.title, '‹', 'decembrie 2026', '›', ...ui.calendar.weekdayHeads, ...days(31), ui.calendar.empty, ui.calendar.back]);
  assert.ok(await button(page, ui.calendar.previousMonth).isDisabled());
  const lengths = [31, 31, 28, 31, 30, 31, 30];
  const firstDay = new Date(2026, 11, 28);
  for (let offset = 0; offset <= 6; offset++) {
    const month = new Date(2026, 11 + offset, 1);
    assert.equal(await page.locator('.month b').textContent(), `${calendar.months[month.getMonth()]} ${month.getFullYear()}`);
    assert.equal(await page.locator('.days button').count(), lengths[offset]);
    const column = await page.locator('.days button').first().evaluate((e) => e.style.gridColumnStart);
    assert.equal(Number(column), (month.getDay() + 6) % 7 + 1);
    for (let d = 1; d <= 14 || (offset === 0 && d <= 31); d++) {
      const day = new Date(2026, 11 + offset, d);
      if (day < firstDay) continue;
      await click(page, `${calendar.weekdaysSundayFirst[day.getDay()]}, ${d} ${calendar.months[day.getMonth()]}`);
      const special = calendar.specialDates[`${day.getMonth() + 1}-${d}`];
      assert.equal(await reply(page), special ?? calendar.weekdayReplies[day.getDay()]);
    }
    if (offset < 6) await click(page, ui.calendar.nextMonth);
  }
  assert.ok(await button(page, ui.calendar.nextMonth).isDisabled());
  // The choice survives a change of month and a visit to S10.
  await click(page, ui.calendar.back);
  await click(page, ui.plans.next);
  assert.equal(await page.locator('.days [aria-pressed=true]').textContent(), '14');
  await click(page, ui.calendar.next);
  const t = ui.ticket;
  await expect([t.bubble, t.line, t.title, t.team[0], fill(t.team[1]), t.plan[0], 'paste împreună, maraton Prison Break, LEGO date',
    t.when[0], 'luni, 14 iunie, ora o stabilim pe mesaj', t.valid[0], t.valid[1], t.again]);
});

test('AT-07', 'forward hidden until answered, kept on return', async () => {
  const page = await open();
  await click(page, ui.intro.start);
  for (let i = 0; i < 5; i++) {
    assert.ok(await button(page, ui.quiz.next).isHidden());
    await click(page, questions[i].options[1].answer);
    await click(page, ui.quiz.next);
  }
  assert.ok(await button(page, ui.quiz.last).isHidden());
  for (let i = 4; i >= 0; i--) {
    await click(page, ui.quiz.back);
    assert.ok(await button(page, ui.quiz.next).isVisible());
    assert.equal(await page.locator('.options [aria-pressed=true]').textContent(), questions[i].options[1].answer);
    assert.equal(await reply(page), questions[i].options[1].reply);
  }
});

test('AT-08', 'the slider at rest on 50 is not an answer', async () => {
  const page = await open();
  await click(page, ui.intro.start);
  for (let i = 0; i < 5; i++) { await click(page, questions[i].options[0].answer); await click(page, ui.quiz.next); }
  assert.equal(await page.locator('#slider').inputValue(), '50');
  assert.ok(await button(page, ui.quiz.last).isHidden());
  assert.equal(await reply(page), '');
  await click(page, ui.quiz.back);
  await click(page, ui.quiz.next);
  assert.ok(await button(page, ui.quiz.last).isHidden());
  assert.equal(await potCount(page), 5);
});

test('AT-09', 'slider replies, one drag keeps focus throughout', async () => {
  const page = await open();
  await answerAll(page);
  const [low, some, middle, much, max] = questions[5].bands.map((b) => b.reply);
  const expected = { 0: low, 14: low, 15: some, 39: some, 40: middle, 66: middle, 67: 'hahaha six-seven', 68: middle, 69: middle, 70: much, 94: much, 95: max, 100: max };
  for (const [value, text] of Object.entries(expected)) {
    await setSlider(page, value);
    assert.equal(await reply(page), `${value}%. ${text}`);
  }
  const [x, y, w, h] = await rect(page, '#slider');
  await page.mouse.move(x + w / 2, y + h / 2);
  await page.mouse.down();
  const seen = new Set();
  for (let i = 0; i <= 20; i++) {
    await page.mouse.move(x + 10 + (w - 20) * i / 20, y + h / 2);
    const value = await page.locator('#slider').inputValue();
    seen.add(value);
    assert.ok((await reply(page)).startsWith(`${value}%. `));
    assert.equal(await page.evaluate(() => document.activeElement.id), 'slider');
  }
  await page.mouse.up();
  assert.ok(seen.size > 15, `only ${seen.size} values in one drag`);
});

test('AT-10', 'S07 moves on by itself after 6.0 to 6.2 s', async () => {
  const page = await open();
  await answerAll(page);
  const ms = await page.evaluate((next) => new Promise((resolve) => {
    let start;
    new MutationObserver(() => {
      if (document.querySelector('.bar') && !start) start = performance.now();
      if (document.querySelector('.score')) resolve(performance.now() - start);
    }).observe(document.getElementById('card'), { childList: true });
    [...document.querySelectorAll('button')].find((b) => b.textContent === next).click();
  }), ui.quiz.last);
  assert.ok(ms >= 6000 && ms <= 6200, `${ms} ms`);

  // Its timer is cleared when the step changes, so it cannot move another screen.
  await page.evaluate(async () => {
    const { go } = await import(new URL('js/state.js', document.baseURI).href);
    go(6);
    setTimeout(() => go(2), 2000);
  });
  await sleep(7500);
  assert.equal(await title(page), questions[2].question);
});

test('AT-11', 'S08 lists four rows and 97%', async () => {
  for (const [picks, slider] of [[[0, 0, 0, 0, 0], 0], [[2, 2, 3, 2, 2], 100]]) {
    const page = await open();
    await toResults(page, picks, slider);
    assert.equal(await page.locator('.score').textContent(), '97%');
    assert.deepEqual(await page.locator('dt').allTextContents(), [0, 1, 4, 5].map((i) => questions[i].resultLabel));
    assert.deepEqual(await page.locator('dd').allTextContents(),
      [...[0, 1, 4].map((i) => questions[i].options[picks[i]].resultText), `${slider}%`]);
    await page.context().close();
  }
});

test('AT-12', 'keyboard only, S00 to S12 and back', async () => {
  const page = await open();
  const press = async (name) => { // Tab until the named button has focus, then Enter
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const now = await page.evaluate(() => {
        const e = document.activeElement;
        return { name: e.getAttribute('aria-label') || e.textContent, outline: getComputedStyle(e).outline };
      });
      if (now.name !== name) continue;
      assert.match(now.outline, /4px/, `${name}: no visible focus`);
      await page.keyboard.press('Enter');
      return;
    }
    throw new Error(`Tab never reached "${name}"`);
  };
  const atHeading = async () => assert.match(await page.evaluate(() => document.activeElement.tagName), /^H[12]$/);
  await press(ui.intro.start);
  for (let i = 0; i < 5; i++) {
    await atHeading();
    await press(questions[i].options[1].answer);
    await press(ui.quiz.next);
  }
  await atHeading();
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowRight');
  assert.ok((await reply(page)).startsWith('51%. '));
  await press(ui.quiz.last);
  await button(page, ui.results.next).waitFor({ timeout: 9000 });
  await atHeading();
  await press(ui.results.next);
  await press(ui.ask.no);
  assert.equal(await reply(page), content.noReplies[1]);
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await atHeading();
  await press(plans[5].button);
  await press(ui.plans.next);
  await press(ui.calendar.nextMonth);
  await press('vineri, 1 ianuarie');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'vineri, 1 ianuarie');
  await press(ui.calendar.next);
  await atHeading();
  await press(ui.ticket.again);
  assert.equal(await title(page), ui.intro.title);
  await atHeading();
});

// ---- Physics ----

test('AT-13', 'books land first, then the reindeer, then the cup', async () => {
  const page = await open({
    before: (p) => p.addInitScript(() => {
      window.landed = {};
      addEventListener('load', () => {
        const last = {};
        new MutationObserver(() => {
          for (const e of document.querySelectorAll('.prop')) {
            const y = Number(/translate\(\S+ (\S+)\)/.exec(e.getAttribute('transform'))[1]);
            const name = e.dataset.prop;
            if (last[name] > y + 0.2 && !window.landed[name]) window.landed[name] = performance.now(); // first bounce
            last[name] = y;
          }
        }).observe(document.getElementById('props'), { attributes: true, subtree: true });
      });
    }),
  });
  await sleep(4000);
  const { books, reindeer, cup } = await page.evaluate(() => window.landed);
  assert.ok(books < reindeer && reindeer < cup, JSON.stringify({ books, reindeer, cup }));
});

test('AT-14', 'upright and stacked 4 s after load', async () => {
  for (const [width, height] of [[360, 640], [390, 844], [768, 1024], [1280, 800]]) {
    const page = await open({ viewport: { width, height } });
    await sleep(4000);
    const p = await props(page);
    for (const name of ['reindeer', 'books', 'cup']) near(p[name].angle, 0, 8, `${width} ${name} angle`);
    assert.ok(p.cup.y < p.books.y - 80 && p.cup.y > p.books.y - 115 && Math.abs(p.cup.x - p.books.x) < 60, `${width}: ${JSON.stringify(p)}`);
    await page.context().close();
  }
});

test('AT-15', 'a prop dropped above the pot ends up inside it', async () => {
  for (const [name, answered] of [['cup', false], ['books', false], ['reindeer', false], ['cup', true]]) {
    const page = await open();
    await sleep(4000);
    if (answered) { await answerAll(page); await settleHeight(); }
    // The reindeer is carried by its antlers. It is nearly as tall as the pot is wide, so when it
    // is dropped lying across the rim it can topple off, here and in the approved page.
    await dragProp(page, name, [400, 150], { steps: 25, hold: 1500, grabY: name === 'reindeer' ? -60 : 0 });
    await untilIdle(page);
    const p = (await props(page))[name];
    assert.ok(p.x > 300 && p.x < 500 && p.y < 560, `${name}: ${JSON.stringify(p)}`);
    const behind = await page.evaluate(() => {
      const front = document.querySelector('image[href*="pot-d-front"]');
      return !!(document.getElementById('props').compareDocumentPosition(front) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    assert.ok(behind, 'the front rim is not above the props');
    await page.context().close();
  }
});

test('AT-16', 'all props still in view after 30 hard throws', async () => {
  const page = await open();
  await sleep(4000);
  for (let i = 0; i < 30; i++) {
    const name = ['reindeer', 'books', 'cup'][i % 3];
    const angle = i * 2.4;
    const from = (await props(page))[name];
    await dragProp(page, name, [from.x + 900 * Math.cos(angle), from.y + 900 * Math.sin(angle)], { steps: 3 });
    await sleep(700);
  }
  await untilIdle(page);
  const p = await props(page);
  for (const name of ['reindeer', 'books', 'cup']) {
    assert.ok(p[name].x > p.left && p[name].x < p.right && p[name].y > 0 && p[name].y < 592, `${name}: ${JSON.stringify(p)}`);
  }
});

test('AT-17', 'a swipe on the card scrolls, on a prop drags', async () => {
  const page = await open(TOUCH);
  await sleep(4000);
  await page.setViewportSize({ width: 390, height: 560 });
  await sleep(1500);
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (x, y, dy) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + dy * i / 12 }] });
      await sleep(16);
    }
    const p = await props(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(400);
    return p;
  };
  const before = await props(page);
  const during = await swipe(...await toPixels(page, before.reindeer.x, before.reindeer.y), -120);
  assert.equal(await page.evaluate(() => scrollY), 0, 'dragging a prop scrolled the page');
  assert.ok(during.reindeer.y < before.reindeer.y - 60, 'the prop did not follow the finger');
  await swipe(200, 450, -120);
  assert.ok(await page.evaluate(() => scrollY) > 40, 'swiping the card did not scroll');
});

test('AT-18', 'no frames 5 s after a throw, unless a prop is still visibly rocking', async () => {
  let overruns = 0; // of 20 throws
  for (const viewport of [PHONE, { width: 360, height: 640 }, { width: 768, height: 1024 }, { width: 1280, height: 800 }]) {
    const page = await open({ viewport });
    await sleep(4000);
    for (const [name, dx, dy] of [['reindeer', 60, -150], ['cup', -80, -120], ['books', 40, -200], ['reindeer', 200, -450], ['cup', -400, -300]]) {
      const from = (await props(page))[name];
      await dragProp(page, name, [from.x + dx, from.y + dy], { steps: dy < -250 ? 4 : 10 });
      await sleep(5000);
      const before = await page.evaluate(() => window.frames_);
      const then = await props(page);
      await sleep(500);
      if (await page.evaluate(() => window.frames_) === before) continue;
      const now = await props(page);
      const moved = Math.max(...['reindeer', 'books', 'cup'].map((n) =>
        Math.max(Math.hypot(now[n].x - then[n].x, now[n].y - then[n].y), Math.abs(now[n].angle - then[n].angle))));
      console.log(`      AT-18 note: ${name} at ${viewport.width} still running at 5 s, moved ${moved.toFixed(1)}`);
      overruns++;
      await untilIdle(page, moved > 0.5 ? 5000 : 1000); // if nothing visibly moves, it must be about to stop
    }
    await page.context().close();
  }
  assert.ok(overruns <= 5, `${overruns} of 20 throws ran longer than 5 s`);
});

test('PHYS', 'held still then moved, tidy button, resize', async () => {
  const page = await open();
  await sleep(4000);
  assert.ok(await page.locator('#tidy').isHidden());
  const { cup } = await props(page);
  await page.mouse.move(...await toPixels(page, cup.x, cup.y));
  await page.mouse.down();
  await page.mouse.move(...await toPixels(page, 400, 200), { steps: 5 });
  await sleep(2500); // long enough to fall asleep
  await page.mouse.move(...await toPixels(page, 250, 120), { steps: 5 });
  await sleep(700);
  const moved = (await props(page)).cup;
  near(moved.x, 250, 25, 'cup follows after a pause, x');
  near(moved.y, 120, 30, 'cup follows after a pause, y');
  await page.mouse.up();
  await click(page, ui.scene.tidy);
  const tidied = await props(page);
  near(tidied.cup.x, 628, 20, 'tidied cup x');
  near(tidied.cup.y, 430, 25, 'tidied cup y');
  near(tidied.reindeer.x, 180, 15, 'tidied reindeer x');
  assert.ok(await page.locator('#tidy').isHidden());
  await page.setViewportSize({ width: 1280, height: 800 });
  await dragProp(page, 'reindeer', [-300, 300], { hold: 300 });
  await untilIdle(page);
  await page.setViewportSize(PHONE);
  await untilIdle(page);
  const p = await props(page);
  assert.ok(p.reindeer.x > p.left && p.reindeer.x < p.right, 'reindeer left outside after a resize');
});

test('SLOW', 'the quiz never waits for Matter.js or a late load event', async () => {
  const delay = (pattern, ms) => async (p) => {
    // Keeps the engine, and the highest point of each prop once it is drawn by physics
    await p.addInitScript(() => {
      let matter;
      Object.defineProperty(window, 'Matter', {
        configurable: true,
        get: () => matter,
        set: (value) => {
          matter = value;
          const create = value?.Engine?.create;
          if (create) value.Engine.create = (...args) => { window.engine_ = create(...args); return window.engine_; };
        },
      });
      window.highest_ = 1e9;
      window.flash_ = false; // a prop seen at rest before the opening drop
      addEventListener('DOMContentLoaded', () => new MutationObserver(() => {
        for (const e of document.querySelectorAll('.prop')) {
          window.highest_ = Math.min(window.highest_, Number(/translate\(\S+ (\S+)\)/.exec(e.getAttribute('transform'))[1]));
        }
      }).observe(document.getElementById('props'), { attributes: true, subtree: true }));
      const look = () => {
        const prop = document.querySelector('[data-prop=reindeer]');
        if (prop && window.highest_ > 0 && getComputedStyle(prop).visibility === 'visible') window.flash_ = true;
        setTimeout(look, 15);
      };
      look();
    });
    await p.route(pattern, async (route) => { await sleep(ms); await route.continue().catch(() => {}); });
  };
  const visible = (page) => page.locator('.prop').first().evaluate((e) => getComputedStyle(e).visibility === 'visible');
  const atRest = async (page, label) => {
    const p = await props(page);
    near(p.reindeer.y, 506, 15, `${label}: reindeer`);
    near(p.cup.y, 430, 25, `${label}: cup`);
    assert.ok(await page.evaluate(() => window.highest_) > 300, `${label}: the opening drop ran`);
  };
  const sauce = (page) => page.evaluate(() => window.engine_.world.bodies.find((b) => b.isStatic && b.vertices[1].x - b.vertices[0].x === 212)?.position.y);

  // Matter.js arrives two questions in.
  let page = await open({ wait: false, before: delay('**/matter.min.js', 6000) });
  await button(page, ui.intro.start).click({ timeout: 2000 });
  assert.equal(await title(page), questions[0].question);
  await click(page, questions[0].options[0].answer);
  await click(page, ui.quiz.next);
  await click(page, questions[1].options[0].answer);
  await sleep(2600);
  assert.ok(await visible(page), 'props still hidden while Matter.js is pending');
  assert.equal(await page.evaluate(() => !!window.Matter), false);
  await page.waitForFunction(() => window.engine_, null, { timeout: 8000 });
  await sleep(1500);
  await atRest(page, 'late library, S02');
  assert.equal(await title(page), questions[1].question);
  assert.equal(await sauce(page), 607 - 14);
  assert.equal(await page.evaluate(() => document.body.className), 'quiz');
  await dragProp(page, 'reindeer', [300, 330], { hold: 300 });
  assert.ok(await page.locator('#tidy').isVisible(), 'dragging must work once the library is there');

  // It arrives while she is still on S00, after the props were shown at rest.
  page = await open({ wait: false, before: delay('**/matter.min.js', 4500) });
  await page.waitForFunction(() => window.engine_, null, { timeout: 8000 });
  await sleep(1000);
  await atRest(page, 'late library, S00');
  await click(page, ui.intro.start);

  // The load event is late and she has left S00.
  page = await open({ wait: false, before: delay('**/pot-d-front.png', 5000) });
  await page.waitForFunction(() => window.engine_, null, { timeout: 4000 });
  await sleep(300);
  await click(page, ui.intro.start);
  assert.notEqual(await page.evaluate(() => document.readyState), 'complete');
  await sleep(200);
  const p = await props(page);
  near(p.reindeer.y, 506, 15, 'late load: reindeer');
  await page.evaluate(() => { window.highest_ = 1e9; });
  await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 8000 });
  await click(page, questions[0].options[0].answer);
  await sleep(1500);
  await atRest(page, 'late load');

  // A short wait on S00 still ends in the drop, with no glimpse of the props at rest before it.
  page = await open({ wait: false, before: delay('**/matter.min.js', 900) });
  await page.waitForFunction(() => window.engine_, null, { timeout: 4000 });
  assert.equal(await page.evaluate(() => window.flash_), false, 'props flashed at rest before the drop');
  await sleep(4000);
  assert.ok(await page.evaluate(() => window.highest_) < -900, 'no opening drop');
});

// ---- Finale ----

test('AT-19', '30 taps and 30 mouse entries on Nu', async () => {
  const page = await open(TOUCH);
  await toAsk(page);
  const no = button(page, ui.ask.no);
  const left = () => no.evaluate((e) => e.style.left);
  for (let i = 0; i < 30; i++) {
    const before = await left();
    await no.tap();
    assert.notEqual(await left(), before);
    await sleep(380);
  }
  const mouse = await open({ viewport: { width: 1280, height: 800 } });
  await toAsk(mouse);
  const target = button(mouse, ui.ask.no);
  for (let i = 0; i < 30; i++) {
    const before = await target.evaluate((e) => e.style.left);
    const [x, y, w, h] = await rect(mouse, '.no');
    await mouse.mouse.move(x + w / 2, y + h / 2);
    assert.notEqual(await target.evaluate((e) => e.style.left), before);
    await mouse.mouse.move(5, 700);
    await sleep(380);
  }
  for (const p of [page, mouse]) assert.equal(await title(p), fill(ui.ask.title));
});

test('AT-20', 'one tap is one escape', async () => {
  const page = await open(TOUCH);
  await toAsk(page);
  const escapes = () => page.evaluate(async () => (await import(new URL('js/state.js', document.baseURI).href)).state.escapes);
  for (let i = 1; i <= 7; i++) {
    await button(page, ui.ask.no).tap();
    await sleep(380);
    assert.equal(await escapes(), i);
  }
});

test('AT-21', 'Da starts the rain and the kick, gone after 6 s', async () => {
  const page = await open();
  await toAsk(page);
  await untilIdle(page);
  const before = await props(page);
  await click(page, ui.ask.yes);
  assert.equal(await page.locator('.rain > *').count(), 18);
  await sleep(350);
  const after = await props(page);
  for (const name of ['reindeer', 'books', 'cup']) assert.ok(after[name].y < before[name].y - 60, `${name} was not kicked`);
  await click(page, plans[0].button); // the rain never blocks taps
  assert.equal(await page.locator('.plans [aria-pressed=true]').count(), 1);
  await sleep(5800);
  assert.equal(await page.locator('.rain, .rain > *').count(), 0);
});

test('AT-22', 'plan replies, button hidden at 0', async () => {
  const page = await open();
  await toPlans(page);
  const next = button(page, ui.plans.next);
  assert.ok(await next.isHidden());
  for (let n = 1; n <= 11; n++) {
    await click(page, plans[n - 1].button);
    assert.ok(await next.isVisible());
    const expected = n < 2 ? '' : n < 4 ? fill(ui.plans.reply2to3, { n }) : n < 11 ? fill(ui.plans.reply4to10, { n }) : ui.plans.replyAll;
    assert.equal(await reply(page), expected);
  }
  for (const plan of plans) await click(page, plan.button);
  assert.ok(await next.isHidden());
  assert.equal(await reply(page), '');
});

test('AT-23', 'days before 28 December 2026 are disabled', async () => {
  const enabled = (page) => page.locator('.days button:enabled').allTextContents();
  const page = await open();
  await toCalendar(page);
  assert.deepEqual(await enabled(page), ['28', '29', '30', '31']);
  assert.equal(await page.locator('.days .today').textContent(), '25');
  await click(page, 'luni, 28 decembrie');
  assert.ok(await button(page, ui.calendar.next).isVisible());
  const november = await open({ date: [2026, 10, 10] });
  await toCalendar(november);
  assert.deepEqual(await enabled(november), []);
  const later = await open({ date: [2027, 0, 15] });
  await toCalendar(later);
  assert.equal((await enabled(later))[0], '15');
});

test('AT-24', 'the ticket shows the tapped day in both time zones', async () => {
  for (const timezoneId of ['Europe/Bucharest', 'America/Los_Angeles']) {
    const page = await open({ timezoneId });
    await toCalendar(page);
    assert.deepEqual(await page.locator('.days button:enabled').allTextContents(), ['28', '29', '30', '31']);
    await click(page, 'joi, 31 decembrie');
    await click(page, ui.calendar.next);
    assert.equal(await page.locator('dd').nth(2).textContent(), 'joi, 31 decembrie, ora o stabilim pe mesaj');
    await page.context().close();
  }
});

test('AT-25', 'ticket and bubble fit one phone screen', async () => {
  const page = await open();
  await toTicket(page);
  for (let i = 0; i < 16; i++) { // through several turns of the float and the sway
    await sleep(i ? 330 : 2900);
    const [, bubbleTop, , bubbleHeight] = await rect(page, '.bubble');
    const [, top, , height] = await rect(page, '.ticket');
    const [, textTop] = await rect(page, '.ticket b');
    assert.ok(bubbleTop >= 0 && top + height <= 844, `bubble ${bubbleTop}, ticket ends ${top + height}`);
    const tail = 13; // the tail reaches this far below the bubble's box
    assert.ok(bubbleTop + bubbleHeight + tail <= textTop + 2, `bubble ends ${bubbleTop + bubbleHeight}, text starts ${textTop}`);
  }
  assert.equal(await page.evaluate(() => scrollY), 0);
});

test('AT-26', 'the retake clears everything, a second run works', async () => {
  const page = await open();
  await toTicket(page);
  await click(page, ui.ticket.again);
  assert.equal(await title(page), ui.intro.title);
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'H1');
  assert.equal(await potCount(page), 0);
  assert.equal(await page.evaluate(() => document.body.className), '');
  const state = await page.evaluate(async () => (await import(new URL('js/state.js', document.baseURI).href)).state);
  assert.deepEqual(state, { step: -1, answers: {}, escapes: 0, plans: [], day: null, monthOffset: 0 });
  await settleHeight();
  near((await rect(page, '.scene'))[3], measurements['390x844'].scene[3], 2, 'scene height');
  await click(page, ui.intro.start);
  assert.equal(await page.locator('[aria-pressed=true]').count(), 0);
  await click(page, ui.quiz.back);
  await toTicket(page, [2]);
  assert.equal(await page.locator('dd').nth(1).textContent(), plans[2].ticket);
  assert.equal(await potCount(page), 6);
});

test('AT-27', 'reduced motion: nothing moves by itself', async () => {
  const page = await open({ reducedMotion: 'reduce' });
  const start = await props(page);
  near(start.reindeer.y, 506, 15, 'reindeer starts at rest');
  await sleep(500);
  assert.equal(await page.evaluate(() => window.frames_), 0, 'frames on S00');
  await toAsk(page);
  const before = await props(page);
  await click(page, ui.ask.yes);
  assert.equal(await page.locator('.rain').count(), 0);
  await sleep(500);
  const after = await props(page);
  for (const name of ['reindeer', 'books', 'cup']) near(after[name].y, before[name].y, 3, `${name} after Da`);
  await click(page, plans[0].button);
  await click(page, ui.plans.next);
  await click(page, 'luni, 28 decembrie');
  await click(page, ui.calendar.next);
  const boxes = async () => [await rect(page, '.ticket'), await rect(page, '.bubble')];
  const first = await boxes();
  assert.ok(first[0][1] > 0 && first[1][2] > 200);
  assert.equal(await page.locator('.bubble').evaluate((e) => getComputedStyle(e).opacity), '1');
  assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
  await sleep(1500);
  assert.deepEqual(await boxes(), first);
  await dragProp(page, 'reindeer', [300, 330], { hold: 400 });
  assert.ok(await page.locator('#tidy').isVisible(), 'dragging must still work');
});

// ---- General ----

test('AT-29', 'with Matter.js blocked the quiz works to S12', async () => {
  const page = await open({ expectErrors: true, before: (p) => p.route('**/matter.min.js', (route) => route.abort()) });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  const p = await props(page);
  assert.deepEqual([p.reindeer, p.books, p.cup], [[180, 506], [628, 531], [628, 430]].map(([x, y]) => ({ x, y, angle: 0 })));
  assert.equal(await page.locator('.prop').first().evaluate((e) => getComputedStyle(e).visibility), 'visible');
  await toTicket(page);
  assert.equal(await title(page), ui.ticket.title);
  assert.equal(await potCount(page), 6);
  assert.deepEqual(pageErrors, []);
});

test('LOAD', 'own requests only, first load under 1.2 MB, noindex', async () => {
  const foreign = [];
  const page = await open({
    before: (p) => p.on('request', (r) => {
      if (!r.url().startsWith('data:') && !r.url().startsWith(new URL(BASE_URL).origin)) foreign.push(r.url());
    }),
  });
  await sleep(500);
  assert.deepEqual(foreign, []);
  const bytes = await page.evaluate(() => [...performance.getEntriesByType('resource'), ...performance.getEntriesByType('navigation')]
    .reduce((sum, entry) => sum + entry.encodedBodySize, 0));
  assert.ok(bytes > 5e5 && bytes < 1.2e6, `${bytes} bytes`);
  assert.equal(await page.locator('meta[name=robots]').getAttribute('content'), 'noindex,nofollow');
  assert.equal(await page.locator('html').getAttribute('lang'), 'ro');
});

test('AT-28', 'no console errors or warnings in any test above (Chromium only)', async () => {
  assert.deepEqual([...new Set(consoleErrors)], []);
});

// ---- Runner ----

(async () => {
  const wanted = process.argv.slice(2);
  browser = await chromium.launch({ executablePath });
  let failed = 0;
  for (const { id, name, run } of tests) {
    if (wanted.length && !wanted.includes(id)) continue;
    const start = Date.now();
    try {
      await run();
      console.log(`pass  ${id}  ${name}  (${((Date.now() - start) / 1000).toFixed(1)} s)`);
    } catch (error) {
      failed++;
      console.log(`FAIL  ${id}  ${name}\n      ${String(error.message).split('\n').slice(0, 12).join('\n      ')}`);
    }
    for (const context of browser.contexts()) await context.close();
  }
  await browser.close();
  console.log(failed ? `\n${failed} failed` : '\nAll passed');
  process.exitCode = failed ? 1 : 0;
})();
