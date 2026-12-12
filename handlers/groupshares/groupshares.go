package groupshares

import (
	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/str"
	"go.laravel.com/web"

	"app/models"
)

func Store(r *web.Request) *web.Response {
	group, err := model.FromRoute[models.ServerGroup](r, "group")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.UpdateGroup(&group)); err != nil {
		return web.Fail(err)
	}

	if group.ShareToken == nil {
		if err := model.Update(r, &group, db.Values{"share_token": str.Random(40)}); err != nil {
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
