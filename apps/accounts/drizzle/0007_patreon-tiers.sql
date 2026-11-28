CREATE TABLE "patreon_tier_services" (
	"tier_id" text NOT NULL,
	"service_id" text NOT NULL,
	CONSTRAINT "patreon_tier_services_tier_id_service_id_pk" PRIMARY KEY("tier_id","service_id")
);
--> statement-breakpoint
CREATE TABLE "patreon_tiers" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"amount" integer NOT NULL,
	"published" boolean NOT NULL,
	"fetched_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "patreon_memberships" ADD COLUMN "tier_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "patreon_tier_services" ADD CONSTRAINT "patreon_tier_services_tier_id_patreon_tiers_id_fk" FOREIGN KEY ("tier_id") REFERENCES "public"."patreon_tiers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "patreon_tier_services" ADD CONSTRAINT "patreon_tier_services_service_id_subscription_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."subscription_services"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- The least pledge gives way to the campaign's tiers, each mapped to services. What it gave (`patreon_services`) is
-- kept until the tiers are first listed, when the lowest takes it (`patreon.ts`).
DELETE FROM "catalogue_settings" WHERE "key" = 'patreon_minimum';
