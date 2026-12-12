package jobs

import (
	"context"
	"log/slog"
	"time"

	"go.laravel.com/cache"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/queue"

	"app/models"
	"app/services"
	"app/uptime"
)

type CheckServer struct {
	ServerID      int64
	ScheduleToken string
}

func (CheckServer) JobOptions() queue.Options {
	return queue.Options{Timeout: 25 * time.Second}
}

func (j CheckServer) Handle(ctx context.Context) error {
	server, err := model.Find[models.Server](ctx, j.ServerID)
	if db.IsNotFound(err) {
		_ = cache.Forget(ctx, pendingKey(j.ServerID))

		return queue.Delete()
	}
	if err != nil {
		return err
	}

	// A stale job belongs to an older schedule, so it must not touch the
	// marker, log, or status of the current one.
	if server.ScheduleToken != j.ScheduleToken {
		return nil
	}
	if !server.IsActive {
		_ = cache.Forget(ctx, pendingKey(j.ServerID))

		return queue.Delete()
	}

	if err := cache.Forget(ctx, pendingKey(j.ServerID)); err != nil {
		slog.WarnContext(ctx, "could not clear uptime queue marker", "server_id", j.ServerID, "error", err)
	}

	lock := cache.Lock(checkLockKey(j.ServerID), 2*time.Minute)

	acquired, err := lock.Run(ctx, func(ctx context.Context) error {
		return check(ctx, &server)
	})
	if err != nil {
		return err
	}
	if !acquired {
		return nil
	}

	return nil
}

func check(ctx context.Context, server *models.Server) error {
	result := uptime.Check(ctx, server)

	check := models.UptimeCheck{
		ServerID:       server.ID,
		Status:         result.Status,
		StatusCode:     result.StatusCode,
		ResponseTimeMS: result.ResponseTimeMS,
		Error:          result.Error,
		CheckedAt:      result.CheckedAt,
	}
	if err := model.Create(ctx, &check); err != nil {
		return err
	}

	err := model.Update(ctx, server, db.Values{
		"last_checked_at":       result.CheckedAt,
		"last_status":           result.Status,
		"last_status_code":      result.StatusCode,
		"last_response_time_ms": result.ResponseTimeMS,
		"last_error":            result.Error,
	})
	if err != nil {
		return err
	}

	if err := services.From(ctx).UptimeLog.Record(ctx, server.ID, result); err != nil {
		slog.WarnContext(ctx, "could not write uptime quick log", "server_id", server.ID, "error", err)
	}

	return nil
}
