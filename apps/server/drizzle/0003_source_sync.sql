ALTER TABLE `agent_sources` ADD `current` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `agent_sources` ADD `imported_sessions` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `agent_sources` ADD `imported_events` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `agent_sources` ADD `diagnostics` text;--> statement-breakpoint
ALTER TABLE `ingestion_checkpoints` ADD `resume` text;