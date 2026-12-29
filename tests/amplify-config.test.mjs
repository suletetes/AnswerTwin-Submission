import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, supportsReview } from '../cloud/cloud.mjs';

const outputs = {
  auth: { user_pool_id: 'test', user_pool_client_id: 'client' },
  data: {
    url: 'https://example.invalid/graphql',
    default_authorization_type: 'AMAZON_COGNITO_USER_POOLS',
    model_introspection: {
      models: { Project: {}, Revision: {}, Review: {} },
      mutations: { inviteReviewer: {}, decideReview: {}, revokeReview: {} },
    },
  },
};

test('Gen 2 review requires a user pool and a compatible branch', async () => {
  assert.equal(supportsReview(outputs), true);
  for (const patch of [{ auth: {} }, { data: null }, {
    data: { ...outputs.data, default_authorization_type: 'API_KEY' },
  }]) {
    assert.equal(await setup({ ...outputs, ...patch }), false);
  }
});

test('partial review deployments cannot enable the cloud panel', async () => {
  for (const [kind, items] of Object.entries(outputs.data.model_introspection)) {
    for (const key of Object.keys(items)) {
      const partial = structuredClone(outputs);
      delete partial.data.model_introspection[kind][key];
      assert.equal(await setup(partial), false, key);
    }
  }
});
