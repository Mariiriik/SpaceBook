import { history } from './templates.js';
import { api } from '../services/api.js';
import { loadRefs } from '../services/refs.js';
import { fromTemplate, $, el, rub, range, dateLabel } from './ui.js';

// «Мои бронирования» — это только те, что созданы нами (seed: false)
export async function historyView(ctx) {
  const [all, refs] = await Promise.all([api.bookings(), loadRefs()]);
  if (ctx.isStale()) return;
  ctx.app.replaceChildren(fromTemplate(history));
  ctx.setTitle('Мои бронирования');

  const mine = all.filter(b => !b.seed).sort((a, b) => b.id - a.id);
  const list = $(ctx.app, '#bookings-list');
  if (!mine.length) {
    list.replaceChildren(el('p', 'notice', 'Пока нет созданных бронирований. Выберите помещение в каталоге.'));
    return;
  }
  for (const b of mine) {
    const room = refs.spaces.find(s => s.id === b.spaceId);
    const item = el('article', 'panel stack');
    const h = el('h2', '', `${room ? room.name : `Помещение ${b.spaceId}`} • № ${b.id}`);
    const link = el('a', '', 'Открыть');
    link.href = `/confirmation/${b.id}`;
    link.dataset.route = '';
    item.append(h, el('p', '', `${dateLabel(b.date)} · ${range(b.startHour, b.hours)} · ${rub(b.total)}`), link);
    list.append(item);
  }
}
