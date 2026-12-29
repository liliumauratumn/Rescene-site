import ScheduleArchive from '@/components/ScheduleArchive';
import { nextJapanSchedule, schedules } from '@/lib/content';
import { createMetadata } from '@/lib/metadata';
import { getJapanDate } from '@/lib/schedule-timing';

export const metadata = createMetadata({
  title: 'スケジュール',
  description: 'RESCENEの日本関連予定、応募締切、販売開始、開催日時を日本時間で整理します。',
  path: '/schedule/',
});

export default function SchedulePage() {
  return (
    <div className="page-shell">
      <ScheduleArchive items={schedules} checkedAt={nextJapanSchedule.checkedAt} initialDate={getJapanDate()} />
      <p className="verification-note">終了した予定は日付と会場を残したまま日本活動記録へ蓄積します。</p>
    </div>
  );
}
