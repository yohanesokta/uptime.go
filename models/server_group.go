package models

import (
	"context"
	"time"

	"go.laravel.com/auth"
)

type ServerGroup struct {
	ID         int64     `json:"id"`
	UserID     int64     `json:"user_id"`
	Name       string    `json:"name"`
	ShareToken *string   `json:"-"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`

	User *User `json:"user,omitzero" model:"belongs_to"`
}

func UpdateGroup(group *ServerGroup) auth.Ability[User] {
	return func(_ context.Context, user *User) error {
		return auth.Allow(user.ID == group.UserID)
	}
}

func DeleteGroup(group *ServerGroup) auth.Ability[User] {
	return func(_ context.Context, user *User) error {
		return auth.Allow(user.ID == group.UserID)
	}
}
