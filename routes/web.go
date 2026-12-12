package routes

import (
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/dashboard"
	"app/handlers/home"
	"app/handlers/servers"
	"app/handlers/sessions"
	"app/handlers/sociallogin"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/", home.Show)

	route.Middleware(auth.RedirectIfAuthenticated{}).Group(func(route *routing.Router) {
		route.Get("/login", sessions.Create).Name("login")

		route.Get("/auth/{provider}/redirect", sociallogin.Redirect)
		route.Get("/auth/{provider}/callback", sociallogin.Callback)
	})

	route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
		route.Get("/dashboard", dashboard.Show).Name("dashboard")

		route.Post("/servers", servers.Store).Name("servers.store")
		route.Get("/servers/{server}", servers.Show).Name("servers.show")
		route.Delete("/servers/{server}", servers.Destroy).Name("servers.destroy")

		route.Post("/logout", sessions.Destroy).Name("logout")
	})

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
