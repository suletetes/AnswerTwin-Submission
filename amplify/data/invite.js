import { util } from '@aws-appsync/utils';

export function request(ctx) {
  const revision = ctx.prev.result;
  const now = util.time.nowISO8601();
  return {
    operation: 'PutItem',
    key: util.dynamodb.toMapValues({ id: util.autoId() }),
    attributeValues: util.dynamodb.toMapValues({
      teacherId: ctx.identity.sub,
      reviewerId: ctx.args.reviewerId,
      revisionId: revision.id,
      snapshot: revision.payload,
      createdAt: now,
      updatedAt: now,
      __typename: 'Review',
    }),
    condition: { expression: 'attribute_not_exists(id)' },
  };
}

export function response(ctx) {
  if (ctx.error)
    util.error(
      'Review unavailable or changed. Refresh and retry.',
      ctx.error.type,
    );
  return ctx.result.id;
}
