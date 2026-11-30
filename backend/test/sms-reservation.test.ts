import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { SmsDeliveryUnknownError, SmsProviderRejectedError } from '../src/modules/auth/sms.provider.js';
// SQUADGO_SMS_TEST_ONLY_SECRET
// Isolated test process only. No production secrets.
import { randomBytes } from 'node:crypto';
process.env.SMS_OTP_SECRET = randomBytes(32).toString('hex');

function fixture(send: () => Promise<void>, rollbackFailure = false) {
  const calls: unknown[][] = [];
  const limits: Record<string, number> = {
    sms_code_ttl_sec: 300,
    sms_resend_sec: 60,
    sms_daily_limit: 10,
    sms_max_attempts: 5,
  };
  const redis = {
    client: {
      eval: async (...args: unknown[]) => {
        calls.push(args);
        if (calls.length === 1) return 'ok';
        if (rollbackFailure) throw new Error('Redis temporary failure');
        return 1;
      },
    },
  };
  const settings = { number: async (key: string) => limits[key] };
  const service = new AuthService(
    {} as never,
    {} as never,
    redis as never,
    settings as never,
    { send } as never,
    {} as never,
  );
  return { calls, service };
}

describe('SMS reservation and Mobizon rejection', () => {
  it('rolls back only a definitive provider rejection', async () => {
    const { service, calls } = fixture(async () => { throw new SmsProviderRejectedError(); });
    await assert.rejects(service.requestSmsCode('+7 (701) 123-45-67'), SmsProviderRejectedError);
    assert.equal(calls.length, 2);
    const reserve = calls[0];
    const rollback = calls[1];
    assert.deepEqual(rollback.slice(2, 6), reserve.slice(2, 6), 'rollback must target same Redis keys');
    assert.equal(rollback[6], reserve[12], 'rollback must verify original ownership token');
    assert.equal(rollback[7], reserve[9], 'rollback must verify original OTP payload');
    assert.equal(typeof rollback[6], 'string');
    assert.equal((rollback[6] as string).length, 36);
  });

  it('retains cooldown and quota for an unknown delivery outcome', async () => {
    const { service, calls } = fixture(async () => { throw new SmsDeliveryUnknownError(); });
    await assert.rejects(service.requestSmsCode('+77011234567'), SmsDeliveryUnknownError);
    assert.equal(calls.length, 1);
  });

  it('does not roll back a successfully accepted message', async () => {
    const { service, calls } = fixture(async () => {});
    const result = await service.requestSmsCode('+77011234567');
    assert.equal(result.sent, true);
    assert.equal(calls.length, 1);
  });

  it('keeps the definitive provider error if Redis rollback fails', async () => {
    const { service, calls } = fixture(async () => { throw new SmsProviderRejectedError(); }, true);
    await assert.rejects(service.requestSmsCode('+77011234567'), SmsProviderRejectedError);
    assert.equal(calls.length, 2);
  });
});
