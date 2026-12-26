ALTER TABLE "shop_page_versions" ADD COLUMN "story_by" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_wall_items" ADD COLUMN "signed_by" uuid;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "owner_details_removed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "owner_texts_removed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "owner_details_by" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_wall_items" ADD CONSTRAINT "shop_wall_items_signed_by_accounts_id_fk" FOREIGN KEY ("signed_by") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;