import { COMPANY } from '../../shared/company';
import type { World } from '../world/World';

/**
 * Floor buttons on the left edge: "All" shows the whole building, a floor number hides
 * everything above it so you can look in. PageUp / PageDown step between floors.
 */
export function mountFloorPicker(app: HTMLElement, world: World) {
  const count = Math.max(1, COMPANY.floors.length);
  if (count < 2) return;
  const bar = document.createElement('nav');
  bar.className = 'floor-picker glass';
  bar.setAttribute('aria-label', 'Floors');
  const items: [number | null, string, string][] = [[null, 'All', 'Whole building']];
  for (let f = count - 1; f >= 0; f--) items.push([f, String(f + 1), COMPANY.floors[f] || `Floor ${f + 1}`]);
  bar.innerHTML = items
    .map(([f, label, name]) => `<button type="button" data-f="${f ?? ''}" title="${name}"><b>${label}</b><span>${f === null ? '' : name}</span></button>`)
    .join('');
  app.append(bar);
  const buttons = [...bar.querySelectorAll<HTMLButtonElement>('button')];
  const show = (f: number | null) => {
    world.setFloorView(f);
    for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.f === String(world.currentFloor ?? '')));
  };
  for (const b of buttons) b.onclick = () => show(b.dataset.f === '' ? null : Number(b.dataset.f));
  addEventListener('keydown', (e) => {
    if (e.key !== 'PageUp' && e.key !== 'PageDown') return;
    const cur = world.currentFloor ?? count;
    show(e.key === 'PageUp' ? (cur + 1 >= count ? null : cur + 1) : Math.max(0, cur - 1));
    e.preventDefault();
  });
  show(null);
}
