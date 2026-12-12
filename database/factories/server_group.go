package factories

import (
	"go.laravel.com/factory"

	"app/models"
)

var ServerGroup = factory.New(func(fake *factory.Faker) models.ServerGroup {
	return models.ServerGroup{
		Name: fake.Words(2),
	}
}).For("user", User)
