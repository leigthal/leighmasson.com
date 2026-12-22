(() => {
  const section = document.querySelector('.case-studies');
  if (!section) return;
  const tabs = [...section.querySelectorAll('.case-study-tabs button')];
  const bar = section.querySelector('.case-study-tabs');
  const panel = section.querySelector('.case-study-grid');
  const cards = [...panel.querySelectorAll('.card')];
  const colours = { domain: ['#0EA800', '#102b0c'], historical: ['#06EEFF', '#092d35'], 'side-projects': ['#E10A0B', '#ffffff'] };
  function positionSelection() {
    const tab = tabs.find(item => item.getAttribute('aria-selected') === 'true');
    if (!tab) return;
    bar.style.setProperty('--selection-x', `${tab.offsetLeft}px`);
    bar.style.setProperty('--selection-width', `${tab.offsetWidth}px`);
  }
  function select(tab) {
    const [colour, text] = colours[tab.dataset.category];
    bar.style.setProperty('--selection-colour', colour);
    bar.style.setProperty('--selection-text', text);
    tabs.forEach(item => {
      item.setAttribute('aria-selected', String(item === tab));
      item.tabIndex = item === tab ? 0 : -1;
    });
    cards.forEach(card => { card.hidden = card.dataset.category !== tab.dataset.category; });
    panel.setAttribute('aria-labelledby', tab.id);
    positionSelection();
  }
  bar.setAttribute('role', 'tablist');
  panel.setAttribute('role', 'tabpanel');
  panel.tabIndex = 0;
  tabs.forEach((tab, index) => {
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    tab.addEventListener('click', () => select(tab));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      if (event.key === 'Home') next = 0;
      if (event.key === 'End') next = tabs.length - 1;
      if (next === undefined) return;
      event.preventDefault();
      select(tabs[next]);
      tabs[next].focus();
    });
  });
  select(tabs[0]);
  bar.hidden = false;
  positionSelection();
  requestAnimationFrame(() => requestAnimationFrame(() => bar.classList.add('is-ready')));
  new ResizeObserver(positionSelection).observe(bar);
  document.fonts.ready.then(positionSelection);
})();
