import { defineRoutes, startRouter } from './router.js';
import { homeView } from './views/home.js';
import { catalogView } from './views/catalog.js';
import { detailView } from './views/detail.js';
import { bookingView } from './views/booking.js';
import { confirmationView } from './views/confirmation.js';
import { historyView } from './views/history.js';
import { notFoundView } from './views/notFound.js';

// тут все маршруты: какой адрес — какой экран показываем
defineRoutes([
  { path: '/',                      title: 'Главная',            view: homeView },
  { path: '/spaces',                title: 'Каталог',            view: catalogView },
  { path: '/spaces/:id',            title: 'Помещение',          view: detailView },
  { path: '/booking/:id/:step',     title: 'Бронирование',       view: bookingView },
  { path: '/confirmation/:id',      title: 'Подтверждение',      view: confirmationView },
  { path: '/my-bookings',           title: 'Мои бронирования',   view: historyView },
], notFoundView);

startRouter(document.querySelector('#app'));
