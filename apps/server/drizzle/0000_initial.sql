CREATE TABLE `activity_events` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_id` text NOT NULL,
	`session_id` text NOT NULL,
	`turn_id` text,
	`model_id` text,
	`event_key` text NOT NULL,
	`reasoning_effort` text,
	`occurred_at` integer,
	`created_at` integer NOT NULL,
	`event_type` text NOT NULL,
	`tool_name` text,
	`tool_call_id` text,
	`status` text,
	`related_external_session_id` text,
	`source_order` integer,
	FOREIGN KEY (`session_id`,`agent_id`) REFERENCES `sessions`(`id`,`agent_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`turn_id`,`session_id`) REFERENCES `turns`(`id`,`session_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`model_id`,`agent_id`) REFERENCES `models`(`id`,`agent_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "event_type_allowed" CHECK("activity_events"."event_type" IN ('session_started', 'turn_started', 'turn_completed', 'turn_failed', 'turn_cancelled', 'model_activity', 'model_changed', 'tool_called', 'tool_result', 'context_compacted', 'subagent_started', 'subagent_finished', 'error')),
	CONSTRAINT "status_allowed" CHECK("activity_events"."status" IN ('success', 'failure', 'cancelled')),
	CONSTRAINT "source_order_non_negative" CHECK("activity_events"."source_order" IS NULL OR (typeof("activity_events"."source_order") = 'integer' AND "activity_events"."source_order" >= 0))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `activity_events_event_uq` ON `activity_events` (`agent_id`,`event_key`);--> statement-breakpoint
CREATE INDEX `activity_events_timeline_idx` ON `activity_events` (`session_id`,`occurred_at`,`id`);--> statement-breakpoint
CREATE INDEX `activity_events_turn_idx` ON `activity_events` (`turn_id`,`session_id`);--> statement-breakpoint
CREATE INDEX `activity_events_agent_time_idx` ON `activity_events` (`agent_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `activity_events_time_idx` ON `activity_events` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `activity_events_model_idx` ON `activity_events` (`model_id`,`agent_id`);--> statement-breakpoint
CREATE INDEX `activity_events_tool_call_idx` ON `activity_events` (`session_id`,`tool_call_id`);--> statement-breakpoint
CREATE TABLE `agent_sources` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_id` text NOT NULL,
	`directory` text NOT NULL,
	`directory_key` text NOT NULL,
	`discovery_type` text NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`last_attempt_at` integer,
	`last_synced_at` integer,
	`last_error_code` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "discovery_type_allowed" CHECK("agent_sources"."discovery_type" IN ('automatic', 'manual')),
	CONSTRAINT "enabled_boolean" CHECK("agent_sources"."enabled" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `agent_sources_directory_uq` ON `agent_sources` (`agent_id`,`directory_key`);--> statement-breakpoint
CREATE TABLE `agents` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `app_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`onboarding_completed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "app_settings_singleton" CHECK("app_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `excluded_sessions` (
	`agent_id` text NOT NULL,
	`external_session_id` text NOT NULL,
	`root_external_session_id` text NOT NULL,
	`parent_external_session_id` text,
	`excluded_at` integer NOT NULL,
	PRIMARY KEY(`agent_id`, `external_session_id`),
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `excluded_sessions_root_idx` ON `excluded_sessions` (`agent_id`,`root_external_session_id`);--> statement-breakpoint
CREATE INDEX `excluded_sessions_parent_idx` ON `excluded_sessions` (`agent_id`,`parent_external_session_id`);--> statement-breakpoint
CREATE TABLE `ingestion_checkpoints` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_source_id` text NOT NULL,
	`file_path` text NOT NULL,
	`file_path_key` text NOT NULL,
	`file_identity` text,
	`generation` integer DEFAULT 0 NOT NULL,
	`byte_offset` integer DEFAULT 0 NOT NULL,
	`file_size` integer NOT NULL,
	`last_modified_at` integer,
	`parser_state` text,
	`parser_version` integer NOT NULL,
	`skipped_count` integer DEFAULT 0 NOT NULL,
	`invalid_count` integer DEFAULT 0 NOT NULL,
	`last_attempt_at` integer,
	`last_synced_at` integer,
	`last_error_code` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`agent_source_id`) REFERENCES `agent_sources`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "generation_non_negative" CHECK("ingestion_checkpoints"."generation" IS NULL OR (typeof("ingestion_checkpoints"."generation") = 'integer' AND "ingestion_checkpoints"."generation" >= 0)),
	CONSTRAINT "byte_offset_non_negative" CHECK("ingestion_checkpoints"."byte_offset" IS NULL OR (typeof("ingestion_checkpoints"."byte_offset") = 'integer' AND "ingestion_checkpoints"."byte_offset" >= 0)),
	CONSTRAINT "file_size_non_negative" CHECK("ingestion_checkpoints"."file_size" IS NULL OR (typeof("ingestion_checkpoints"."file_size") = 'integer' AND "ingestion_checkpoints"."file_size" >= 0)),
	CONSTRAINT "parser_version_non_negative" CHECK("ingestion_checkpoints"."parser_version" IS NULL OR (typeof("ingestion_checkpoints"."parser_version") = 'integer' AND "ingestion_checkpoints"."parser_version" >= 0)),
	CONSTRAINT "skipped_count_non_negative" CHECK("ingestion_checkpoints"."skipped_count" IS NULL OR (typeof("ingestion_checkpoints"."skipped_count") = 'integer' AND "ingestion_checkpoints"."skipped_count" >= 0)),
	CONSTRAINT "invalid_count_non_negative" CHECK("ingestion_checkpoints"."invalid_count" IS NULL OR (typeof("ingestion_checkpoints"."invalid_count") = 'integer' AND "ingestion_checkpoints"."invalid_count" >= 0)),
	CONSTRAINT "checkpoint_file_boundary" CHECK("ingestion_checkpoints"."byte_offset" <= "ingestion_checkpoints"."file_size"),
	CONSTRAINT "checkpoint_state_json" CHECK("ingestion_checkpoints"."parser_state" IS NULL OR json_valid("ingestion_checkpoints"."parser_state"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ingestion_checkpoints_file_uq` ON `ingestion_checkpoints` (`agent_source_id`,`file_path_key`);--> statement-breakpoint
CREATE TABLE `model_pricings` (
	`id` text PRIMARY KEY NOT NULL,
	`model_id` text NOT NULL,
	`input_price` text,
	`output_price` text,
	`cache_read_price` text,
	`cache_write_price` text,
	`currency` text DEFAULT 'USD' NOT NULL,
	`effective_from` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`model_id`) REFERENCES `models`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "model_pricings_usd" CHECK("model_pricings"."currency" = 'USD'),
	CONSTRAINT "model_pricings_known_price" CHECK(coalesce("model_pricings"."input_price", "model_pricings"."output_price", "model_pricings"."cache_read_price", "model_pricings"."cache_write_price") IS NOT NULL),
	CONSTRAINT "input_price_length" CHECK(length("model_pricings"."input_price") BETWEEN 1 AND 25),
	CONSTRAINT "output_price_length" CHECK(length("model_pricings"."output_price") BETWEEN 1 AND 25),
	CONSTRAINT "cache_read_price_length" CHECK(length("model_pricings"."cache_read_price") BETWEEN 1 AND 25),
	CONSTRAINT "cache_write_price_length" CHECK(length("model_pricings"."cache_write_price") BETWEEN 1 AND 25)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `model_pricings_effective_uq` ON `model_pricings` (`model_id`,`effective_from`);--> statement-breakpoint
CREATE TABLE `models` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_id` text NOT NULL,
	`model_identifier` text NOT NULL,
	`display_name` text NOT NULL,
	`first_seen_at` integer,
	`last_seen_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `models_identifier_uq` ON `models` (`agent_id`,`model_identifier`);--> statement-breakpoint
CREATE UNIQUE INDEX `models_id_agent_uq` ON `models` (`id`,`agent_id`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`working_directory` text NOT NULL,
	`directory_key` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `projects_directory_uq` ON `projects` (`directory_key`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_id` text NOT NULL,
	`external_session_id` text NOT NULL,
	`project_id` text,
	`working_directory` text,
	`parent_session_id` text,
	`parent_external_session_id` text,
	`started_at` integer,
	`last_activity_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`parent_session_id`,`agent_id`) REFERENCES `sessions`(`id`,`agent_id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "sessions_not_own_parent" CHECK("sessions"."parent_session_id" <> "sessions"."id"),
	CONSTRAINT "sessions_not_own_external_parent" CHECK("sessions"."parent_external_session_id" <> "sessions"."external_session_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_external_uq` ON `sessions` (`agent_id`,`external_session_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_id_agent_uq` ON `sessions` (`id`,`agent_id`);--> statement-breakpoint
CREATE INDEX `sessions_agent_activity_idx` ON `sessions` (`agent_id`,last_activity_at DESC,`id`);--> statement-breakpoint
CREATE INDEX `sessions_activity_idx` ON `sessions` (last_activity_at DESC,`id`);--> statement-breakpoint
CREATE INDEX `sessions_project_activity_idx` ON `sessions` (`project_id`,last_activity_at DESC);--> statement-breakpoint
CREATE INDEX `sessions_parent_idx` ON `sessions` (`parent_session_id`,`agent_id`);--> statement-breakpoint
CREATE INDEX `sessions_external_parent_idx` ON `sessions` (`agent_id`,`parent_external_session_id`);--> statement-breakpoint
CREATE TABLE `token_usages` (
	`id` text PRIMARY KEY NOT NULL,
	`agent_id` text NOT NULL,
	`session_id` text NOT NULL,
	`turn_id` text,
	`model_id` text,
	`event_key` text NOT NULL,
	`reasoning_effort` text,
	`occurred_at` integer,
	`created_at` integer NOT NULL,
	`input_tokens` integer,
	`output_tokens` integer,
	`cache_read_tokens` integer,
	`cache_write_tokens` integer,
	`reasoning_tokens` integer,
	FOREIGN KEY (`session_id`,`agent_id`) REFERENCES `sessions`(`id`,`agent_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`turn_id`,`session_id`) REFERENCES `turns`(`id`,`session_id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`model_id`,`agent_id`) REFERENCES `models`(`id`,`agent_id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "input_tokens_non_negative" CHECK("token_usages"."input_tokens" IS NULL OR (typeof("token_usages"."input_tokens") = 'integer' AND "token_usages"."input_tokens" >= 0)),
	CONSTRAINT "output_tokens_non_negative" CHECK("token_usages"."output_tokens" IS NULL OR (typeof("token_usages"."output_tokens") = 'integer' AND "token_usages"."output_tokens" >= 0)),
	CONSTRAINT "cache_read_tokens_non_negative" CHECK("token_usages"."cache_read_tokens" IS NULL OR (typeof("token_usages"."cache_read_tokens") = 'integer' AND "token_usages"."cache_read_tokens" >= 0)),
	CONSTRAINT "cache_write_tokens_non_negative" CHECK("token_usages"."cache_write_tokens" IS NULL OR (typeof("token_usages"."cache_write_tokens") = 'integer' AND "token_usages"."cache_write_tokens" >= 0)),
	CONSTRAINT "reasoning_tokens_non_negative" CHECK("token_usages"."reasoning_tokens" IS NULL OR (typeof("token_usages"."reasoning_tokens") = 'integer' AND "token_usages"."reasoning_tokens" >= 0)),
	CONSTRAINT "token_usages_known_category" CHECK(coalesce("token_usages"."input_tokens", "token_usages"."output_tokens", "token_usages"."cache_read_tokens", "token_usages"."cache_write_tokens") IS NOT NULL),
	CONSTRAINT "token_usages_reasoning_subset" CHECK("token_usages"."reasoning_tokens" <= "token_usages"."output_tokens")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `token_usages_event_uq` ON `token_usages` (`agent_id`,`event_key`);--> statement-breakpoint
CREATE INDEX `token_usages_timeline_idx` ON `token_usages` (`session_id`,`occurred_at`,`id`);--> statement-breakpoint
CREATE INDEX `token_usages_turn_idx` ON `token_usages` (`turn_id`,`session_id`);--> statement-breakpoint
CREATE INDEX `token_usages_agent_time_idx` ON `token_usages` (`agent_id`,`occurred_at`);--> statement-breakpoint
CREATE INDEX `token_usages_time_idx` ON `token_usages` (`occurred_at`);--> statement-breakpoint
CREATE INDEX `token_usages_model_idx` ON `token_usages` (`model_id`,`agent_id`,`occurred_at`);--> statement-breakpoint
CREATE TABLE `turns` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`turn_key` text NOT NULL,
	`external_turn_id` text,
	`started_at` integer,
	`ended_at` integer,
	`outcome` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "outcome_allowed" CHECK("turns"."outcome" IN ('completed', 'failed', 'cancelled')),
	CONSTRAINT "turns_time_order" CHECK("turns"."ended_at" >= "turns"."started_at")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `turns_key_uq` ON `turns` (`session_id`,`turn_key`);--> statement-breakpoint
CREATE UNIQUE INDEX `turns_id_session_uq` ON `turns` (`id`,`session_id`);--> statement-breakpoint
CREATE INDEX `turns_history_idx` ON `turns` (`session_id`,`started_at`,`id`);