// The "paste text → Show map" form. Used on the home page and on the
// "map has been removed" screen.
import { parseText } from './parser.js';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function initCompose(form) {
  const textarea = form.querySelector('textarea');
  const status = form.querySelector('.compose__status');
  const button = form.querySelector('button[type="submit"]');
  const idleHint = status.innerHTML;

  // Live counter so the user sees whether their text was understood.
  function update() {
    status.classList.remove('is-error');
    if (textarea.value.trim() === '') {
      status.innerHTML = idleHint;
      button.disabled = true;
      return;
    }
    const { blocks, count } = parseText(textarea.value);
    const places = blocks.filter((b) => b.coords.length).length;
    button.disabled = count === 0;
    status.innerHTML = count
      ? `Found <strong>${plural(count, 'coordinate', 'coordinates')}</strong> in <strong>${plural(places, 'place', 'places')}</strong>`
      : 'No coordinates found yet';
  }

  textarea.addEventListener('input', update);
  update();

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    try {
      const res = await fetch('/api/maps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textarea.value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      // From the map page this only changes the hash; maps.js reloads on hashchange.
      location.assign(`/maps#${data.id}`);
    } catch (err) {
      status.textContent = `Could not create the map: ${err.message}`;
      status.classList.add('is-error');
      button.disabled = false;
    }
  });
}
