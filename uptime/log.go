package uptime

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"go.laravel.com/redis"

	"app/models"
)

const recentLimit = 30

type Result struct {
	Status         models.CheckStatus `json:"status"`
	StatusCode     *int               `json:"status_code"`
	ResponseTimeMS int64              `json:"response_time_ms"`
	Error          *string            `json:"error"`
	CheckedAt      time.Time          `json:"checked_at"`
}

// Log is the fast, ephemeral log used by dashboards. MySQL keeps the full
// history that the detail page reads.
type Log interface {
	Record(ctx context.Context, serverID int64, result Result) error
	Latest(ctx context.Context, serverIDs []int64) (map[int64]Result, error)
	Recent(ctx context.Context, serverID int64, limit int64) ([]Result, error)
	Forget(ctx context.Context, serverID int64) error
}

type RedisLog struct{}

func (RedisLog) Record(ctx context.Context, serverID int64, result Result) error {
	data, err := json.Marshal(result)
	if err != nil {
		return err
	}

	recentKey := recentKey(serverID)
	latestKey := latestKey(serverID)

	_, err = redis.From(ctx).Pipelined(ctx, func(pipe redis.Pipeliner) error {
		pipe.Set(ctx, latestKey, data, 24*time.Hour)
		pipe.LPush(ctx, recentKey, data)
		pipe.LTrim(ctx, recentKey, 0, recentLimit-1)
		pipe.Expire(ctx, recentKey, 24*time.Hour)

		return nil
	})

	return err
}

func (RedisLog) Latest(ctx context.Context, serverIDs []int64) (map[int64]Result, error) {
	results := make(map[int64]Result, len(serverIDs))
	if len(serverIDs) == 0 {
		return results, nil
	}

	keys := make([]string, len(serverIDs))
	for i, id := range serverIDs {
		keys[i] = latestKey(id)
	}

	values, err := redis.From(ctx).MGet(ctx, keys...).Result()
	if err != nil {
		return nil, err
	}

	for i, value := range values {
		if value == nil {
			continue
		}

		data, ok := value.(string)
		if !ok {
			continue
		}

		var result Result
		if err := json.Unmarshal([]byte(data), &result); err != nil {
			continue
		}

		results[serverIDs[i]] = result
	}

	return results, nil
}

func (RedisLog) Recent(ctx context.Context, serverID int64, limit int64) ([]Result, error) {
	if limit <= 0 {
		limit = recentLimit
	}

	values, err := redis.From(ctx).LRange(ctx, recentKey(serverID), 0, limit-1).Result()
	if err != nil {
		return nil, err
	}

	results := make([]Result, 0, len(values))
	for _, value := range values {
		var result Result
		if err := json.Unmarshal([]byte(value), &result); err != nil {
			continue
		}

		results = append(results, result)
	}

	return results, nil
}

func (RedisLog) Forget(ctx context.Context, serverID int64) error {
	err := redis.From(ctx).Del(ctx, recentKey(serverID), latestKey(serverID)).Err()
	if errors.Is(err, redis.Nil) {
		return nil
	}

	return err
}

func StoredResult(server models.Server) *Result {
	if server.LastCheckedAt == nil || server.LastStatus == nil {
		return nil
	}

	return &Result{
		Status:         *server.LastStatus,
		StatusCode:     server.LastStatusCode,
		ResponseTimeMS: int64(valueOrZero(server.LastResponseTimeMS)),
		Error:          server.LastError,
		CheckedAt:      *server.LastCheckedAt,
	}
}

func valueOrZero(value *int) int {
	if value == nil {
		return 0
	}

	return *value
}

func recentKey(serverID int64) string {
	return fmt.Sprintf("uptime:server:%d:recent", serverID)
}

func latestKey(serverID int64) string {
	return fmt.Sprintf("uptime:server:%d:latest", serverID)
}
