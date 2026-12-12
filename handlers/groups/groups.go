package groups

import (
	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
)

type StoreGroup struct {
	Name string `json:"name"`
}

func (f *StoreGroup) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(255)),
	)
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[StoreGroup]()
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	if user == nil {
		return web.Abort(401)
	}

	group := models.ServerGroup{
		UserID: user.ID,
		Name:   form.Name,
	}
	if err := model.Create(r, &group); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "status", "Group created.")

	return web.RedirectRoute("dashboard")
}

func Destroy(r *web.Request) *web.Response {
	group, err := model.FromRoute[models.ServerGroup](r, "group")
	if err != nil {
		return web.Fail(err)
	}
	if err := auth.Authorize(r, models.DeleteGroup(&group)); err != nil {
		return web.Fail(err)
	}

	if err := model.Delete(r, &group); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "status", "Group deleted. Its servers are now ungrouped.")

	return web.RedirectRoute("dashboard")
}
