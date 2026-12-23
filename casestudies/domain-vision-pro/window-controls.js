/* Independent window positions compose with the feature scale/fade animation. */
(() => {
  document.body.windowControlsCleanup?.();
  if (!('PointerEvent' in window) || !CSS.supports('translate', '1px 1px')) return;

  const root = document.querySelector('.vision-showcase');
  const story = root?.querySelector('.feature-story');
  const featureStage = root?.querySelector('.vision-feature-stage');
  const featureTrack = root?.querySelector('.vision-feature-track');
  const featureNav = root?.querySelector('.vision-feature-nav');
  if (!featureStage || !featureTrack) return;
  const targets = [...document.querySelectorAll('.goal-window, .vision-showcase .feature-copy, .vision-showcase .vp-window')];
  const events = new AbortController();
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const spatialPointer = window.matchMedia('(min-width: 48rem) and (hover: hover) and (pointer: fine)');
  const compactViewport = window.matchMedia('(max-width: 47.99rem)');
  const spatial = { depth: 1400, pitch: 6, yaw: 8, roll: 1.5 };
  const states = [];
  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'window-launcher';
  launcher.hidden = true;
  const stack = document.createElement('span');
  stack.className = 'domain-icon-stack';
  stack.setAttribute('aria-hidden', 'true');
  ['edge', 'base', 'logo', 'sheen'].forEach(layer => {
    const element = document.createElement(layer === 'logo' ? 'img' : 'span');
    element.className = `domain-icon-${layer}`;
    if (layer === 'logo') { element.src = 'images/m_logo.webp'; element.alt = ''; element.draggable = false; }
    stack.append(element);
  });
  const caption = document.createElement('span');
  caption.className = 'domain-icon-caption';
  caption.textContent = 'Domain';
  caption.setAttribute('aria-hidden', 'true');
  launcher.append(stack, caption);
  featureStage.prepend(launcher);
  const icon = { launcher, tiltX: 0, tiltY: 0, aimX: 0, aimY: 0, pointerBounds: null, featureVisible: false, introComplete: false };
  const icons = [icon];
  let dragging = null;
  let dragFrame = 0;
  let motionFrame = 0;
  let goalOpenTimer = 0;
  const listen = (target, name, handler, options = {}) => target.addEventListener(name, handler, { ...options, signal: events.signal });
  const limit = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

  const isFeatureWindow = state => Boolean(state.article || state.media);
  const enabled = state => {
    if (isFeatureWindow(state) && (compactViewport.matches || !root.classList.contains('is-features-ready'))) return false;
    return state.media ? state.target.classList.contains('is-media-present') : !state.article?.inert;
  };
  const orient = state => {
    const spatialEnabled = spatialPointer.matches && !reduced.matches && (!isFeatureWindow(state) || root.classList.contains('is-features-ready'));
    const perspective = spatial;
    const degrees = 180 / Math.PI;
    let dx = state.x;
    let dy = state.y;
    if (state.article || state.media) {
      const scene = featureStage.getBoundingClientRect();
      const article = (state.article || state.target.parentElement).getBoundingClientRect();
      // Layout offsets exclude the window's animated scale and rotation.
      // Every feature window faces the same viewer at the scene's centre.
      dx += article.left + state.target.offsetLeft + state.target.offsetWidth / 2 - (scene.left + scene.width / 2);
      const centredAsset = state.media && root.classList.contains('is-features-ready') &&
        ['feature1', 'feature4'].includes(state.target.dataset.asset);
      dy += article.top + state.target.offsetTop + (centredAsset ? 0 : state.target.offsetHeight / 2) - (scene.top + scene.height / 2);
    }
    const rx = spatialEnabled ? limit(Math.atan2(dy, perspective.depth) * degrees, -perspective.pitch, perspective.pitch) : 0;
    const ry = spatialEnabled ? limit(Math.atan2(-dx, perspective.depth) * degrees, -perspective.yaw, perspective.yaw) : 0;
    const rz = spatialEnabled ? limit(-dx / 300, -perspective.roll, perspective.roll) : 0;
    state.target.style.setProperty('--window-depth', `${perspective.depth}px`);
    state.target.style.setProperty('--window-rx', `${rx.toFixed(3)}deg`);
    state.target.style.setProperty('--window-ry', `${ry.toFixed(3)}deg`);
    state.target.style.setProperty('--window-rz', `${rz.toFixed(3)}deg`);
  };
  const bringForward = state => {
    states.forEach(item => item.target.classList.toggle('window-front', item === state));
  };
  const place = (state, x, y) => {
    state.x = x;
    state.y = y;
    state.target.style.setProperty('--window-x', `${x.toFixed(2)}px`);
    state.target.style.setProperty('--window-y', `${y.toFixed(2)}px`);
    orient(state);
  };
  const limits = state => {
    const frame = (state.article || state.media) ? root.getBoundingClientRect() : state.target.closest('.opening-scene').getBoundingClientRect();
    const area = (state.article || state.media) ? story.getBoundingClientRect() : frame;
    const navHeight = document.querySelector('.portfolio-nav')?.getBoundingClientRect().height || 0;
    const bounds = {
      left: Math.max(12, frame.left + 12), right: Math.min(window.innerWidth - 12, frame.right - 12),
      top: Math.max(navHeight + 12, area.top + 8), bottom: Math.min(window.innerHeight - 12, area.bottom - 8),
    };
    const box = state.target.getBoundingClientRect();
    const handle = state.controls.getBoundingClientRect();
    const envelope = { left: Math.min(box.left, handle.left), right: Math.max(box.right, handle.right), top: Math.min(box.top, handle.top), bottom: Math.max(box.bottom, handle.bottom) };
    // Keep the whole visual in view when it fits; otherwise keep its handle reachable.
    const horizontal = envelope.right - envelope.left <= bounds.right - bounds.left ? envelope : handle;
    const vertical = envelope.bottom - envelope.top <= bounds.bottom - bounds.top ? envelope : handle;
    return {
      left: bounds.left - horizontal.left + state.x, right: bounds.right - horizontal.right + state.x,
      top: bounds.top - vertical.top + state.y, bottom: bounds.bottom - vertical.bottom + state.y,
    };
  };
  const move = (state, x, y, bounds = limits(state)) => {
    place(state, limit(x, bounds.left, bounds.right), limit(y, bounds.top, bounds.bottom));
  };
  const drawDrag = () => {
    dragFrame = 0;
    if (!dragging) return;
    move(dragging.state, dragging.x + dragging.clientX - dragging.startX, dragging.y + dragging.clientY - dragging.startY, dragging.bounds);
  };
  const stop = (restore = false) => {
    if (!dragging) return;
    const current = dragging;
    cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    if (restore) place(current.state, current.x, current.y);
    else drawDrag();
    dragging = null;
    current.state.handle.classList.remove('is-dragging');
    document.body.classList.remove('is-window-dragging');
    if (current.state.handle.hasPointerCapture(current.pointerId)) current.state.handle.releasePointerCapture(current.pointerId);
  };
  const sync = () => {
    states.forEach(state => {
      const active = enabled(state);
      state.handle.disabled = !active || state.closed;
      state.closeButton.disabled = !active || state.closed;
      orient(state);
    });
    if (dragging && (!enabled(dragging.state) || dragging.state.closed)) stop();
    updateContext();
  };

  const smooth = value => { const t = limit(value, 0, 1); return t * t * (3 - 2 * t); };
  const featureLinks = [...root.querySelectorAll('.feature-nav a')];
  const currentFeatureIndex = () => featureLinks.findIndex(link => link.getAttribute('aria-current') === 'true');
  const featureWindows = index => states.filter(state => state.article
    ? `#${state.article.id}` === featureLinks[index]?.hash
    : state.media && state.target.dataset.features.split(' ').map(Number).includes(index));
  const currentWindows = () => featureWindows(Math.max(0, currentFeatureIndex()));
  const syncLauncher = () => {
    const host = featureStage;
    if (launcher.parentElement !== host) host.prepend(launcher);
    launcher.hidden = compactViewport.matches || !icon.featureVisible || !icon.introComplete || icon.uiOpacity <= .001;
    launcher.style.opacity = `calc(${icon.uiOpacity.toFixed(4)} * var(--launcher-intro-opacity, 1))`;
    launcher.style.transform = 'scale(var(--launcher-intro-scale, 1))';
    const label = 'Reset current Domain feature windows';
    launcher.setAttribute('aria-label', label);
    launcher.title = label;
    if (launcher.hidden) resetTilt();
  };
  const updateContext = () => {
    const navHeight = document.querySelector('.portfolio-nav')?.getBoundingClientRect().height || 0;
    const trackBox = featureTrack.getBoundingClientRect();
    const pinned = root.classList.contains('is-features-ready');
    const step = parseFloat(getComputedStyle(root).getPropertyValue('--feature-scroll-step')) || Math.max(1, (featureTrack.offsetHeight - featureStage.offsetHeight) / root.querySelectorAll('.feature-article').length);
    const fadeDistance = pinned ? step * .22 : 120;
    const fadeEnd = pinned ? navHeight + featureStage.offsetHeight : navHeight + 80;
    icon.uiOpacity = smooth((trackBox.bottom - fadeEnd) / fadeDistance);
    if (pinned && compactViewport.matches) {
      // The phone dock scrolls away with the final window at full opacity.
      icon.uiOpacity = trackBox.bottom > navHeight + 1 ? 1 : 0;
    } else if (reduced.matches) icon.uiOpacity = trackBox.bottom > fadeEnd ? 1 : 0;
    if (featureNav && !pinned) {
      featureNav.style.removeProperty('opacity');
      featureNav.style.removeProperty('visibility');
      featureNav.inert = false;
    } else if (featureNav) {
      featureNav.style.opacity = `calc(${icon.uiOpacity.toFixed(4)} * var(--feature-intro-opacity, 1))`;
      featureNav.style.visibility = icon.uiOpacity <= .001 ? 'hidden' : '';
      const navHidden = icon.uiOpacity <= .001 || root.classList.contains('is-feature-intro-pending');
      if (featureNav.inert !== navHidden) featureNav.inert = navHidden;
    }
    // Keep the fixed icon inside the feature scene, including its exit boundary.
    icon.featureVisible = pinned && root.classList.contains('is-scene-pinned');
    icon.introComplete = root.classList.contains('is-vision-launcher-ready');
    syncLauncher();
  };
  const paintClosure = state => {
    const progress = state.progress;
    state.target.style.setProperty('--window-open', (1 - progress).toFixed(4));
    state.target.style.setProperty('--window-scale', (1 - .45 * progress).toFixed(4));
    state.target.classList.toggle('is-window-closed', state.closed && progress === 1);
  };
  const paintTilt = (item = icon) => {
    item.launcher.style.setProperty('--icon-rx', `${(-item.tiltY * 24).toFixed(3)}deg`);
    item.launcher.style.setProperty('--icon-ry', `${(item.tiltX * 24).toFixed(3)}deg`);
    item.launcher.style.setProperty('--icon-x', `${(item.tiltX * 4).toFixed(3)}px`);
    item.launcher.style.setProperty('--icon-y', `${(item.tiltY * 4).toFixed(3)}px`);
    item.launcher.style.setProperty('--shine-x', `${(50 + item.tiltX * 30).toFixed(2)}%`);
    item.launcher.style.setProperty('--shine-y', `${(35 + item.tiltY * 25).toFixed(2)}%`);
  };
  const tick = timestamp => {
    motionFrame = 0;
    let again = false;
    states.forEach(state => {
      if (state.animation) {
        const animation = state.animation;
        const fraction = limit((timestamp - animation.started) / animation.duration, 0, 1);
        state.progress = animation.from + (animation.to - animation.from) * smooth(fraction);
        if (fraction === 1) { state.progress = animation.to; state.animation = null; }
        else again = true;
        paintClosure(state);
      }
    });
    icons.forEach(item => {
        const difference = Math.abs(item.tiltX - item.aimX) + Math.abs(item.tiltY - item.aimY);
        if (difference > .001) {
          item.tiltX += (item.aimX - item.tiltX) * .2;
          item.tiltY += (item.aimY - item.tiltY) * .2;
          paintTilt(item); again = true;
        } else if (item.tiltX !== item.aimX || item.tiltY !== item.aimY) {
          item.tiltX = item.aimX; item.tiltY = item.aimY; paintTilt(item);
        }
      });
      if (again) scheduleMotion();
    };
    const scheduleMotion = () => { if (!motionFrame) motionFrame = requestAnimationFrame(tick); };
    const resetTilt = (items) => {
      (Array.isArray(items) ? items : icons).forEach(item => {
        const changed = item.aimX || item.aimY || item.tiltX || item.tiltY;
        item.aimX = item.aimY = item.tiltX = item.tiltY = 0;
        item.pointerBounds = null;
        if (changed) paintTilt(item);
      });
    };
    const restoreAccessibility = state => {
      state.target.inert = state.originalInert;
      if (state.originalAriaHidden === null) state.target.removeAttribute('aria-hidden');
      else state.target.setAttribute('aria-hidden', state.originalAriaHidden);
    };
    const setClosed = (state, closed, { focus = true, force = false, raise = true } = {}) => {
      if (!force && !enabled(state)) return;
      stop();
      if (raise) bringForward(state);
      state.closed = closed;
      if (state.reopen) state.reopen.hidden = !closed;
      if (closed) {
        state.target.inert = true;
        state.target.setAttribute('aria-hidden', 'true');
      } else {
        restoreAccessibility(state);
        state.target.classList.remove('is-window-closed');
      }
      sync();
      if (reduced.matches) {
        state.progress = closed ? 1 : 0; state.animation = null; paintClosure(state);
      } else {
        state.animation = { from: state.progress, to: closed ? 1 : 0, started: performance.now(), duration: Math.max(90, 280 * Math.abs((closed ? 1 : 0) - state.progress)) };
        scheduleMotion();
      }
      if (focus) (closed ? state.reopen || launcher : state.handle).focus({ preventScroll: true });
    };

    targets.forEach(target => {
      const article = target.matches('.vp-window') ? null : target.closest('.feature-article');
      const feature = article?.querySelector('.eyebrow')?.textContent.replace(/^\d+\s*\/\s*/, '').trim();
      const media = target.matches('.vp-window');
    const label = media ? target.querySelector('img').alt : article ? `${feature} ${target.matches('.feature-figure') ? 'image' : 'window'}` : 'goal window';
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'window-handle';
      handle.setAttribute('aria-label', `Move ${label}`);
      handle.title = 'Drag to move. Arrow keys adjust; Home resets. Double-click to reset.';
      handle.disabled = true;
      const controls = document.createElement('div');
      controls.className = 'window-controls';
      const closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.className = 'window-close';
      closeButton.setAttribute('aria-label', `Close ${label}`);
      closeButton.title = `Close ${label}`;
      const closeCircle = document.createElement('span');
      closeCircle.className = 'window-close-circle';
      closeCircle.setAttribute('aria-hidden', 'true');
      const closeGlyph = document.createElement('img');
      closeGlyph.className = 'window-close-glyph';
      closeGlyph.src = 'images/xmark-circle-fill-white.webp';
      closeGlyph.alt = '';
      closeGlyph.draggable = false;
      closeCircle.append(closeGlyph);
      closeButton.append(closeCircle);
      controls.append(closeButton, handle);

      const state = { target, article, media, handle, controls, closeButton, x: 0, y: 0,
        closed: false, progress: 0, animation: null,
        originalInert: target.inert, originalAriaHidden: target.getAttribute('aria-hidden') };
      if (!article && !media) {
        const reopen = document.createElement('button');
        reopen.type = 'button';
        reopen.className = 'window-launcher goal-launcher';
        reopen.setAttribute('aria-label', 'Open goal window');
        reopen.title = 'Open goal window';
        const goalStack = document.createElement('span');
        goalStack.className = 'domain-icon-stack';
        goalStack.setAttribute('aria-hidden', 'true');
        ['edge', 'base', 'grid', 'logo', 'sheen'].forEach(layer => {
          const element = document.createElement(['grid', 'logo'].includes(layer) ? 'img' : 'span');
          element.className = `domain-icon-${layer}`;
          if (layer === 'grid' || layer === 'logo') {
            element.src = `images/goal-${layer === 'grid' ? 'grid' : 'target'}.svg`;
            element.alt = ''; element.draggable = false;
          }
          goalStack.append(element);
        });
        const goalCaption = document.createElement('span');
        goalCaption.className = 'domain-icon-caption';
        goalCaption.textContent = 'goal';
        goalCaption.setAttribute('aria-hidden', 'true');
        reopen.append(goalStack, goalCaption);
        icons.push({ launcher: reopen, tiltX: 0, tiltY: 0, aimX: 0, aimY: 0, pointerBounds: null });
        reopen.hidden = true;
        target.closest('.opening-scene').append(reopen);
        state.reopen = reopen;
        const openGoal = focus => {
          clearTimeout(goalOpenTimer);
          goalOpenTimer = 0;
          setClosed(state, false, { focus });
        };
        listen(reopen, 'click', () => openGoal(true));
        if (!reduced.matches) {
          // Start at the same fully closed state used by the interactive window.
          state.closed = true;
          state.progress = 1;
          target.inert = true;
          target.setAttribute('aria-hidden', 'true');
          reopen.hidden = false;
          paintClosure(state);
          goalOpenTimer = window.setTimeout(() => {
            openGoal(document.activeElement === reopen);
          }, 4000);
          listen(reduced, 'change', () => {
            if (reduced.matches && goalOpenTimer) openGoal(document.activeElement === reopen);
          });
        }
      }
      states.push(state);
      target.append(controls);
      target.classList.add('has-window-handle');

      listen(closeButton, 'click', () => {
        if (!enabled(state) || state.closed) return;
        const current = currentFeatureIndex();
        const foreground = state.article ? !state.article.inert : state.media && target.classList.contains('is-media-active');
        if (!foreground || current <= 0) { setClosed(state, true); return; }
        setClosed(state, true, { focus: false });
        const previous = current - 1;
        featureWindows(previous).filter(item => item.closed && item !== state)
          .forEach(item => setClosed(item, false, { focus: false, force: true }));
        root.dispatchEvent(new CustomEvent('vision-feature-back', { detail: { index: previous } }));
        featureLinks[previous].focus({ preventScroll: true });
      });

      listen(handle, 'pointerdown', event => {
        if (event.button !== 0 || !event.isPrimary || !enabled(state) || state.closed) return;
        stop();
        bringForward(state);
        dragging = { state, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, clientX: event.clientX, clientY: event.clientY, x: state.x, y: state.y, bounds: limits(state) };
        handle.setPointerCapture(event.pointerId);
        handle.focus({ preventScroll: true });
        handle.classList.add('is-dragging');
        document.body.classList.add('is-window-dragging');
        event.preventDefault();
      });
      listen(handle, 'pointermove', event => {
        if (!dragging || dragging.state !== state || event.pointerId !== dragging.pointerId) return;
        dragging.clientX = event.clientX;
        dragging.clientY = event.clientY;
        if (!dragFrame) dragFrame = requestAnimationFrame(drawDrag);
      });
      listen(handle, 'pointerup', event => {
        if (!dragging || dragging.state !== state || event.pointerId !== dragging.pointerId) return;
        dragging.clientX = event.clientX;
        dragging.clientY = event.clientY;
        stop();
      });
      listen(handle, 'pointercancel', () => { if (dragging?.state === state) stop(true); });
      listen(handle, 'lostpointercapture', () => { if (dragging?.state === state) stop(); });
      listen(handle, 'dblclick', event => { event.preventDefault(); stop(); place(state, 0, 0); });
      listen(handle, 'keydown', event => {
        if (!enabled(state)) return;
        const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (directions[event.key]) {
          event.preventDefault(); event.stopPropagation(); stop(); bringForward(state);
          const [x, y] = directions[event.key];
          const step = event.shiftKey ? 40 : 10;
          move(state, state.x + x * step, state.y + y * step);
        } else if (['Home', 'Escape', 'Enter', ' '].includes(event.key)) {
          event.preventDefault(); event.stopPropagation();
          if (event.key === 'Escape' && dragging?.state === state) stop(true);
          else { stop(); place(state, 0, 0); }
        }
      });
    });

    const resetFeatureWindows = windows => {
      stop();
      windows.forEach(state => {
        place(state, 0, 0);
        state.target.classList.remove('window-front');
        if (state.closed) setClosed(state, false, { focus: false, force: true, raise: false });
      });
    };
    listen(root, 'vision-feature-select', event => resetFeatureWindows(featureWindows(event.detail.index)));
    listen(launcher, 'click', () => {
      const windows = currentWindows();
      const reopening = windows.find(state => state.closed);
      resetFeatureWindows(windows);
      reopening?.handle.focus({ preventScroll: true });
    });
    icons.forEach(item => {
    listen(item.launcher, 'pointerenter', event => {
      if (event.pointerType === 'touch' || reduced.matches || !finePointer.matches) return;
      item.pointerBounds = item.launcher.getBoundingClientRect();
    });
    listen(item.launcher, 'pointermove', event => {
      const box = item.pointerBounds;
      if (!box || event.pointerType === 'touch' || reduced.matches || !finePointer.matches) return;
      item.aimX = limit((event.clientX - box.left) / box.width * 2 - 1, -1, 1);
      item.aimY = limit((event.clientY - box.top) / box.height * 2 - 1, -1, 1);
      scheduleMotion();
    });
    listen(item.launcher, 'pointerleave', () => {
      item.pointerBounds = null; item.aimX = item.aimY = 0; scheduleMotion();
    });

  });

  const observer = new MutationObserver(sync);
  if (root) observer.observe(root, { attributes: true, subtree: true, attributeFilter: ['class', 'inert', 'aria-hidden'] });
  let contextObserver;
  if ('IntersectionObserver' in window) {
    contextObserver = new IntersectionObserver(updateContext);
    contextObserver.observe(featureTrack);
  }
  listen(window, 'scroll', () => { stop(); resetTilt(); updateContext(); }, { passive: true });
  listen(window, 'blur', () => { stop(); resetTilt(); });
  listen(window, 'resize', () => { stop(); states.forEach(state => place(state, 0, 0)); resetTilt(); updateContext(); sync(); });
  listen(reduced, 'change', () => states.forEach(state => {
    resetTilt();
    if (reduced.matches && state.animation) { state.animation = null; state.progress = state.closed ? 1 : 0; paintClosure(state); }
  }));
  listen(finePointer, 'change', resetTilt);
  listen(spatialPointer, 'change', () => states.forEach(orient));
  listen(compactViewport, 'change', () => {
    if (compactViewport.matches) {
      stop();
      states.filter(isFeatureWindow).forEach(state => {
        place(state, 0, 0);
        state.target.classList.remove('window-front');
        if (state.closed) restoreAccessibility(state);
        state.closed = false;
        state.animation = null;
        state.progress = 0;
        paintClosure(state);
      });
    }
    sync();
  });
  listen(reduced, 'change', () => states.forEach(orient));
  listen(document, 'visibilitychange', () => {
    if (!document.hidden) return;
    stop(); cancelAnimationFrame(motionFrame); motionFrame = 0;
    resetTilt();
    states.forEach(state => { state.animation = null; state.progress = state.closed ? 1 : 0; paintClosure(state); });
  });
  updateContext();
  sync();
  document.body.windowControlsCleanup = () => {
    clearTimeout(goalOpenTimer);
    stop(); events.abort(); observer.disconnect(); contextObserver?.disconnect(); cancelAnimationFrame(motionFrame); launcher.remove();
    states.forEach(state => {
      state.reopen?.remove();
      state.controls.remove(); restoreAccessibility(state);
      state.target.classList.remove('has-window-handle', 'window-front', 'is-window-closed');
      ['--window-x', '--window-y', '--window-open', '--window-scale', '--window-depth', '--window-rx', '--window-ry', '--window-rz'].forEach(name => state.target.style.removeProperty(name));
    });
    if (featureNav) { featureNav.style.removeProperty('opacity'); featureNav.style.removeProperty('visibility'); featureNav.inert = false; }
    delete document.body.windowControlsCleanup;
  };
})();
