// Свой роутер на History API, без библиотек (как в задании).
// Он только смотрит на адрес и решает какой экран показать,
// а сами данные и разметку рисует view.
// Что отсюда используем:
//   defineRoutes - задать список маршрутов
//   startRouter  - запустить (первый рендер, popstate, клики по ссылкам)
//   navigate     - перейти на адрес (pushState), с replace:true заменяет запись в истории

let routes = [];
let notFoundView = null;
let appEl = null;
let controller = null; // чтобы отменять запросы старого экрана
let token = 0;         // номер текущей отрисовки, чтобы старый ответ не перерисовал новый экран

export class NotFoundError extends Error {
  constructor(message = 'Страница не найдена') { super(message); this.status = 404; }
}

// превращаем '/spaces/:id' в регулярку, и запоминаем имена параметров (id, step)
function compile(path) {
  const names = [];
  const source = path.replace(/:([a-z]+)/gi, (_, name) => { names.push(name); return '(\\d+)'; });
  return { regex: new RegExp(`^${source}$`), names };
}

export function defineRoutes(table, notFound) {
  routes = table.map(r => ({ ...r, ...compile(r.path) }));
  notFoundView = notFound;
}

// ищем подходящий маршрут, если не нашли — вернём null (будет 404)
export function matchRoute(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  for (const route of routes) {
    const m = route.regex.exec(path);
    if (m) {
      const params = {};
      route.names.forEach((name, i) => { params[name] = Number(m[i + 1]); });
      return { route, params };
    }
  }
  return null;
}

// переход на новую страницу без перезагрузки
export function navigate(url, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  return render();
}

function setTitle(title) {
  document.title = title ? `${title} | SpaceBook` : 'SpaceBook';
}

// помечаем ссылку в шапке на которой сейчас находимся (aria-current)
function markActiveLinks() {
  const path = location.pathname;
  document.querySelectorAll('.site-header nav a').forEach(a => {
    const href = a.getAttribute('href');
    const active = path === href || path.startsWith(href + '/');
    if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

// главная функция: смотрит на адрес и рисует нужный экран
async function render() {
  const my = ++token;
  if (controller) controller.abort();
  controller = new AbortController();
  const ctx = {
    app: appEl,
    signal: controller.signal,
    query: new URLSearchParams(location.search),
    params: {},
    focus: null,                 // сюда view может положить элемент, на который нужен фокус
    isStale: () => my !== token,
    setTitle,
    navigate,
  };

  const found = matchRoute(location.pathname);
  ctx.params = found ? found.params : {};
  setTitle(found ? found.route.title : 'Страница не найдена');
  markActiveLinks();

  try {
    if (!found) throw new NotFoundError();
    await found.route.view(ctx);
  } catch (e) {
    if (ctx.isStale() || e.name === 'AbortError') return; // пока грузили, пользователь уже ушёл на другой экран — ничего не делаем
    if (e.status === 404) {
      setTitle('404');
      notFoundView(ctx);
    } else {
      showFailure(ctx, e);
    }
  }
  if (ctx.isStale()) return;
  window.scrollTo(0, 0);
  (ctx.focus || appEl).focus({ preventScroll: true });
}

// если упала сеть или сервер, это не 404, поэтому отдельное сообщение и кнопка «Повторить»
function showFailure(ctx, e) {
  const box = document.createElement('section');
  box.className = 'panel stack';
  const h = document.createElement('h1');
  h.textContent = 'Не удалось загрузить данные';
  const p = document.createElement('p');
  p.setAttribute('role', 'alert');
  p.textContent = e.status ? e.message : 'Нет связи с сервером. Проверьте подключение и повторите попытку.';
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = 'Повторить';
  b.addEventListener('click', () => render());
  box.append(h, p, b);
  ctx.app.replaceChildren(box);
  ctx.setTitle('Ошибка загрузки');
}

// ловим только обычный клик левой кнопкой по нашей ссылке [data-route],
// чтобы ctrl+клик, новая вкладка и внешние ссылки работали как обычно
function onClick(event) {
  const a = event.target.closest('a[data-route]');
  if (!a || event.defaultPrevented || event.button !== 0
      || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey
      || a.target || a.hasAttribute('download')) return;
  if (a.origin !== location.origin) return;
  event.preventDefault();
  navigate(a.pathname + a.search + a.hash);
}

export function startRouter(app) {
  appEl = app;
  document.addEventListener('click', onClick);
  window.addEventListener('popstate', () => render()); // кнопки назад/вперёд в браузере
  return render();                                      // рисуем экран при первом открытии
}
