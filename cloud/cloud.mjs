import { Amplify } from 'aws-amplify';
import {
  signUp,
  signIn,
  signOut,
  confirmSignUp,
  getCurrentUser,
} from 'aws-amplify/auth';
import { generateClient } from 'aws-amplify/data';

let client = null;

// Verify the branch's Gen 2 outputs before mutating the global SDK configuration.
export function supportsReview(outputs) {
  const { auth, data } = outputs ?? {};
  const schema = data?.model_introspection;
  return Boolean(
    auth?.user_pool_id && auth.user_pool_client_id && data?.url &&
    data.default_authorization_type === 'AMAZON_COGNITO_USER_POOLS' &&
    ['Project', 'Revision', 'Review'].every((name) => schema?.models?.[name]) &&
    ['inviteReviewer', 'decideReview', 'revokeReview'].every(
      (name) => schema?.mutations?.[name],
    ),
  );
}

export async function setup(outputs) {
  if (client) return true;
  if (!outputs) {
    const response = await fetch('./amplify_outputs.json', {
      cache: 'no-store',
    });
    if (!response.ok) return false;
    outputs = await response.json();
  }
  if (!supportsReview(outputs)) return false;
  Amplify.configure(outputs);
  const configured = generateClient();
  if (!configured.models.Review ||
      !['inviteReviewer', 'decideReview', 'revokeReview'].every(
        (name) => typeof configured.mutations?.[name] === 'function',
      ))
    throw Error('Upgrade the review backend first.');
  client = configured;
  return true;
}

export { signUp, signIn, signOut, confirmSignUp, getCurrentUser };

export async function currentUser() {
  try {
    return await getCurrentUser();
  } catch {
    return null;
  }
}

async function ready() {
  if (!client) throw Error('Cloud review is not configured.');
  return client;
}

export async function createProject(name) {
  const c = await ready();
  const { data, errors } = await c.models.Project.create({ name });
  if (errors?.length) throw Error(errors[0].message);
  if (!data) throw Error('Cloud operation failed.');
  return data;
}

export async function pages(list, options = {}, active = () => true) {
  const items = [];
  let nextToken;
  do {
    if (!active()) throw Error('Session changed.');
    const page = await list({ ...options, nextToken });
    if (page.errors?.length) throw Error(page.errors[0].message);
    items.push(...page.data);
    nextToken = page.nextToken;
  } while (nextToken);
  return items;
}
export function listProjects(active) {
  return pages((opts) => client.models.Project.list(opts), {}, active);
}
export function listRevisions(projectId, active) {
  return pages(
    (opts) => client.models.Revision.list(opts),
    { filter: { projectId: { eq: projectId } } },
    active,
  );
}
export function listGrants(active) {
  return pages((opts) => client.models.Review.list(opts), {}, active);
}
export async function saveRevision(projectId, record) {
  const c = await ready();
  const { data, errors } = await c.models.Revision.create({
    projectId,
    question: record.question,
    engine: record.engine,
    version: record.app ?? '0.1.0',
    payload: JSON.stringify(record),
  });
  if (errors?.length) throw Error(errors[0].message);
  if (!data) throw Error('Cloud operation failed.');
  return data;
}

async function mutate(name, input) {
  const { data, errors } = await client.mutations[name](input);
  if (errors?.length || !data)
    throw Error(errors?.[0]?.message ?? 'Review unavailable.');
  return data;
}
export const grantReview = (revisionId, reviewerId) =>
  mutate('inviteReviewer', { revisionId, reviewerId });
export const decideGrant = (id, decision, note) =>
  mutate('decideReview', { id, decision, note });
export const revokeGrant = (id) => mutate('revokeReview', { id });
