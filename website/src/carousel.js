(() => {
  const gallery = document.querySelector('.gallery');
  const controls = gallery.querySelector('.indicators');
  const indicators = [...controls.querySelectorAll('.indicator')];
  const scenes = [...document.querySelectorAll('.scene')];
  const stage = document.querySelector('.stage');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let timer;
  let touchStart;
  let hovering = false;

  function select(index) {
    current = (index + indicators.length) % indicators.length;
    indicators.forEach((button, i) => {
      button.setAttribute('aria-current', String(i === current));
      scenes[i].hidden = i !== current;
    });
  }

  function canRotate() {
    return !reducedMotion.matches && !document.hidden && !hovering && !touchStart && !gallery.contains(document.activeElement);
  }

  function scheduleRotation() {
    clearTimeout(timer);
    if (!canRotate()) return;
    timer = setTimeout(() => {
      if (canRotate()) select(current + 1);
      scheduleRotation();
    }, 5200);
  }

  indicators.forEach((button, index) => {
    button.addEventListener('click', () => {
      select(index);
      scheduleRotation();
    });
  });
  gallery.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = true;
    scheduleRotation();
  });
  gallery.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'mouse') return;
    hovering = false;
    scheduleRotation();
  });
  gallery.addEventListener('focusin', scheduleRotation);
  gallery.addEventListener('focusout', () => queueMicrotask(scheduleRotation));
  document.addEventListener('visibilitychange', scheduleRotation);
  reducedMotion.addEventListener('change', scheduleRotation);

  stage.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return;
    touchStart = { x: event.clientX, y: event.clientY };
    scheduleRotation();
  });
  stage.addEventListener('pointercancel', () => {
    touchStart = undefined;
    scheduleRotation();
  });
  stage.addEventListener('pointerup', (event) => {
    if (!touchStart) return;
    const dx = event.clientX - touchStart.x;
    const dy = event.clientY - touchStart.y;
    touchStart = undefined;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      select(current + (dx < 0 ? 1 : -1));
    }
    scheduleRotation();
  });
  controls.hidden = false;
  scheduleRotation();
})();
