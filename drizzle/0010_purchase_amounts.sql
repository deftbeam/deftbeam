ALTER TABLE "trial_reminder" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "trial_reminder" CASCADE;--> statement-breakpoint
ALTER TABLE "billing_purchase" ADD COLUMN "amount_cents" bigint;--> statement-breakpoint
ALTER TABLE "billing_purchase" ADD COLUMN "currency" text;--> statement-breakpoint
ALTER TABLE "billing_purchase" ADD CONSTRAINT "billing_purchase_units_check" CHECK ("billing_purchase"."units" > 0);--> statement-breakpoint
ALTER TABLE "billing_purchase" ADD CONSTRAINT "billing_purchase_amount_check" CHECK ("billing_purchase"."amount_cents" >= 0);--> statement-breakpoint
ALTER TABLE "billing_purchase" ADD CONSTRAINT "billing_purchase_currency_check" CHECK (("billing_purchase"."amount_cents" is null) = ("billing_purchase"."currency" is null));