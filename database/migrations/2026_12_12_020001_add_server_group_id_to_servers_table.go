package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addServerGroupIDToServersTable(ctx context.Context) error {
	return schema.Alter(ctx, "servers", func(table *schema.Blueprint) {
		table.ForeignID("server_group_id").Nullable().Constrained().NullOnDelete()
	})
}
