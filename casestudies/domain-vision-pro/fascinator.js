/* Scroll-led entrance with a timed commitment, followed by scroll-led features. */
(() => {
  const root = document.querySelector('[data-fascinator="vision-entry"]');
  if (!root) return;
  root.visionCleanup?.();

  const entry = root.querySelector('.vision-entry');
  const backdrop = root.querySelector('.vision-backdrop');
  const stage = root.querySelector('.vision-entry-stage');
  const featureTrack = root.querySelector('.vision-feature-track');
  const featureStage = root.querySelector('.vision-feature-stage');
  const featureStory = root.querySelector('.feature-story');
  const headset = root.querySelector('.vision-headset img');
  const room = root.querySelector('.vision-backdrop img');
  const environment = root.querySelector('.vision-environment');
  const articles = [...root.querySelectorAll('.feature-article')];
  const featureCopies = articles.map(article => article.querySelector('.feature-copy'));
  const mediaWindows = [...root.querySelectorAll('.vp-window')];
  const searchToolbar = root.querySelector('.search-toolbar');
  const searchButtons = [...(searchToolbar?.querySelectorAll('button') ?? [])];
  const links = [...root.querySelectorAll('.feature-nav a')];
  const mediaHost = root.querySelector('.feature-media');
  const mediaHomes = mediaWindows.map(element => ({ element, parent: element.parentElement, next: element.nextSibling }));
  const placeMedia = enhanced => mediaHomes.forEach(({ element, parent, next }) => {
    if (enhanced && element.parentElement !== mediaHost) mediaHost.append(element);
    else if (!enhanced && element.parentElement !== parent) {
      parent.insertBefore(element, next?.parentElement === parent ? next : null);
    }
  });
  const navigation = document.querySelector('.portfolio-nav');
  if (!entry || !backdrop || !stage || !headset || !room || !featureTrack || !featureStage || !featureStory || !articles.length) return;

  // Percentages refer to headset progress; scrolling hands off to a timer at commitAt.
  const timing = { riseEnd: .36, holdEnd: .5, finalScale: 5.2, startScale: .9, environmentStart: .64, commitAt: .32, iconStart: .8, automaticDuration: 1800, reverseCommitAt: .8, reverseDuration: 1400 };
  const featureTiming = { boundaryLead: .05, exitRange: .22, startScale: .78, duration: 500, introDelay: 180, introDuration: 550 };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const phoneViewport = window.matchMedia('(max-width: 47.99rem)');
  const events = new AbortController();
  let mediaReady = false;
  let environmentReady = false;
  let sceneSettled = false;
  let featureMediaReady = false;
  let featuresEnabled = false;
  let inRange = true;
  let frame = 0;
  let measureFrame = 0;
  let activeFeature = -1;
  let featureTransition = null;
  let automatic = null;
  let sceneWindows = 0;
  let geometry = { top: 0, distance: 1, height: 1, navHeight: 72, featureTop: 0, featureBottom: 0, featureStep: 1 };

  const clamp = value => Math.min(1, Math.max(0, value));
  const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
  const listen = (target, name, handler, options = {}) => target.addEventListener(name, handler, { ...options, signal: events.signal });

  const setActiveFeature = index => {
    if (index === activeFeature) return;
    activeFeature = index;
    links.forEach((link, linkIndex) => {
      if (linkIndex === index) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    articles.forEach((article, articleIndex) => {
      const inactive = featuresEnabled && articleIndex !== index;
      article.classList.toggle('is-feature-current', featuresEnabled && !inactive);
      article.inert = inactive;
      if (inactive) article.setAttribute('aria-hidden', 'true');
      else article.removeAttribute('aria-hidden');
    });
  };

  const markFeatureByPosition = () => {
    let nearest = 0;
    let distance = Infinity;
    const readingLine = window.innerHeight * .54;
    articles.forEach((article, index) => {
      const bounds = article.getBoundingClientRect();
      const nextDistance = Math.abs(bounds.top + bounds.height / 2 - readingLine);
      if (nextDistance < distance) { distance = nextDistance; nearest = index; }
    });
    setActiveFeature(nearest);
  };

  const clearFeatures = () => {
    articles.forEach(article => {
      ['--feature-opacity', '--feature-scale', '--feature-visibility'].forEach(name => article.style.removeProperty(name));
      article.classList.remove('is-feature-current');
      article.inert = false;
      article.removeAttribute('aria-hidden');
    });
    mediaWindows.forEach(window => {
      ['--media-opacity', '--media-scale', '--media-visibility'].forEach(name => window.style.removeProperty(name));
      window.classList.remove('is-media-present', 'is-media-active');
    });
    activeFeature = -1;
  };

  const sizeFeatureMedia = () => {
    const storyHeight = featureStory.clientHeight;
    root.style.setProperty('--feature-space-height', `${storyHeight}px`);
    if (!phoneViewport.matches) return true;

    const gap = 8;
    let fits = true;
    // Compare and Floor plans share the same listing and its resting position.
    for (const group of [[0], [1, 2], [3]]) {
      const copies = group.map(index => featureCopies[index]);
      const assets = mediaWindows.filter(element =>
        element.dataset.features.split(' ').map(Number).some(index => group.includes(index)));
      const copyHeight = Math.max(...copies.map(copy => copy.offsetHeight));
      const toolbarHeight = group.includes(0) ? searchToolbar.offsetHeight + 4 : 0;
      // Side windows need room for their projected corners inside the margins.
      const tiltGutter = group.includes(1) ? Math.ceil(Math.min(12, Math.max(6, window.innerWidth * .015))) : 0;
      const available = Math.max(0, storyHeight - copyHeight - gap - toolbarHeight - 2 * tiltGutter);

      for (const asset of assets) {
        asset.style.setProperty('--media-height-limit', `${available}px`);
      }
      const mediaHeight = Math.max(...assets.map(asset => asset.offsetHeight));
      const combinedHeight = toolbarHeight + mediaHeight + gap + copyHeight + 2 * tiltGutter;
      const mediaBottom = Math.max(0, (storyHeight - combinedHeight) / 2) + toolbarHeight + tiltGutter + mediaHeight;
      for (const asset of assets) {
        asset.style.setProperty('--media-top', `${mediaBottom - asset.offsetHeight}px`);
      }
      for (const copy of copies) {
        copy.style.setProperty('--copy-top', `${mediaBottom + gap + tiltGutter}px`);
      }
      // Keep full-width Search and readable text within the pinned viewport.
      fits &&= combinedHeight <= storyHeight + 1 && mediaHeight >= 84 &&
        assets.every(asset => asset.offsetHeight >= 84);
    }
    return fits;
  };
  const featuresFit = () => {
    const phoneFits = sizeFeatureMedia();
    if (phoneViewport.matches) return phoneFits;
    return articles.every((article, index) => {
      const copy = article.querySelector('.feature-copy');
      const assets = mediaWindows.filter(element => element.dataset.features.split(' ').map(Number).includes(index));
      return Math.max(copy.offsetHeight, ...assets.map(element => element.offsetHeight + 44)) + 24 <= featureStory.clientHeight + 1;
    });
  };
  const fitSearchToolbar = () => {
    if (!searchToolbar?.clientWidth) return;
    for (const button of searchButtons) button.hidden = false;
    const style = getComputedStyle(searchToolbar);
    const width = parseFloat(style.width);
    const gap = parseFloat(style.columnGap);
    let used = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const firstOverflow = searchButtons.findIndex((button, index) => {
      used += parseFloat(getComputedStyle(button).width) + (index === 0 ? 0 : gap);
      return used > width + .1;
    });
    if (firstOverflow !== -1) {
      for (const button of searchButtons.slice(firstOverflow)) button.hidden = true;
    }
  };

  const paintFeature = (article, opacity, scale) => {
    article.style.setProperty('--feature-opacity', opacity.toFixed(4));
    article.style.setProperty('--feature-scale', scale.toFixed(4));
    article.style.setProperty('--feature-visibility', opacity > .001 ? 'visible' : 'hidden');
  };

  const renderMedia = () => {
    const weights = articles.map(article => parseFloat(article.style.getPropertyValue('--feature-opacity')) || 0);
    mediaWindows.forEach(window => {
      const features = window.dataset.features.split(' ').map(Number);
      const seen = clamp(weights.slice(features[0]).reduce((sum, weight) => sum + weight, 0));
      const active = clamp(features.reduce((sum, index) => sum + weights[index], 0));
      const opacity = phoneViewport.matches ? active : .08 * seen + .92 * active;
      const visible = opacity > .001;
      window.style.setProperty('--media-opacity', opacity.toFixed(4));
      window.style.setProperty('--media-scale', (.78 + .12 * seen + .1 * active).toFixed(4));
      window.style.setProperty('--media-visibility', visible ? 'visible' : 'hidden');
      window.classList.toggle('is-media-present', visible);
      window.classList.toggle('is-media-active', active > .5);
    });
  };

  const renderPhonePanel = () => {
    const weights = articles.map(article => parseFloat(article.style.getPropertyValue('--feature-opacity')) || 0);
    const presence = weights.reduce((sum, weight) => sum + weight, 0);
    // The glass and tab bar stay together as the text changes. Interpolate
    // the panel's top from the same weights used for the feature fade.
    if (presence > .001) {
      const top = featureCopies.reduce((sum, copy, index) =>
        sum + (parseFloat(copy.style.getPropertyValue('--copy-top')) || 0) * weights[index], 0) / presence;
      featureStage.style.setProperty('--phone-panel-top', `${top.toFixed(2)}px`);
    }
    featureStage.style.setProperty('--phone-panel-opacity', clamp(presence).toFixed(4));
  };

  // On phones the last feature needs only half the scroll hold of the others.
  const featureUnits = () => articles.length - (phoneViewport.matches ? .5 : 0);
  const featureStart = () => automatic ? geometry.top + automatic.anchor : geometry.featureTop;
  const featureStep = () => automatic
    ? Math.max(1, (geometry.featureTop + geometry.featureStep * featureUnits() - featureStart()) / featureUnits())
    : geometry.featureStep;

  const renderFeatures = timestamp => {
    const position = Math.max(0, Math.min(articles.length,
      (window.scrollY + geometry.navHeight - featureStart()) / featureStep()));
    const target = Math.min(articles.length - 1, Math.floor(position + featureTiming.boundaryLead));
    if (target !== activeFeature) {
      // Retarget from the frame already on screen if scrolling reverses mid-fade.
      if (activeFeature !== -1) {
        featureTransition = {
          started: timestamp,
          from: articles.map(article => ({
            opacity: parseFloat(article.style.getPropertyValue('--feature-opacity')) || 0,
            scale: parseFloat(article.style.getPropertyValue('--feature-scale')) || featureTiming.startScale,
          })),
        };
      }
      setActiveFeature(target);
    }
    // Release the complete final phone scene with the document. It stays
    // visible until it has scrolled beyond the fixed portfolio header.
    const exit = phoneViewport.matches
      ? Number(window.scrollY + geometry.navHeight >= geometry.featureBottom - 1)
      : smooth((position - articles.length + featureTiming.exitRange) / featureTiming.exitRange);
    if (exit >= 1) featureTransition = null;
    const transition = featureTransition;
    const transitionDuration = phoneViewport.matches ? 320 : featureTiming.duration;
    const progress = transition ? clamp((timestamp - transition.started) / transitionDuration) : 1;
    const eased = smooth(progress);
    const presence = sceneWindows * (1 - exit);
    articles.forEach((article, index) => {
      const opacity = index === target ? presence : 0;
      const scale = featureTiming.startScale + (1 - featureTiming.startScale) * opacity;
      const from = transition?.from[index];
      paintFeature(article,
        from ? from.opacity + (opacity - from.opacity) * eased : opacity,
        from ? from.scale + (scale - from.scale) * eased : scale);
    });
    if (progress < 1) schedule();
    else featureTransition = null;
  };

  const render = timestamp => {
    frame = 0;
    if (!inRange) return;
    if (mediaReady && !reduced.matches) {
      const offset = window.scrollY + geometry.navHeight - geometry.top;
      const raw = clamp(offset / geometry.distance);
      let progress = raw;
      let launcherProgress = raw >= 1 ? 1 : 0;
      sceneWindows = raw >= 1 ? 1 : 0;
      // Scrolling is quantized to CSS pixels while the entry can start at a
      // fractional pixel. Treat the boundary within one pixel as re-entry,
      // so a fast return cannot inherit an unfinished reverse handoff.
      if (offset <= 1) automatic = null;
      if (!automatic && raw >= timing.commitAt) {
        automatic = { from: Math.min(raw, .99), started: timestamp,
          anchor: raw >= 1 ? geometry.distance * timing.commitAt : offset,
          mode: 'forward', done: raw >= 1, skipped: raw >= 1 };
      }
      if (automatic) {
        if (offset < automatic.anchor - 2) automatic.mode = 'reverse';
        if (automatic.mode === 'reverse') {
          // Retrace windows → launcher → headset → downward travel on the way back.
          let back = clamp((automatic.anchor - offset) / automatic.anchor);
          const iconExit = smooth((back - .2) / .15);
          if (!automatic.reverseAuto && iconExit >= timing.reverseCommitAt && back < .78) {
            automatic.reverseAuto = { from: back, started: timestamp, done: false };
          }
          const reverse = automatic.reverseAuto;
          if (reverse) {
            if (!reverse.done) {
              const elapsed = clamp((timestamp - reverse.started) / timing.reverseDuration);
              back = reverse.from + (.78 - reverse.from) * smooth(elapsed);
              if (elapsed >= 1) { reverse.done = true; reverse.handoff = Math.max(0, offset); }
              else schedule();
            } else {
              // The timer returns the headset to its scroll-led pose, without a jump.
              back = .78 + .22 * clamp((reverse.handoff - offset) / Math.max(1, reverse.handoff));
            }
          }
          sceneWindows = 1 - smooth(back / .2);
          launcherProgress = 1 - smooth((back - .2) / .15);
          progress = back <= .35 ? 1 : back <= .78
            ? 1 - (1 - timing.commitAt) * smooth((back - .35) / .43)
            : timing.commitAt * (1 - clamp((back - .78) / .22));
          if (back >= 1) { automatic = null; progress = raw; }
          else if (reverse?.done && offset > reverse.handoff + 2) {
            automatic = { from: progress, started: timestamp, anchor: offset, mode: 'forward', done: false };
            schedule();
          }
        } else {
          const duration = timing.automaticDuration * (1 - automatic.from) / (1 - timing.commitAt);
          const elapsed = automatic.skipped ? 1 : clamp((timestamp - automatic.started) / duration);
          progress = automatic.from + (1 - automatic.from) * smooth(elapsed);
          const introElapsed = (timestamp - automatic.started - duration - featureTiming.introDelay) / featureTiming.introDuration;
          sceneWindows = automatic.skipped ? 1 : smooth(introElapsed);
          launcherProgress = smooth((progress - timing.iconStart) / (1 - timing.iconStart));
          automatic.done = elapsed >= 1 && sceneWindows >= 1;
          if (!automatic.done) schedule();
        }
      }
      const viewportBottom = featuresEnabled ? geometry.navHeight + featureStage.offsetHeight : window.innerHeight;
      const pinned = offset >= 0 && featureTrack.getBoundingClientRect().bottom >= viewportBottom - 1;
      root.classList.toggle('is-scene-pinned', pinned);
      root.style.setProperty('--feature-scroll-step', `${featureStep()}px`);
      root.style.setProperty('--feature-intro-opacity', sceneWindows.toFixed(4));
      root.style.setProperty('--launcher-intro-opacity', launcherProgress.toFixed(4));
      root.style.setProperty('--launcher-intro-scale', (.72 + .28 * launcherProgress).toFixed(4));
      root.classList.toggle('is-feature-intro-pending', sceneWindows <= .001);
      root.dataset.visionProgress = progress.toFixed(4);
      root.dataset.visionPlayback = automatic ? (automatic.mode === 'reverse'
        ? automatic.reverseAuto ? (automatic.reverseAuto.done ? 'reverse-scroll' : 'reverse-automatic') : 'reverse'
        : automatic.done ? 'complete' : 'automatic') : 'scroll';
      if (environment) environment.style.opacity = environmentReady ? smooth((progress - timing.environmentStart) / (1 - timing.environmentStart)).toFixed(4) : '0';
      root.classList.toggle('is-vision-entered', progress >= 1);
      root.classList.toggle('is-vision-launcher-ready', launcherProgress > .001);
      const rise = smooth(progress / timing.riseEnd);
      const zoom = clamp((progress - timing.holdEnd) / (1 - timing.holdEnd));
      const scale = timing.startScale + (timing.finalScale - timing.startScale) * zoom * zoom;
      stage.style.setProperty('--headset-y', `${((1 - rise) * geometry.height * .9).toFixed(2)}px`);
      stage.style.setProperty('--headset-scale', scale.toFixed(4));
      stage.style.setProperty('--headset-opacity', (1 - smooth(zoom)).toFixed(4));
      stage.style.setProperty('--title-opacity', (1 - smooth((progress - .04) / .25)).toFixed(4));
      stage.style.setProperty('--cue-opacity', (1 - smooth(progress / .16)).toFixed(4));
    }
    if (featuresEnabled && sceneWindows <= .001) {
      featureTransition = null;
      articles.forEach(article => paintFeature(article, 0, featureTiming.startScale));
      setActiveFeature(0);
    }
    else if (featuresEnabled) renderFeatures(timestamp);
    else markFeatureByPosition();
    if (featuresEnabled) {
      renderMedia();
      if (phoneViewport.matches) renderPhonePanel();
    }
  };
  const schedule = () => { if (!frame && inRange) frame = requestAnimationFrame(render); };
  const measure = () => {
    fitSearchToolbar();
    const navHeight = navigation?.getBoundingClientRect().height || 0;
    const navHeightValue = `${navHeight}px`;
    if (root.style.getPropertyValue('--vision-nav-height') !== navHeightValue) {
      root.style.setProperty('--vision-nav-height', navHeightValue);
    }
    if (featuresEnabled) sizeFeatureMedia();
    const height = stage.getBoundingClientRect().height;
    const distance = Math.max(1, entry.offsetHeight - height);
    if (automatic) automatic.anchor *= distance / geometry.distance;
    const track = featureTrack.getBoundingClientRect();
    geometry = {
      top: entry.getBoundingClientRect().top + window.scrollY,
      distance,
      height,
      navHeight,
      featureTop: track.top + window.scrollY,
      featureBottom: track.bottom + window.scrollY,
      featureStep: Math.max(1, (featureTrack.offsetHeight - featureStage.offsetHeight) / featureUnits()),
    };
    schedule();
  };
  const configure = () => {
    featureTransition = null;
    const visionEnabled = mediaReady && !reduced.matches;
    // The timed entrance can outlast the entry's scroll runway. Keep its image
    // inside the background's full-scene sticky viewport, so a fast scroll
    // cannot move just the headset's clipping box offscreen mid-animation.
    const sceneParent = visionEnabled ? backdrop : entry;
    if (stage.parentElement !== sceneParent) sceneParent.append(stage);
    root.classList.toggle('is-vision-ready', visionEnabled);
    root.classList.toggle('is-vision-entered', reduced.matches || (sceneSettled && !mediaReady));
    root.classList.toggle('is-vision-launcher-ready', reduced.matches || (sceneSettled && !mediaReady));
    root.style.setProperty('--feature-intro-opacity', reduced.matches || !mediaReady ? '1' : '0');
    root.classList.toggle('is-feature-intro-pending', mediaReady && !reduced.matches);
    if (reduced.matches || !mediaReady) {
      automatic = null;
      root.classList.remove('is-scene-pinned');
    }
    entry.style.removeProperty('height');
    root.style.setProperty('--launcher-intro-opacity', reduced.matches || !mediaReady ? '1' : '0');
    root.style.setProperty('--launcher-intro-scale', '1');
    if (environment) environment.style.opacity = environmentReady && reduced.matches ? '1' : '0';
    stage.removeAttribute('style');
    // Measure the actual content before pinning; short viewports keep readable stacked content.
    const canEnhance = featureMediaReady && !reduced.matches;
    // Keep images in their original figures until loading has finished.
    placeMedia(canEnhance);
    root.classList.toggle('is-features-ready', canEnhance);
    featuresEnabled = canEnhance && featuresFit();
    root.classList.toggle('is-features-ready', featuresEnabled);
    root.dataset.featureMode = featuresEnabled ? 'workspace' : 'flow';
    root.dataset.featureReady = String(sceneSettled);
    placeMedia(featuresEnabled);
    clearFeatures();
    measure();
  };

  const jumpToFeature = (index, updateHash = false, animate = false) => {
    if (!featuresEnabled || index < 0 || index >= articles.length) return;
    if (!automatic) automatic = { from: timing.commitAt, started: performance.now(),
      anchor: geometry.distance * timing.commitAt, mode: 'forward', done: true, skipped: true };
    if (automatic) { automatic.done = true; automatic.skipped = true; automatic.mode = 'forward'; delete automatic.reverseAuto; }
    const hold = phoneViewport.matches && index === articles.length - 1 ? .2 : .45;
    const scrollTop = featureStart() - geometry.navHeight + (index + hold) * featureStep();
    if (!animate) {
      featureTransition = null;
      setActiveFeature(index);
    }
    // Move to the selected scroll range. The same timed fade handles tabs and scrolling.
    window.scrollTo({ top: scrollTop, behavior: 'auto' });
    if (updateHash && window.location.hash !== links[index].hash) window.history.pushState(null, '', links[index].hash);
    inRange = true;
    schedule();
  };
  const restoreFeatureHash = () => {
    const index = articles.findIndex(article => '#' + article.id === window.location.hash);
    if (index !== -1) jumpToFeature(index);
  };

  let visibility;
  if ('IntersectionObserver' in window) {
    visibility = new IntersectionObserver(entries => {
      inRange = entries[0].isIntersecting;
      if (inRange) { measure(); schedule(); }
    }, { rootMargin: '100% 0px' });
    visibility.observe(root);
  }
  let resize;
  if ('ResizeObserver' in window) {
    // Defer geometry writes out of ResizeObserver's delivery cycle. WebKit can
    // otherwise invalidate the pinned scene again while it is being painted.
    resize = new ResizeObserver(() => {
      if (!measureFrame) measureFrame = requestAnimationFrame(() => {
        measureFrame = 0;
        measure();
      });
    });
    resize.observe(document.body);
    resize.observe(featureStage);
    if (searchToolbar) resize.observe(searchToolbar.parentElement);
  }
  listen(window, 'scroll', schedule, { passive: true });
  let layoutWidth = document.documentElement.clientWidth;
  listen(window, 'resize', () => {
    const width = document.documentElement.clientWidth;
    // Safari can resize the visible area as its toolbars move. Refit the
    // pinned scene without clearing the entrance or active feature.
    if (featuresEnabled && width === layoutWidth &&
        matchMedia('(max-width: 47.99rem) and (orientation: portrait)').matches && featuresFit()) measure();
    else configure();
    layoutWidth = width;
  }, { passive: true });
  listen(window, 'load', measure, { once: true });
  listen(window, 'hashchange', () => { inRange = true; restoreFeatureHash(); schedule(); });
  listen(reduced, 'change', configure);
  listen(root, 'vision-feature-back', event => {
    const index = event.detail?.index;
    if (!Number.isInteger(index) || index < 0 || index >= articles.length) return;
    if (featuresEnabled) jumpToFeature(index, true, true);
    else articles[index].scrollIntoView({ block: 'center', behavior: 'auto' });
  });
  links.forEach((link, index) => listen(link, 'click', event => {
    if (!featuresEnabled || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    root.dispatchEvent(new CustomEvent('vision-feature-select', { detail: { index } }));
    jumpToFeature(index, true, true);
  }));

  const imageReady = image => new Promise((resolve, reject) => {
    let finished = false;
    let checkTimer;
    const finish = (complete, value) => {
      if (finished) return;
      finished = true;
      clearTimeout(checkTimer);
      complete(value);
    };
    const check = () => {
      clearTimeout(checkTimer);
      if (finished || events.signal.aborted) return;
      // A successful load with intrinsic dimensions can be painted. Safari
      // can cancel or leave decode() pending during responsive image loading.
      if (image.complete && image.naturalWidth) finish(resolve);
      else if (image.complete && image.currentSrc) finish(reject, new Error('Image unavailable'));
      else checkTimer = setTimeout(check, 100);
    };
    listen(image, 'load', check);
    listen(image, 'error', error => finish(reject, error));
    check();
  });
  const featureImages = mediaWindows.map(window => window.querySelector('img'));
  const images = [headset, room, ...featureImages, environment];
  images.forEach(image => { if (image) { image.fetchPriority = 'low'; image.loading = 'eager'; } });
  Promise.allSettled(images.map(image => image ? imageReady(image) : Promise.reject(new Error('Image unavailable')))).then(results => {
    if (events.signal.aborted) return;
    sceneSettled = true;
    mediaReady = results[0].status === 'fulfilled' && results[1].status === 'fulfilled';
    featureMediaReady = results[1].status === 'fulfilled' && results.slice(2, 2 + featureImages.length).every(result => result.status === 'fulfilled');
    environmentReady = results[results.length - 1].status === 'fulfilled';
    headset.parentElement.hidden = !headset.naturalWidth;
    configure();
    restoreFeatureHash();
  }).catch(() => {
    if (events.signal.aborted) return;
    headset.parentElement.hidden = !headset.naturalWidth;
    mediaReady = false;
    sceneSettled = true;
    featureMediaReady = false;
    configure();
  });
  document.fonts?.ready.then(() => { if (!events.signal.aborted) configure(); });

  root.visionCleanup = () => {
    events.abort();
    visibility?.disconnect();
    resize?.disconnect();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(measureFrame);
    featureTransition = null;
    root.classList.remove('is-vision-ready');
    root.classList.remove('is-vision-entered');
    root.classList.remove('is-vision-launcher-ready');
    root.classList.remove('is-features-ready');
    root.classList.remove('is-feature-intro-pending', 'is-scene-pinned');
    root.style.removeProperty('--launcher-intro-opacity');
    root.style.removeProperty('--launcher-intro-scale');
    root.style.removeProperty('--feature-scroll-step');
    root.style.removeProperty('--feature-intro-opacity');
    root.style.removeProperty('--feature-space-height');
    featureStage.style.removeProperty('--phone-panel-top');
    featureStage.style.removeProperty('--phone-panel-opacity');
    featuresEnabled = false;
    placeMedia(false);
    delete root.dataset.featureMode;
    delete root.dataset.featureReady;
    clearFeatures();
    for (const button of searchButtons) button.hidden = false;
    if (stage.parentElement !== entry) entry.append(stage);
    stage.removeAttribute('style');
    environment?.style.removeProperty('opacity');
    entry.style.removeProperty('height');
    delete root.dataset.visionProgress;
    delete root.dataset.visionPlayback;
    automatic = null;
    delete root.visionCleanup;
  };
  configure();
})();

/* Select the section at the lower edge of the sticky portfolio navigation. */
(() => {
  const nav = document.querySelector('.portfolio-nav');
  const sections = [...document.querySelectorAll('#case-study > header, #case-study > section, .portfolio-footer')];
  const vision = document.querySelector('.vision-showcase');
  const backdrop = vision?.querySelector('.vision-backdrop');
  if (!nav || !sections.length) return;

  const update = () => {
    const line = nav.getBoundingClientRect().bottom + 1;
    const section = sections.find(element => {
      const bounds = element.getBoundingClientRect();
      return bounds.top <= line && bounds.bottom > line;
    });
    let theme = 'white';
    if (section?.classList.contains('hero')) theme = 'hero';
    else if (section === vision) {
      theme = backdrop && backdrop.getBoundingClientRect().bottom > line ? 'vision' : 'cream';
    } else if (section?.classList.contains('band-deep')) theme = 'forest';
    else if (section?.classList.contains('discovery')) theme = 'cream';
    else if (section?.classList.contains('ios-recognition')) theme = 'oak';

    if (nav.dataset.navTheme !== theme) nav.dataset.navTheme = theme;
    if (vision && backdrop) {
      const navHeight = nav.getBoundingClientRect().height;
      const clip = Math.max(0, Math.min(navHeight,
        navHeight + vision.getBoundingClientRect().top - backdrop.getBoundingClientRect().top));
      const value = `${clip}px`;
      if (backdrop.style.getPropertyValue('--vision-photo-clip') !== value) {
        backdrop.style.setProperty('--vision-photo-clip', value);
      }
    }
  };

  let frame = 0;
  const schedule = () => {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('pageshow', schedule);
  window.visualViewport?.addEventListener('resize', schedule, { passive: true });
  const resize = new ResizeObserver(schedule);
  [nav, ...sections].forEach(element => resize.observe(element));
  if (backdrop) resize.observe(backdrop);
  update();
})();
