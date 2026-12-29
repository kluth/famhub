CREATE TABLE "photo_calendar" (
	"family_id" uuid NOT NULL,
	"year" integer NOT NULL,
	"month" integer NOT NULL,
	"photo_id" uuid NOT NULL,
	CONSTRAINT "photo_calendar_family_id_year_month_pk" PRIMARY KEY("family_id","year","month")
);
--> statement-breakpoint
CREATE TABLE "photo_votes" (
	"photo_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "photo_votes_photo_id_member_id_pk" PRIMARY KEY("photo_id","member_id")
);
--> statement-breakpoint
ALTER TABLE "photo_calendar" ADD CONSTRAINT "photo_calendar_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_calendar" ADD CONSTRAINT "photo_calendar_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_votes" ADD CONSTRAINT "photo_votes_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photo_votes" ADD CONSTRAINT "photo_votes_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;