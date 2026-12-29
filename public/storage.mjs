import { validate } from './engine.mjs';

export const KEY = 'answertwin';
export const SCHEMA = 1;
export const ENGINE = 'dots-1';

// One canonical record is used for local drafts and evidence export.
export function makeRecord(input, result, question, now = new Date()) {
  return {
    schema: SCHEMA,
    engine: ENGINE,
    savedAt: now.toISOString(),
    question,
    input,
    expected: result,
  };
}

export function checkRecord(record) {
  if (!record || typeof record !== 'object') throw Error('No saved draft.');
  if (record.schema !== SCHEMA || record.engine !== ENGINE)
    throw Error('Saved draft uses an unsupported version.');
  if (![0, 1].includes(record.question))
    throw Error('Saved draft has an invalid question.');
  validate(record.input);
  return record;
}

export function saveDraft(storage, record, key = KEY) {
  try {
    checkRecord(record);
    const raw = JSON.stringify(record);
    storage.setItem(key, raw);
    if (storage.getItem(key) !== raw)
      return { ok: false, error: 'Save did not persist.' };
    return { ok: true };
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error) };
  }
}

export function loadDraft(storage, key = KEY) {
  let raw;
  try {
    raw = storage.getItem(key);
  } catch {
    return {
      status: 'unavailable',
      error: 'Storage is unavailable in this browser.',
    };
  }
  if (raw == null) return { status: 'empty' };
  let record;
  try {
    record = JSON.parse(raw);
  } catch {
    return {
      status: 'malformed',
      error: 'Saved draft is unreadable. Clear it and save again.',
    };
  }
  try {
    checkRecord(record);
  } catch (error) {
    return { status: 'unsupported', error: String(error?.message ?? error) };
  }
  return { status: 'ok', record };
}

export function clearDraft(storage, key = KEY) {
  try {
    storage.removeItem(key);
    return { ok: true };
  } catch {
    return { ok: false, error: 'Storage unavailable.' };
  }
}
