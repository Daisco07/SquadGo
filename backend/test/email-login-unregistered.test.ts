import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HttpException } from '@nestjs/common';
import { EmailAuthService } from '../src/modules/email-auth/email-auth.service.js';

test('unknown login email is rejected before OTP delivery', async () => {
  const emails: string[] = [];
  let otpAccessed = false;

  const prisma = {
    user: {
      findUnique: async ({ where }: { where: { email: string } }) => {
        emails.push(where.email);
        return null;
      },
    },
    emailAuthChallenge: {
      findUnique: async () => {
        otpAccessed = true;
        throw new Error('OTP must not be queried');
      },
    },
  };

  const service = new EmailAuthService(
    prisma as never,
    null as never,
    null as never,
    null as never,
  );

  await assert.rejects(
    () => service.requestCode(' Unknown@Example.com ', 'login'),
    (error: unknown) => {
      assert.ok(error instanceof HttpException);
      assert.equal(error.getStatus(), 404);
      const body = error.getResponse() as { code?: string };
      assert.equal(body.code, 'EMAIL_NOT_REGISTERED');
      return true;
    },
  );

  assert.deepEqual(emails, ['unknown@example.com']);
  assert.equal(otpAccessed, false);
});
