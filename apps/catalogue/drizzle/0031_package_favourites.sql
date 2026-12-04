CREATE TABLE "package_favourites" (
	"user_id" text NOT NULL,
	"type" "package_type" NOT NULL,
	"package_id" text NOT NULL,
	"favourited_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "package_favourites_user_id_type_package_id_pk" PRIMARY KEY("user_id","type","package_id")
);
