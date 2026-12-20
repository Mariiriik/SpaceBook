import {test,expect} from '@playwright/test';
test('Стартовая страница доступна',async({page})=>{await page.goto('/');await expect(page.getByRole('heading',{name:'Найдите место для продуктивной работы'})).toBeVisible();await expect(page.getByRole('link',{name:'Открыть каталог'})).toHaveAttribute('href','/spaces')});
// TODO: create booking.spec.js with at least two new E2E tests (not this example).
