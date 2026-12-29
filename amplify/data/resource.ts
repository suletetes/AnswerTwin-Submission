import { a, defineData, type ClientSchema } from '@aws-amplify/backend';

const schema = a.schema({
  Project: a
    .model({
      name: a.string().required(),
      revisions: a.hasMany('Revision', 'projectId'),
    })
    .authorization((allow) => [allow.owner()]),

  // Immutable: the owner may create and read, never update or delete.
  Revision: a
    .model({
      projectId: a.id().required(),
      project: a.belongsTo('Project', 'projectId'),
      question: a.integer().required(),
      engine: a.string().required(),
      version: a.string().required(),
      payload: a.json().required(),
    })
    .authorization((allow) => [allow.owner().to(['create', 'read'])]),

  // Preserve existing records for owner cleanup only. Never treat them as verified.
  Grant: a
    .model({
      revisionId: a.id().required(),
      reviewerId: a.string().required(),
      snapshot: a.json().required(),
      decision: a.string(),
      note: a.string(),
    })
    .authorization((allow) => [allow.owner().to(['read', 'delete'])]),

  Review: a
    .model({
      revisionId: a.id().required(),
      teacherId: a.string().required(),
      reviewerId: a.string().required(),
      snapshot: a.json().required(),
      decision: a.string(),
      note: a.string(),
    })
    .authorization((allow) => [
      allow.ownerDefinedIn('teacherId').identityClaim('sub').to(['read']),
      allow.ownerDefinedIn('reviewerId').identityClaim('sub').to(['read']),
    ])
    .disableOperations(['create', 'update', 'delete', 'subscriptions']),
  inviteReviewer: a
    .mutation()
    .arguments({
      revisionId: a.id().required(),
      reviewerId: a.string().required(),
    })
    .returns(a.id())
    .authorization((allow) => [allow.authenticated()])
    .handler([
      a.handler.custom({
        dataSource: a.ref('Revision'),
        entry: './read-revision.js',
      }),
      a.handler.custom({ dataSource: a.ref('Review'), entry: './invite.js' }),
    ]),
  decideReview: a
    .mutation()
    .arguments({
      id: a.id().required(),
      decision: a.string().required(),
      note: a.string().required(),
    })
    .returns(a.id())
    .authorization((allow) => [allow.authenticated()])
    .handler(
      a.handler.custom({ dataSource: a.ref('Review'), entry: './decide.js' }),
    ),
  revokeReview: a
    .mutation()
    .arguments({ id: a.id().required() })
    .returns(a.id())
    .authorization((allow) => [allow.authenticated()])
    .handler(
      a.handler.custom({ dataSource: a.ref('Review'), entry: './revoke.js' }),
    ),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: 'userPool' },
});
