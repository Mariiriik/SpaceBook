// Тут чистая функция: она ничего не знает про DOM, localStorage и запросы,
// только получает данные и считает цену.
// аренда = ставка × часы × коэффициент (в выходные 1.2, в будни 1)
// скидка = 10% от аренды, если часов 4 и больше
// итог = округлить(аренда − скидка + услуги), округляем только в самом конце
export function isWeekend(date) {
  const d = new Date(`${date}T12:00:00`);   // берём полдень, иначе дата может съехать из-за UTC
  return !Number.isNaN(+d) && [0, 6].includes(d.getDay());
}

export function calculatePrice(room, draft, services, tariffs) {
  const empty = { total: null, rent: null, discount: 0, extras: 0, weekend: false, preliminary: false };
  if (!room || !Number.isInteger(draft.hours) || draft.hours < 1) return empty;

  const dateKnown = /^\d{4}-\d{2}-\d{2}$/.test(draft.date) && !Number.isNaN(+new Date(`${draft.date}T12:00:00`));
  const weekend = dateKnown && isWeekend(draft.date);
  const factor = weekend ? tariffs.weekendFactor : 1;

  const base = room.hourlyRate * draft.hours;
  const rent = base * factor;
  const discount = draft.hours >= tariffs.discountFromHours ? rent * tariffs.discountRate : 0;
  const extras = services
    .filter(s => draft.serviceIds.includes(s.id))
    .reduce((sum, s) => sum + s.price, 0);

  return {
    base,
    rent: Math.round(rent),
    discount: Math.round(discount),
    extras,
    weekend,
    preliminary: !dateKnown,                 // если даты ещё нет, считаем как будний день (предварительно)
    total: Math.round(rent - discount + extras),
  };
}
