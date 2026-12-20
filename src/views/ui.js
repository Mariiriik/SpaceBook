// Небольшие помощники для экранов. Данные с сервера вставляем через textContent, чтобы не было XSS.
export const TYPE_NAMES = { desk: 'Рабочее место', meeting: 'Переговорная', office: 'Кабинет', hall: 'Конференц-зал' };

export const rub = n => `${new Intl.NumberFormat('ru-RU').format(n)} ₽`;
export const hh = h => `${String(h).padStart(2, '0')}:00`;
export const range = (start, hours) => `${hh(start)}–${hh(start + hours)}`;

export function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

export function fromTemplate(html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  return t.content;
}

export const $ = (root, sel) => root.querySelector(sel);

// быстро создаёт элемент с текстом: el('p', 'muted', 'текст')
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// если у ошибки нет статуса, значит это сеть (fetch упал)
export const isNetworkError = e => !e.status;

export function dateLabel(date) {
  const d = new Date(`${date}T12:00:00`);
  return Number.isNaN(+d) ? date : d.toLocaleDateString('ru-RU', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}
