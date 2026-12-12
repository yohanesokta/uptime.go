package commands

import (
	"context"

	"go.laravel.com/schedule"

	"app/jobs"
)

func Schedule(ctx context.Context, s *schedule.Schedule) {
	s.Call("uptime:dispatch-checks", jobs.DispatchDueChecks).
		EveryFiveSeconds().
		WithoutOverlapping().
		OnOneRunner()
}
