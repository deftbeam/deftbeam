CREATE TABLE "demo_sandbox" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_ids" text[] NOT NULL,
	"visitor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "demo_sandbox" ADD CONSTRAINT "demo_sandbox_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "demo_sandbox_visitor_idx" ON "demo_sandbox" USING btree ("visitor","created_at");--> statement-breakpoint
CREATE INDEX "demo_sandbox_expires_at_idx" ON "demo_sandbox" USING btree ("expires_at");