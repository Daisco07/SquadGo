export type FriendState =
  | 'NONE'
  | 'PENDING_IN'
  | 'PENDING_OUT'
  | 'ACCEPTED';

export function canonicalFriendshipPair(a: number, b: number) {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a <= 0 || b <= 0) {
    throw new Error('INVALID_USER_ID');
  }
  if (a === b) throw new Error('FRIEND_SELF');

  return {
    lowId: Math.min(a, b),
    highId: Math.max(a, b),
  };
}

export function friendshipState(
  row: { status: 'PENDING' | 'ACCEPTED'; requesterId: number } | null,
  viewerId: number,
): FriendState {
  if (!row) return 'NONE';
  if (row.status === 'ACCEPTED') return 'ACCEPTED';
  return row.requesterId === viewerId ? 'PENDING_OUT' : 'PENDING_IN';
}