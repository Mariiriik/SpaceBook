import { catalog, card } from './templates.js';
import { api } from '../services/api.js';
import { fromTemplate, $, TYPE_NAMES, rub, plural } from './ui.js';

export async function catalogView(ctx) {
  ctx.app.replaceChildren(fromTemplate(catalog));
  ctx.setTitle('Каталог помещений');
  const status = $(ctx.app, '#catalog-status');
  status.textContent = 'Загрузка…';

  const spaces = await api.spaces();              // если ошибка, её поймает роутер и покажет отдельный экран
  if (ctx.isStale()) return;
  status.textContent = '';

  $(ctx.app, '#catalog-count').textContent = `${spaces.length} ${plural(spaces.length, 'помещение', 'помещения', 'помещений')} • актуальные тарифы`;
  if (!spaces.length) { status.textContent = 'Помещений пока нет.'; return; }

  const list = $(ctx.app, '#space-list');
  for (const s of spaces) {
    const c = card();
    $(c, '.thumb').textContent = TYPE_NAMES[s.type] || 'Помещение';
    $(c, 'h2').textContent = s.name;
    $(c, '.muted').textContent = `До ${s.capacity} чел.`;
    $(c, '.price').textContent = `${rub(s.hourlyRate)}/час`;
    const a = $(c, 'a');
    a.href = `/spaces/${s.id}`;
    a.setAttribute('aria-label', `Подробнее: ${s.name}`);
    list.append(c);
  }
}
