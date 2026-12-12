package uptime

import (
	"context"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/httpclient"

	"app/models"
)

type ServerStatus struct {
	models.Server
	Latest *Result `json:"latest"`
}

func Check(ctx context.Context, server *models.Server) Result {
	timeout := time.Duration(server.TimeoutSeconds) * time.Second
	if timeout <= 0 {
		timeout = 10 * time.Second
	}

	started := time.Now()
	response, err := httpclient.Timeout(timeout).Get(ctx, server.URL)
	elapsed := time.Since(started).Milliseconds()
	checkedAt := date.Now(ctx)

	if err != nil {
		message := truncate(err.Error(), 500)

		return Result{
			Status:         models.StatusDown,
			ResponseTimeMS: elapsed,
			Error:          &message,
			CheckedAt:      checkedAt,
		}
	}

	status := models.StatusUp
	if response.Failed() {
		status = models.StatusDown
	}

	code := response.Status

	return Result{
		Status:         status,
		StatusCode:     &code,
		ResponseTimeMS: elapsed,
		CheckedAt:      checkedAt,
	}
}

func truncate(value string, max int) string {
	if len(value) <= max {
		return value
	}

	return strings.TrimSpace(value[:max]) + "..."
}
