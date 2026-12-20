import { confirmation } from './templates.js';
import { api } from '../services/api.js';
import { loadRefs } from '../services/refs.js';
import { fromTemplate, $, el, rub, range, dateLabel } from './ui.js';

// Бронь грузим с сервера по id, а не берём из памяти,
// так экран работает и после F5, и по прямой ссылке.
export async function confirmationView(ctx) {
  const [b, refs] = await Promise.all([api.booking(ctx.params.id), loadRefs()]); // если брони нет, будет наша 404
  if (ctx.isStale()) return;
  ctx.app.replaceChildren(fromTemplate(confirmation));
  ctx.setTitle(`Бронь № ${b.id}`);
  fillBooking($(ctx.app, '#booking-result'), b, refs);
  ctx.focus = $(ctx.app, 'h1');
  ctx.focus.tabIndex = -1;
}

export function fillBooking(box, b, refs) {
  const room = refs.spaces.find(s => s.id === b.spaceId);
  const names = refs.services.filter(s => b.serviceIds.includes(s.id)).map(s => s.name);
  box.replaceChildren(
    el('p', 'price', `Бронь № ${b.id} • ${rub(b.total)}`),
    el('p', '', `${room ? room.name : `Помещение ${b.spaceId}`} · ${range(b.startHour, b.hours)}`),
    el('p', '', `${dateLabel(b.date)} · участников: ${b.people}`),
    el('p', 'muted', names.length ? `Услуги: ${names.join(', ')}` : 'Без дополнительных услуг'),
  );
}
