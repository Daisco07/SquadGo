export function selectGatewayProvider(
  value: string | undefined,
  nodeEnv: string | undefined = process.env.NODE_ENV,
): 'test' {
  const provider = (value ?? 'test').trim().toLowerCase();

  if (provider !== 'test') {
    throw new Error(`Unsupported PAYMENT_GATEWAY_PROVIDER: ${provider || '(empty)'}`);
  }

  if (nodeEnv === 'production') {
    throw new Error('Test payment gateway must not be used in production');
  }

  return 'test';
}