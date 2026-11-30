-- Reserve a seat before the external payment Hold.
-- Existing booking statuses and rows remain unchanged.

ALTER TYPE "booking_status"
ADD VALUE IF NOT EXISTS 'PENDING';