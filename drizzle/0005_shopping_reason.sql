CREATE TYPE "public"."shopping_reason" AS ENUM('ran_out', 'running_low', 'regular');--> statement-breakpoint
ALTER TABLE "shopping_item" ADD COLUMN "reason" "shopping_reason";