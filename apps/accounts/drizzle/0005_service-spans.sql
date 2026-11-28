-- Each service a credit gives gets a span of its own. Until now a credit gave one span, to the catalogue alone (0004),
-- so each service's span is its credit's.
ALTER TABLE "credit_services" ADD COLUMN "starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "credit_services" ADD COLUMN "ends_at" timestamp with time zone;--> statement-breakpoint
UPDATE "credit_services" SET "starts_at" = "subscription_credits"."starts_at", "ends_at" = "subscription_credits"."ends_at"
	FROM "subscription_credits" WHERE "subscription_credits"."id" = "credit_services"."credit_id";--> statement-breakpoint
ALTER TABLE "credit_services" ALTER COLUMN "starts_at" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "credit_services" ALTER COLUMN "ends_at" SET NOT NULL;
