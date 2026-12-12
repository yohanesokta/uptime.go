package publicstatus

import (
	"log/slog"
	"math"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
	"app/services"
	"app/uptime"
)

type PublicGroup struct {
	Name string `json:"name"`
}

type Server struct {
	Name             string         `json:"name"`
	URL              string         `json:"url"`
	IntervalSeconds  int            `json:"interval_seconds"`
	Latest           *uptime.Result `json:"latest"`
	UptimePercentage float64        `json:"uptime_percentage"`
	RecentChecks     int            `json:"recent_checks"`
}

type Summary struct {
	Total int `json:"total"`
	Up    int `json:"up"`
	Down  int `json:"down"`
}

func Show(r *web.Request) *web.Response {
	token := r.PathValue("token")
	if token == "" {
		return web.Abort(404)
	}

	group, err := model.Query[models.ServerGroup]().
		WhereEq("share_token", token).
		First(r)
	if db.IsNotFound(err) {
		return web.Abort(404)
	}
	if err != nil {
		return web.Fail(err)
	}

	servers, err := model.Query[models.Server]().
		WhereEq("server_group_id", group.ID).
		OrderBy("name").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	serverIDs := make([]int64, len(servers))
	for i, server := range servers {
		serverIDs[i] = server.ID
	}

	latest := make(map[int64]uptime.Result, len(servers))
	if results, err := services.From(r).UptimeLog.Latest(r, serverIDs); err != nil {
		slog.WarnContext(r, "could not read the uptime quick log", "error", err)
	} else {
		latest = results
	}

	log := services.From(r).UptimeLog
	summary := Summary{Total: len(servers)}
	views := make([]Server, len(servers))
	for i, server := range servers {
		view := Server{
			Name:            server.Name,
			URL:             server.URL,
			IntervalSeconds: server.IntervalSeconds,
		}

		if result, ok := latest[server.ID]; ok {
			view.Latest = &result
		} else {
			view.Latest = uptime.StoredResult(server)
		}

		switch {
		case view.Latest == nil:
		case view.Latest.Status == models.StatusUp:
			summary.Up++
		default:
			summary.Down++
		}

		recent, err := log.Recent(r, server.ID, 30)
		if err != nil {
			slog.WarnContext(r, "could not read recent uptime checks", "server_id", server.ID, "error", err)
		} else if len(recent) > 0 {
			view.RecentChecks = len(recent)
			up := 0
			for _, result := range recent {
				if result.Status == models.StatusUp {
					up++
				}
			}
			view.UptimePercentage = math.Round(float64(up)/float64(len(recent))*10000) / 100
		}

		views[i] = view
	}

	return inertia.Render("PublicStatus", inertia.Props{
		"group":   PublicGroup{Name: group.Name},
		"servers": views,
		"summary": summary,
	})
}
