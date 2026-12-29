import type { Schedule } from '@/types/content';

const upcomingStatuses = new Set([
  'scheduled', 'application_open', 'deadline_soon', 'details_pending', 'postponed',
]);

export const getJapanDate = (now = new Date()): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo' }).format(now);

export const hasScheduleDatePassed = (item: Schedule, today: string): boolean => {
  const lastDate = (item.endAt ?? item.startAt)?.slice(0, 10);
  return Boolean(lastDate && lastDate < today);
};

export const hasUpcomingStatus = (item: Schedule): boolean => upcomingStatuses.has(item.status);

export const isUpcomingSchedule = (item: Schedule, today: string): boolean =>
  hasUpcomingStatus(item) && !hasScheduleDatePassed(item, today);
