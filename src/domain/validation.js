// Проверка каждого шага отдельно. Возвращает { valid, errors } где errors — это { поле: сообщение }.
// С DOM тут не работаем. tariffs нужны чтобы знать часы работы и сколько часов можно брать.
const FALLBACK = { openHour: 9, closeHour: 20, minHours: 1, maxHours: 8 };

export function isRealDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T12:00:00`);
  const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return !Number.isNaN(+d) && key === value;    // так 30 февраля не пройдёт
}

export function validateStep(step, draft, room, meta, tariffs = FALLBACK) {
  if (step === 4) return validateDraft(draft, room, meta, tariffs);
  const errors = {};

  if (step === 1) {
    if (!room) errors.spaceId = 'Выберите помещение';
  }

  if (step === 2) {
    if (!isRealDate(draft.date)) errors.date = 'Укажите корректную дату';
    else if (meta && draft.date < meta.today) errors.date = 'Дата не может быть в прошлом';

    const { startHour, hours, people } = draft;
    if (!Number.isInteger(startHour) || startHour < tariffs.openHour || startHour > tariffs.closeHour - tariffs.minHours)
      errors.startHour = `Начало — целый час от ${tariffs.openHour} до ${tariffs.closeHour - tariffs.minHours}`;
    if (!Number.isInteger(hours) || hours < tariffs.minHours || hours > tariffs.maxHours)
      errors.hours = `Длительность — целое число от ${tariffs.minHours} до ${tariffs.maxHours} ч`;
    if (!errors.startHour && !errors.hours && startHour + hours > tariffs.closeHour)
      errors.hours = `Бронь должна закончиться не позже ${tariffs.closeHour}:00`;

    if (!Number.isInteger(people) || people < 1) errors.people = 'Участников должно быть не меньше 1';
    else if (room && people > room.capacity) errors.people = `Вместимость помещения — до ${room.capacity}`;
  }

  if (step === 3) {
    const ids = draft.serviceIds || [];
    if (room && ids.some(id => !room.services.includes(id))) errors.serviceIds = 'Выбрана услуга, недоступная для этого помещения';
    else if (new Set(ids).size !== ids.length) errors.serviceIds = 'Услуги не должны повторяться';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}

// шаг 4 это просто проверка всех предыдущих шагов вместе
export function validateDraft(draft, room, meta, tariffs) {
  const errors = {};
  let firstInvalidStep = null;
  for (const step of [1, 2, 3]) {
    const r = validateStep(step, draft, room, meta, tariffs);
    Object.assign(errors, r.errors);
    if (!r.valid && firstInvalidStep === null) firstInvalidStep = step;
  }
  return { valid: firstInvalidStep === null, errors, firstInvalidStep };
}
