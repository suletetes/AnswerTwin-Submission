import { checkRecord } from './storage.mjs';
export function readSnapshot(snapshot) {
  let record = snapshot;
  for (let i = 0; i < 2 && typeof record === 'string'; i++)
    record = JSON.parse(record);
  checkRecord(record);
  if (record.app !== '0.1.0') throw Error('Unsupported app version.');
  return record;
}
export function matchesEvidence(expected, actual) {
  return (
    actual.complete === true &&
    ['complete', 'matches', 'examined', 'answers', 'witness'].every(
      (key) => JSON.stringify(expected?.[key]) === JSON.stringify(actual[key]),
    )
  );
}
