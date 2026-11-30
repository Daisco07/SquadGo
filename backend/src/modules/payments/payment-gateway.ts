export const PAYMENT_GATEWAY = Symbol('PAYMENT_GATEWAY');

export type GatewayResult = {
  ok: boolean;
  ref?: string;
  code?: 'insufficient_funds' | 'declined' | 'hold_invalid' | 'not_found';
  message?: string;
};

export interface PaymentGateway {
  hold(cardToken: string, amount: number, key: string): Promise<GatewayResult>;
  capture(holdRef: string, key: string): Promise<GatewayResult>;
  void(holdRef: string, key: string): Promise<GatewayResult>;
  refund(holdRef: string, key: string): Promise<GatewayResult>;
  payout(payoutToken: string, amount: number, key: string): Promise<GatewayResult>;
  isHoldValid(holdRef: string): Promise<boolean>;
  resultByIdempotencyKey(key: string): Promise<GatewayResult | null>;
  cardInfo(cardToken: string): Promise<{ last4: string } | null>;
  tokenizePayoutAccount(iban: string): Promise<{ token: string } | { error: string }>;
}