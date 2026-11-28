CREATE TABLE "introductory_claims" (
	"hash" text NOT NULL,
	"service_id" text NOT NULL,
	"claimed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "introductory_claims_hash_service_id_pk" PRIMARY KEY("hash","service_id")
);
--> statement-breakpoint
ALTER TABLE "introductory_claims" ADD CONSTRAINT "introductory_claims_hash_known_identities_hash_fk" FOREIGN KEY ("hash") REFERENCES "public"."known_identities"("hash") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- An introductory offer claimed until now was the catalogue's, the one service there was.
INSERT INTO "introductory_claims" ("hash", "service_id", "claimed_at")
	SELECT "hash", 'catalogue', "introductory_claimed_at" FROM "known_identities" WHERE "introductory_claimed_at" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "known_identities" DROP COLUMN "introductory_claimed_at";