CREATE TYPE "public"."package_visibility" AS ENUM('public', 'protected', 'private');--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "own_manifest_url" text;--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "own_summary" text;--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "own_author" text;--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "own_url" text;--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "own_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "visibility" "package_visibility";--> statement-breakpoint
ALTER TABLE "packages" ADD COLUMN "visibility_set_at" timestamp with time zone;