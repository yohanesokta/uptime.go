package migrations

import "go.laravel.com/db"

var All = []db.Migration{
	{Name: "0001_01_01_000000_create_users_table", Run: createUsersTable},
	{Name: "0001_01_01_000001_create_cache_table", Run: createCacheTable},
	{Name: "0001_01_01_000002_create_jobs_table", Run: createJobsTable},
	{Name: "2026_12_12_000000_add_social_login_to_users_table", Run: addSocialLoginToUsersTable},
	{Name: "2026_12_12_010000_create_servers_table", Run: createServersTable},
	{Name: "2026_12_12_010001_create_uptime_checks_table", Run: createUptimeChecksTable},
	{Name: "2026_12_12_020000_create_server_groups_table", Run: createServerGroupsTable},
	{Name: "2026_12_12_020001_add_server_group_id_to_servers_table", Run: addServerGroupIDToServersTable},
}
