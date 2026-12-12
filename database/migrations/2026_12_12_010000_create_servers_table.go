package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createServersTable(ctx context.Context) error {
	return schema.Create(ctx, "servers", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()
		table.String("name")
		table.String("url").Length(2048)
		table.Integer("interval_seconds")
		table.Integer("timeout_seconds").Default(10)
		table.Boolean("is_active").Default(true)
		table.String("schedule_token").Length(36)
		table.Timestamp("next_check_at")
		table.Timestamp("last_checked_at").Nullable()
		table.String("last_status").Length(10).Nullable()
		table.Integer("last_status_code").Nullable()
		table.Integer("last_response_time_ms").Nullable()
		table.Text("last_error").Nullable()
		table.Timestamps()

		table.Index("user_id")
		table.Index("is_active", "next_check_at")
	})
}
