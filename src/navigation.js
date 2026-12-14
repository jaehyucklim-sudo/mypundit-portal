// Keep loaded modules/styles alive, but fetch authenticated business data on every visit.
export function isLocalPage(href, base) {
  const url = new URL(href, base), from = new URL(base);
  return url.origin === from.origin && !url.hash &&
    (/^\/sub\/portal\/(admin|app)\/.+\.php$/.test(url.pathname) || ['/admin','/customer','/'].includes(url.pathname)) &&
    !url.pathname.endsWith('/app/index.php') && !url.pathname.includes('/find-');
}

export function replacePageHead(source) {
  const styleKey = n => new URL(n.getAttribute('href'), location.href).href;
  const existing = new Map([...document.head.querySelectorAll('link[rel="stylesheet"]')].map(n => [styleKey(n), n]));
  const nodes = [...source.childNodes].map(n => n.nodeType === 1 && n.matches('link[rel="stylesheet"]') ? existing.get(styleKey(n)) || n : n);
  const calendar = document.getElementById('p2-cal2-style');
  if (calendar) nodes.push(calendar);
  const motion = document.createElement('style');
  // Retain the previous screen until the next is ready, without adding a transition delay.
  motion.textContent = '::view-transition-group(root),::view-transition-old(root),::view-transition-new(root){animation:none!important}';
  nodes.push(motion);
  const keep = new Set(nodes);
  for (const n of [...document.head.childNodes]) if (!keep.has(n)) n.remove();
  nodes.forEach((n,i) => { if (document.head.childNodes[i] !== n) document.head.insertBefore(n, document.head.childNodes[i] || null); });
}

export function installNavigation({render, isDirty, onError}) {
  let index = Number(history.state?.portalIndex || 0), restoring = false, sequence = Promise.resolve();
  history.replaceState({...history.state, portalIndex:index}, '', location.href);
  history.scrollRestoration = 'manual';
  const remember = () => history.replaceState({...history.state, portalScroll:[scrollX,scrollY]}, '', location.href);
  const navigate = (href, options = {}) => {
    const target = new URL(href, location.href);
    if (!isLocalPage(target.href, location.href)) { location.assign(target.href); return Promise.resolve(); }
    const started = performance.now();
    const run = async () => {
      // Preserve the source page's native beforeunload prompt for dirty link/programmatic visits.
      // History traversal stays guarded in-place because pushState entries share one document.
      if (isDirty() && !options.pop) {
        location[options.replace ? 'replace' : 'assign'](target.href);
        return;
      }
      if (isDirty() && !confirm('저장하지 않은 변경사항이 있습니다. 저장하지 않고 이동하시겠습니까?')) {
        if (options.pop) { restoring = true; history.go(index - options.index); }
        return;
      }
      document.body.inert = true;
      document.documentElement.dataset.localNavigating = target.pathname + target.search;
      let committed = false;
      try {
        const rendered = await render(target, {soft:true, started, commit:() => {
          committed = true;
          if (options.pop) index = options.index;
          else {
            remember();
            if (!options.replace) index++;
            history[options.replace ? 'replaceState' : 'pushState']({portalIndex:index}, '', target.href);
          }
        }});
        document.body.inert = false;
        rendered?.restorePosition?.();
        const position = options.pop ? options.scroll || [0,0] : rendered?.restorePosition ? null : [0,0];
        if (position) scrollTo(...position);
      } catch (e) {
        if (options.pop && !committed) { restoring = true; history.go(index - options.index); }
        await onError(e);
      } finally {
        document.body.inert = false;
        delete document.documentElement.dataset.localNavigating;
      }
    };
    sequence = sequence.then(run, run);
    return sequence;
  };
  document.addEventListener('click', e => {
    const a = e.target.closest?.('a[href]');
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !a || a.hasAttribute('download') || (a.target && a.target !== '_self') || !isLocalPage(a.href, location.href)) return;
    e.preventDefault();
    void navigate(a.href);
  });
  window.addEventListener('popstate', e => {
    if (restoring) { restoring = false; return; }
    if (!Number.isInteger(e.state?.portalIndex)) { location.reload(); return; }
    void navigate(location.href, {pop:true, index:e.state.portalIndex, scroll:e.state.portalScroll});
  });
  return {navigate};
}
