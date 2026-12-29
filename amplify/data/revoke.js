import { util } from '@aws-appsync/utils';

export function request(ctx) {
  if (!ctx.identity.sub) util.unauthorized();
  return {
    operation: 'DeleteItem',
    key: util.dynamodb.toMapValues({ id: ctx.args.id }),
    condition: {
      expression: 'attribute_exists(id) AND teacherId = :me',
      expressionValues: util.dynamodb.toMapValues({ ':me': ctx.identity.sub }),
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
