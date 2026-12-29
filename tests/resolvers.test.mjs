import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { a } from '@aws-amplify/data-schema';

const source = (file) =>
  readFileSync(new URL('../amplify/data/' + file, import.meta.url), 'utf8');
const util = {
  dynamodb: { toMapValues: (v) => v },
  time: { nowISO8601: () => new Date().toISOString() },
  autoId: () => 'unique',
  unauthorized() {
    throw Error('Denied');
  },
  error(msg) {
    throw Error(msg);
  },
};
function resolver(file) {
  const code = transformSync(source(file), { format: 'cjs' }).code;
  const mod = { exports: {} };
  new Function('module', 'require', code)(mod, () => ({ util }));
  return mod.exports;
}
const read = resolver('read-revision.js'),
  invite = resolver('invite.js'),
  decide = resolver('decide.js'),
  revoke = resolver('revoke.js');
const owner = { sub: 'author', username: 'login' },
  rev = { id: 'r1', owner: 'author::login', payload: 'immutable' };
test('schema compiles with authenticated custom mutations and read-only Review', () => {
  const ts = source('resource.ts')
    .split('const schema = ')[1]
    .split('export type')[0];
  const schema = new Function('a', 'return ' + ts)(a);
  const { schema: str } = schema.transform();
  assert.match(str, /type Review /);
  assert.match(str, /inviteReviewer/);
  assert.match(str, /identityClaim: "sub"/);
  assert.match(str, /mutations:\{create:null,update:null,delete:null\}/);
});
test('review pipeline rejects self and other owners and derives data from revision', () => {
  const args = { revisionId: 'r1', reviewerId: 'reader', snapshot: 'ignored' };
  assert.throws(
    () =>
      read.request({
        identity: owner,
        args: { ...args, reviewerId: owner.sub },
      }),
    /Denied/,
  );
  assert.equal(read.request({ identity: owner, args }).consistentRead, true);
  assert.throws(
    () => read.response({ identity: { ...owner, sub: 'other' }, result: rev }),
    /Denied/,
  );
  const result = read.response({ identity: owner, result: rev });
  const put = invite.request({ identity: owner, args, prev: { result } });
  assert.equal(put.attributeValues.snapshot, rev.payload);
  assert.equal(put.attributeValues.teacherId, owner.sub);
  assert.equal(put.attributeValues.decision, undefined);
  assert.equal(put.condition.expression, 'attribute_not_exists(id)');
});
test('atomic decision and revocation conditions reject owner, replay and stale updates', () => {
  const args = { id: 'g', decision: 'agree', note: 'checked' };
  const request = (sub) => decide.request({ identity: { sub }, args });
  const reader = request('reader');
  assert.equal(
    reader.condition.expression,
    'attribute_exists(id) AND reviewerId = :me AND teacherId <> :me AND attribute_not_exists(decision)',
  );
  assert.doesNotMatch(
    reader.update.expression,
    /snapshot|reviewerId|teacherId|revisionId/,
  );
  assert.equal(request('author').condition.expressionValues[':me'], 'author');
  assert.equal(reader.condition.expressionValues[':me'], 'reader');
  const remove = revoke.request({ identity: owner, args });
  assert.equal(
    remove.condition.expression,
    'attribute_exists(id) AND teacherId = :me',
  );
  assert.equal(remove.condition.expressionValues[':me'], owner.sub);
  assert.throws(() =>
    decide.request({
      identity: owner,
      args: { ...args, decision: 'unrecognized' },
    }),
  );
  assert.throws(
    () =>
      decide.response({ error: { type: 'ConditionalCheckFailedException' } }),
    /unavailable/,
  );
});
