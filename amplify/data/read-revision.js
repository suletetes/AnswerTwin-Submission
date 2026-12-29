import { util } from '@aws-appsync/utils';

export function request(ctx) {
  if (
    !ctx.identity.sub ||
    ctx.identity.sub === ctx.args.reviewerId ||
    !ctx.args.reviewerId
  )
    util.unauthorized();
  return {
    operation: 'GetItem',
    key: util.dynamodb.toMapValues({ id: ctx.args.revisionId }),
    consistentRead: true,
  };
}
export function response(ctx) {
  const user = ctx.identity;
  if (
    ctx.error ||
    !ctx.result ||
    ctx.result.owner !== user.sub + '::' + user.username
  )
    util.unauthorized();
  return ctx.result;
}
