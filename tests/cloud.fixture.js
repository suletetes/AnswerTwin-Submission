let user = { userId: 'owner' },
  grants = [];
window.creates = 0;
export const setup = () => true,
  currentUser = () => user,
  signOut = () => {
    user = null;
  },
  signIn = ({ username }) => {
    user = { userId: username };
  };
const project = { name: 'My project', id: '1' };
export const listProjects = () => (user.userId === 'owner' ? [project] : []);
export const createProject = () =>
  new Promise((resolve) => {
    window.creates++;
    window.resumeCreate = () => resolve(project);
  });
export const saveRevision = (_, data) => (window.saved = data);
export const listRevisions = async () => {
  if (window.delay)
    await new Promise((resolve) => (window.finishList = resolve));
  return [{ id: 'revision-1', createdAt: 'Today' }];
};
export const grantReview = (revisionId, reviewerId) => {
  const g = {
    revisionId,
    teacherId: 'owner',
    reviewerId,
    id: 'good',
    snapshot: window.saved,
  };
  const bad = structuredClone(g);
  bad.id = 'mismatch';
  bad.snapshot.expected.matches = 0;
  grants = [{ ...g, id: 'bad', snapshot: '{' }, bad, g];
};
export const listGrants = () => grants;
export const decideGrant = (id, d) => {
  if (id !== 'good') throw Error('Wrong review');
  window.decision = d;
  grants[2].decision = d;
};
