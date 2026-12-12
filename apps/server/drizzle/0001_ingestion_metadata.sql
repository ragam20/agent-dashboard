ALTER TABLE `app_settings` ADD `history_import_pending` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `ingestion_checkpoints` ADD `diagnostics` text;--> statement-breakpoint
UPDATE app_settings SET history_import_pending = 1
WHERE onboarding_completed_at IS NOT NULL AND EXISTS (SELECT 1 FROM agent_sources WHERE enabled = 1);
