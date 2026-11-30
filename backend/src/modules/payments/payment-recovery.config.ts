export type PaymentRecoveryMode = 'off' | 'scan' | 'reconcile';

export interface PaymentRecoveryConfig {
  mode: PaymentRecoveryMode;
  intervalMs: number;
  minAgeMs: number;
  batchSize: number;
}

export function readPaymentRecoveryConfig(
  env: Record<string, string | undefined>,
): PaymentRecoveryConfig {
  const raw = (env.PAYMENT_RECOVERY_MODE ?? 'off')
    .trim()
    .toLowerCase();

  if (raw !== 'off' && raw !== 'scan' && raw !== 'reconcile') {
    throw new Error(`Invalid PAYMENT_RECOVERY_MODE: ${raw}`);
  }

  function integer(
    name: string,
    fallback: number,
    min: number,
    max: number,
  ): number {
    const rawValue = env[name];

    if (rawValue === undefined) return fallback;

    if (!/^[0-9]+$/.test(rawValue)) {
      throw new Error(`Invalid ${name}`);
    }

    const value = Number(rawValue);

    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new Error(`Invalid ${name}`);
    }

    return value;
  }

  return {
    mode: raw,
    intervalMs: integer(
      'PAYMENT_RECOVERY_INTERVAL_MS',
      60_000,
      30_000,
      3_600_000,
    ),
    minAgeMs: integer(
      'PAYMENT_RECOVERY_MIN_AGE_MS',
      120_000,
      60_000,
      86_400_000,
    ),
    batchSize: integer(
      'PAYMENT_RECOVERY_BATCH_SIZE',
      25,
      1,
      100,
    ),
  };
}