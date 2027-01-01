DROP INDEX "project_organization_id_idx";--> statement-breakpoint
CREATE INDEX "notification_organization_idx" ON "notification" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "project_organization_created_idx" ON "project" USING btree ("organization_id","created_at","id");--> statement-breakpoint
CREATE INDEX "project_created_by_idx" ON "project" USING btree ("created_by_id");