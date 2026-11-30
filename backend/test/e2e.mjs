// Сквозная проверка SquadGo против запущенного Docker-стека (через Nginx).
// Запуск: node test/e2e.mjs   (API по умолчанию http://localhost:3000/api)
import { execSync } from 'node:child_process';
import { io } from 'socket.io-client';

const API = process.env.API_URL ?? 'http://localhost:3000/api';
const ORIGIN = API.replace(/\/api$/, '');
let passed = 0;
const failures = [];

async function call(method, path, body, token) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(name);
    console.log(`  ✗ ${name}${detail ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, timeout = 20_000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const v = await fn();
    if (v) return v;
    await sleep(500);
  }
  return null;
}

const psql = (sql) => execSync(`docker exec squadgo-postgres psql -U squadgo -d squadgo -tAc "${sql.replace(/"/g, '\\"')}"`, { encoding: 'utf8' }).trim();
const promote = (jobId) =>
  execSync(`docker exec squadgo-worker node -e "import('bullmq').then(async ({Queue})=>{const q=new Queue('games',{connection:{host:'redis',port:6379}});const j=await q.getJob('${jobId}');if(j)await j.promote().catch(()=>{});await q.close();})"`, { encoding: 'utf8' });

async function smsLogin(phone) {
  const r = await call('POST', '/auth/sms/request', { phone });
  if (r.status !== 200) throw new Error(`sms request ${phone}: ${JSON.stringify(r.data)}`);
  const v = await call('POST', '/auth/sms/verify', { phone, code: r.data.devCode });
  return v.data;
}

async function emailLogin(email) {
  return (await call('POST', '/auth/email/login', { email, password: 'Password123!' })).data;
}

async function card(token, number = '4242424242424242') {
  const tk = await call('POST', '/test-gateway/tokenize', { number, expMonth: 12, expYear: 30, cvc: '123' });
  return call('POST', '/users/me/cards', { cardToken: tk.data.token }, token);
}

async function publish(landlord, venueId, startInHours, durationH = 1.5) {
  const start = new Date(Date.now() + startInHours * 3600_000);
  start.setUTCSeconds(0, 0);
  const end = new Date(start.getTime() + durationH * 3600_000);
  return call('POST', `/venues/${venueId}/slots`, { startTime: start.toISOString(), endTime: end.toISOString(), pricePerHour: 20000 }, landlord);
}

