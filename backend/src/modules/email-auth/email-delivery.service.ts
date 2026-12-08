import { Injectable, Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import nodemailer from 'nodemailer';

@Injectable()
export class EmailDeliveryService {
  private readonly logger = new Logger(EmailDeliveryService.name);

  async sendCode(email: string, code: string): Promise<void> {
    const provider = (
      process.env.EMAIL_PROVIDER ??
      (process.env.NODE_ENV === 'production' ? 'brevo' : 'console')
    ).toLowerCase();

    if (provider === 'console') {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Console email provider is forbidden in production');
      }

      this.logger.warn(`[DEV EMAIL OTP] ${email}: ${code}`);
      return;
    }

    if (provider === 'gmail') {
      const account = process.env.GMAIL_SMTP_USER?.trim();
      const passwordFile = process.env.GMAIL_SMTP_PASSWORD_FILE;

      if (!account || !passwordFile) {
        throw new Error('Gmail SMTP configuration is missing');
      }

      const appPassword = readFileSync(passwordFile, 'utf8').trim();

      if (!/^[A-Za-z0-9]{16}$/.test(appPassword)) {
        throw new Error('Invalid Google app password format');
      }

      const transport = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: {
          user: account,
          pass: appPassword,
        },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000,
        tls: {
          minVersion: 'TLSv1.2',
        },
      });

      try {
        const result = await transport.sendMail({
          from: {
            name: 'SquadGo',
            address: account,
          },
          to: email,
          subject: 'SquadGo - verification code',
          text:
            `Your SquadGo verification code is ${code}.\n` +
            'It expires in 5 minutes. Do not share this code.',
        });

        if (result.rejected.length > 0 || result.accepted.length === 0) {
          throw new Error('Gmail did not accept the recipient');
        }
      } catch {
        this.logger.error(
          'Gmail SMTP delivery failed. Check app password and SMTP access.',
        );
        throw new Error('Email delivery failed');
      } finally {
        transport.close();
      }

      return;
    }
    if (provider !== 'brevo') {
      throw new Error(`Unsupported email provider: ${provider}`);
    }

    const apiKey = process.env.BREVO_API_KEY;
    const from = process.env.EMAIL_FROM;

    if (!apiKey || !from) {
      throw new Error('BREVO_API_KEY and EMAIL_FROM are required');
    }

    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          name: process.env.EMAIL_FROM_NAME || 'SquadGo',
          email: from,
        },
        to: [{ email }],
        subject: 'SquadGo - verification code',
        textContent:
          `Your SquadGo verification code is ${code}.\n` +
          'It expires in 5 minutes. Do not share this code.',
      }),
    });

    if (!response.ok) {
      this.logger.error(`Brevo rejected email delivery: HTTP ${response.status}`);
      throw new Error('Email delivery failed');
    }
  }
}