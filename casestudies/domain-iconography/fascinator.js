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
  const staged = matchMedia('(min-width: 65rem) and (min-height: 46.25rem) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  const nav = root.querySelector('.portfolio-nav');
  const clearNav = () => root.style.setProperty('--nav-clearance', `${nav.getBoundingClientRect().height + 24}px`);
  clearNav();
  if ('ResizeObserver' in window) new ResizeObserver(clearNav).observe(nav);

  // The rebrand photograph is part of the cream hero, while the icon field
  // uses its own solid forest-green background.
  const navSections = [...root.querySelectorAll('#case-study > header, #case-study > section, #case-study > .icon-field, .portfolio-footer')];
  const navBands = navSections.map(section => ({
    section,
    theme: section.matches('.band-deep, .icon-field') ? 'forest'
      : section.matches('.hero, .band-cream') ? 'cream' : 'white',
  }));
  const updateNavTheme = () => {
    const line = nav.getBoundingClientRect().bottom + 1;
    const band = navBands.find(({ section }) => {
      const bounds = section.getBoundingClientRect();
      return bounds.top <= line && bounds.bottom > line;
    });
    const theme = band?.theme || 'white';
    if (nav.dataset.navTheme !== theme) nav.dataset.navTheme = theme;
  };
  let navFrame = 0;
  const scheduleNavTheme = () => {
    if (navFrame) return;
    navFrame = requestAnimationFrame(() => {
      navFrame = 0;
      updateNavTheme();
    });
  };
  window.addEventListener('scroll', scheduleNavTheme, { passive: true });
  window.addEventListener('resize', scheduleNavTheme, { passive: true });
  window.addEventListener('pageshow', scheduleNavTheme);
  window.visualViewport?.addEventListener('resize', scheduleNavTheme, { passive: true });
  if ('ResizeObserver' in window) {
    const navResize = new ResizeObserver(scheduleNavTheme);
    [nav, ...navSections].forEach(element => navResize.observe(element));
  }
  updateNavTheme();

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

  const specialistSearch = root.querySelector('[data-fascinator="specialist-search"]');
  if (specialistSearch) {
    const scene = specialistSearch.querySelector('.specialist-scene');
    const logos = [...scene.querySelectorAll('[data-original-height]')].map(image => {
      const width = Number(image.getAttribute('width'));
      const height = Number(image.getAttribute('height'));
      return {
        image, aspect: width / height, originalHeight: Number(image.dataset.originalHeight),
        x: Number(image.getAttribute('x')) + width / 2, y: Number(image.getAttribute('y')) + height / 2,
      };
    });
    // Round the displayed artwork to actual 8px increments at each width.
    const sizeLogos = () => {
      const scale = scene.getBoundingClientRect().width / 100;
      if (!scale) return;
      logos.forEach(logo => {
        const height = Math.max(16, Math.round((logo.originalHeight * scale - 8) / 8) * 8) / scale;
        const width = height * logo.aspect;
        logo.image.setAttribute('width', width);
        logo.image.setAttribute('height', height);
        logo.image.setAttribute('x', logo.x - width / 2);
        logo.image.setAttribute('y', logo.y - height / 2);
      });
    };
    sizeLogos();
    if ('ResizeObserver' in window) new ResizeObserver(sizeLogos).observe(scene);
    else window.addEventListener('resize', sizeLogos, { passive: true });
  }
  if (specialistSearch && 'IntersectionObserver' in window) {
    let scanVisible = false;
    const updateScan = () => {
      const enabled = !reduced.matches;
      specialistSearch.classList.toggle('is-scan-ready', enabled);
      specialistSearch.classList.toggle('is-scanning', enabled && scanVisible && !document.hidden);
    };
    try {
      const scanObserver = new IntersectionObserver(entries => {
        scanVisible = entries[0].isIntersecting && entries[0].intersectionRatio >= .2;
        updateScan();
      }, { threshold: [.2] });
      scanObserver.observe(specialistSearch);
      document.addEventListener('visibilitychange', updateScan);
      reduced.addEventListener('change', updateScan);
      updateScan();
    } catch (_) {
      specialistSearch.classList.remove('is-scan-ready', 'is-scanning');
    }
  }

  const growthRows = [...root.querySelectorAll('[data-fascinator="growth"] .growth-family')];
  const growthMotions = new Map();
  const growthTiming = { threshold: .75, lead: 220, stagger: 150, duration: 740, bottomMargin: 24 };
  let growthObserver, growthViewport;

  const settleGrowth = row => {
    const motion = growthMotions.get(row);
    if (motion) {
      growthMotions.delete(row);
      motion.animations.forEach(animation => animation?.cancel());
      motion.clones.forEach(clone => clone.remove());
    }
    row.classList.remove('is-growth-pending', 'is-growth-playing');
  };

  const revealGrowth = row => {
    const motion = { animations: [], clones: [] };
    growthMotions.set(row, motion);
    try {
      const source = row.querySelector('.family-root svg.inline-icon');
      const origin = source.getBoundingClientRect();
      const children = [...row.querySelectorAll('.family-children > span')];
      // Send the longest journey first so variants don't travel through
      // their siblings after those siblings have reached their positions.
      children.reverse().forEach((child, index) => {
        const variant = child.querySelector('svg.inline-icon');
        const target = variant.getBoundingClientRect();
        if (!origin.width || !target.width) throw new Error('Icon layout unavailable');
        const x = origin.left + origin.width / 2 - target.left - target.width / 2;
        const y = origin.top + origin.height / 2 - target.top - target.height / 2;
        const start = `translate(${x}px, ${y}px) scale(${origin.width / target.width})`;
        const clone = source.cloneNode(true);
        clone.classList.add('growth-origin');
        clone.removeAttribute('role');
        clone.removeAttribute('aria-label');
        clone.setAttribute('aria-hidden', 'true');
        child.append(clone);
        motion.clones.push(clone);

        const timing = { duration: growthTiming.duration, delay: growthTiming.lead + index * growthTiming.stagger, fill: 'both' };
        motion.animations.push(animate(child, [
          { transform: start, opacity: 0, offset: 0 },
          { opacity: 1, offset: .12 },
          { transform: 'none', opacity: 1, offset: 1 },
        ], { ...timing, easing: 'cubic-bezier(.22,.72,.25,1)' }));
        motion.animations.push(animate(clone, [{ opacity: 1 }, { opacity: 1, offset: .12 }, { opacity: 0, offset: .62 }, { opacity: 0 }], timing));
        motion.animations.push(animate(variant, [{ opacity: 0 }, { opacity: 0, offset: .12 }, { opacity: 1, offset: .62 }, { opacity: 1 }], timing));
      });
      row.classList.add('is-growth-playing');
      row.classList.remove('is-growth-pending');
      if (document.hidden) motion.animations.forEach(animation => animation.pause());
      Promise.allSettled(motion.animations.map(animation => animation.finished)).then(() => {
        if (growthMotions.get(row) === motion) settleGrowth(row);
      });
    } catch (_) { settleGrowth(row); }
  };

  const configureGrowth = () => {
    const header = Math.ceil(nav.getBoundingClientRect().height);
    const targets = growthRows.map(row => row.querySelector('.family-children'));
    const usableHeight = innerHeight - header - growthTiming.bottomMargin;
    const fits = targets.every(target => target.offsetHeight * growthTiming.threshold <= usableHeight);
    const viewport = `${innerWidth}:${header}:${fits}:${reduced.matches}`;
    if (viewport === growthViewport) return;
    growthViewport = viewport;
    growthObserver?.disconnect();
    growthObserver = undefined;
    growthRows.forEach(settleGrowth);
    if (reduced.matches || !fits || !('IntersectionObserver' in window) || !Element.prototype.animate) return;
    try {
      growthObserver = new IntersectionObserver((entries, observer) => {
        if (observer !== growthObserver || reduced.matches) return;
        entries.forEach(entry => {
          const row = entry.target.closest('.growth-family');
          if (!entry.isIntersecting) {
            settleGrowth(row);
            row.classList.add('is-growth-pending');
          } else if (entry.intersectionRatio >= growthTiming.threshold && row.classList.contains('is-growth-pending')) {
            revealGrowth(row);
          }
        });
      }, { threshold: [0, growthTiming.threshold], rootMargin: `-${header}px 0px -${growthTiming.bottomMargin}px 0px` });
      targets.forEach(target => growthObserver.observe(target));
      growthRows.forEach(row => row.classList.add('is-growth-pending'));
    } catch (_) {
      growthObserver?.disconnect();
      growthRows.forEach(settleGrowth);
    }
  };
  configureGrowth();
  window.addEventListener('resize', configureGrowth, { passive: true });
  reduced.addEventListener('change', configureGrowth);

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
