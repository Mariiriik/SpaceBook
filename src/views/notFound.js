import { notFound } from './templates.js';
import { fromTemplate } from './ui.js';

// 404 показываем и для неизвестного адреса, и когда нет такого помещения/брони
export function notFoundView(ctx) {
  ctx.app.replaceChildren(fromTemplate(notFound));
  ctx.setTitle('404 — Страница не найдена');
}
