CREATE TABLE `usage_conflicts` (
	`agent_id` text NOT NULL,
	`event_key` text NOT NULL,
	PRIMARY KEY(`agent_id`, `event_key`),
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE no action
);
