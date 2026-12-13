/**
 * Security Rules Specification Verification Suite
 * Covers the 12 Dirty Dozen adversarial payloads against firestore.rules.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  authUid: string | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenCases: DirtyDozenCase[] = [
  { id: 1, name: 'Unauthenticated read on manager profile', operation: 'get', path: '/managers/user1', authUid: null, expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-user read on manager profile', operation: 'get', path: '/managers/user2', authUid: 'user1', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Cross-user write on manager profile', operation: 'create', path: '/managers/user2', authUid: 'user1', payload: { uid: 'user2' }, expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field injection (isAdmin)', operation: 'create', path: '/managers/user1', authUid: 'user1', payload: { uid: 'user1', isAdmin: true }, expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Identity spoofing in payload uid', operation: 'create', path: '/managers/user1', authUid: 'user1', payload: { uid: 'user2' }, expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Oversized managerName (>40 chars)', operation: 'create', path: '/managers/user1', authUid: 'user1', payload: { uid: 'user1', managerName: 'X'.repeat(120) }, expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Client-forged createdAt timestamp', operation: 'create', path: '/managers/user1', authUid: 'user1', payload: { uid: 'user1', createdAt: '2020-01-01T00:00:00Z' }, expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Immutable teamId mutation on update', operation: 'update', path: '/managers/user1', authUid: 'user1', payload: { teamId: 'hijacked_team' }, expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Unscoped list query on clubs', operation: 'list', path: '/clubs', authUid: 'user1', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Cross-user PII read on private contact', operation: 'get', path: '/managers/user2/private/info', authUid: 'user1', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Invalid lowercase teamTag on club snapshot', operation: 'create', path: '/clubs/club1', authUid: 'user1', payload: { ownerUid: 'user1', teamId: 'club1', teamTag: 'bad' }, expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Path ID poisoning with special chars', operation: 'create', path: '/clubs/bad$id!', authUid: 'user1', payload: { ownerUid: 'user1', teamId: 'bad$id!' }, expected: 'PERMISSION_DENIED' },
];
