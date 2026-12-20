(() => {
  'use strict';
  const root = document.querySelector('.cs-layout');
  if (!root) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(pointer: fine)');
  const staged = matchMedia('(min-width: 65rem) and (min-height: 46.25rem) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const nav = root.querySelector('.portfolio-nav');
  const clearNav = () => root.style.setProperty('--nav-clearance', `${nav.getBoundingClientRect().height + 24}px`);
  clearNav();
  if ('ResizeObserver' in window) new ResizeObserver(clearNav).observe(nav);

  // No hidden start state: a failed animation leaves the complete composition visible.
  const animations = new Set();
  const animate = (el, frames, options) => {
    if (reduced.matches || !el.animate) return;
    const a = el.animate(frames, options);
    animations.add(a);
    a.finished.then(() => animations.delete(a), () => animations.delete(a));
    return a;
  };
  const cancelMotion = () => { animations.forEach(a => a.cancel()); animations.clear(); };
  reduced.addEventListener('change', cancelMotion);
  document.addEventListener('visibilitychange', () => {
    animations.forEach(a => document.hidden ? a.pause() : a.play());
  });
  if ('IntersectionObserver' in window && fine.matches && !reduced.matches) {
    const oneShot = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        el.querySelectorAll('.family-children > span').forEach((icon, i) => {
          animate(icon, [{ transform: 'translateX(-20px) scale(.8)' }, { transform: 'none' }], { duration: 550, delay: i * 90, easing: 'cubic-bezier(.2,.7,.2,1)' });
        });
        oneShot.unobserve(el);
      });
    }, { threshold: .15 });
    root.querySelectorAll('[data-fascinator="growth"]').forEach(el => oneShot.observe(el));
  }

  const principles = root.querySelector('[data-fascinator="principles"]');
  const stage = principles.querySelector('.principle-stage');
  const chapters = [...principles.querySelectorAll('.principle-chapter')];
  let active = -1, frame = 0, watching = false;
  const updatePrinciple = () => {
    frame = 0;
    if (!staged.matches || !watching) return;
    const target = innerHeight * .47;
    let nearest = 0, distance = Infinity;
    chapters.forEach((chapter, i) => {
      const rect = chapter.getBoundingClientRect();
      const d = Math.abs(rect.top + rect.height / 2 - target);
      if (d < distance) { distance = d; nearest = i; }
    });
    if (active === nearest) return;
    active = nearest;
    chapters.forEach((chapter, i) => chapter.classList.toggle('is-active', i === active));
    const source = chapters[active].querySelector('.principle-figure');
    let figure = stage.querySelector('.principle-figure');
    if (!figure) {
      figure = source.cloneNode(true);
      stage.firstElementChild.replaceChildren(figure);
    } else {
      // The panels/labels are stable; only their matched artwork changes.
      figure.dataset.specimen = source.dataset.specimen;
      source.querySelectorAll('[data-example-role]').forEach(example => {
        const target = figure.querySelector(`[data-example-role="${example.dataset.exampleRole}"] .principle-artworks`);
        target.getAnimations().forEach(a => a.cancel());
        target.replaceChildren(...[...example.querySelectorAll('img')].map(img => img.cloneNode(true)));
      });
    }
    figure.querySelectorAll('img').forEach(img => { img.loading = 'eager'; img.alt = ''; });
    figure.querySelectorAll('.principle-artworks').forEach((artwork, i) => {
      animate(artwork, [{ opacity: .35, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, delay: i * 35, easing: 'ease-out' });
    });
  };
  const schedulePrinciple = () => { if (!frame) frame = requestAnimationFrame(updatePrinciple); };
  const configurePrinciples = () => {
    cancelAnimationFrame(frame); frame = 0; active = -1;
    stage.getAnimations({ subtree: true }).forEach(a => a.cancel());
    principles.classList.remove('is-staged');
    stage.replaceChildren();
    window.removeEventListener('scroll', schedulePrinciple);
    window.removeEventListener('resize', schedulePrinciple);
    if (!staged.matches) return;
    const inner = document.createElement('div'); inner.className = 'stage-inner';
    stage.append(inner);
    principles.classList.add('is-staged');
    watching = true;
    updatePrinciple();
    window.addEventListener('scroll', schedulePrinciple, { passive: true });
    window.addEventListener('resize', schedulePrinciple, { passive: true });
  };
  try {
    configurePrinciples();
    staged.addEventListener('change', configurePrinciples);
    // A direct preference listener also cleans up when viewport and motion
    // changes happen in the same rendering cycle.
    reduced.addEventListener('change', configurePrinciples);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        watching = entries[0].isIntersecting;
        if (watching) schedulePrinciple();
      }, { rootMargin: '150px' }).observe(principles);
    }
  } catch (_) { principles.classList.remove('is-staged'); stage.replaceChildren(); }

  const library = root.querySelector('[data-fascinator="library"]');
  const controls = library.querySelector('.library-controls');
  const search = controls.querySelector('input');
  const category = controls.querySelector('select');
  const reset = controls.querySelector('.reset-library');
  const tiles = [...library.querySelectorAll('.icon-tile')];
  const status = library.querySelector('.library-status');
  const more = library.querySelector('.show-all');
  const dialog = root.querySelector('.icon-dialog');
  const galleryWide = matchMedia('(min-width: 48rem)');
  const initialLimit = 84;
  let expanded = false;
  const filter = () => {
    const query = search.value.trim().toLowerCase();
    const matches = tiles.filter(tile => (!query || `${tile.dataset.name} ${tile.dataset.category}`.toLowerCase().includes(query)) && (!category.value || tile.dataset.category === category.value));
    const limit = expanded || query || category.value || galleryWide.matches ? Infinity : initialLimit;
    tiles.forEach(tile => { tile.hidden = true; });
    matches.forEach((tile, i) => { tile.hidden = i >= limit; });
    const shown = Math.min(limit, matches.length);
    status.textContent = matches.length ? `${shown} of ${matches.length} icons${query || category.value ? ' matching your selection' : ' · Select an icon for a closer look'}` : 'No icons found. Try another search or reset the filters.';
    more.hidden = matches.length <= limit;
  };
  search.addEventListener('input', filter);
  galleryWide.addEventListener('change', filter);
  category.addEventListener('change', filter);
  reset.addEventListener('click', () => { search.value = ''; category.value = ''; expanded = false; filter(); search.focus(); });
  more.addEventListener('click', () => {
    const next = tiles.findIndex(tile => tile.hidden);
    expanded = true; filter();
    if (next >= 0) tiles[next].querySelector('button').focus({ preventScroll: true });
  });
  if (typeof dialog.showModal === 'function') {
    const close = dialog.querySelector('.dialog-close');
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => { if (event.target === dialog) { const r=dialog.getBoundingClientRect(); if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) dialog.close(); } });
    library.addEventListener('click', event => {
      const button = event.target.closest('[data-icon-src]');
      if (!button) return;
      dialog.querySelectorAll('img').forEach(img => { img.src = button.dataset.iconSrc; });
      dialog.querySelector('.dialog-specimen img').alt = button.dataset.iconName;
      dialog.querySelector('#dialog-name').textContent = button.dataset.iconName;
      dialog.querySelector('#dialog-category').textContent = button.dataset.iconCategory;
      dialog.showModal();
    });
    tiles.forEach(tile => { tile.querySelector('button').disabled = false; });
  }
  controls.hidden = false;
  filter();
})();
