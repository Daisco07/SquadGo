import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

export class SmsProviderRejectedError extends ServiceUnavailableException {
  constructor() {
    super('SMS provider rejected the request');
  }
}

export class SmsDeliveryUnknownError extends ServiceUnavailableException {
  constructor() {
    super('SMS delivery status unknown');
  }
}
@Injectable()
export class SmsProvider {
  private readonly logger = new Logger(SmsProvider.name);

  async send(phone: string, text: string): Promise<void> {
    if (process.env.SMS_PROVIDER !== 'mobizon') {
      throw new ServiceUnavailableException(
        'SMS provider is not configured',
      );
    }

    const apiKey = process.env.MOBIZON_API_KEY;
    if (!apiKey) {
      throw new Error('MOBIZON_API_KEY is not configured');
    }

    const url = new URL(
      'https://api.mobizon.kz/service/Message/SendSmsMessage'
    );

    url.searchParams.set('apiKey', apiKey);
    url.searchParams.set('api', 'v1');
    url.searchParams.set('output', 'json');

    const body = new URLSearchParams({
      recipient: phone.replace(/\D/g, ''),
      text,
    });

    if (process.env.MOBIZON_SENDER) {
      body.set('from', process.env.MOBIZON_SENDER);
    }

    let response: Response;

    try {
      response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body,
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      this.logger.warn('Mobizon transport failure: delivery unknown');
      throw new SmsDeliveryUnknownError();
    }

    let result: unknown;

    try {
      result = await response.json();
    } catch {
      this.logger.warn('Mobizon invalid response: delivery unknown');
      throw new SmsDeliveryUnknownError();
    }

    const rawCode =
      result !== null && typeof result === 'object'
        ? (result as { code?: unknown }).code
        : undefined;

    const apiCode =
      typeof rawCode === 'number'
        ? rawCode
        : typeof rawCode === 'string' && /^\d+$/.test(rawCode)
          ? Number(rawCode)
          : NaN;

    if (response.ok && apiCode === 0) {
      this.logger.log('SMS accepted by Mobizon');
      return;
    }

    const definiteRejectionCodes = [
      1, 4, 5, 6, 8, 9, 11, 12, 13, 14, 30,
    ];

    if (response.ok && definiteRejectionCodes.includes(apiCode)) {
      this.logger.warn(`Mobizon rejected SMS: API code ${apiCode}`);
      throw new SmsProviderRejectedError();
    }

    this.logger.warn(
      `Mobizon ambiguous result: HTTP ${response.status}`,
    );
    throw new SmsDeliveryUnknownError();
  }
}