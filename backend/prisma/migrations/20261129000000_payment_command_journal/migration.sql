-- A payment command must be persisted before a gateway call.
-- PENDING/UNKNOWN commands are never automatically considered failures.
CREATE TYPE "payment_command_status" AS ENUM ('PENDING', 'SUCCESS', 'ERROR', 'UNKNOWN');

CREATE TABLE "PaymentCommand" (
    "idempotency_key" VARCHAR(100) NOT NULL,
    "booking_id" INTEGER,
    "payout_id" INTEGER,
    "type" "payment_operation_type" NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "payment_command_status" NOT NULL DEFAULT 'PENDING',
    "gateway_response" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PaymentCommand_pkey" PRIMARY KEY ("idempotency_key"),
    CONSTRAINT "PaymentCommand_owner_check" CHECK (
        ("booking_id" IS NOT NULL AND "payout_id" IS NULL)
        OR ("booking_id" IS NULL AND "payout_id" IS NOT NULL)
    )
);

CREATE INDEX "PaymentCommand_booking_id_idx" ON "PaymentCommand"("booking_id");
CREATE INDEX "PaymentCommand_payout_id_idx" ON "PaymentCommand"("payout_id");
CREATE INDEX "PaymentCommand_status_created_at_idx" ON "PaymentCommand"("status", "created_at");

ALTER TABLE "PaymentCommand"
    ADD CONSTRAINT "PaymentCommand_booking_id_fkey"
    FOREIGN KEY ("booking_id") REFERENCES "Booking"("booking_id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "PaymentCommand"
    ADD CONSTRAINT "PaymentCommand_payout_id_fkey"
    FOREIGN KEY ("payout_id") REFERENCES "Payout"("payout_id")
    ON DELETE RESTRICT ON UPDATE CASCADE;