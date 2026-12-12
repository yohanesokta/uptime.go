package feature_test

import (
	"net/url"
	"strconv"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/factory"
	"go.laravel.com/model"

	"app/database/factories"
	"app/models"
	"app/services"
	"app/tests"
	"app/uptime"
)

func TestUsersCanCreateGroups(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)

	client.ActingAs(&user).Post("/groups", url.Values{"name": {"Production"}}).
		AssertRedirect("/dashboard")

	client.AssertDatabaseHas("server_groups", db.Values{
		"user_id": user.ID,
		"name":    "Production",
	})
}

func TestServersCanBeAddedToAGroup(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	group := client.Create(factories.ServerGroup.For("user", user))

	client.ActingAs(&user).Post("/servers", url.Values{
		"name":             {"API"},
		"url":              {"https://example.com"},
		"interval_seconds": {"10"},
		"server_group_id":  {strconv.FormatInt(group.ID, 10)},
	})

	client.AssertDatabaseHas("servers", db.Values{
		"user_id":         user.ID,
		"server_group_id": group.ID,
	})
}

func TestServersCannotJoinAnotherUsersGroup(t *testing.T) {
	client := tests.New(t)
	owner := client.Create(factories.User)
	other := client.Create(factories.User)
	group := client.Create(factories.ServerGroup.For("user", other))

	client.ActingAs(&owner).Post("/servers", url.Values{
		"name":             {"API"},
		"url":              {"https://example.com"},
		"interval_seconds": {"10"},
		"server_group_id":  {strconv.FormatInt(group.ID, 10)},
	}).AssertInvalid("server_group_id")

	client.AssertDatabaseEmpty("servers")
}

func TestServersCanMoveBetweenGroups(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	first := client.Create(factories.ServerGroup.For("user", user))
	second := client.Create(factories.ServerGroup.For("user", user))
	server := client.Create(factories.Server.For("user", user))

	path := "/servers/" + strconv.FormatInt(server.ID, 10)

	client.ActingAs(&user).From("/dashboard").PutJSON(path, map[string]any{"server_group_id": first.ID}).
		AssertRedirectBack()

	client.AssertDatabaseHas("servers", db.Values{"id": server.ID, "server_group_id": first.ID})

	client.ActingAs(&user).From("/dashboard").PutJSON(path, map[string]any{"server_group_id": second.ID}).
		AssertRedirectBack()

	client.AssertDatabaseHas("servers", db.Values{"id": server.ID, "server_group_id": second.ID})

	client.ActingAs(&user).From("/dashboard").PutJSON(path, map[string]any{"server_group_id": nil}).
		AssertRedirectBack()

	client.AssertDatabaseHas("servers", db.Values{"id": server.ID, "server_group_id": nil})
}

func TestGroupsCanBeSharedAndRevoked(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	group := client.Create(factories.ServerGroup.For("user", user).State(func(_ *factory.Faker, group *models.ServerGroup) {
		group.Name = "Production API"
	}))
	server := client.Create(factories.Server.For("user", user).State(func(_ *factory.Faker, server *models.Server) {
		server.ServerGroupID = &group.ID
	}))

	services.From(client.Context()).UptimeLog = &fakeLog{
		results: map[int64]uptime.Result{
			server.ID: {
				Status:         models.StatusUp,
				ResponseTimeMS: 18,
				CheckedAt:      client.Now(),
			},
		},
	}

	groupsPath := "/groups/" + strconv.FormatInt(group.ID, 10)

	client.ActingAs(&user).From("/dashboard").Post(groupsPath+"/share", url.Values{}).AssertRedirectBack()

	shared, err := model.Find[models.ServerGroup](client.Context(), group.ID)
	if err != nil {
		t.Fatal(err)
	}
	if shared.ShareToken == nil || *shared.ShareToken != "production-api" {
		t.Fatalf("unexpected public slug: %v", shared.ShareToken)
	}

	guest := client.NewBrowser()
	guest.Get("/status/production-api").
		AssertInertia("PublicStatus").
		AssertProp("group.name", group.Name).
		AssertProp("summary.total", 1).
		AssertProp("summary.up", 1).
		AssertProp("servers.0.name", server.Name)

	client.ActingAs(&user).From("/dashboard").Delete(groupsPath + "/share").AssertRedirectBack()

	guest.Get("/status/production-api").AssertNotFound()
}

