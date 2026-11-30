import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  planRecoveryEffect,
  type RecoveryInput,
} from '../src/modules/payments/payment-recovery-policy.js';

function booking(
  overrides: Partial<RecoveryInput> = {},
): RecoveryInput {
  return {
    operation: 'HOLD',
    outcome: 'SUCCESS',
    journalVerified: true,
    historyVerified: true,
    gatewayRef: 'hold-1',
    booking: {
      status: 'PENDING',
      gameStatus: 'OPEN',
      holdRef: null,
    },
    ...overrides,
  };
}

function payout(
  overrides: Partial<RecoveryInput> = {},
): RecoveryInput {
  return {
    operation: 'PAYOUT',
    outcome: 'SUCCESS',
    journalVerified: true,
    historyVerified: true,
    payout: { status: 'PENDING' },
    ...overrides,
  };
}

describe('Stage 68B1: Business Recovery Policy', () => {
  it('waits for unknown payment results', () => {
    assert.equal(
      planRecoveryEffect(booking({ outcome: 'UNKNOWN' })).action,
      'wait',
    );
  });

  it('rejects inconsistent payment journals', () => {
    assert.equal(
      planRecoveryEffect(
        booking({ journalVerified: false }),
      ).action,
      'manual_review',
    );
  });

  it('rejects conflicting payment history', () => {
    assert.equal(
      planRecoveryEffect(
        booking({ historyVerified: false }),
      ).action,
      'manual_review',
    );
  });

  it('proposes confirming a successful Hold', () => {
    const result = planRecoveryEffect(booking());

    assert.equal(result.action, 'confirm_hold');
    assert.equal(result.requiresLockedRevalidation, true);
  });

  it('does not confirm Hold without a gateway reference', () => {
    assert.equal(
      planRecoveryEffect(
        booking({ gatewayRef: null }),
      ).action,
      'manual_review',
    );
  });

  it('proposes releasing a definitively failed Hold', () => {
    assert.equal(
      planRecoveryEffect(
        booking({ outcome: 'ERROR' }),
      ).action,
      'release_pending',
    );
  });

  it('does not confirm a Hold on a cancelled game', () => {
    assert.equal(
      planRecoveryEffect(
        booking({
          booking: {
            status: 'PENDING',
            gameStatus: 'CANCELLED',
            holdRef: null,
          },
        }),
      ).action,
      'manual_review',
    );
  });

  it('recognizes an already confirmed Hold', () => {
    const result = planRecoveryEffect(
      booking({
        booking: {
          status: 'HELD',
          gameStatus: 'OPEN',
          holdRef: 'hold-1',
        },
      }),
    );

    assert.equal(result.action, 'no_action');
  });

  it('does not settle a single partial Capture', () => {
    assert.equal(
      planRecoveryEffect(
        booking({
          operation: 'CAPTURE',
          booking: {
            status: 'HELD',
            gameStatus: 'OPEN',
            holdRef: 'hold-1',
          },
        }),
      ).action,
      'manual_review',
    );
  });

  it('proposes cancellation after a successful Void', () => {
    assert.equal(
      planRecoveryEffect(
        booking({
          operation: 'VOID',
          booking: {
            status: 'HELD',
            gameStatus: 'CANCELLED',
            holdRef: 'hold-1',
          },
        }),
      ).action,
      'mark_booking_cancelled',
    );
  });

  it('proposes refund settlement on a cancelled game', () => {
    assert.equal(
      planRecoveryEffect(
        booking({
          operation: 'REFUND',
          booking: {
            status: 'PAID',
            gameStatus: 'CANCELLED',
            holdRef: 'hold-1',
          },
        }),
      ).action,
      'mark_booking_refunded',
    );
  });

  it('proposes settling a successful payout', () => {
    const result = planRecoveryEffect(payout());

    assert.equal(result.action, 'mark_payout_paid');
    assert.equal(result.requiresLockedRevalidation, true);
  });

  it('recognizes an already settled payout', () => {
    assert.equal(
      planRecoveryEffect(
        payout({ payout: { status: 'PAID' } }),
      ).action,
      'no_action',
    );
  });

  it('proposes recording a definitive payout failure', () => {
    assert.equal(
      planRecoveryEffect(
        payout({ outcome: 'ERROR' }),
      ).action,
      'mark_payout_error',
    );
  });

  it('rejects conflicting payout ownership', () => {
    assert.equal(
      planRecoveryEffect(
        payout({
          booking: {
            status: 'HELD',
            gameStatus: 'OPEN',
            holdRef: 'hold-1',
          },
        }),
      ).action,
      'manual_review',
    );
  });
});