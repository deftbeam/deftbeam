ALTER TABLE "billing_purchase" ADD COLUMN "refunded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "billing_purchase" ADD COLUMN "refund_reason" text;