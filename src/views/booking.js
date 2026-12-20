import { booking, step1, step2, step3, step4 } from './templates.js';
import { api } from '../services/api.js';
import { loadRefs, refreshMeta } from '../services/refs.js';
import { NotFoundError } from '../router.js';
import { loadDraft, saveDraft, updateDraft, resetDraft, changeRoom, isStorageBroken } from '../state/draft.js';
import { calculatePrice } from '../domain/pricing.js';
import { validateStep, validateDraft } from '../domain/validation.js';
import { overlaps, findFreeStart } from '../domain/intervals.js';
import { fromTemplate, $, el, rub, hh, range, dateLabel, plural } from './ui.js';

const STEP_TEMPLATES = { 1: step1, 2: step2, 3: step3, 4: step4 };
let flash = null;      // сообщение которое покажем один раз после перехода (например после 409)
let pending = false;   // пока идёт POST, второй раз нажать «Подтвердить» нельзя

const num = v => (v === '' ? NaN : Number(v));

export async function bookingView(ctx) {
  const id = ctx.params.id;
  const step = ctx.params.step;
  if (step < 1 || step > 4) throw new NotFoundError();

  const refs = await loadRefs();
  const meta = await refreshMeta();             // сегодняшнюю дату берём с сервера
  if (ctx.isStale()) return;
  const { tariffs, services, spaces } = refs;

  let room = spaces.find(s => s.id === id);
  if (!room) throw new NotFoundError('Помещение не найдено');

  // если в черновике другая комната (или он пустой), то подгоняем под текущую, а не берём как есть
  let draft = loadDraft();
  if (draft.spaceId !== id || draft.serviceIds.some(s => !room.services.includes(s))) {
    draft = saveDraft(changeRoom(draft, room));
  }

  // guard: на шаг N нельзя зайти, пока не заполнены шаги до него — кидаем на первый неполный
  for (let k = 1; k < step; k++) {
    if (!validateStep(k, draft, room, meta, tariffs).valid) {
      return ctx.navigate(`/booking/${id}/${k}`, { replace: true });
    }
  }

  // ---- рисуем каркас страницы ----
  ctx.app.replaceChildren(fromTemplate(booking));
  ctx.setTitle(`Шаг ${step} из 4 — Бронирование`);
  const form = $(ctx.app, '#booking-form');
  const content = $(ctx.app, '#step-content');
  const formError = $(ctx.app, '#form-error');
  const nextBtn = $(ctx.app, '#next-step');
  content.replaceChildren(fromTemplate(STEP_TEMPLATES[step]));

  ctx.app.querySelectorAll('.steps li').forEach(li => {
    const n = Number(li.dataset.step);
    if (n === step) li.setAttribute('aria-current', 'step');
    if (n < step) li.classList.add('done');
  });
  nextBtn.textContent = step === 4 ? 'Подтвердить' : 'Продолжить';

  const heading = $(content, 'h2');
  heading.tabIndex = -1;
  ctx.focus = heading;                         // при смене шага ставим фокус на заголовок шага (для клавиатуры)

  if (isStorageBroken()) {
    form.prepend(el('p', 'notice', 'Браузер не разрешает сохранять черновик: данные останутся только до перезагрузки страницы.'));
  }
  if (flash) { showFormError(flash.text); flash = null; }

  // ---- блок справа с ценой ----
  // считаем цену и рисуем правый блок, вызываем при каждом изменении
  function renderSummary() {
    const price = calculatePrice(room, draft, services, tariffs);
    const box = $(ctx.app, '#summary');
    const lines = [el('p', '', room.name), el('p', 'muted', `${rub(room.hourlyRate)} / час`)];
    if (step >= 2) {
      if (draft.date) lines.push(el('p', '', `${dateLabel(draft.date)}`));
      if (Number.isInteger(draft.startHour) && Number.isInteger(draft.hours)) lines.push(el('p', '', `${range(draft.startHour, draft.hours)} · участников: ${Number.isInteger(draft.people) ? draft.people : '—'}`));
    }
    if (price.total !== null) {
      lines.push(el('p', '', `Аренда: ${rub(price.rent)}${price.weekend ? ' (выходной +20%)' : ''}`));
      lines.push(el('p', '', `Услуги: ${rub(price.extras)}`));
      lines.push(el('p', '', `Скидка: ${rub(price.discount)}`));
      if (price.preliminary) lines.push(el('p', 'muted', 'Предварительно: дата не выбрана, расчёт как для будних дней.'));
    }
    box.replaceChildren(...lines);
    $(ctx.app, '#total').textContent = price.total === null ? '— ₽' : `Итого: ${rub(price.total)}`;
  }

  // ---- показ ошибок у полей ----
  function showFormError(text, linkHref, linkText) {
    formError.replaceChildren(document.createTextNode(text));
    if (linkHref) {
      const a = el('a', '', linkText); a.href = linkHref; a.dataset.route = '';
      formError.append(' ', a);
    }
  }
  function clearErrors() {
    formError.textContent = '';
    form.querySelectorAll('.field-error').forEach(n => n.remove());
    form.querySelectorAll('[aria-invalid]').forEach(n => { n.removeAttribute('aria-invalid'); n.removeAttribute('aria-describedby'); });
  }
  function showErrors(errors) {
    clearErrors();
    let first = null;
    for (const [name, message] of Object.entries(errors)) {
      const control = form.elements[name];
      if (control && control.nodeType === 1) {            // обычное поле — ошибку пишем под ним
        const msg = el('span', 'error field-error', message);
        msg.id = `err-${name}`;
        control.after(msg);
        control.setAttribute('aria-invalid', 'true');
        control.setAttribute('aria-describedby', msg.id);
        first = first || control;
      } else {                                            // это не поле (например услуги), пишем ошибку в конце шага
        const msg = el('p', 'error field-error', message);
        content.append(msg);
      }
    }
    showFormError('Исправьте ошибки в форме.');
    if (first) first.focus();
  }

  // ---- что происходит на каждом шаге ----
  if (step === 1) {
    const select = $(content, '#space-select');
    const info = el('p', 'muted');
    select.after(info);
    for (const s of spaces) {
      const o = el('option', '', `${s.name} — ${rub(s.hourlyRate)}/час`);
      o.value = s.id;
      select.append(o);
    }
    const showInfo = () => { info.textContent = `Вместимость: до ${room.capacity} чел.`; };
    select.value = room.id;
    showInfo();
    select.addEventListener('change', () => {
      room = spaces.find(s => s.id === Number(select.value));
      draft = saveDraft(changeRoom(draft, room));        // ненужные услуги убираем
      history.replaceState(null, '', `/booking/${room.id}/1`);   // меняем id комнаты в адресе, но без новой записи в истории
      showInfo();
      clearErrors();
      renderSummary();
    });
  }

  if (step === 2) {
    const f = form.elements;
    f.date.min = meta.today;
    f.people.max = room.capacity;
    f.date.value = draft.date;
    f.startHour.value = draft.startHour;
    f.hours.value = draft.hours;
    f.people.value = draft.people;
    const busy = el('p', 'muted');
    busy.id = 'occupied';
    busy.setAttribute('aria-live', 'polite');
    content.firstElementChild.append(busy);

    // занятое время на выбранную дату, только для подсказки, сервер всё равно проверит сам
    let occupied = [];
    let busyRequest = 0;
    const renderBusy = () => {
      if (!occupied.length) { busy.replaceChildren(document.createTextNode(draft.date ? 'На эту дату занятых интервалов нет.' : '')); return; }
      const list = occupied.map(o => range(o.startHour, o.hours)).join(', ');
      const text = el('span', '', `Занято в этот день: ${list}. `);
      const mine = { startHour: draft.startHour, hours: draft.hours };
      const parts = [text];
      if (Number.isInteger(mine.startHour) && Number.isInteger(mine.hours) && occupied.some(o => overlaps(mine, o))) {
        parts.push(el('strong', 'error', 'Выбранное время пересекается с занятым. '));
        const free = findFreeStart(occupied, mine.hours, tariffs.openHour, tariffs.closeHour);
        if (free !== null) {
          const b = el('button', 'secondary', `Подставить ${range(free, mine.hours)}`);
          b.type = 'button';
          b.addEventListener('click', () => {
            draft = updateDraft({ startHour: free });
            f.startHour.value = free;
            clearErrors(); renderSummary(); renderBusy();
          });
          parts.push(b);
        }
      }
      busy.replaceChildren(...parts);
    };
    async function loadBusy() {
      const my = ++busyRequest;
      if (!draft.date || validateStep(2, { ...draft, startHour: 9, hours: 1, people: 1 }, room, meta, tariffs).errors.date) { occupied = []; busy.textContent = ''; return; }
      try {
        const data = await api.bookings({ spaceId: room.id, date: draft.date });
        if (my !== busyRequest || ctx.isStale()) return;
        occupied = data;
        renderBusy();
      } catch {
        if (my === busyRequest) busy.textContent = 'Не удалось получить занятые интервалы — сервер проверит время при подтверждении.';
      }
    }

    // когда пользователь что-то вводит, сразу сохраняем в черновик и пересчитываем цену
    form.addEventListener('input', e => {
      const name = e.target.name;
      if (!['date', 'startHour', 'hours', 'people'].includes(name)) return;
      draft = updateDraft({ [name]: name === 'date' ? e.target.value : num(e.target.value) });
      e.target.removeAttribute('aria-invalid');
      $(content, `#err-${name}`)?.remove();
      renderSummary();
      if (name === 'date') loadBusy(); else renderBusy();
    });
    loadBusy();
  }

  if (step === 3) {
    const box = $(content, '#service-options');
    const allowed = services.filter(s => room.services.includes(s.id));
    if (!allowed.length) box.append(el('p', 'muted', 'Для этого помещения дополнительные услуги недоступны.'));
    for (const s of allowed) {
      const label = el('label', 'check');
      const input = el('input');
      input.type = 'checkbox'; input.name = 'serviceIds'; input.value = s.id;
      input.checked = draft.serviceIds.includes(s.id);
      label.append(input, document.createTextNode(`${s.name} +${rub(s.price)}`));
      box.append(label);
    }
    // собираем отмеченные услуги и сохраняем
    box.addEventListener('change', () => {
      const ids = [...box.querySelectorAll('input:checked')].map(i => i.value);
      draft = updateDraft({ serviceIds: ids });
      renderSummary();
    });
  }

  if (step === 4) {
    const review = $(content, '#review');
    const names = services.filter(s => draft.serviceIds.includes(s.id)).map(s => `${s.name} • ${rub(s.price)}`);
    review.replaceChildren(
      el('p', '', room.name),
      el('p', '', `Дата: ${dateLabel(draft.date)}`),
      el('p', '', `${range(draft.startHour, draft.hours)} • ${draft.people} ${plural(draft.people, 'участник', 'участника', 'участников')}`),
      el('p', '', names.length ? `Услуги: ${names.join('; ')}` : 'Без дополнительных услуг'),
    );
  }

  renderSummary();

  // ---- кнопки ---- тут берём room.id, а не id из адреса, потому что комнату можно сменить на шаге 1
  $(ctx.app, '#prev-step').addEventListener('click', () => {
    saveDraft(draft);                                    // при «Назад» данные не удаляются
    ctx.navigate(step === 1 ? `/spaces/${room.id}` : `/booking/${room.id}/${step - 1}`);
  });

  $(ctx.app, '#cancel-draft').addEventListener('click', () => {
    if (!window.confirm('Отменить оформление? Введённые данные будут удалены.')) return;
    resetDraft();                                        // стираем только наш черновик
    ctx.navigate('/spaces');
  });

  // кнопка «Продолжить» / «Подтвердить»
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (pending) return;
    const check = validateStep(step, draft, room, meta, tariffs);
    if (!check.valid) {
      // на шаге 4 ошибка значит что что-то не так в прошлых шагах, возвращаем туда
      if (step === 4) {
        flash = { text: 'Исправьте данные: ' + Object.values(check.errors)[0] };
        return ctx.navigate(`/booking/${room.id}/${check.firstInvalidStep}`);
      }
      return showErrors(check.errors);
    }
    clearErrors();
    saveDraft(draft);
    if (step < 4) return ctx.navigate(`/booking/${room.id}/${step + 1}`);
    await confirm();
  });

  // отправляем бронь на сервер
  async function confirm() {
    pending = true;
    nextBtn.disabled = true;
    nextBtn.textContent = 'Отправка…';
    // итоговую цену не отправляем, её сам считает сервер
    const payload = { spaceId: draft.spaceId, date: draft.date, startHour: draft.startHour, hours: draft.hours, people: draft.people, serviceIds: draft.serviceIds };
    try {
      const created = await api.createBooking(payload);   // успех (201)
      resetDraft();
      pending = false;
      await ctx.navigate(`/confirmation/${created.id}`);
    } catch (err) {
      pending = false;
      nextBtn.disabled = false;
      nextBtn.textContent = 'Подтвердить';
      saveDraft(draft);                                   // черновик сохраняем при любой ошибке, чтобы ничего не потерять
      if (err.status === 409) {                           // 409 — это время уже занято
        flash = { text: `${err.message}. Выберите другой интервал.` };
        return ctx.navigate(`/booking/${room.id}/2`);
      }
      if (err.status === 422 || err.status === 404) {     // 422 — нарушены правила, возвращаем на шаг где ошибка
        const back = /Помещени/.test(err.message) ? 1 : /услуг/i.test(err.message) ? 3 : 2;
        flash = { text: err.message };
        return ctx.navigate(`/booking/${room.id}/${back}`);
      }
      // сеть или 500: заново сами не отправляем, потому что бронь могла уже создаться
      showFormError(
        err.status ? `${err.message}.` : 'Нет связи с сервером. Данные сохранены.',
        '/my-bookings',
        'Проверьте «Мои бронирования», прежде чем отправлять повторно',
      );
    }
  }
}