func TestPublicSlugsStayUnique(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	first := client.Create(factories.ServerGroup.For("user", user).State(func(_ *factory.Faker, group *models.ServerGroup) {
		group.Name = "Production"
	}))
	second := client.Create(factories.ServerGroup.For("user", user).State(func(_ *factory.Faker, group *models.ServerGroup) {
		group.Name = "Production"
	}))

	client.ActingAs(&user).From("/dashboard").
		Post("/groups/"+strconv.FormatInt(first.ID, 10)+"/share", url.Values{}).AssertRedirectBack()
	client.ActingAs(&user).From("/dashboard").
		Post("/groups/"+strconv.FormatInt(second.ID, 10)+"/share", url.Values{}).AssertRedirectBack()

	sharedFirst, err := model.Find[models.ServerGroup](client.Context(), first.ID)
	if err != nil {
		t.Fatal(err)
	}
	sharedSecond, err := model.Find[models.ServerGroup](client.Context(), second.ID)
	if err != nil {
		t.Fatal(err)
	}

	if sharedFirst.ShareToken == nil || *sharedFirst.ShareToken != "production" {
		t.Fatalf("unexpected first slug: %v", sharedFirst.ShareToken)
	}
	if sharedSecond.ShareToken == nil || *sharedSecond.ShareToken != "production-2" {
		t.Fatalf("unexpected second slug: %v", sharedSecond.ShareToken)
	}
}

func TestOnlyTheOwnerCanManageGroups(t *testing.T) {
	client := tests.New(t)
	owner := client.Create(factories.User)
	other := client.Create(factories.User)
	group := client.Create(factories.ServerGroup.For("user", owner))
	path := "/groups/" + strconv.FormatInt(group.ID, 10)

	client.ActingAs(&other).Post(path+"/share", url.Values{}).AssertForbidden()
	client.ActingAs(&other).Delete(path).AssertForbidden()

	client.AssertDatabaseHas("server_groups", db.Values{"id": group.ID})
}

func TestDeletingAGroupKeepsItsServers(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	group := client.Create(factories.ServerGroup.For("user", user))
	server := client.Create(factories.Server.For("user", user).State(func(_ *factory.Faker, server *models.Server) {
		server.ServerGroupID = &group.ID
	}))

	client.ActingAs(&user).Delete("/groups/" + strconv.FormatInt(group.ID, 10)).
		AssertRedirect("/dashboard")

	client.AssertDatabaseMissing("server_groups", db.Values{"id": group.ID})
	client.AssertDatabaseHas("servers", db.Values{"id": server.ID, "server_group_id": nil})
}

func TestPublicStatusOnlyShowsItsGroup(t *testing.T) {
	client := tests.New(t)
	user := client.Create(factories.User)
	group := client.Create(factories.ServerGroup.For("user", user))
	otherGroup := client.Create(factories.ServerGroup.For("user", user))

	shown := client.Create(factories.Server.For("user", user).State(func(_ *factory.Faker, server *models.Server) {
		server.ServerGroupID = &group.ID
	}))
	client.Create(factories.Server.For("user", user).State(func(_ *factory.Faker, server *models.Server) {
		server.ServerGroupID = &otherGroup.ID
	}))
	client.Create(factories.Server.For("user", user))

	if err := model.Update(client.Context(), &group, db.Values{"share_token": "share-me"}); err != nil {
		t.Fatal(err)
	}

	client.Get("/status/share-me").
		AssertInertia("PublicStatus").
		AssertProp("summary.total", 1).
		AssertProp("servers.0.name", shown.Name)
}
