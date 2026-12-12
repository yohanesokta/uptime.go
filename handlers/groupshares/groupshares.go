package groupshares

import (
	"strconv"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/str"
	"go.laravel.com/web"

	"app/models"
)

const maxSlugLength = 40

func Store(r *web.Request) *web.Response {
	group, err := model.FromRoute[models.ServerGroup](r, "group")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.UpdateGroup(&group)); err != nil {
		return web.Fail(err)
	}

	if group.ShareToken == nil {
		slug, err := uniqueSlug(r, &group)
		if err != nil {
			return web.Fail(err)
		}

		if err := model.Update(r, &group, db.Values{"share_token": slug}); err != nil {
			return web.Fail(err)
		}
	}

	inertia.Flash(r, "status", "Public status link is now active.")

	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	group, err := model.FromRoute[models.ServerGroup](r, "group")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.UpdateGroup(&group)); err != nil {
		return web.Fail(err)
	}

	if err := model.Update(r, &group, db.Values{"share_token": nil}); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "status", "Public status link has been revoked.")

	return web.Back()
}

// uniqueSlug turns the group's public name into a readable URL segment and adds
// a numeric suffix when another group already uses it.
func uniqueSlug(r *web.Request, group *models.ServerGroup) (string, error) {
	base := strings.Trim(str.Slug(group.Name), "-")
	if base == "" {
		base = "group"
	}

	candidate := truncateSlug(base, maxSlugLength)
	for suffix := 2; ; suffix++ {
		taken, err := model.Query[models.ServerGroup]().
			WhereEq("share_token", candidate).
			WhereNe("id", group.ID).
			Exists(r)
		if err != nil {
			return "", err
		}
		if !taken {
			return candidate, nil
		}

		tail := "-" + strconv.Itoa(suffix)
		candidate = truncateSlug(base, maxSlugLength-len(tail)) + tail
	}
}

func truncateSlug(slug string, length int) string {
	if length <= 0 {
		return "group"
	}
	if len(slug) <= length {
		return slug
	}

	trimmed := strings.Trim(slug[:length], "-")
	if trimmed == "" {
		return "group"
	}

	return trimmed
}
