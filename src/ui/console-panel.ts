// The company's Operations Room (the console from the company repo) docked beside the 3D floor.
// Tabs open its views; the panel can be closed, reopened and resized. Width and state are remembered.

const KEY = 'vwi:console-panel';
const TABS: [string, string][] = [
  ['ops', 'Operations'],
  ['wf', 'Workflows'],
  ['kc', 'Knowledge Center'],
];

export function mountConsolePanel(app: HTMLElement) {
  const base = new URLSearchParams(location.search).get('console') || 'http://localhost:8765/';
  let saved = { open: true, width: 520, tab: 'ops' };
  try {
    saved = { ...saved, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {}
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {}
  };

  const panel = document.createElement('aside');
  panel.className = 'console-panel';
  panel.setAttribute('aria-label', 'Operations Room');
  panel.innerHTML = `
    <div class="cp-grip" role="separator" aria-orientation="vertical" aria-label="Resize panel" tabindex="0"></div>
    <header class="cp-head">
      <div class="cp-tabs" role="tablist">${TABS.map(([id, label]) => `<button role="tab" data-tab="${id}">${label}</button>`).join('')}</div>
      <a class="cp-btn" target="_blank" rel="noopener" title="Open in its own window">Pop out</a>
      <button class="cp-btn cp-close" title="Close panel" aria-label="Close panel">✕</button>
    </header>
    <iframe title="Operations Room" class="cp-frame"></iframe>
    <p class="cp-off">The Operations Room is not running. Start it in the company repository with <code>python tools/console.py</code>, then reload.</p>`;
  const opener = document.createElement('button');
  opener.className = 'console-opener glass';
  opener.textContent = 'Operations Room';
  // The panel lives outside #app so the whole floor (canvas and HUD) shrinks beside it.
  document.body.append(panel, opener);

  const frame = panel.querySelector('iframe')!;
  const pop = panel.querySelector('a')!;
  const tabs = [...panel.querySelectorAll<HTMLButtonElement>('[data-tab]')];

  const render = () => {
    panel.hidden = !saved.open;
    opener.hidden = saved.open;
    panel.style.width = `${saved.width}px`;
    app.style.right = saved.open && innerWidth > 760 ? `${saved.width}px` : '0px';
    for (const t of tabs) t.setAttribute('aria-selected', String(t.dataset.tab === saved.tab));
    const url = `${base}#${saved.tab}`;
    if (frame.getAttribute('src') !== url) frame.setAttribute('src', url);
    pop.href = url;
    save();
  };
  for (const t of tabs) t.onclick = () => ((saved.tab = t.dataset.tab!), render());
  panel.querySelector<HTMLButtonElement>('.cp-close')!.onclick = () => ((saved.open = false), render());
  opener.onclick = () => ((saved.open = true), render());

  // Show a hint instead of a blank frame when the console is not reachable.
  fetch(new URL('api/meta', base), { mode: 'cors' })
    .then(() => panel.classList.remove('cp-down'))
    .catch(() => fetch(base, { mode: 'no-cors' }).then(() => panel.classList.remove('cp-down'), () => panel.classList.add('cp-down')));

  // Drag (or arrow keys on the grip) to resize between 320 px and 85% of the window.
  const grip = panel.querySelector<HTMLElement>('.cp-grip')!;
  const clamp = (w: number) => Math.round(Math.min(innerWidth * 0.85, Math.max(320, w)));
  grip.onpointerdown = (e) => {
    grip.setPointerCapture(e.pointerId);
    panel.classList.add('cp-dragging');
    grip.onpointermove = (m) => ((saved.width = clamp(innerWidth - m.clientX)), render());
    grip.onpointerup = () => {
      grip.onpointermove = null;
      panel.classList.remove('cp-dragging');
    };
  };
  grip.onkeydown = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      saved.width = clamp(saved.width + (e.key === 'ArrowLeft' ? 40 : -40));
      render();
    }
  };
  render();
}
