import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import { PaymentsService } from './payments.service.js';
import type {
  PaymentRecoveryConfig,
} from './payment-recovery.config.js';

export interface PaymentRecoveryReport {
  mode: PaymentRecoveryConfig['mode'];
  scanned: number;
  reconciled: number;
  alreadyRecorded: number;
  unresolved: number;
  missing: number;
  errors: number;
}

@Injectable()
export class PaymentRecoveryService {
  private readonly logger = new Logger(PaymentRecoveryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentsService,
  ) {}

  async runBatch(
    config: PaymentRecoveryConfig,
  ): Promise<PaymentRecoveryReport> {
    const report: PaymentRecoveryReport = {
      mode: config.mode,
      scanned: 0,
      reconciled: 0,
      alreadyRecorded: 0,
      unresolved: 0,
      missing: 0,
      errors: 0,
    };

    if (config.mode === 'off') {
      return report;
    }

    // Do not race with a payment command that was just created.
    const cutoff = new Date(Date.now() - config.minAgeMs);

    const commands = await this.prisma.paymentCommand.findMany({
      where: {
        status: { in: ['PENDING', 'UNKNOWN'] },
        createdAt: { lte: cutoff },
      },
      select: {
        idempotencyKey: true,
      },
      orderBy: [
        { createdAt: 'asc' },
        { idempotencyKey: 'asc' },
      ],
      take: config.batchSize,
    });

    report.scanned = commands.length;

    // Scan mode never contacts the gateway or writes payment records.
    if (config.mode === 'scan') {
      report.unresolved = commands.length;
      return report;
    }

    // Reconcile mode only retrieves existing gateway evidence.
    // It does not initiate Hold, Capture, Refund, Void or Payout.
    for (const command of commands) {
      try {
        const result = await this.payments.reconcileCommand(
          command.idempotencyKey,
        );

        switch (result) {
          case 'reconciled':
            report.reconciled++;
            break;

          case 'already_recorded':
            report.alreadyRecorded++;
            break;

          case 'not_found':
            report.missing++;
            break;

          case 'unresolved':
            report.unresolved++;
            break;
        }
      } catch {
        report.errors++;

        // Do not retry a payment side effect or change booking state.
        this.logger.error(
          'Recovery command failed; manual review required',
        );
      }
    }

    return report;
  }
}