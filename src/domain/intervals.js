// Интервалы полуоткрытые [начало, конец): 9–11 и 11–12 не пересекаются, а 11–13 и 12–14 пересекаются
export const overlaps = (a, b) => a.startHour < b.startHour + b.hours && b.startHour < a.startHour + a.hours;

// ищем первый час, с которого можно взять нужное число часов (если нет — null)
export function findFreeStart(occupied, hours, openHour, closeHour) {
  for (let start = openHour; start + hours <= closeHour; start++) {
    if (!occupied.some(o => overlaps({ startHour: start, hours }, o))) return start;
  }
  return null;
}
