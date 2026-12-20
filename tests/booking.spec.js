import { test, expect } from '@playwright/test';

// Общие функции для тестов. Тесты которые создают бронь берут свободное время,
// а сервер при запуске тестов стартует чистый (см. playwright.config.js).
async function weekday(request) {
  const meta = await (await request.get('/api/meta')).json();
  return meta.fixtureDates.weekday;
}

async function fillTime(page, { date, startHour, hours, people }) {
  await page.getByLabel('Дата').fill(date);
  await page.getByLabel('Начало (час)').fill(String(startHour));
  await page.getByLabel('Продолжительность (ч)').fill(String(hours));
  await page.getByLabel('Количество участников').fill(String(people));
}

test('T05: черновик восстанавливается после F5 на шаге 3', async ({ page, request }) => {
  const date = await weekday(request);
  await page.goto('/spaces/5');
  await page.getByRole('link', { name: 'Забронировать' }).click();
  await expect(page).toHaveURL('/booking/5/1');
  await page.getByRole('button', { name: 'Продолжить' }).click();

  await expect(page).toHaveURL('/booking/5/2');
  await fillTime(page, { date, startHour: 10, hours: 3, people: 1 });
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page).toHaveURL('/booking/5/3');

  await page.reload();                                   // обновляем страницу (F5)
  await expect(page).toHaveURL('/booking/5/3');
  await expect(page.getByRole('heading', { name: 'Дополнительные услуги' })).toBeVisible();
  await expect(page.locator('li[aria-current="step"]')).toContainText('3. Услуги');

  await page.getByRole('button', { name: 'Назад' }).click();   // после «Назад» данные должны остаться
  await expect(page.getByLabel('Дата')).toHaveValue(date);
  await expect(page.getByLabel('Начало (час)')).toHaveValue('10');
  await expect(page.getByLabel('Продолжительность (ч)')).toHaveValue('3');
});

test('T07 + guard: 19:00 + 2 ч и вчерашняя дата блокируют переход, шаг 4 по URL недоступен', async ({ page, request }) => {
  const date = await weekday(request);
  // заходим сразу на шаг 4 без данных — должно кинуть на шаг 2
  await page.goto('/booking/5/4');
  await expect(page).toHaveURL('/booking/5/2');

  await fillTime(page, { date, startHour: 19, hours: 2, people: 1 });
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByText('Бронь должна закончиться не позже 20:00')).toBeVisible();
  await expect(page).toHaveURL('/booking/5/2');

  const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() - 2);
  const past = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  await fillTime(page, { date: past, startHour: 9, hours: 2, people: 1 });
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByText('Дата не может быть в прошлом')).toBeVisible();
  await expect(page).toHaveURL('/booking/5/2');
});

test('T10: конфликт 409 — сообщение, шаг 2, данные сохранены', async ({ page, request }) => {
  const date = await weekday(request);
  await page.goto('/booking/2/1');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await fillTime(page, { date, startHour: 12, hours: 2, people: 2 });
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByRole('button', { name: 'Продолжить' }).click();   // на шаге 3 ничего не выбираем
  await expect(page).toHaveURL('/booking/2/4');

  const response = page.waitForResponse(r => r.url().endsWith('/api/bookings') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  expect((await response).status()).toBe(409);

  await expect(page).toHaveURL('/booking/2/2');
  await expect(page.getByRole('alert')).toContainText('Помещение уже занято');
  await expect(page.getByLabel('Начало (час)')).toHaveValue('12');       // черновик не пропал
  await expect(page.locator('#occupied')).toContainText('12:00–14:00');  // показывает занятое время
});

test('T11: успешная бронь — 201, подтверждение, история, черновик удалён', async ({ page, request }) => {
  const date = await weekday(request);
  await page.goto('/booking/6/1');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await fillTime(page, { date, startHour: 9, hours: 2, people: 2 });
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByLabel(/Проектор/).check();
  await expect(page.locator('#total')).toContainText(/2\s?900/);          // аренда 2400 + проектор 500
  await page.getByRole('button', { name: 'Продолжить' }).click();

  const response = page.waitForResponse(r => r.url().endsWith('/api/bookings') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  expect((await response).status()).toBe(201);

  await expect(page).toHaveURL(/\/confirmation\/\d+$/);
  await expect(page.getByRole('heading', { name: 'Бронирование оформлено' })).toBeVisible();
  await expect(page.locator('#booking-result')).toContainText(/2\s?900/);
  expect(await page.evaluate(() => localStorage.getItem('spacebook:draft:v1'))).toBeNull();

  await page.getByRole('link', { name: 'Мои бронирования' }).first().click();
  await expect(page.getByRole('heading', { name: /Переговорная «Центр»/ })).toBeVisible();
});

test('T14 + T03: повреждённый черновик не роняет приложение; неизвестные адреса — 404', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('spacebook:draft:v1', '{oops'));
  await page.goto('/booking/3/2');
  await expect(page.getByRole('heading', { name: 'Дата и время' })).toBeVisible();

  await page.goto('/unknown');
  await expect(page.getByRole('heading', { name: /404/ })).toBeVisible();
  await page.goto('/spaces/999');
  await expect(page.getByRole('heading', { name: /404/ })).toBeVisible();
});

test('T06: смена помещения на меньшее — URL обновлён, услуги сброшены, участники перепроверены', async ({ page, request }) => {
  const date = await weekday(request);
  await page.goto('/booking/2/1');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await fillTime(page, { date, startHour: 9, hours: 2, people: 4 });
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await page.getByLabel(/Проектор/).check();

  await page.goto('/booking/2/1');
  await page.getByLabel('Выбранное помещение').selectOption('3');       // кабинет, там максимум 2 человека
  await expect(page).toHaveURL('/booking/3/1');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page).toHaveURL('/booking/3/2');
  await expect(page.getByLabel('Количество участников')).toHaveValue('4');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByText('Вместимость помещения — до 2')).toBeVisible();   // надо исправить число участников

  await page.getByLabel('Количество участников').fill('2');
  await page.getByRole('button', { name: 'Продолжить' }).click();
  await expect(page.getByLabel(/Кофе-брейк/)).not.toBeChecked();
  await expect(page.getByLabel(/Проектор/)).toHaveCount(0);              // проектора у кабинета нет, значит услуга убралась
});
