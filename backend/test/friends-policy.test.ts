import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  canonicalFriendshipPair,
  friendshipState,
} from '../src/modules/friends/friends-policy.js';

test('canonical pair is independent of request direction', () => {
  assert.deepEqual(canonicalFriendshipPair(9, 2), {
    lowId: 2,
    highId: 9,
  });
  assert.deepEqual(
    canonicalFriendshipPair(9, 2),
    canonicalFriendshipPair(2, 9),
  );
});

test('self friendship is forbidden', () => {
  assert.throws(() => canonicalFriendshipPair(7, 7));
});

test('invalid user IDs are rejected', () => {
  assert.throws(() => canonicalFriendshipPair(0, 3));
  assert.throws(() => canonicalFriendshipPair(2.5, 3));
});

test('no relationship returns NONE', () => {
  assert.equal(friendshipState(null, 5), 'NONE');
});

test('pending friendship has directional state', () => {
  const row = { status: 'PENDING' as const, requesterId: 5 };
  assert.equal(friendshipState(row, 5), 'PENDING_OUT');
  assert.equal(friendshipState(row, 8), 'PENDING_IN');
});

test('accepted friendship is symmetric', () => {
  const row = { status: 'ACCEPTED' as const, requesterId: 5 };
  assert.equal(friendshipState(row, 5), 'ACCEPTED');
  assert.equal(friendshipState(row, 8), 'ACCEPTED');
});