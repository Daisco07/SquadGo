import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { selectGatewayProvider } from '../src/modules/payments/payment-gateway.config.js';

describe('Stage 67: Payment Gateway Abstraction', () => {
  it('selects the test gateway in development', () => {
    assert.equal(selectGatewayProvider(undefined, 'development'), 'test');
  });

  it('accepts an explicitly configured test gateway', () => {
    assert.equal(selectGatewayProvider('TEST', 'development'), 'test');
  });

  it('rejects unsupported providers', () => {
    assert.throws(
      () => selectGatewayProvider('unknown', 'development'),
      /Unsupported PAYMENT_GATEWAY_PROVIDER/,
    );
  });

  it('rejects empty provider configuration', () => {
    assert.throws(
      () => selectGatewayProvider('', 'development'),
      /Unsupported PAYMENT_GATEWAY_PROVIDER/,
    );
  });

  it('rejects the test gateway in production', () => {
    assert.throws(
      () => selectGatewayProvider('test', 'production'),
      /must not be used in production/,
    );
  });
});