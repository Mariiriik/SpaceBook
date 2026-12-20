import { detail } from './templates.js';
import { api } from '../services/api.js';
import { loadRefs } from '../services/refs.js';
import { fromTemplate, $, TYPE_NAMES, rub, el } from './ui.js';

export async function detailView(ctx) {
  const id = ctx.params.id;
  // если такого id нет — роутер покажет 404, если упала сеть — покажет «ошибка загрузки»
  const [space, refs] = await Promise.all([api.space(id), loadRefs()]);
  if (ctx.isStale()) return;

  ctx.app.replaceChildren(fromTemplate(detail));
  ctx.setTitle(space.name);
  $(ctx.app, 'h1').textContent = space.name;
  $(ctx.app, '.thumb').textContent = TYPE_NAMES[space.type] || 'Помещение';
  $(ctx.app, '#space-description').textContent = space.description;
  $(ctx.app, '#space-capacity').textContent = `До ${space.capacity} участников`;
  $(ctx.app, '#space-rate').textContent = `${rub(space.hourlyRate)} / час`;
  $(ctx.app, '#start-booking').href = `/booking/${space.id}/1`;

  const names = refs.services.filter(s => space.services.includes(s.id)).map(s => `${s.name} (+${rub(s.price)})`);
  const p = el('p', 'muted', names.length ? `Доступные услуги: ${names.join(', ')}` : 'Дополнительные услуги недоступны');
  $(ctx.app, '#space-capacity').after(p);
}
