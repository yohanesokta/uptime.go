package factories

import (
	"go.laravel.com/factory"

	"app/models"
)

var Server = factory.New(func(fake *factory.Faker) models.Server {
	return models.Server{
		Name:            fake.Company(),
		URL:             fake.URL(),
		IntervalSeconds: 10,
		TimeoutSeconds:  9,
		IsActive:        true,
		ScheduleToken:   fake.UUID(),
		NextCheckAt:     fake.Now(),
	}
}).For("user", User)
