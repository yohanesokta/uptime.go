package feature_test

import (
	"context"
	"net/url"
	"strconv"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/factory"
	"go.laravel.com/httpclienttest"
	"go.laravel.com/model"
	"go.laravel.com/queuetest"

	"app/database/factories"
	"app/jobs"
	"app/models"
	"app/services"
	"app/tests"
	"app/uptime"
)

func TestUsersCanAddServers(t *testing.T) {
	client := tests.New(t)
	queued := queuetest.New(client)
	user := client.Create(factories.User)

	response := client.ActingAs(&user).Post("/servers", url.Values{
		"name":             {"Production API"},
		"url":              {"https://example.com/health"},
		"interval_seconds": {"15"},
	})

	server, err := model.Query[models.Server]().WhereEq("user_id", user.ID).First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	response.AssertRedirect("/servers/" + strconv.FormatInt(server.ID, 10))

	if server.Name != "Production API" || server.IntervalSeconds != 15 {
		t.Fatalf("unexpected server: %+v", server)
	}

	queued.AssertPushed(func(job queuetest.Job[jobs.CheckServer]) bool {
		return job.Job.ServerID == server.ID && job.Job.ScheduleToken == server.ScheduleToken
	})
}

func TestServerIntervalsMustBeFiveSecondSteps(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)

	client.ActingAs(&user).Post("/servers", url.Values{
		"name":             {"Bad interval"},
		"url":              {"https://example.com"},
		"interval_seconds": {"7"},
	}).AssertInvalid("interval_seconds")

	client.AssertDatabaseEmpty("servers")
}

func TestUsersCannotSeeAnotherUsersServer(t *testing.T) {
	client := tests.New(t)
	owner := client.Create(factories.User)
	other := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", owner))

	client.ActingAs(&other).Get("/servers/" + strconv.FormatInt(server.ID, 10)).AssertForbidden()
	client.ActingAs(&other).Delete("/servers/" + strconv.FormatInt(server.ID, 10)).AssertForbidden()
}

func TestUsersCanEditServers(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user))
	path := "/servers/" + strconv.FormatInt(server.ID, 10)

	client.ActingAs(&user).From(path).PutJSON(path, map[string]any{
		"name":             "Renamed API",
		"url":              "https://example.com/new",
		"interval_seconds": 30,
	}).AssertRedirectBack()

	client.AssertDatabaseHas("servers", db.Values{
		"id":               server.ID,
		"name":             "Renamed API",
		"url":              "https://example.com/new",
		"interval_seconds": 30,
		"timeout_seconds":  10,
	})
}

func TestServerEditsValidateTheURL(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user))
	path := "/servers/" + strconv.FormatInt(server.ID, 10)

	client.ActingAs(&user).From(path).PutJSON(path, map[string]any{
		"url": "ftp://example.com",
	}).AssertInvalid("url")

	client.AssertDatabaseHas("servers", db.Values{"id": server.ID, "url": server.URL})
}

func TestServerDetailShowsActivityAndGroups(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user))
	group := client.Create(factories.ServerGroup.For("user", user))

	client.ActingAs(&user).Get("/servers/"+strconv.FormatInt(server.ID, 10)).
		AssertInertia("Servers/Show").
		AssertProp("active_days", 1).
		AssertProp("groups.0.name", group.Name)
}

func TestDashboardListsOnlyTheUsersServers(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	client.Create(factories.Server.For("user", user))
	client.Create(factories.Server.For("user", client.Create(factories.User)))

	client.ActingAs(&user).Get("/dashboard").
		AssertInertia("Dashboard").
		AssertProp("summary.total", 1)
}

func TestServerDetailShowsDetailedChecks(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user))

	for _, status := range []models.CheckStatus{models.StatusUp, models.StatusDown} {
		check := models.UptimeCheck{
			ServerID:       server.ID,
			Status:         status,
			ResponseTimeMS: 25,
			CheckedAt:      client.Now(),
		}
		if err := model.Create(client.Context(), &check); err != nil {
			t.Fatal(err)
		}
	}

	client.ActingAs(&user).Get("/servers/"+strconv.FormatInt(server.ID, 10)).
		AssertInertia("Servers/Show").
		AssertProp("stats.total", 2).
		AssertProp("stats.up", 1).
		AssertProp("stats.down", 1)
}

func TestDeletingAServerRemovesItsChecks(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user))

	check := models.UptimeCheck{
		ServerID:       server.ID,
		Status:         models.StatusUp,
		ResponseTimeMS: 12,
		CheckedAt:      client.Now(),
	}
	if err := model.Create(client.Context(), &check); err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&user).Delete("/servers/" + strconv.FormatInt(server.ID, 10)).
		AssertRedirect("/dashboard")

	client.AssertDatabaseMissing("servers", db.Values{"id": server.ID})
	client.AssertDatabaseMissing("uptime_checks", db.Values{"server_id": server.ID})
}

