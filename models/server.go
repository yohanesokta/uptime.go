package models

import (
	"context"
	"time"

	"go.laravel.com/auth"
)

type CheckStatus string

const (
	StatusUp   CheckStatus = "up"
	StatusDown CheckStatus = "down"
)

type Server struct {
	ID                 int64        `json:"id"`
	UserID             int64        `json:"user_id"`
	Name               string       `json:"name"`
	URL                string       `json:"url"`
	ServerGroupID      *int64       `json:"server_group_id"`
	IntervalSeconds    int          `json:"interval_seconds"`
	TimeoutSeconds     int          `json:"timeout_seconds"`
	IsActive           bool         `json:"is_active"`
	ScheduleToken      string       `json:"-"`
	NextCheckAt        time.Time    `json:"next_check_at"`
	LastCheckedAt      *time.Time   `json:"last_checked_at"`
	LastStatus         *CheckStatus `json:"last_status"`
	LastStatusCode     *int         `json:"last_status_code"`
	LastResponseTimeMS *int         `json:"last_response_time_ms"`
	LastError          *string      `json:"last_error"`
	CreatedAt          time.Time    `json:"created_at"`
	UpdatedAt          time.Time    `json:"updated_at"`

	User *User `json:"user,omitzero" model:"belongs_to"`
}

func ViewServer(server *Server) auth.Ability[User] {
	return func(_ context.Context, user *User) error {
		return auth.Allow(user.ID == server.UserID)
	}
}

func UpdateServer(server *Server) auth.Ability[User] {
	return func(_ context.Context, user *User) error {
		return auth.Allow(user.ID == server.UserID)
	}
}

func DeleteServer(server *Server) auth.Ability[User] {
	return func(_ context.Context, user *User) error {
		return auth.Allow(user.ID == server.UserID)
	}
}
