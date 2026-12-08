import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  completionTimestamp,
  isProfileComplete,
  type ProfileCompletionFields,
} from '../src/common/profile-completion.js';

const completePlayer: ProfileCompletionFields = {
  role: 'PLAYER',
  name: 'Alex',
  city: 'Astana',
  district: 'Yesil',
  sports: ['Football'],
  level: 'AMATEUR',
};

test('player with all required fields is complete', () => {
  assert.equal(isProfileComplete(completePlayer), true);
});

test('player without a city is incomplete', () => {
  assert.equal(
    isProfileComplete({ ...completePlayer, city: null }),
    false,
  );
});

test('player without a district is incomplete', () => {
  assert.equal(
    isProfileComplete({ ...completePlayer, district: '' }),
    false,
  );
});

test('player without sports is incomplete', () => {
  assert.equal(
    isProfileComplete({ ...completePlayer, sports: [] }),
    false,
  );
});

test('player without a level is incomplete', () => {
  assert.equal(
    isProfileComplete({ ...completePlayer, level: null }),
    false,
  );
});

test('whitespace-only values do not complete a profile', () => {
  assert.equal(
    isProfileComplete({
      ...completePlayer,
      city: '   ',
    }),
    false,
  );
});

test('landlord needs a name and city', () => {
  const landlord: ProfileCompletionFields = {
    ...completePlayer,
    role: 'LANDLORD',
    district: null,
    sports: [],
    level: null,
  };

  assert.equal(isProfileComplete(landlord), true);
  assert.equal(
    isProfileComplete({ ...landlord, city: null }),
    false,
  );
});

test('changing to player invalidates an insufficient profile', () => {
  const landlord: ProfileCompletionFields = {
    ...completePlayer,
    role: 'LANDLORD',
    district: null,
    sports: [],
    level: null,
  };

  assert.equal(isProfileComplete(landlord), true);

  assert.equal(
    isProfileComplete({ ...landlord, role: 'PLAYER' }),
    false,
  );
});

test('changing to landlord can complete a former player profile', () => {
  assert.equal(
    isProfileComplete({
      ...completePlayer,
      role: 'PLAYER',
      sports: [],
    }),
    false,
  );

  assert.equal(
    isProfileComplete({
      ...completePlayer,
      role: 'LANDLORD',
      sports: [],
    }),
    true,
  );
});

test('completion timestamp is preserved while complete', () => {
  const original = new Date('2026-01-01T00:00:00Z');
  const later = new Date('2026-02-01T00:00:00Z');

  assert.equal(
    completionTimestamp(original, true, later),
    original,
  );
});

test('completion timestamp is cleared when incomplete', () => {
  const original = new Date('2026-01-01T00:00:00Z');

  assert.equal(
    completionTimestamp(original, false),
    null,
  );
});

test('completion timestamp is added after completing a profile', () => {
  const now = new Date('2026-03-01T00:00:00Z');

  assert.equal(
    completionTimestamp(null, true, now),
    now,
  );
});
