package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createUptimeChecksTable(ctx context.Context) error {
	return schema.Create(ctx, "uptime_checks", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("server_id").Constrained().CascadeOnDelete()
		table.String("status").Length(10)
		table.Integer("status_code").Nullable()
		table.Integer("response_time_ms")
		table.Text("error").Nullable()
		table.Timestamp("checked_at")

		table.Index("server_id", "checked_at")
	})
}
