import assert from 'node:assert/strict';
import { deriveNextJapanSchedule } from '../lib/next-japan.ts';
import { getJapanDate, hasScheduleDatePassed, isUpcomingSchedule } from '../lib/schedule-timing.ts';

const checkedAt = '2026-08-26';
const noSchedule = deriveNextJapanSchedule([], checkedAt);
assert.equal(noSchedule.scheduleId, null);
assert.equal(noSchedule.checkedAt, checkedAt);
assert.match(noSchedule.description, /2026年8月26日時点/);

const nextSchedule = deriveNextJapanSchedule([
  {
    id: 'kr-event',
    title: '韓国イベント',
    startAt: '2026-09-01T19:00:00+09:00',
    region: 'KR',
    status: 'scheduled',
  },
  {
    id: 'jp-completed',
    title: '終了した日本イベント',
    startAt: '2026-08-01T19:00:00+09:00',
    region: 'JP',
    status: 'completed',
  },
  {
    id: 'jp-next',
    title: 'RESCENE 日本イベント',
    startAt: '2026-10-12T18:00:00+09:00',
    allDay: false,
    region: 'JP',
    prefecture: '東京都',
    venue: '東京会場',
    status: 'scheduled',
  },
], checkedAt);

assert.equal(nextSchedule.scheduleId, 'jp-next');
assert.equal(nextSchedule.title, 'RESCENE 日本イベント');
assert.equal(nextSchedule.statusLabel, '予定');
assert.match(nextSchedule.description, /2026年10月12日 18:00/);
assert.match(nextSchedule.description, /東京都・東京会場/);

const today = '2026-12-29';
const event = { status: 'scheduled', startAt: '2026-12-24T18:00:00+09:00', endAt: null };
assert.equal(isUpcomingSchedule(event, today), false);
assert.equal(hasScheduleDatePassed(event, today), true);
assert.equal(isUpcomingSchedule({ ...event, endAt: '2026-12-30T18:00:00+09:00' }, today), true);
assert.equal(isUpcomingSchedule({ ...event, endAt: '2026-12-29T23:59:59+09:00' }, today), true);
assert.equal(isUpcomingSchedule({ ...event, startAt: '2026-12-29T20:50:00+09:00' }, today), true);
assert.equal(isUpcomingSchedule({ ...event, startAt: '2027-02-19T00:00:00+09:00' }, today), true);
assert.equal(isUpcomingSchedule({ ...event, status: 'cancelled', startAt: '2027-02-19T00:00:00+09:00' }, today), false);
assert.equal(isUpcomingSchedule({ ...event, status: 'details_pending', startAt: null }, today), true);
assert.equal(getJapanDate(new Date('2026-12-28T14:59:59Z')), '2026-12-28');
assert.equal(getJapanDate(new Date('2026-12-28T15:00:00Z')), today);
const expiredSinceLastCheck = deriveNextJapanSchedule([
  { ...event, id: 'old-jp', region: 'JP', title: '過去の日本イベント' },
], '2026-12-20', today);
assert.equal(expiredSinceLastCheck.scheduleId, null);
assert.equal(expiredSinceLastCheck.checkedAt, '2026-12-20');

console.log('NEXT IN JAPAN・日程分類テストOK');
