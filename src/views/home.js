import { home } from './templates.js';
import { fromTemplate } from './ui.js';

export function homeView(ctx) {
  ctx.app.replaceChildren(fromTemplate(home));
  ctx.setTitle('Главная');
}
