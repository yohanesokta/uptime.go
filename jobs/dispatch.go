package jobs

import (
	"context"
	"strconv"
	"time"

	"go.laravel.com/cache"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/queue"

	"app/models"
)

// DispatchDueChecks claims servers whose next check is due and queues one
// check per server. The conditional update is the source of truth, so several
// schedulers can run this at the same time without queueing duplicates.
func DispatchDueChecks(ctx context.Context) error {
	now := date.Now(ctx)

	servers, err := model.Query[models.Server]().
		WhereEq("is_active", true).
		WhereLe("next_check_at", now).
		OrderBy("next_check_at").
		Limit(200).
		Get(ctx)
	if err != nil {
		return err
	}

	for _, server := range servers {
		next := now.Add(time.Duration(server.IntervalSeconds) * time.Second)

		claimed, err := model.Query[models.Server]().
			WhereEq("id", server.ID).
			WhereEq("is_active", true).
			WhereLe("next_check_at", now).
			Update(ctx, db.Values{"next_check_at": next})
		if err != nil {
			return err
		}
		if claimed == 0 {
			continue
		}

		if err := QueueCheck(ctx, &server); err != nil {
			return err
		}
	}

	return nil
}

// QueueCheck dispatches a check unless this server already has one pending.
func QueueCheck(ctx context.Context, server *models.Server) error {
	queued, err := cache.Add(
		ctx,
		pendingKey(server.ID),
		server.ScheduleToken,
		10*time.Minute,
	)
	if err != nil {
		return err
	}
	if !queued {
		return nil
	}

	_, err = queue.Dispatch(ctx, CheckServer{
		ServerID:      server.ID,
		ScheduleToken: server.ScheduleToken,
	})
	if err != nil {
		_ = cache.Forget(ctx, pendingKey(server.ID))

		return err
	}

	return nil
}

// CancelChecks releases the queue markers for a server. Any job already on the
// queue sees that the server is gone and deletes itself.
func CancelChecks(ctx context.Context, serverID int64) error {
	if err := cache.Forget(ctx, pendingKey(serverID)); err != nil {
		return err
	}

	return cache.Forget(ctx, checkLockKey(serverID))
}

func pendingKey(serverID int64) string {
	return "uptime:server:" + strconv.FormatInt(serverID, 10) + ":queued"
}

func checkLockKey(serverID int64) string {
	return "uptime:server:" + strconv.FormatInt(serverID, 10) + ":checking"
}
