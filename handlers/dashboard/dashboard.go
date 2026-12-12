package dashboard

import (
	"log/slog"

	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/urls"
	"go.laravel.com/web"

	"app/models"
	"app/services"
	"app/uptime"
)

type Summary struct {
	Total int `json:"total"`
	Up    int `json:"up"`
	Down  int `json:"down"`
}

type Group struct {
	ID          int64  `json:"id"`
	Name        string `json:"name"`
	ShareURL    string `json:"share_url"`
	ServerCount int    `json:"server_count"`
}

func Show(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	if user == nil {
		return web.Abort(401)
	}

	groups, err := model.Query[models.ServerGroup]().
		WhereEq("user_id", user.ID).
		OrderBy("name").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	servers, err := model.Query[models.Server]().
		WhereEq("user_id", user.ID).
		OrderBy("name").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	latest := make(map[int64]uptime.Result, len(servers))
	serverIDs := make([]int64, len(servers))
	for i, server := range servers {
		serverIDs[i] = server.ID
	}
	if results, err := services.From(r).UptimeLog.Latest(r, serverIDs); err != nil {
		slog.WarnContext(r, "could not read the uptime quick log", "error", err)
	} else {
		latest = results
	}

	summary := Summary{Total: len(servers)}
	views := make([]uptime.ServerStatus, len(servers))
	for i, server := range servers {
		result, ok := latest[server.ID]
		if ok {
			views[i] = uptime.ServerStatus{Server: server, Latest: &result}
		} else {
			views[i] = uptime.ServerStatus{Server: server, Latest: uptime.StoredResult(server)}
		}

		switch {
		case views[i].Latest == nil:
		case views[i].Latest.Status == models.StatusUp:
			summary.Up++
		default:
			summary.Down++
		}
	}

	counts := make(map[int64]int, len(groups))
	for _, server := range servers {
		if server.ServerGroupID != nil {
			counts[*server.ServerGroupID]++
		}
	}

	groupViews := make([]Group, len(groups))
	for i, group := range groups {
		groupViews[i] = Group{
			ID:          group.ID,
			Name:        group.Name,
			ServerCount: counts[group.ID],
		}

		if group.ShareToken != nil {
			shareURL, err := urls.Route(r, "public.status", "token", *group.ShareToken)
			if err != nil {
				return web.Fail(err)
			}

			groupViews[i].ShareURL = shareURL
		}
	}

	return inertia.Render("Dashboard", inertia.Props{
		"servers": views,
		"groups":  groupViews,
		"summary": summary,
	})
}
