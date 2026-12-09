CREATE TYPE "public"."recipe_difficulty" AS ENUM('easy', 'medium', 'hard');--> statement-breakpoint
ALTER TABLE "recipe" ADD COLUMN "difficulty" "recipe_difficulty";--> statement-breakpoint
ALTER TABLE "recipe" ADD COLUMN "suggested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "recipe_ingredient" ADD COLUMN "staple" boolean DEFAULT false NOT NULL;