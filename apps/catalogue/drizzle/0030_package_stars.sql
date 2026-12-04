CREATE TABLE "package_stars" (
	"user_id" text NOT NULL,
	"type" "package_type" NOT NULL,
	"package_id" text NOT NULL,
	"starred_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "package_stars_user_id_type_package_id_pk" PRIMARY KEY("user_id","type","package_id")
);
--> statement-breakpoint
CREATE INDEX "package_stars_type_package_id_index" ON "package_stars" USING btree ("type","package_id");