ALTER TABLE "absences" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "absences" ADD COLUMN "stand_in_id" uuid;--> statement-breakpoint
ALTER TABLE "escort_changes" ADD COLUMN "absence_id" uuid;--> statement-breakpoint
ALTER TABLE "absences" ADD CONSTRAINT "absences_stand_in_id_members_id_fk" FOREIGN KEY ("stand_in_id") REFERENCES "public"."members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "escort_changes" ADD CONSTRAINT "escort_changes_absence_id_absences_id_fk" FOREIGN KEY ("absence_id") REFERENCES "public"."absences"("id") ON DELETE cascade ON UPDATE no action;