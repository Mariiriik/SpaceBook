// Помещения, услуги, тарифы и meta грузим один раз и запоминаем (кэш).
// Если запрос упал, кэш очищаем, чтобы «Повторить» сработало.
import { api } from './api.js';

let cache = null;

export function loadRefs() {
  if (!cache) {
    cache = Promise.all([api.spaces(), api.services(), api.tariffs(), api.meta()])
      .then(([spaces, services, tariffs, meta]) => ({ spaces, services, tariffs, meta }))
      .catch(e => { cache = null; throw e; });
  }
  return cache;
}

// дату «сегодня» берём заново, вдруг вкладка открыта с вчера
export async function refreshMeta() {
  const refs = await loadRefs();
  refs.meta = await api.meta();
  return refs.meta;
}
