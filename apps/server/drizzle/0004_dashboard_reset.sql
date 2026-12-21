ALTER TABLE `agents` ADD `profile_disabled_at` integer;--> statement-breakpoint
ALTER TABLE `app_settings` ADD `auto_enable_sources` integer DEFAULT true NOT NULL;