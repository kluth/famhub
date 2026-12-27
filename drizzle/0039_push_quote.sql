CREATE TABLE "push_stats" (
	"member_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"month" text NOT NULL,
	"sent" integer DEFAULT 0 NOT NULL,
	"opened" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "push_stats_member_id_kind_month_pk" PRIMARY KEY("member_id","kind","month")
);
--> statement-breakpoint
ALTER TABLE "push_stats" ADD CONSTRAINT "push_stats_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;