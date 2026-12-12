package services

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/config"

	"app/uptime"
)

type Services struct {
	UptimeLog uptime.Log
}

func New(env *config.Env, app *laravel.App) Services {
	return Services{
		UptimeLog: uptime.RedisLog{},
	}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}
