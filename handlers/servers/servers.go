package servers

import (
	"log/slog"
	"math"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/str"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/jobs"
	"app/models"
	"app/services"
	"app/uptime"
)

type StoreServer struct {
	Name            string `json:"name"`
	URL             string `json:"url"`
	ServerGroupID   *int64 `json:"server_group_id"`
	IntervalSeconds int    `json:"interval_seconds"`
}

func (f *StoreServer) Rules(r *web.Request) (validation.Rules, error) {
	user := models.CurrentUser(r)
	userID := int64(0)
	if user != nil {
		userID = user.ID
	}

	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(255)),
		rule.Field(&f.URL, rule.Required, rule.URL, rule.URLSchemes("http", "https"), rule.Max(2048)),
		rule.Field(&f.ServerGroupID, model.Exists[models.ServerGroup]().Where("user_id", userID)),
		rule.Field(&f.IntervalSeconds, rule.Required, rule.In(5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60)),
	), nil
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[StoreServer]()
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	if user == nil {
		return web.Abort(401)
	}

	server := models.Server{
		UserID:          user.ID,
		Name:            form.Name,
		URL:             form.URL,
		ServerGroupID:   form.ServerGroupID,
		IntervalSeconds: form.IntervalSeconds,
		TimeoutSeconds:  timeoutFor(form.IntervalSeconds),
		IsActive:        true,
		ScheduleToken:   str.UUID(),
		NextCheckAt:     date.Now(r),
	}
	if err := model.Create(r, &server); err != nil {
		return web.Fail(err)
	}

	if err := jobs.QueueCheck(r, &server); err != nil {
		slog.WarnContext(r, "could not queue the first uptime check", "server_id", server.ID, "error", err)
	}

	inertia.Flash(r, "status", "Server added. The first check is on its way.")

	return web.RedirectRoute("servers.show", "server", &server)
}

type UpdateServer struct {
	ServerGroupID validation.Sometimes[*int64] `json:"server_group_id"`
}

func (f *UpdateServer) Rules(r *web.Request) (validation.Rules, error) {
	user := models.CurrentUser(r)
	userID := int64(0)
	if user != nil {
		userID = user.ID
	}

	return validation.For(f,
		rule.Field(&f.ServerGroupID, model.Exists[models.ServerGroup]().Where("user_id", userID)),
	), nil
}

func Update(r *web.Request) *web.Response {
	server, err := model.FromRoute[models.Server](r, "server")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.ViewServer(&server)); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[UpdateServer]()
	if err != nil {
		return web.Fail(err)
	}

	if err := model.Update(r, &server, db.Values{"server_group_id": form.ServerGroupID}); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "status", "Server group updated.")

	return web.Back()
}

type Stats struct {
	Total             int     `json:"total"`
	Up                int     `json:"up"`
	Down              int     `json:"down"`
	UptimePercentage  float64 `json:"uptime_percentage"`
	AvgResponseTimeMS float64 `json:"avg_response_time_ms"`
}

func Show(r *web.Request) *web.Response {
	server, err := model.FromRoute[models.Server](r, "server")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.ViewServer(&server)); err != nil {
		return web.Fail(err)
	}

	checks, err := model.Query[models.UptimeCheck]().
		WhereEq("server_id", server.ID).
		OrderByDesc("checked_at").
		Limit(200).
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	total, err := model.Query[models.UptimeCheck]().WhereEq("server_id", server.ID).Count(r)
	if err != nil {
		return web.Fail(err)
	}
	up, err := model.Query[models.UptimeCheck]().
		WhereEq("server_id", server.ID).
		WhereEq("status", models.StatusUp).
		Count(r)
	if err != nil {
		return web.Fail(err)
	}
	average, err := model.Query[models.UptimeCheck]().
		WhereEq("server_id", server.ID).
		Avg[*float64](r, "response_time_ms")
	if err != nil {
		return web.Fail(err)
	}

	stats := Stats{Total: total, Up: up, Down: total - up}
	if total > 0 {
		stats.UptimePercentage = math.Round(float64(up)/float64(total)*10000) / 100
	}
	if average != nil {
		stats.AvgResponseTimeMS = math.Round(*average*100) / 100
	}

	latest := uptime.StoredResult(server)
	if results, err := services.From(r).UptimeLog.Latest(r, []int64{server.ID}); err != nil {
		slog.WarnContext(r, "could not read the uptime quick log", "server_id", server.ID, "error", err)
	} else if result, ok := results[server.ID]; ok {
		latest = &result
	}

	return inertia.Render("Servers/Show", inertia.Props{
		"server": uptime.ServerStatus{Server: server, Latest: latest},
		"checks": checks,
		"stats":  stats,
	})
}

func Destroy(r *web.Request) *web.Response {
	server, err := model.FromRoute[models.Server](r, "server")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.DeleteServer(&server)); err != nil {
		return web.Fail(err)
	}

	if err := jobs.CancelChecks(r, server.ID); err != nil {
		return web.Fail(err)
	}
	if err := services.From(r).UptimeLog.Forget(r, server.ID); err != nil {
		slog.WarnContext(r, "could not clear the uptime quick log", "server_id", server.ID, "error", err)
	}

	if _, err := model.Query[models.UptimeCheck]().WhereEq("server_id", server.ID).Delete(r); err != nil {
		return web.Fail(err)
	}
	if err := model.Delete(r, &server); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "status", "Server removed and its checks cancelled.")

	return web.RedirectRoute("dashboard")
}

func timeoutFor(intervalSeconds int) int {
	timeout := intervalSeconds - 1
	if timeout > 10 {
		timeout = 10
	}
	if timeout < 2 {
		timeout = 2
	}

	return timeout
}
