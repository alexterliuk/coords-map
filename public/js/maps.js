// Map page: reads the id from the URL hash, loads the text from the API,
// parses it and draws one marker per coordinate. Clicking a marker
// highlights and scrolls to its text block (and vice versa).
/* global L */
import { parseText } from './parser.js';
import { initCompose } from './compose.js';
import { getCoordText, getPlaceText } from './utils.js';

const $ = (id) => document.getElementById(id);
const id = decodeURIComponent(location.hash.slice(1));

// Changing the hash by hand (or creating a new map from here) loads that map.
window.addEventListener('hashchange', () => location.reload());

if (!id) {
  location.replace('/');
} else {
  load();
}

async function load() {
  $('map-view').hidden = false;
  let map;
  try {
    const res = await fetch(`/api/maps/${encodeURIComponent(id)}`);
    if (res.status === 404) return showRemoved();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    map = await res.json();
  } catch (err) {
    $('loading').textContent = `Не вийшло завантажити карту: ${err.message}`;
    return;
  }
  $('loading').remove();
  showMap(map);
}

function showRemoved() {
  $('map-view').hidden = true;
  $('removed-view').hidden = false;
  document.title = 'Карту видалено · Карта точок';
  // Built with DOM nodes, not innerHTML: the id comes from the URL.
  const msg = $('removed-message');
  const code = document.createElement('code');
  code.textContent = id;
  const link = document.createElement('a');
  link.href = '#coords';
  link.textContent = 'створити нову';
  link.addEventListener('click', (e) => { e.preventDefault(); $('coords').focus(); });
  msg.append('Карту ', code, ' було видалено. Ви можете ', link, '.');
  initCompose($('compose'));
  $('coords').focus();
}

// "14:20, 1 Dec 2026" in the viewer's time zone.
function formatExpiry(ms) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
  const date = d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${time}, ${date}`;
}

const PIN_SVG = '<svg width="30" height="40" viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39 C 15 39 2 24 2 14 A 13 13 0 0 1 28 14 C 28 24 15 39 15 39 Z" stroke="#FFFFFF" stroke-width="2"/><circle cx="15" cy="14" r="5" fill="#FFFFFF"/></svg>';
const pinIcon = L.divIcon({ className: 'pin', html: PIN_SVG, iconSize: [30, 40], iconAnchor: [15, 40], tooltipAnchor: [0, -46] });

function showMap(record) {
  const { blocks, count } = parseText(record.text);
  const places = blocks.filter((b) => b.coords.length).length;

  $('expires-at').textContent = formatExpiry(record.expiresAt);
  $('summary').textContent = `${getCoordText(count)} в ${getPlaceText(places)}`;

  const map = L.map('map', { zoomControl: false });
  L.control.zoom({ position: 'bottomright' }).addTo(map);
  addBaseLayers(map);

  // --- Text window: one element per block ---
  const box = $('blocks');
  const blockEls = blocks.map((block) => {
    const el = document.createElement('div');
    el.className = 'block' + (block.coords.length ? '' : ' has-no-coords');
    el.textContent = block.text;
    box.append(el);
    return el;
  });

  // --- Markers: remember which block each one belongs to ---
  const markers = [];
  blocks.forEach((block, blockIndex) => {
    block.coords.forEach((c) => {
      const label = c.title || block.title || c.raw;
      const marker = L.marker([c.lat, c.lon], { icon: pinIcon, title: `${label}, ${c.raw}`, riseOnHover: true }).addTo(map);
      const tip = document.createElement('div');
      tip.append(label);
      const small = document.createElement('small');
      small.textContent = c.note ? `${c.raw} · ${c.note}` : c.raw;
      tip.append(small);
      marker.bindTooltip(tip, { direction: 'top', className: 'pin-label' });
      // Leaflet also fires 'click' when a focused marker gets Enter, so keyboard works too.
      marker.on('click', () => select(markers.indexOf(marker)));
      markers.push(marker);
      marker.blockIndex = blockIndex;
    });
  });

  let selected = -1;
  function select(i) {
    if (selected >= 0) {
      const prev = markers[selected];
      prev.getElement()?.classList.remove('is-selected');
      prev.setZIndexOffset(0);
      prev.closeTooltip();
      blockEls[prev.blockIndex].classList.remove('is-selected');
    }
    selected = i;
    const m = markers[i];
    m.getElement()?.classList.add('is-selected');
    m.setZIndexOffset(1000); // draw the selected pin above its neighbours
    m.openTooltip();
    const el = blockEls[m.blockIndex];
    el.classList.add('is-selected');
    // Scroll inside the (possibly collapsed) text window so the block is at its top.
    box.scrollTo({ top: el.offsetTop, behavior: 'smooth' });
  }

  // Clicking a block selects its first marker and zooms to the whole block.
  blocks.forEach((block, blockIndex) => {
    if (!block.coords.length) return;
    blockEls[blockIndex].addEventListener('click', () => {
      const own = markers.filter((m) => m.blockIndex === blockIndex);
      map.fitBounds(L.latLngBounds(own.map((m) => m.getLatLng())), { ...fitPadding(), maxZoom: 15 });
      select(markers.indexOf(own[0]));
    });
  });

  if (markers.length) {
    map.fitBounds(L.latLngBounds(markers.map((m) => m.getLatLng())), { ...fitPadding(), maxZoom: 15 });
  } else {
    map.setView([20, 0], 2);
  }

  // --- Expand / collapse the text window ---
  const win = $('text-window');
  const toggle = $('toggle');
  toggle.addEventListener('click', () => {
    const open = win.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('span').textContent = open ? 'Згорнути' : 'Розгорнути';
    if (selected >= 0) setTimeout(() => box.scrollTo({ top: blockEls[markers[selected].blockIndex].offsetTop }), 260);
  });

  // --- Copy link ---
  const copyBtn = $('copy-link');
  copyBtn.addEventListener('click', async () => {
    const label = copyBtn.querySelector('span');
    try {
      await navigator.clipboard.writeText(location.href);
      label.textContent = 'Лінк скопійовано';
    } catch {
      // Clipboard API needs HTTPS (or localhost); fall back to a prompt.
      window.prompt('Скопіювати цей лінк:', location.href);
    }
    setTimeout(() => { label.textContent = 'Скопіювати лінк'; }, 2000);
  });
}

// Map / Satellite switch. Satellite is Esri World Imagery (free, no API key)
// with Esri's boundaries-and-places layer on top so towns stay readable.
// The last choice is kept in localStorage; satellite is the default.
function addBaseLayers(map) {
  const esri = 'https://server.arcgisonline.com/ArcGIS/rest/services';
  const street = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  });
  const satellite = L.layerGroup([
    L.tileLayer(`${esri}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, {
      maxZoom: 19,
      attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics',
    }),
    L.tileLayer(`${esri}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19 }),
  ]);
  const layers = { Map: street, Satellite: satellite };

  let saved = null;
  try { saved = localStorage.getItem('baseLayer'); } catch { /* storage blocked */ }
  (layers[saved] || satellite).addTo(map);

  L.control.layers(layers, null, { position: 'bottomright', collapsed: false }).addTo(map);
  map.on('baselayerchange', (e) => {
    try { localStorage.setItem('baseLayer', e.name); } catch { /* storage blocked */ }
  });
}

// Keep markers out from under the text window and the top bar.
function fitPadding() {
  const wide = window.innerWidth > 700;
  return { paddingTopLeft: [wide ? 480 : 40, wide ? 100 : 140], paddingBottomRight: [60, wide ? 40 : 140] };
}
