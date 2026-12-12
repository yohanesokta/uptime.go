package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createServerGroupsTable(ctx context.Context) error {
	return schema.Create(ctx, "server_groups", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()
		table.String("name")
		table.String("share_token").Length(40).Nullable().Unique()
		table.Timestamps()

		table.Index("user_id")
	})
}