func TestDispatchQueuesOnlyDueActiveServers(t *testing.T) {
	client := tests.New(t)
	client.FreezeSecond()
	queued := queuetest.New(client)
	user := client.Create(factories.User)

	due := client.Create(factories.Server.For("user", user))
	inactive := client.Create(factories.Server.For("user", user).State(func(_ *factory.Faker, server *models.Server) {
		server.IsActive = false
	}))
	future := client.Create(factories.Server.For("user", user).State(func(_ *factory.Faker, server *models.Server) {
		server.NextCheckAt = client.Now().Add(time.Minute)
	}))

	if err := jobs.DispatchDueChecks(client.Context()); err != nil {
		t.Fatal(err)
	}

	queued.AssertPushedTimes[jobs.CheckServer](1)
	queued.AssertPushed(func(job queuetest.Job[jobs.CheckServer]) bool {
		return job.Job.ServerID == due.ID
	})

	reloaded, err := model.Find[models.Server](client.Context(), due.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !reloaded.NextCheckAt.After(client.Now()) {
		t.Fatalf("next check was not advanced: %s", reloaded.NextCheckAt)
	}

	unchanged, err := model.Find[models.Server](client.Context(), future.ID)
	if err != nil {
		t.Fatal(err)
	}
	if !unchanged.NextCheckAt.Equal(future.NextCheckAt) {
		t.Fatal("a future server was rescheduled")
	}

	paused, err := model.Find[models.Server](client.Context(), inactive.ID)
	if err != nil {
		t.Fatal(err)
	}
	if paused.IsActive {
		t.Fatal("an inactive server was activated")
	}
}

func TestQueueCheckDoesNotQueueTheSameServerTwice(t *testing.T) {
	client := tests.New(t)
	queued := queuetest.New(client)
	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user))

	if err := jobs.QueueCheck(client.Context(), &server); err != nil {
		t.Fatal(err)
	}
	if err := jobs.QueueCheck(client.Context(), &server); err != nil {
		t.Fatal(err)
	}

	queued.AssertPushedTimes[jobs.CheckServer](1)
}

func TestCheckServerRecordsTheResult(t *testing.T) {
	client := tests.New(t)
	httpclienttest.New(client).Respond("example.com/health", httpclienttest.Status(200))

	log := &fakeLog{}
	services.From(client.Context()).UptimeLog = log

	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user).State(func(_ *factory.Faker, server *models.Server) {
		server.URL = "https://example.com/health"
	}))

	client.Attempt(jobs.CheckServer{ServerID: server.ID, ScheduleToken: server.ScheduleToken}).
		AssertSucceeded()

	client.AssertDatabaseHas("uptime_checks", db.Values{
		"server_id":   server.ID,
		"status":      models.StatusUp,
		"status_code": 200,
	})

	reloaded, err := model.Find[models.Server](client.Context(), server.ID)
	if err != nil {
		t.Fatal(err)
	}
	if reloaded.LastStatus == nil || *reloaded.LastStatus != models.StatusUp {
		t.Fatalf("server status was not updated: %+v", reloaded.LastStatus)
	}

	if len(log.results) != 1 || log.results[server.ID].Status != models.StatusUp {
		t.Fatalf("quick log was not written: %+v", log.results)
	}
}

func TestCheckServerStoresFailedRequests(t *testing.T) {
	client := tests.New(t)
	httpclienttest.New(client).Respond("example.com/down", httpclienttest.Status(503))

	services.From(client.Context()).UptimeLog = &fakeLog{}

	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user).State(func(_ *factory.Faker, server *models.Server) {
		server.URL = "https://example.com/down"
	}))

	client.Attempt(jobs.CheckServer{ServerID: server.ID, ScheduleToken: server.ScheduleToken}).
		AssertSucceeded()

	client.AssertDatabaseHas("uptime_checks", db.Values{
		"server_id":   server.ID,
		"status":      models.StatusDown,
		"status_code": 503,
	})
}

func TestStaleAndOrphanedChecksAreDeleted(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user))

	client.Attempt(jobs.CheckServer{ServerID: server.ID, ScheduleToken: "old-token"}).
		AssertSucceeded()
	client.AssertDatabaseEmpty("uptime_checks")

	client.Attempt(jobs.CheckServer{ServerID: 999999, ScheduleToken: server.ScheduleToken}).
		AssertDeleted()

	client.AssertDatabaseEmpty("uptime_checks")
}

func TestDispatchTickQueuesDueServers(t *testing.T) {
	client := tests.New(t)
	client.FreezeSecond()
	queued := queuetest.New(client)
	user := client.Create(factories.User)
	server := client.Create(factories.Server.For("user", user))

	if err := client.Tick("uptime:dispatch-checks"); err != nil {
		t.Fatal(err)
	}

	queued.AssertPushed(func(job queuetest.Job[jobs.CheckServer]) bool {
		return job.Job.ServerID == server.ID
	})
}

type fakeLog struct {
	results map[int64]uptime.Result
}

func (l *fakeLog) Record(_ context.Context, serverID int64, result uptime.Result) error {
	if l.results == nil {
		l.results = make(map[int64]uptime.Result)
	}
	l.results[serverID] = result

	return nil
}

func (l *fakeLog) Latest(_ context.Context, serverIDs []int64) (map[int64]uptime.Result, error) {
	results := make(map[int64]uptime.Result)
	for _, id := range serverIDs {
		if result, ok := l.results[id]; ok {
			results[id] = result
		}
	}

	return results, nil
}

func (l *fakeLog) Recent(_ context.Context, serverID int64, _ int64) ([]uptime.Result, error) {
	if result, ok := l.results[serverID]; ok {
		return []uptime.Result{result}, nil
	}

	return nil, nil
}

func (l *fakeLog) Forget(_ context.Context, serverID int64) error {
	delete(l.results, serverID)

	return nil
}
