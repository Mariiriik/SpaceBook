// Состояние мастера: один объект черновика, лежит в памяти и в localStorage.
// Храним только параметры, а цену каждый раз считаем заново.
export const DRAFT_KEY = 'spacebook:draft:v1';
const VERSION = 1;
export const emptyDraft = () => ({ spaceId: null, date: '', startHour: 9, hours: 1, people: 1, serviceIds: [] });

let current = null;          // сам черновик в памяти
let storageWarning = false;  // true если localStorage не работает

export const isStorageBroken = () => storageWarning;

// из localStorage может прийти что угодно, поэтому проверяем типы и берём только нужное
export function sanitize(raw) {
  const d = emptyDraft();
  if (!raw || typeof raw !== 'object') return d;
  if (Number.isInteger(raw.spaceId)) d.spaceId = raw.spaceId;
  if (typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)) d.date = raw.date;
  if (Number.isInteger(raw.startHour)) d.startHour = raw.startHour;
  if (Number.isInteger(raw.hours)) d.hours = raw.hours;
  if (Number.isInteger(raw.people)) d.people = raw.people;
  if (Array.isArray(raw.serviceIds)) d.serviceIds = [...new Set(raw.serviceIds.filter(s => typeof s === 'string'))];
  return d;
}

export function loadDraft() {
  if (current) return current;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    current = parsed && parsed.version === VERSION ? sanitize(parsed.data) : emptyDraft();
  } catch {
    current = emptyDraft();              // если JSON сломан или хранилище закрыто — просто начинаем с пустого
  }
  return current;
}

export function saveDraft(draft = current) {
  current = draft;
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ version: VERSION, data: draft }));
    storageWarning = false;
  } catch {
    storageWarning = true;               // тогда работаем только в памяти, после F5 черновик пропадёт
  }
  return draft;
}

export function updateDraft(patch) {
  return saveDraft({ ...loadDraft(), ...patch });
}

export function resetDraft() {
  current = emptyDraft();
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* если не получилось, не страшно */ }   // удаляем только свой ключ, а не весь localStorage
  return current;
}

// Если сменили помещение, оставляем только услуги которые для него подходят.
// Количество участников не трогаем, validateStep(2) сам скажет исправить, если не влезают.
export function changeRoom(draft, room) {
  return { ...draft, spaceId: room.id, serviceIds: draft.serviceIds.filter(id => room.services.includes(id)) };
}
