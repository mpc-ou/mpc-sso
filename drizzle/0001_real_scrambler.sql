CREATE TABLE `member_allowlist` (
	`email` text PRIMARY KEY NOT NULL,
	`portal_membership_id` text NOT NULL,
	`status` text NOT NULL,
	`account_disabled` integer DEFAULT false NOT NULL,
	`portal_updated_at` integer NOT NULL,
	`synced_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_state` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
