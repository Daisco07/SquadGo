export type RecoveryOperation =
  | 'HOLD'
  | 'CAPTURE'
  | 'VOID'
  | 'REFUND'
  | 'PAYOUT';

export type RecoveryOutcome =
  | 'PENDING'
  | 'UNKNOWN'
  | 'SUCCESS'
  | 'ERROR';

export type RecoveryBookingStatus =
  | 'PENDING'
  | 'HELD'
  | 'PAID'
  | 'CANCELLED'
  | 'REFUNDED';

export type RecoveryGameStatus =
  | 'OPEN'
  | 'FULL'
  | 'CANCELLED'
  | 'COMPLETED';

export type RecoveryPayoutStatus =
  | 'PENDING'
  | 'PAID'
  | 'ERROR';

export type RecoveryAction =
  | 'wait'
  | 'no_action'
  | 'manual_review'
  | 'confirm_hold'
  | 'release_pending'
  | 'mark_booking_cancelled'
  | 'mark_booking_refunded'
  | 'mark_payout_paid'
  | 'mark_payout_error';

export interface RecoveryBooking {
  status: RecoveryBookingStatus;
  gameStatus: RecoveryGameStatus;
  holdRef: string | null;
}

export interface RecoveryPayout {
  status: RecoveryPayoutStatus;
}

export interface RecoveryInput {
  operation: RecoveryOperation;
  outcome: RecoveryOutcome;

  // The command and append-only operation journal must agree.
  journalVerified: boolean;

  // A full payment-history check must find no conflicting operation.
  historyVerified: boolean;

  booking?: RecoveryBooking;
  payout?: RecoveryPayout;

  // Reference returned by the gateway for a successful Hold.
  gatewayRef?: string | null;
}

export interface RecoveryDecision {
  action: RecoveryAction;
  reason: string;

  // A candidate action is not permission to write without a DB lock.
  requiresLockedRevalidation: boolean;
}

function decision(
  action: RecoveryAction,
  reason: string,
): RecoveryDecision {
  return {
    action,
    reason,
    requiresLockedRevalidation:
      action !== 'wait' &&
      action !== 'no_action' &&
      action !== 'manual_review',
  };
}

export function planRecoveryEffect(
  input: RecoveryInput,
): RecoveryDecision {
  const {
    operation,
    outcome,
    journalVerified,
    historyVerified,
    booking,
    payout,
    gatewayRef,
  } = input;

  if (outcome === 'PENDING' || outcome === 'UNKNOWN') {
    return decision('wait', 'Payment outcome is not terminal');
  }

  if (!journalVerified) {
    return decision(
      'manual_review',
      'Payment command and operation journal disagree',
    );
  }

  if (!historyVerified) {
    return decision(
      'manual_review',
      'Payment history is incomplete or conflicting',
    );
  }

  if (operation === 'PAYOUT') {
    if (!payout || booking) {
      return decision(
        'manual_review',
        'Invalid payout ownership',
      );
    }

    if (outcome === 'SUCCESS') {
      if (payout.status === 'PAID') {
        return decision('no_action', 'Payout already settled');
      }

      if (payout.status === 'PENDING') {
        return decision(
          'mark_payout_paid',
          'Confirmed payout requires state settlement',
        );
      }

      return decision(
        'manual_review',
        'Successful payment conflicts with payout status',
      );
    }

    if (payout.status === 'ERROR') {
      return decision('no_action', 'Payout already marked failed');
    }

    if (payout.status === 'PENDING') {
      return decision(
        'mark_payout_error',
        'Definitive payout failure',
      );
    }

    return decision(
      'manual_review',
      'Failed payment conflicts with paid payout',
    );
  }

  if (!booking || payout) {
    return decision(
      'manual_review',
      'Invalid booking payment ownership',
    );
  }

  if (operation === 'HOLD') {
    if (outcome === 'ERROR') {
      if (booking.status === 'PENDING') {
        return decision(
          'release_pending',
          'Definitive Hold failure',
        );
      }

      return decision(
        'manual_review',
        'Failed Hold conflicts with booking status',
      );
    }

    if (!gatewayRef) {
      return decision(
        'manual_review',
        'Successful Hold has no gateway reference',
      );
    }

    if (booking.status === 'HELD') {
      if (booking.holdRef === gatewayRef) {
        return decision('no_action', 'Hold already confirmed');
      }

      return decision(
        'manual_review',
        'Different Hold reference on booking',
      );
    }

    if (
      booking.status === 'PENDING' &&
      booking.gameStatus === 'OPEN'
    ) {
      return decision(
        'confirm_hold',
        'Pending booking has a confirmed Hold',
      );
    }

    return decision(
      'manual_review',
      'Hold succeeded but booking cannot be confirmed safely',
    );
  }

  if (operation === 'CAPTURE') {
    if (
      outcome === 'SUCCESS' &&
      booking.status === 'PAID' &&
      (booking.gameStatus === 'FULL' ||
        booking.gameStatus === 'COMPLETED')
    ) {
      return decision('no_action', 'Capture already reflected');
    }

    return decision(
      'manual_review',
      'Capture requires game-wide settlement verification',
    );
  }

  if (operation === 'VOID') {
    if (outcome === 'ERROR') {
      return decision(
        'manual_review',
        'Void failed; Hold may remain active',
      );
    }

    if (booking.status === 'CANCELLED') {
      return decision('no_action', 'Void already reflected');
    }

    if (
      booking.status === 'HELD' &&
      booking.gameStatus === 'CANCELLED'
    ) {
      return decision(
        'mark_booking_cancelled',
        'Confirmed Void on cancelled game',
      );
    }

    return decision(
      'manual_review',
      'Void requires cancellation context verification',
    );
  }

  if (operation === 'REFUND') {
    if (outcome === 'ERROR') {
      return decision(
        'manual_review',
        'Refund failed; payment may remain captured',
      );
    }

    if (booking.status === 'REFUNDED') {
      return decision('no_action', 'Refund already reflected');
    }

    if (
      booking.status === 'PAID' &&
      booking.gameStatus === 'CANCELLED'
    ) {
      return decision(
        'mark_booking_refunded',
        'Confirmed Refund on cancelled game',
      );
    }

    return decision(
      'manual_review',
      'Refund conflicts with current booking state',
    );
  }

  return decision('manual_review', 'Unsupported recovery transition');
}