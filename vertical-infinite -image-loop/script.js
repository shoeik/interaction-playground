document.addEventListener('DOMContentLoaded', () => {
  const wrappers = [...document.querySelectorAll('.v-loop')];
  if (!wrappers.length) return;

  const BASE_SPEED = 0.3;
  const SCROLL_POWER = 0.04;
  const FRICTION = 0.92;
  const MAX_VELOCITY = 30;
  const FILL_MULTIPLIER = 2;
  const FILL_SAFETY = 12;
  const RESIZE_DEBOUNCE = 150;

  const originalHTMLMap = new WeakMap();

  const states = wrappers
    .map((wrap) => {
      const inner = wrap.querySelector('.v-loop__inner');
      if (!inner) return null;

      originalHTMLMap.set(inner, inner.innerHTML);

      return {
        wrap,
        inner,
        dir: wrap.dataset.dir === 'down' ? 1 : -1,
        pos: 0,
        active: true
      };
    })
    .filter(Boolean);

  if (!states.length) return;

  let velocity = 0;
  let lastScrollY = window.scrollY;
  let rafId = null;
  let isRunning = false;

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));

  }

  function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(resolve));
  }

  function normalizePos(pos, height) {
    if (!height || height <= 0) return 0;
    while (pos <= -height) pos += height;
    while (pos > 0) pos -= height;
    return pos;
  }

  async function waitImages(inner) {
    const imgs = [...inner.querySelectorAll('img')];
    if (!imgs.length) return;

    await Promise.all(
      imgs.map(async (img) => {
        if (img.complete && img.naturalWidth > 0) return;
        await new Promise((resolve) => {
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
        });
      })
    );

    await Promise.all(
      imgs.map(async (img) => {
        if (!img.decode) return;
        try {
          await img.decode();
        } catch (_) {}
      })
    );
  }

  function restoreOriginal(state) {
    const original = originalHTMLMap.get(state.inner);

    if (typeof original === 'string') {
      state.inner.innerHTML = original;
    }
  }

  function fillVerticalLoop(state) {
    const { wrap, inner } = state;
    const original = originalHTMLMap.get(inner) ?? inner.innerHTML;
    if (!original) return;

    const target = wrap.clientHeight * FILL_MULTIPLIER;
    let safety = 0;

    while (inner.scrollHeight < target && safety < FILL_SAFETY) {
      inner.innerHTML += original;
      safety++;
    }
  }

  async function rebuild(state) {
    restoreOriginal(state);
    await waitImages(state.inner);
    await nextFrame();
    fillVerticalLoop(state);

    state.pos = 0;
    state.inner.style.transform = 'translateY(0px)';
  }

  async function rebuildWithPosCorrection(state, oldProgress) {
    restoreOriginal(state);
    await waitImages(state.inner);
    await nextFrame();
    fillVerticalLoop(state);

    const newHeight = state.inner.scrollHeight / 2;
    state.pos = normalizePos(-oldProgress * newHeight, newHeight);
    state.inner.style.transform = `translateY(${state.pos}px)`;


    if (typeof original === 'string') {
      state.inner.innerHTML = original;
    }
  }

  function fillVerticalLoop(state) {
    const { wrap, inner } = state;
    const original = originalHTMLMap.get(inner) ?? inner.innerHTML;
    if (!original) return;

    const target = wrap.clientHeight * FILL_MULTIPLIER;
    let safety = 0;

    while (inner.scrollHeight < target && safety < FILL_SAFETY) {
      inner.innerHTML += original;
      safety++;
    }
  }

  async function rebuild(state) {
    restoreOriginal(state);
    await waitImages(state.inner);
    await nextFrame();
    fillVerticalLoop(state);

    state.pos = 0;
    state.inner.style.transform = 'translateY(0px)';
  }

  async function rebuildWithPosCorrection(state, oldProgress) {
    restoreOriginal(state);
    await waitImages(state.inner);
    await nextFrame();
    fillVerticalLoop(state);

    const newHeight = state.inner.scrollHeight / 2;
    state.pos = normalizePos(-oldProgress * newHeight, newHeight);
    state.inner.style.transform = `translateY(${state.pos}px)`;
  }
  function anyActive() {
    return states.some((s) => s.active);
  }

  function start() {
    if (isRunning) return;
    isRunning = true;
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (!isRunning) return;
    isRunning = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;

  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const state = states.find((s) => s.wrap === entry.target);
        if (!state) continue;
        state.active = entry.isIntersecting;
      }

      if (anyActive()) {
        lastScrollY = window.scrollY;
        start();
      } else {
        stop();
      }
    },
    {
      root: null,
      threshold: 0,
      rootMargin: '200px 0px'
    }
  );

  states.forEach((s) => io.observe(s.wrap));

  function tick() {
    const currentScroll = window.scrollY;
    const delta = currentScroll - lastScrollY;

    velocity += delta * SCROLL_POWER;
    velocity = clamp(velocity, -MAX_VELOCITY, MAX_VELOCITY);
    velocity *= FRICTION;

    for (const s of states) {
      if (!s.active) continue;

      const height = s.inner.scrollHeight / 2;
      if (!height) continue;

      s.pos -= (BASE_SPEED + velocity) * s.dir;
      s.pos = normalizePos(s.pos, height);
      s.inner.style.transform = `translateY(${s.pos}px)`;
    }

    lastScrollY = currentScroll;
    rafId = requestAnimationFrame(tick);
  }

  (async () => {
    for (const s of states) {
      await rebuild(s);
    }
    if (anyActive()) start();
  })();


  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(async () => {
      stop();

      velocity = 0;
      lastScrollY = window.scrollY;

      const progresses = states.map((s) => {
        const oldHeight = s.inner.scrollHeight / 2;
        if (!oldHeight || oldHeight <= 0) return 0;

        const p = Math.abs(normalizePos(s.pos, oldHeight)) / oldHeight;
        return clamp(p, 0, 1);
      });

      for (let i = 0; i < states.length; i++) {
        await rebuildWithPosCorrection(states[i], progresses[i]);
      }

      if (anyActive()) start();
    }, RESIZE_DEBOUNCE);
  });
});

