import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scheduleSafetyDecision } from './lib/schedule-safety.mjs';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workflow = await readFile(
  resolve(rootDir, '.github/workflows/update-schedule.yml'),
  'utf8',
);

assert.match(
  workflow,
  /grep -Ev '[^']*data\/schedule-sync\\\.json/,
  'schedule-sync.jsonが変更許可リストにありません。',
);
assert.match(
  workflow,
  /git diff --quiet --[^\n]*data\/schedule-sync\.json/,
  'schedule-sync.jsonがgit diff対象にありません。',
);
assert.match(
  workflow,
  /git add[^\n]*data\/schedule-sync\.json/,
  'schedule-sync.jsonがgit add対象にありません。',
);
assert.match(workflow, /git commit -m "chore\(schedule\): sync official calendar"/);
assert.match(workflow, /AUTO_MERGE_MAX_ATTEMPTS: 18/);
assert.match(workflow, /AUTO_MERGE_RETRY_SECONDS: 10/);
assert.match(workflow, /run: node scripts\/route-schedule-pr\.mjs/);
assert.doesNotMatch(
  workflow,
  /gh pr merge/,
  'Workflow内でPR作成直後にgh pr mergeを直接実行しています。',
);

const syncOnlyDecision = scheduleSafetyDecision({
  publicChanged: false,
  syncChanged: true,
  blockingPendingCount: 0,
  appliedChangeCount: 0,
  maxSafeChanges: 5,
  primarySourceOnly: true,
});
assert.equal(syncOnlyDecision.autoMergeEligible, true);
assert.equal(syncOnlyDecision.requiresReview, false);

const tempDir = await mkdtemp(join(tmpdir(), 'rescene-schedule-sync-'));
try {
  await mkdir(join(tempDir, 'data/pending'), { recursive: true });
  const syncPath = join(tempDir, 'data/schedule-sync.json');
  const oldSync = {
    checkedAt: '2026-08-25',
    source: 'https://artist.mnetplus.world/svc/stg/rescene-official/space/api/v1/calendar',
  };
  const nextSync = { ...oldSync, checkedAt: '2026-08-26' };
  await writeFile(syncPath, `${JSON.stringify(oldSync, null, 2)}\n`);
  await writeFile(join(tempDir, 'data/schedules.json'), '[]\n');
  await writeFile(join(tempDir, 'data/content-meta.json'), '{}\n');
  await writeFile(join(tempDir, 'data/pending/schedules.json'), '[]\n');

  const git = (...args) => execFileSync('git', args, { cwd: tempDir, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('config', 'user.name', 'Schedule Workflow Test');
  git('config', 'user.email', 'schedule-test@example.invalid');
  git('add', 'data');
  git('commit', '-qm', 'initial');

  await writeFile(syncPath, `${JSON.stringify(nextSync, null, 2)}\n`);
  const diffResult = spawnSync(
    'git',
    [
      'diff',
      '--quiet',
      '--',
      'data/schedules.json',
      'data/schedule-sync.json',
      'data/content-meta.json',
      'data/pending/schedules.json',
    ],
    { cwd: tempDir },
  );
  assert.equal(diffResult.status, 1, '確認日だけの変更をgit diffが検出しませんでした。');

  git(
    'add',
    'data/schedules.json',
    'data/schedule-sync.json',
    'data/content-meta.json',
    'data/pending/schedules.json',
  );
  assert.equal(git('diff', '--cached', '--name-only'), 'data/schedule-sync.json');
  git('commit', '-qm', 'chore(schedule): sync official calendar');
  assert.equal(git('rev-list', '--count', 'HEAD'), '2');

  await writeFile(syncPath, `${JSON.stringify(nextSync, null, 2)}\n`);
  assert.equal(git('status', '--porcelain'), '', '同じ確認日の再実行で不要差分が生じました。');

  await cp(resolve(rootDir, 'scripts'), join(tempDir, 'scripts'), { recursive: true });
  const pendingPath = join(tempDir, 'data/pending/schedules.json');
  const pending = [{ id: 'needs-review', status: 'candidate', sourceId: 'held' }];
  await writeFile(pendingPath, `${JSON.stringify(pending, null, 2)}\n`);
  const setup = join(tempDir, 'mock-calendar.mjs');
  await writeFile(setup, `
    globalThis.fetch = async () => new Response(JSON.stringify({
      events: ['held', 'safe'].map((id) => ({
        id, title: id, allDay: true, startAtAllDay: '2026-08-28', label: { name: '방송' },
      })),
    }));
  `);
  for (const limit of [0, 5]) {
    execFileSync(process.execPath, ['--import', setup, 'scripts/update-schedule.mjs'], {
      cwd: tempDir,
      env: {
        ...process.env,
        UPDATE_START_DATE: '2026-08-01',
        UPDATE_END_DATE: '2026-08-31',
        SCHEDULE_PUBLISH_ONLY: 'true',
        MAX_SAFE_SCHEDULE_CHANGES: String(limit),
        SCHEDULE_UPDATE_REPORT: join(tempDir, 'report.json'),
      },
    });
    const schedules = JSON.parse(await readFile(join(tempDir, 'data/schedules.json'), 'utf8'));
    assert.deepEqual(schedules.map(({ sourceId }) => sourceId), limit ? ['safe'] : []);
    assert.deepEqual(JSON.parse(await readFile(pendingPath, 'utf8')), pending);
    const report = JSON.parse(await readFile(join(tempDir, 'report.json'), 'utf8'));
    assert.equal(report.requiresReview, false);
    assert.equal(report.appliedChangeCount, limit ? 1 : 0);
  }
} finally {
  await rm(tempDir, { recursive: true, force: true });
}

console.log('Schedule確認日Workflow整合テストOK');
