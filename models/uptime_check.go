package models

import "time"

type UptimeCheck struct {
	ID             int64       `json:"id"`
	ServerID       int64       `json:"server_id"`
	Status         CheckStatus `json:"status"`
	StatusCode     *int        `json:"status_code"`
	ResponseTimeMS int64       `json:"response_time_ms"`
	Error          *string     `json:"error"`
	CheckedAt      time.Time   `json:"checked_at"`
}
