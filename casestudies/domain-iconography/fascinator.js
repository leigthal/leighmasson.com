(() => {
  'use strict';
  const root = document.querySelector('.cs-layout');
  if (!root) return;
  root.addEventListener('contextmenu', event => {
    const artwork = event.target.closest('img, svg, .field-grid, .icon-tile, .dialog-artwork, .principle-artworks, .hero-specimen');
    if (artwork && (artwork.matches('svg, .field-grid, .icon-tile, .dialog-artwork, .principle-artworks, .hero-specimen') || artwork.closest('.icon-tile, .icon-dialog, .principle-figure') || /\.svg(?:[?#]|$)/i.test(artwork.getAttribute('src') || ''))) {
      event.preventDefault();
    }
  });
  root.addEventListener('dragstart', event => {
    if (event.target.closest('svg, .icon-tile, .dialog-artwork, .principle-artworks, .hero-specimen')) event.preventDefault();
  });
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
        target.replaceChildren(...[...example.querySelectorAll('img, svg.inline-icon')].map(img => img.cloneNode(true)));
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
  const tabs = [...controls.querySelectorAll('.category-tab')];
  let selectedCategory = '';
  const tiles = [...library.querySelectorAll('.icon-tile')];
  const more = library.querySelector('.show-all');
  const dialog = root.querySelector('.icon-dialog');
  const galleryWide = matchMedia('(min-width: 48rem)');
  const initialLimit = 84;
  let expanded = false;
  const filter = () => {
    const matches = tiles.filter(tile => !selectedCategory || tile.dataset.category === selectedCategory);
    const limit = expanded || selectedCategory || galleryWide.matches ? Infinity : initialLimit;
    tiles.forEach(tile => { tile.hidden = true; });
    matches.forEach((tile, i) => { tile.hidden = i >= limit; });
    more.hidden = matches.length <= limit;
  };
  galleryWide.addEventListener('change', filter);
  tabs.forEach(tab => tab.addEventListener('click', () => {
    selectedCategory = tab.dataset.category;
    tabs.forEach(item => item.setAttribute('aria-pressed', String(item === tab)));
    expanded = false;
    filter();
    tab.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }));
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
      const button = event.target.closest('.icon-tile button');
      if (!button) return;
      dialog.querySelectorAll('.dialog-artwork').forEach(slot => {
        const artwork = button.querySelector('svg.inline-icon').cloneNode(true);
        artwork.setAttribute('width', slot.dataset.iconSize);
        artwork.setAttribute('height', slot.dataset.iconSize);
        if (slot.dataset.iconSize === '192') {
          artwork.removeAttribute('aria-hidden');
          artwork.setAttribute('role', 'img');
          artwork.setAttribute('aria-label', button.dataset.iconName);
        }
        slot.replaceChildren(artwork);
      });
      dialog.querySelector('#dialog-name').textContent = button.dataset.iconName;
      dialog.querySelector('#dialog-category').textContent = button.dataset.iconCategory;
      dialog.showModal();
    });
    tiles.forEach(tile => { tile.querySelector('button').disabled = false; });
  }
  controls.hidden = false;
  filter();
})();
