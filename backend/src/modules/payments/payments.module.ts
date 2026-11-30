import { Global, Module } from '@nestjs/common';
import { CardsController, TestGatewayController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { TestPaymentGateway } from './test-gateway.js';
import { PAYMENT_GATEWAY } from './payment-gateway.js';
import { selectGatewayProvider } from './payment-gateway.config.js';
import { PaymentRecoveryService } from './payment-recovery.service.js';
import { PaymentRecoveryPreviewService } from './payment-recovery-preview.service.js';
import { PaymentRecoveryExecutorService } from './payment-recovery-executor.service.js';

@Global()
@Module({
  providers: [
    PaymentsService,
    PaymentRecoveryService,
    PaymentRecoveryPreviewService,
    PaymentRecoveryExecutorService,
    TestPaymentGateway,
    {
      provide: PAYMENT_GATEWAY,
      useFactory: (testGateway: TestPaymentGateway) => {
        selectGatewayProvider(
          process.env.PAYMENT_GATEWAY_PROVIDER,
          process.env.NODE_ENV,
        );
        return testGateway;
      },
      inject: [TestPaymentGateway],
    },
  ],
  exports: [PaymentsService, PaymentRecoveryService, PaymentRecoveryPreviewService, PaymentRecoveryExecutorService, TestPaymentGateway, PAYMENT_GATEWAY],
})
export class PaymentsCoreModule {}

@Module({
  controllers: process.env.NODE_ENV === 'production'
    ? [CardsController]
    : [TestGatewayController, CardsController],
})
export class PaymentsModule {}
