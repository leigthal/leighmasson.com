(() => {
  const marquee = document.querySelector('.client-marquee');
  const track = marquee?.querySelector('.client-marquee-track');
  const group = track?.querySelector('.client-marquee-group');
  if (!group) return;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let hovered = marquee.matches(':hover');
  let offset = 0;
  let speed = 1;
  let lastTime;
  let frame;

  function tick(now) {
    // Integrate velocity into distance; changing speed never changes position.
    const dt = lastTime === undefined ? 0 : Math.min((now - lastTime) / 1000, .064);
    lastTime = now;
    const target = hovered || marquee.contains(document.activeElement) ? 0 : 1;
    const decay = Math.exp(-dt / .16);
    const distance = target * dt + (speed - target) * .16 * (1 - decay);
    speed = target + (speed - target) * decay;
    if (Math.abs(speed - target) < .001) speed = target;
    const width = group.getBoundingClientRect().width;
    if (width > 0) {
      offset = (offset + distance * width / 48) % width;
      track.style.transform = `translate3d(${-offset}px, 0, 0)`;
    }
    frame = requestAnimationFrame(tick);
  }

  function initialise() {
    cancelAnimationFrame(frame);
    if (reducedMotion.matches) {
      marquee.classList.remove('is-enhanced');
      track.style.removeProperty('transform');
      return;
    }
    // Take over at the current CSS position without restarting the loop.
    const matrix = getComputedStyle(track).transform;
    offset = matrix === 'none' ? 0 : -new DOMMatrixReadOnly(matrix).m41;
    track.style.transform = `translate3d(${-offset}px, 0, 0)`;
    marquee.classList.add('is-enhanced');
    speed = hovered || marquee.contains(document.activeElement) ? 0 : 1;
    lastTime = undefined;
    frame = requestAnimationFrame(tick);
  }
  marquee.addEventListener('mouseenter', () => { hovered = true; });
  marquee.addEventListener('mouseleave', () => { hovered = false; });
  reducedMotion.addEventListener('change', initialise);
  initialise();
})();
