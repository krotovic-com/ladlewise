CREATE TYPE "public"."translation_origin" AS ENUM('seed', 'ai', 'user', 'machine_translated');--> statement-breakpoint
CREATE TABLE "translations" (
	"key" text NOT NULL,
	"lang" text NOT NULL,
	"value" text NOT NULL,
	"origin" "translation_origin" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "translations_key_lang_pk" PRIMARY KEY("key","lang")
);
--> statement-breakpoint
CREATE INDEX "translations_key_prefix_idx" ON "translations" USING btree ("key" text_pattern_ops);