async function main() {
  console.log(`SquadGo e2e → ${API}`);

  console.log('\nВход и регистрация (UC-01, FR-01, FR-02)');
  const health = await call('GET', '');
  check('API отвечает через Nginx', health.status === 200, health);
  const bad = await call('POST', '/auth/sms/request', { phone: '+7 495 123 45 67' });
  check('чужой номер отклонён (PHONE_INVALID)', bad.data?.code === 'PHONE_INVALID', bad.data);

  // Номера в сценарии запрашивают код несколько раз — пауза перед повторной отправкой 1 с вместо 60.
  const adminEarly = await emailLogin('admin@squadgo.local');
  await call('PUT', '/admin/settings/sms_resend_sec', { value: '1' }, adminEarly.accessToken);
  const player = await smsLogin('+77020000003');
  check('вход по SMS-коду существующего игрока', player?.status === 'signed_in' && player.user.role === 'PLAYER', player);
  const wrong = await call('POST', '/auth/sms/request', { phone: '+77020000004' });
  const wrongVerify = await call('POST', '/auth/sms/verify', { phone: '+77020000004', code: wrong.data.devCode === '0000' ? '1111' : '0000' });
  check('неверный код → SMS_CODE_WRONG', wrongVerify.data?.code === 'SMS_CODE_WRONG', wrongVerify.data);
  const tooSoon = await call('POST', '/auth/sms/request', { phone: '+77020000004' });
  check('повторная отправка раньше паузы → 429 (S-01)', tooSoon.status === 429, tooSoon.data);
  const daniyar = (await call('POST', '/auth/sms/verify', { phone: '+77020000004', code: wrong.data.devCode })).data;
  check('после ошибки верный код принимается', daniyar?.status === 'signed_in', daniyar);

  const landlord = await emailLogin('landlord@squadgo.local');
  const admin = await emailLogin('admin@squadgo.local');
  check('вход по email и паролю (арендодатель, администратор)', landlord?.user?.role === 'LANDLORD' && admin?.user?.role === 'ADMIN');
  const badPass = await call('POST', '/auth/email/login', { email: 'landlord@squadgo.local', password: 'nope' });
  check('неверный пароль → 401 CREDENTIALS_INVALID', badPass.status === 401 && badPass.data.code === 'CREDENTIALS_INVALID');

  const phone = `+7705${String(Date.now()).slice(-7)}`;
  const req = await call('POST', '/auth/sms/request', { phone });
  check('новый номер — isNewUser', req.data?.isNewUser === true, req.data);
  const ver = await call('POST', '/auth/sms/verify', { phone, code: req.data.devCode });
  check('новый номер → registration_required', ver.data?.status === 'registration_required', ver.data);
  const noConsent = await call('POST', '/auth/sms/register', { registrationToken: ver.data.registrationToken, name: 'Тест', role: 'PLAYER', language: 'kk', consent: false });
  check('без согласия регистрация невозможна (NFR-11)', noConsent.status === 400, noConsent.data);
  const reg = await call('POST', '/auth/sms/register', { registrationToken: ver.data.registrationToken, name: 'Тимур Тест', role: 'PLAYER', language: 'kk', consent: true });
  check('регистрация по SMS: роль, язык kk, consent_at', reg.data?.user?.language === 'kk' && reg.data.user.consentAt, reg.data);
  const organizer = reg.data;

  const email = `e2e${Date.now()}@squadgo.local`;
  const emailReg = await call('POST', '/auth/email/register', { email, password: 'Password123!', name: 'Email Игрок', role: 'PLAYER', language: 'ru', consent: true });
  check('регистрация по email', emailReg.status === 201 && emailReg.data.user.email === email, emailReg.data);
  const dup = await call('POST', '/auth/email/register', { email, password: 'Password123!', name: 'Дубль', role: 'PLAYER', language: 'ru', consent: true });
  check('повторный email → 409 EMAIL_TAKEN', dup.data?.code === 'EMAIL_TAKEN', dup.data);
  const refreshed = await call('POST', '/auth/refresh', { refreshToken: emailReg.data.refreshToken });
  const reused = await call('POST', '/auth/refresh', { refreshToken: emailReg.data.refreshToken });
  check('refresh-токен меняется и старый недействителен', refreshed.status === 200 && reused.status === 401);

  console.log('\nПрава и приватность (S-05, NFR-07)');
  const noAuth = await call('GET', '/users/me');
  check('без токена → 401', noAuth.status === 401);
  const playerAdmin = await call('GET', '/admin/stats', undefined, player.accessToken);
  check('игрок не попадает в админ-панель → 403', playerAdmin.status === 403);
  const pub = await call('GET', `/users/${landlord.user.id}`, undefined, player.accessToken);
  check('публичный профиль без телефона и email', pub.status === 200 && !('phone' in pub.data) && !('email' in pub.data), pub.data);

  console.log('\nКарта и шлюз (S-02, NFR-02)');
  const noCardGame = await call('POST', '/matches', { venueSlotId: 1, sportId: 1, seatsTotal: 3, pricePerSeat: 1000 }, organizer.accessToken);
  check('без карты игра не создаётся (CARD_REQUIRED)', noCardGame.data?.code === 'CARD_REQUIRED', noCardGame.data);
  const luhnBad = await call('POST', '/test-gateway/tokenize', { number: '4242424242424241', expMonth: 12, expYear: 30, cvc: '123' });
  check('неверный номер карты отклонён шлюзом', luhnBad.status === 400);
  const attached = await card(organizer.accessToken);
  check('карта привязана по токену, в ответе только last4', attached.status === 201 && attached.data.last4 === '4242' && !('cardToken' in attached.data), attached.data);
  const columns = psql(`select string_agg(column_name, ',') from information_schema.columns where table_name='PaymentCard'`);
  check('в таблице PaymentCard нет PAN и CVV (NFR-02)', !/pan|cvv|number/.test(columns), columns);

  console.log('\nПлощадка и часы (S-06, UC-06, FR-10, FR-21)');
  const dict = (await call('GET', '/dictionaries')).data;
  check('справочники на ru и kk (NFR-06)', dict.districts.length >= 8 && dict.sports[0].nameKk, dict.sports[0]);
  const venue = await call('POST', '/venues', { name: `E2E Арена ${Date.now() % 10000}`, address: 'ул. Тестовая, 1', districtId: dict.districts[2].id }, landlord.accessToken);
  check('арендодатель создаёт площадку', venue.status === 201, venue.data);
  const playerVenue = await call('POST', '/venues', { name: 'Чужая', address: 'Адрес 1', districtId: 1 }, player.accessToken);
  check('игрок не может создать площадку → 403', playerVenue.status === 403);
  const slotA = await publish(landlord.accessToken, venue.data.id, 26);
  check('часы опубликованы', slotA.status === 201 && slotA.data.status === 'PUBLISHED', slotA.data);
  const overlap = await publish(landlord.accessToken, venue.data.id, 26.5);
  check('пересечение часов → 409 SLOT_OVERLAP', overlap.status === 409 && overlap.data.code === 'SLOT_OVERLAP', overlap.data);

  console.log('\nСоздание игры (UC-03, FR-03, FR-14, FR-17, FR-18)');
  const minGt = await call('POST', '/matches', { venueSlotId: slotA.data.id, sportId: 1, seatsTotal: 3, minPlayers: 5, pricePerSeat: 1000 }, organizer.accessToken);
  check('минимум больше мест → 400 MIN_GT_SEATS', minGt.data?.code === 'MIN_GT_SEATS', minGt.data);
  const soonSlot = await publish(landlord.accessToken, venue.data.id, 2, 1);
  const tooSoonGame = await call('POST', '/matches', { venueSlotId: soonSlot.data.id, sportId: 1, seatsTotal: 3, pricePerSeat: 1000 }, organizer.accessToken);
  check('меньше 4 часов до начала → TOO_SOON', tooSoonGame.data?.code === 'TOO_SOON', tooSoonGame.data);
  const lateSlot = await publish(landlord.accessToken, venue.data.id, 24 * 9, 1);
  const lateGame = await call('POST', '/matches', { venueSlotId: lateSlot.data.id, sportId: 1, seatsTotal: 3, pricePerSeat: 1000 }, organizer.accessToken);
  check('позже срока холда → TOO_LATE', lateGame.data?.code === 'TOO_LATE', lateGame.data);
  const game = await call('POST', '/matches', { venueSlotId: slotA.data.id, sportId: 1, seatsTotal: 3, minPlayers: 2, pricePerSeat: 1000 }, organizer.accessToken);
  check('игра создана: «Сбор открыт», место Организатора заморожено, свободно N−1', game.status === 201 && game.data.status === 'OPEN' && game.data.seatsTaken === 1 && game.data.seatsFree === 2 && game.data.myBooking?.status === 'HELD', game.data);
  const gid = game.data.id;
  const slotTaken = await call('POST', '/matches', { venueSlotId: slotA.data.id, sportId: 1, seatsTotal: 3, pricePerSeat: 1000 }, player.accessToken);
  check('те же часы второй раз → SLOT_TAKEN (FR-21)', slotTaken.data?.code === 'SLOT_TAKEN', slotTaken.data);
  const feed = await call('GET', `/matches?sportId=1&districtId=${dict.districts[2].id}`);
  check('игра в ленте с фильтром по спорту и району (FR-04)', feed.data.some((g) => g.id === gid), feed.data.length);
  const ownCity = await call('GET', `/matches?city=${encodeURIComponent(dict.districts[2].cityRu)}`);
  const otherCity = dict.cities.find((c) => c.key !== dict.districts[2].cityRu);
  const foreign = await call('GET', `/matches?city=${encodeURIComponent(otherCity.key)}`);
  check('фильтр по городу: игра есть в своём городе и нет в другом', dict.cities.length >= 5 && ownCity.data.some((g) => g.id === gid) && !foreign.data.some((g) => g.id === gid), { own: ownCity.data.length, other: otherCity.key });
  const otherSport = await call('GET', '/matches?sportId=2');
  check('фильтр «Баскетбол» не показывает футбол', !otherSport.data.some((g) => g.id === gid));

  console.log('\nУдаление площадки');
  const busyDelete = await call('DELETE', `/venues/${venue.data.id}`, undefined, landlord.accessToken);
  check('площадку с предстоящей игрой удалить нельзя → 409 VENUE_HAS_GAMES', busyDelete.status === 409 && busyDelete.data.code === 'VENUE_HAS_GAMES', busyDelete.data);
  const spare = await call('POST', '/venues', { name: `E2E Удаляемая ${Date.now() % 10000}`, address: 'ул. Тестовая, 2', districtId: dict.districts[2].id }, landlord.accessToken);
  const spareSlot = await publish(landlord.accessToken, spare.data.id, 30);
  const strangerDelete = await call('DELETE', `/venues/${spare.data.id}`, undefined, player.accessToken);
  check('игрок не может удалить площадку → 403', strangerDelete.status === 403, strangerDelete.data);
  const del = await call('DELETE', `/venues/${spare.data.id}`, undefined, landlord.accessToken);
  const mineAfter = await call('GET', '/venues/mine', undefined, landlord.accessToken);
  const slotsAfter = await call('GET', '/slots/available');
  check(
    'свободная площадка удаляется: пропадает из «Мои площадки», её часы сняты с публикации',
    del.status === 200 && del.data.withdrawnSlots >= 1 && !mineAfter.data.some((v) => v.id === spare.data.id) && !slotsAfter.data.some((s) => s.id === spareSlot.data.id),
    del.data,
  );
  const goneVenue = await call('GET', `/venues/${spare.data.id}`);
  check('удалённая площадка → 404', goneVenue.status === 404, goneVenue.status);

  console.log('\nБронь (UC-04, UC-10, UC-11, FR-05, FR-06, FR-12)');
  const ruslan = await emailLogin('ruslan@squadgo.local');
  const poor = await call('POST', `/matches/${gid}/book`, undefined, ruslan.accessToken);
  check('нет средств → 402 INSUFFICIENT_FUNDS, бронь не создана', poor.status === 402 && poor.data.code === 'INSUFFICIENT_FUNDS', poor.data);
  const afterPoor = (await call('GET', `/matches/${gid}`)).data;
  check('счётчик мест не изменился после отказа', afterPoor.seatsTaken === 1, afterPoor);
  const b1 = await call('POST', `/matches/${gid}/book`, undefined, player.accessToken);
  check('бронь: «Заморожен», мест на 1 меньше', b1.status === 201 && b1.data.myBooking.status === 'HELD' && b1.data.seatsFree === 1, b1.data);
  const twice = await call('POST', `/matches/${gid}/book`, undefined, player.accessToken);
  check('повторная бронь → ALREADY_BOOKED (FR-12)', twice.data?.code === 'ALREADY_BOOKED', twice.data);
  const orgLeave = await call('DELETE', `/matches/${gid}/book`, undefined, organizer.accessToken);
  check('Организатор не может отменить свою бронь', orgLeave.data?.code === 'ORGANIZER_CANNOT_LEAVE', orgLeave.data);

  console.log('\nЧат (UC-05, FR-09, NFR-03)');
  const outsider = await call('GET', `/matches/${gid}/messages`, undefined, daniyar.accessToken);
  check('без брони чат закрыт → 403 CHAT_FORBIDDEN', outsider.data?.code === 'CHAT_FORBIDDEN', outsider.data);
  const socket = io(ORIGIN, { path: '/chat', auth: { token: organizer.accessToken }, transports: ['websocket'] });
  const joined = await new Promise((resolve) => {
    socket.on('connect', () => socket.emit('join', { gameId: gid }, resolve));
    socket.on('connect_error', (e) => resolve({ ok: false, error: e.message }));
    setTimeout(() => resolve({ ok: false, error: 'timeout' }), 8000);
  });
  check('WebSocket /chat: участник входит в комнату игры', joined.ok === true, joined);
  const received = new Promise((resolve) => { socket.on('message', resolve); setTimeout(() => resolve(null), 8000); });
  const sent = await call('POST', `/matches/${gid}/messages`, { text: 'Привет, команда!' }, player.accessToken);
  const live = await received;
  check('сообщение по REST доставлено в WebSocket через Redis', sent.status === 201 && live?.text === 'Привет, команда!', live);
  socket.close();

  console.log('\nCapture на последнем месте (UC-08, FR-07)');
  await card(daniyar.accessToken).catch(() => null);
  const b2 = await call('POST', `/matches/${gid}/book`, undefined, daniyar.accessToken);
  check('последнее место занято', b2.status === 201 && b2.data.seatsFree === 0, b2.data);
  const full = await waitFor(async () => {
    const g = (await call('GET', `/matches/${gid}`, undefined, player.accessToken)).data;
    return g.status === 'FULL' ? g : null;
  });
  check('воркер выполнил Capture: «Состав набран», бронь «Оплачен»', full?.myBooking?.status === 'PAID', full);
  const cancelPaid = await call('DELETE', `/matches/${gid}/book`, undefined, player.accessToken);
  check('после набора отмена брони недоступна (FR-13)', cancelPaid.status === 409, cancelPaid.data);
  const orgCancelFull = await call('DELETE', `/matches/${gid}`, undefined, organizer.accessToken);
  check('Организатор не отменяет игру после набора (FR-19)', orgCancelFull.data?.code === 'GAME_NOT_OPEN', orgCancelFull.data);

  console.log('\nОтмена площадкой с полным возвратом (Д-05, Д-10, FR-16, FR-22)');
  const withdraw = await call('DELETE', `/slots/${slotA.data.id}`, undefined, landlord.accessToken);
  check('арендодатель отменил занятые часы', withdraw.data?.cancelledGameId === gid, withdraw.data);
  const refunded = (await call('GET', `/matches/${gid}`, undefined, player.accessToken)).data;
  check('игра «Отменена» (landlord), бронь «Возвращён»', refunded.status === 'CANCELLED' && refunded.cancelReason === 'landlord' && refunded.myBooking.status === 'REFUNDED', refunded);
  const ops = (await call('GET', `/matches/${gid}/operations`, undefined, player.accessToken)).data.map((o) => o.type).join(',');
  check('журнал брони: HOLD → CAPTURE → REFUND (NFR-10)', ops === 'HOLD,CAPTURE,REFUND', ops);
  const notif = (await call('GET', '/notifications', undefined, player.accessToken)).data.map((n) => n.type);
  check('push: бронь, состав набран, игра отменена (FR-25)', ['booking_confirmed', 'game_full', 'game_cancelled'].every((x) => notif.includes(x)), notif.slice(0, 6));
  const kkNotif = (await call('GET', '/notifications', undefined, organizer.accessToken)).data[0];
  check('текст уведомления на языке пользователя (kk)', /[әғқңөұүһі]/i.test(kkNotif?.title ?? ''), kkNotif);
  let appendOnly = false;
  try {
    psql(`update "PaymentOperation" set amount = 1 where booking_id = ${full.myBooking.id}`);
  } catch {
    appendOnly = true;
  }
  check('UPDATE журнала платежей запрещён триггером (NFR-10)', appendOnly);

  console.log('\nОтмена Организатором, исключение (Д-01, Д-02, Д-03)');
  const slotB = await publish(landlord.accessToken, venue.data.id, 30);
  const g2 = (await call('POST', '/matches', { venueSlotId: slotB.data.id, sportId: 2, seatsTotal: 4, pricePerSeat: 1500 }, organizer.accessToken)).data;
  await call('POST', `/matches/${g2.id}/book`, undefined, player.accessToken);
  await call('POST', `/matches/${g2.id}/book`, undefined, daniyar.accessToken);
  const own = await call('DELETE', `/matches/${g2.id}/book`, undefined, daniyar.accessToken);
  check('своя отмена: «Отменён» (player), место освободилось', own.data?.myBooking?.status === 'CANCELLED' && own.data.myBooking.cancelReason === 'player' && own.data.seatsTaken === 2, own.data);
  const again = await call('POST', `/matches/${g2.id}/book`, undefined, daniyar.accessToken);
  check('после своей отмены можно занять место снова', again.data?.myBooking?.status === 'HELD', again.data);
  const kick = await call('POST', `/matches/${g2.id}/kick/${daniyar.user.id}`, undefined, organizer.accessToken);
  check('Организатор исключил участника', kick.status === 201 && !kick.data.some((p) => p.id === daniyar.user.id), kick.data);
  const rebook = await call('POST', `/matches/${g2.id}/book`, undefined, daniyar.accessToken);
  check('исключённый не может занять место снова → EXCLUDED (FR-20)', rebook.data?.code === 'EXCLUDED', rebook.data);
  const notOrg = await call('DELETE', `/matches/${g2.id}`, undefined, player.accessToken);
  check('чужую игру отменить нельзя → 403', notOrg.status === 403);
  const orgCancel = await call('DELETE', `/matches/${g2.id}`, undefined, organizer.accessToken);
  check('Организатор отменил игру: Void, бронь «Отменён»', orgCancel.data?.status === 'CANCELLED' && orgCancel.data.cancelReason === 'organizer', orgCancel.data);
  const g2ops = (await call('GET', `/matches/${g2.id}/operations`, undefined, player.accessToken)).data.map((o) => o.type).join(',');
  check('до списания — Void, не Refund', g2ops === 'HOLD,VOID', g2ops);
  const slotFree = (await call('GET', `/venues/${venue.data.id}/slots?days=3`, undefined, landlord.accessToken)).data.find((s) => s.id === slotB.data.id);
  check('часы снова «Опубликован» после отмены игры', slotFree?.status === 'PUBLISHED', slotFree);

  console.log('\nТаймер за 3 часа (UC-09, FR-08, FR-14)');
  const slotC = await publish(landlord.accessToken, venue.data.id, 5);
  await call('PUT', '/admin/settings/deadline_hours', { value: '6' }, admin.accessToken); // дедлайн уже прошёл → задание сразу
  const g3 = (await call('POST', '/matches', { venueSlotId: slotC.data.id, sportId: 3, seatsTotal: 6, minPlayers: 4, pricePerSeat: 900 }, organizer.accessToken)).data;
  await call('PUT', '/admin/settings/deadline_hours', { value: '3' }, admin.accessToken);
  const timed = await waitFor(async () => {
    const g = (await call('GET', `/matches/${g3.id}`, undefined, organizer.accessToken)).data;
    return g.status === 'CANCELLED' ? g : null;
  });
  check('минимум не набран → «Отменена» (min_not_reached), Void Организатору', timed?.cancelReason === 'min_not_reached' && timed.myBooking.status === 'CANCELLED', timed);

  console.log('\nЗавершение, оценки, явка, выплата (S-03, UC-07, Д-04, Д-06)');
  const slotD = await publish(landlord.accessToken, venue.data.id, 34);
  const g4 = (await call('POST', '/matches', { venueSlotId: slotD.data.id, sportId: 1, seatsTotal: 2, pricePerSeat: 2000 }, organizer.accessToken)).data;
  await call('POST', `/matches/${g4.id}/book`, undefined, player.accessToken);
  const g4full = await waitFor(async () => ((await call('GET', `/matches/${g4.id}`)).data.status === 'FULL' ? true : null));
  check('игра на 2 места набрана', g4full === true);
  const early = await call('POST', `/matches/${g4.id}/ratings`, { ratedId: organizer.user.id, score: 5 }, player.accessToken);
  check('до завершения оценка запрещена', early.data?.code === 'GAME_NOT_COMPLETED', early.data);
  psql(`update "VenueSlot" set start_time = now() - interval '3 hours', end_time = now() - interval '90 minutes' where slot_id = ${slotD.data.id}`);
  await call('PUT', '/admin/settings/payout_delay_days', { value: '0' }, admin.accessToken);
  promote(`complete-${g4.id}`);
  const done = await waitFor(async () => ((await call('GET', `/matches/${g4.id}`)).data.status === 'COMPLETED' ? true : null));
  check('по окончании аренды игра «Завершена»', done === true);
  const rateSelf = await call('POST', `/matches/${g4.id}/ratings`, { ratedId: player.user.id, score: 5 }, player.accessToken);
  check('себя оценить нельзя (FR-26)', rateSelf.data?.code === 'RATE_SELF', rateSelf.data);
  const rate = await call('POST', `/matches/${g4.id}/ratings`, { ratedId: organizer.user.id, score: 4 }, player.accessToken);
  check('оценка участника 1–5', rate.status === 201 && rate.data.players.find((p) => p.id === organizer.user.id)?.myScore === 4, rate.data);
  const rateTwice = await call('POST', `/matches/${g4.id}/ratings`, { ratedId: organizer.user.id, score: 5 }, player.accessToken);
  check('одна оценка на пару в игре → 409', rateTwice.status === 409, rateTwice.data);
  const att = await call('POST', `/matches/${g4.id}/attendance`, { items: [{ playerId: player.user.id, attended: false }] }, organizer.accessToken);
  const noShow = (await call('GET', `/users/${player.user.id}`, undefined, organizer.accessToken)).data.noShowCount;
  await call('POST', `/matches/${g4.id}/attendance`, { items: [{ playerId: player.user.id, attended: false }] }, organizer.accessToken);
  const noShow2 = (await call('GET', `/users/${player.user.id}`, undefined, organizer.accessToken)).data.noShowCount;
  check('неявка +1, повторная отметка без повторного начисления (FR-24)', att.status === 201 && noShow2 === noShow, { noShow, noShow2 });
  const payout = await waitFor(async () => {
    const p = (await call('GET', '/venues/mine/payouts', undefined, landlord.accessToken)).data.payouts.find((x) => x.game.id === g4.id);
    return p?.status === 'PAID' ? p : null;
  });
  check('выплата арендодателю = сумма Capture − 5% (FR-23)', payout?.grossAmount === 4000 && payout.commissionAmount === 200 && payout.payoutAmount === 3800, payout);
  await call('PUT', '/admin/settings/payout_delay_days', { value: '1' }, admin.accessToken);

  console.log('\nНедействительный холд перед списанием (Д-09, FR-15)');
  const shaky = (await call('POST', '/auth/email/register', { email: `hold${Date.now()}@squadgo.local`, password: 'Password123!', name: 'Холд Тест', role: 'PLAYER', language: 'ru', consent: true })).data;
  await card(shaky.accessToken, '4000000000000341');
  const slotF = await publish(landlord.accessToken, venue.data.id, 42);
  const g6 = (await call('POST', '/matches', { venueSlotId: slotF.data.id, sportId: 1, seatsTotal: 2, pricePerSeat: 1000 }, organizer.accessToken)).data;
  const lastSeat = await call('POST', `/matches/${g6.id}/book`, undefined, shaky.accessToken);
  check('заморозка по «проблемной» карте проходит', lastSeat.data?.myBooking?.status === 'HELD', lastSeat.data);
  const released = await waitFor(async () => {
    const g = (await call('GET', `/matches/${g6.id}`, undefined, shaky.accessToken)).data;
    return g.myBooking?.cancelReason === 'hold_invalid' ? g : null;
  });
  check('Capture не выполнен ни у кого, слот «Отменён» (hold_invalid), игра «Сбор открыт»', released?.status === 'OPEN' && released.seatsTaken === 1, released);
  const g6ops = (await call('GET', `/matches/${g6.id}/operations`, undefined, organizer.accessToken)).data.map((o) => o.type).join(',');
  check('у Организатора нет списания — только заморозка', g6ops === 'HOLD', g6ops);
  const shakyNotif = (await call('GET', '/notifications', undefined, shaky.accessToken)).data.map((n) => n.type);
  check('участнику пришло «место освобождено из-за сбоя оплаты»', shakyNotif.includes('slot_released_payment'), shakyNotif);

  console.log('\nЖалоба и блокировка (Д-07, Д-08, FR-27, FR-28)');
  const slotE = await publish(landlord.accessToken, venue.data.id, 38);
  const g5 = (await call('POST', '/matches', { venueSlotId: slotE.data.id, sportId: 1, seatsTotal: 4, pricePerSeat: 1000 }, organizer.accessToken)).data;
  await call('POST', `/matches/${g5.id}/book`, undefined, player.accessToken);
  const msg = (await call('POST', `/matches/${g5.id}/messages`, { text: 'грубое сообщение' }, organizer.accessToken)).data;
  const two = await call('POST', '/complaints', { targetUserId: organizer.user.id, targetGameId: g5.id, reason: 'Две цели сразу' }, player.accessToken);
  check('жалоба ровно на один объект', two.status === 400);
  const complaint = await call('POST', '/complaints', { targetMessageId: msg.id, reason: 'Оскорбления в чате' }, player.accessToken);
  check('жалоба на сообщение создана («Новая»)', complaint.status === 201 && complaint.data.status === 'NEW', complaint.data);
  const queue = (await call('GET', '/admin/complaints', undefined, admin.accessToken)).data;
  check('жалоба в очереди админ-панели', queue.some((c) => c.id === complaint.data.id));
  const resolved = await call('POST', `/admin/complaints/${complaint.data.id}/resolve`, { action: 'block' }, admin.accessToken);
  check('администратор заблокировал автора сообщения', resolved.data?.status === 'RESOLVED', resolved.data);
  const blockedReq = await call('GET', '/users/me', undefined, organizer.accessToken);
  check('заблокированный отклоняется на каждом запросе → 403 USER_BLOCKED', blockedReq.data?.code === 'USER_BLOCKED', blockedReq.data);
  const g5after = (await call('GET', `/matches/${g5.id}`, undefined, player.accessToken)).data;
  check('игры заблокированного отменены (admin), заморозки сняты', g5after.status === 'CANCELLED' && g5after.cancelReason === 'admin' && g5after.myBooking.status === 'CANCELLED', g5after);
  await sleep(1200);
  const relogin = await call('POST', '/auth/sms/request', { phone });
  const reloginVerify = await call('POST', '/auth/sms/verify', { phone, code: relogin.data?.devCode });
  check('заблокированный не может войти', reloginVerify.data?.code === 'USER_BLOCKED', reloginVerify.data);
  const revoked = await call('POST', '/auth/refresh', { refreshToken: organizer.refreshToken });
  check('все сессии заблокированного отозваны', revoked.status === 401, revoked.data);
  await call('PUT', '/admin/settings/sms_resend_sec', { value: '60' }, admin.accessToken);

  console.log(`\nИтого: ${passed} проверок прошло, ${failures.length} не прошло`);
  if (failures.length) {
    console.log(failures.map((f) => ` - ${f}`).join('\n'));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
