// Демонстрация завершения игры без ожидания реального времени.
// Сдвигает часы аренды игры в прошлое и запускает задание «complete» в воркере — дальше всё как в жизни:
// игра «Завершена», участникам уведомление, открываются оценки и явка (FR-11, FR-24), планируется выплата (FR-23).
//
//   npm run demo:finish -- <id игры>            завершить игру
//   npm run demo:finish -- <id игры> --payout   завершить и сразу выплатить арендодателю
//   npm run demo:finish                         показать игры, которые можно завершить
//
// Нужен запущенный Docker (контейнеры squadgo-postgres и squadgo-worker).
import { execSync } from 'node:child_process';

const sh = (cmd) => execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const psql = (sql) => sh(`docker exec squadgo-postgres psql -U squadgo -d squadgo -tAF "|" -c "${sql.replace(/\s+/g, ' ').replace(/"/g, '\\"')}"`);
const addJob = (name, gameId) =>
  sh(
    `docker exec squadgo-worker node -e "import('bullmq').then(async ({Queue})=>{const q=new Queue('games',{connection:{host:'redis',port:6379}});` +
      `await q.add('${name}',{name:'${name}',gameId:${gameId}},{jobId:'${name}-${gameId}-demo-${Date.now()}'});await q.close();})"`,
  );
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STATUS = { OPEN: 'Сбор открыт', FULL: 'Состав набран', CANCELLED: 'Отменена', COMPLETED: 'Завершена' };
const args = process.argv.slice(2);
const gameId = Number(args.find((a) => /^\d+$/.test(a)));
const withPayout = args.includes('--payout');

const GAME_SQL = `select g.game_id, g.status, s.slot_id, sp.name_ru, v.name, to_char(s.start_time + interval '5 hours', 'DD.MM HH24:MI'),
  (select count(*) from "Booking" b where b.game_id = g.game_id and b.status in ('HELD','PAID')) || '/' || g.seats_total
  from "Game" g join "VenueSlot" s on s.slot_id = g.venue_slot_id join "Venue" v on v.venue_id = s.venue_id join "Sport" sp on sp.sport_id = g.sport_id`;

function list() {
  const rows = psql(`${GAME_SQL} where g.status in ('FULL','OPEN') order by s.start_time`).split('\n').filter(Boolean);
  console.log('Завершить можно только игру со статусом «Состав набран» (все места заняты, деньги списаны).\n');
  if (!rows.length) return console.log('Активных игр нет.');
  for (const r of rows) {
    const [id, status, , sport, venue, start, seats] = r.split('|');
    console.log(`${status === 'FULL' ? '✓' : ' '} #${id}  ${sport} · ${venue}  ${start}  ${seats}  ${STATUS[status]}`);
  }
  console.log('\nЗапуск: npm run demo:finish -- <номер игры>');
  console.log('Игру «Сбор открыт» сначала наберите до конца в приложении (займите последнее место).');
}

async function main() {
  if (!gameId) return list();
  const row = psql(`${GAME_SQL} where g.game_id = ${gameId}`);
  if (!row) throw new Error(`Игра #${gameId} не найдена`);
  const [, status, slotId, sport, venue] = row.split('|');
  if (status === 'COMPLETED') return console.log(`Игра #${gameId} уже завершена.`);
  if (status !== 'FULL') {
    throw new Error(`Игра #${gameId} в статусе «${STATUS[status]}». Завершается только игра «Состав набран»: сначала займите все места в приложении.`);
  }

  // Часы аренды переносятся так, чтобы игра закончилась минуту назад (длительность сохраняется).
  // Если это время занято другими часами той же площадки (ограничение «без пересечений»),
  // окно сдвигается раньше — к началу мешающих часов, пока не найдётся свободное.
  let end = psql(`select to_char(now() - interval '1 minute', 'YYYY-MM-DD HH24:MI:SS')`);
  for (let i = 0; ; i++) {
    const range = `(select '${end}'::timestamp - (end_time - start_time) from "VenueSlot" where slot_id = ${slotId}), '${end}'::timestamp`;
    const conflict = psql(
      `select to_char(o.start_time, 'YYYY-MM-DD HH24:MI:SS') from "VenueSlot" o, "VenueSlot" s where s.slot_id = ${slotId} and o.venue_id = s.venue_id
       and o.slot_id <> s.slot_id and o.status <> 'WITHDRAWN' and tsrange(o.start_time, o.end_time, '[)') && tsrange(${range}, '[)') order by o.start_time limit 1`,
    );
    if (!conflict) {
      psql(`update "VenueSlot" set start_time = '${end}'::timestamp - (end_time - start_time), end_time = '${end}'::timestamp where slot_id = ${slotId}`);
      break;
    }
    if (i > 100) throw new Error('Не удалось найти свободное время в прошлом для этой площадки');
    end = conflict;
  }
  addJob('complete', gameId);
  console.log(`#${gameId} ${sport} · ${venue}: время игры перенесено в прошлое, воркер завершает игру…`);

  for (let i = 0; i < 20; i++) {
    await sleep(500);
    if (psql(`select status from "Game" where game_id = ${gameId}`) === 'COMPLETED') break;
  }
  if (psql(`select status from "Game" where game_id = ${gameId}`) !== 'COMPLETED') throw new Error('Воркер не завершил игру. Проверьте: docker compose logs worker');
  console.log('✓ Игра «Завершена». Участники получили уведомление, открыты оценки и отметка явки (24 часа).');

  if (!withPayout) {
    const days = psql(`select setting_value from "AppSetting" where setting_key = 'payout_delay_days'`) || '1';
    return console.log(`Выплата арендодателю запланирована через ${days} дн. Чтобы выплатить сразу: npm run demo:finish -- ${gameId} --payout`);
  }
  addJob('payout', gameId);
  for (let i = 0; i < 20; i++) {
    await sleep(500);
    const payout = psql(`select status || '|' || payout_amount from "Payout" where game_id = ${gameId}`);
    if (payout.startsWith('PAID')) return console.log(`✓ Выплата арендодателю: ${Number(payout.split('|')[1]).toLocaleString('ru-RU')} ₸ (за вычетом комиссии).`);
  }
  console.log('Выплата ещё не прошла. Проверьте: docker compose logs worker');
}

main().catch((e) => {
  console.error(`Ошибка: ${e.message.split('\n')[0]}`);
  process.exit(1);
});
