-- Someone added twice keeps one membership: the one that makes them an owner, else the oldest.
DELETE FROM "member" WHERE "id" IN (
	SELECT "id" FROM (
		SELECT "id", row_number() OVER (
			PARTITION BY "organization_id", "user_id"
			ORDER BY ('owner' = ANY(string_to_array("role", ','))) DESC, "created_at", "id"
		) AS "position"
		FROM "member"
	) AS "memberships"
	WHERE "position" > 1
);--> statement-breakpoint
CREATE UNIQUE INDEX "member_organizationId_userId_uidx" ON "member" USING btree ("organization_id","user_id");
