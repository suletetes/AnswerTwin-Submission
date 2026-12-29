import { util } from '@aws-appsync/utils';

export function request(ctx) {
  const args = ctx.args;
  if (
    !ctx.identity.sub ||
    (args.decision !== 'agree' && args.decision !== 'disagree') ||
    args.note.length > 1000
  )
    util.unauthorized();
  return {
    operation: 'UpdateItem',
    key: util.dynamodb.toMapValues({ id: args.id }),
    condition: {
      expression:
        'attribute_exists(id) AND reviewerId = :me AND teacherId <> :me AND attribute_not_exists(decision)',
      expressionValues: util.dynamodb.toMapValues({ ':me': ctx.identity.sub }),
      consistentRead: true,
    },
    update: {
      expression: 'SET decision = :d, #note = :n, updatedAt = :t',
      expressionNames: { '#note': 'note' },
      expressionValues: util.dynamodb.toMapValues({
        ':d': args.decision,
        ':n': args.note,
        ':t': util.time.nowISO8601(),
      }),
    },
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
