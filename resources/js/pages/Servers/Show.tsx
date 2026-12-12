import { Head, Link, router, useForm, usePage, usePoll } from '@inertiajs/react';
import { useState } from 'react';

interface User {
    id: number;
    name: string;
    email: string;
}

interface CheckResult {
    status: 'up' | 'down';
    status_code: number | null;
    response_time_ms: number;
    error: string | null;
    checked_at: string;
}

interface Server {
    id: number;
    name: string;
    url: string;
    server_group_id: number | null;
    interval_seconds: number;
    is_active: boolean;
    latest: CheckResult | null;
}

interface ServerGroup {
    id: number;
    name: string;
}

interface Check {
    id: number;
    status: 'up' | 'down';
    status_code: number | null;
    response_time_ms: number;
    error: string | null;
    checked_at: string;
}

interface Day {
    date: string;
    total: number;
    up: number;
    down: number;
    uptime: number;
}

interface Stats {
    total: number;
    up: number;
    down: number;
    uptime_percentage: number;
    avg_response_time_ms: number;
}

interface SharedProps {
    [key: string]: unknown;
    name: string;
    status?: string | null;
    auth: {
        user: User | null;
    };
}

interface ServerProps extends SharedProps {
    server: Server;
    checks: Check[];
    stats: Stats;
    days: Day[];
    groups: ServerGroup[];
    active_days: number;
}

export default function ShowServer() {
    const { props } = usePage<ServerProps>();
    const { name, server, checks, stats, days, groups, active_days, auth } = props;
    const user = auth?.user;

    const [editing, setEditing] = useState(false);
    const [showLog, setShowLog] = useState(false);

    const chartChecks = checks.slice(0, 60).reverse();

    const editForm = useForm({
        name: server.name,
        url: server.url,
        interval_seconds: String(server.interval_seconds),
        server_group_id: server.server_group_id,
    });

    usePoll(5000, { only: ['server', 'checks', 'stats', 'days'] });

    function destroy() {
        if (!confirm(`Stop monitoring ${server.name}?`)) {
            return;
        }

        router.delete(`/servers/${server.id}`);
    }

    function openEdit() {
        editForm.setData({
            name: server.name,
            url: server.url,
            interval_seconds: String(server.interval_seconds),
            server_group_id: server.server_group_id,
        });
        editForm.clearErrors();
        setEditing(true);
    }

    function submitEdit(event: React.FormEvent) {
        event.preventDefault();

        editForm.put(`/servers/${server.id}`, {
            preserveScroll: true,
            onSuccess: () => setEditing(false),
        });
    }

    return (
        <>
            <Head title={server.name} />

            <div className="min-h-screen bg-[#FDFDFC] text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <header className="border-b border-[#e3e3e0] dark:border-[#3E3E3A]">
                    <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
                        <Link href="/dashboard" className="text-sm font-semibold tracking-tight">
                            {name}
                        </Link>

                        <div className="flex items-center gap-4">
                            <span className="hidden text-sm text-[#706f6c] sm:inline dark:text-[#A1A09A]">
                                {user?.email}
                            </span>
                            <Link
                                href="/logout"
                                method="post"
                                as="button"
                                className="rounded-md border border-[#e3e3e0] px-3 py-1.5 text-sm transition hover:bg-[#f5f5f3] dark:border-[#3E3E3A] dark:hover:bg-[#1f1f1e]"
                            >
                                Log out
                            </Link>
                        </div>
                    </div>
                </header>

                <main className="mx-auto max-w-6xl px-6 py-10">
                    <Link
                        href="/dashboard"
                        className="text-xs text-[#706f6c] transition hover:text-[#1b1b18] dark:text-[#A1A09A] dark:hover:text-[#EDEDEC]"
                    >
                        ← Back to servers
                    </Link>

                    <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <StatusDot status={server.latest?.status} />
                                <h1 className="truncate text-2xl font-semibold tracking-tight">{server.name}</h1>
                            </div>
                            <p className="mt-1 truncate text-sm text-[#706f6c] dark:text-[#A1A09A]">{server.url}</p>
                            <p className="mt-2 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                Checked every {server.interval_seconds} seconds
                                {server.latest ? ` · last check ${formatDate(server.latest.checked_at)}` : ''}
                            </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                            <button
                                type="button"
                                onClick={editing ? () => setEditing(false) : openEdit}
                                className="rounded-md border border-[#e3e3e0] px-3 py-1.5 text-sm transition hover:bg-[#f5f5f3] dark:border-[#3E3E3A] dark:hover:bg-[#1f1f1e]"
                            >
                                {editing ? 'Cancel' : 'Edit server'}
                            </button>
                            <button
                                type="button"
                                onClick={destroy}
                                className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
                            >
                                Remove server
                            </button>
                        </div>
                    </div>

                    {editing && (
                        <form
                            onSubmit={submitEdit}
                            className="mt-6 grid gap-3 rounded-xl border border-[#e3e3e0] p-5 md:grid-cols-2 dark:border-[#3E3E3A]"
                        >
                            <Field label="Name" error={editForm.errors.name}>
                                <input
                                    value={editForm.data.name}
                                    onChange={(event) => editForm.setData('name', event.target.value)}
                                    className={inputClass}
                                />
                            </Field>

                            <Field label="URL" error={editForm.errors.url}>
                                <input
                                    value={editForm.data.url}
                                    onChange={(event) => editForm.setData('url', event.target.value)}
                                    className={inputClass}
                                />
                            </Field>

                            <Field label="Check every" error={editForm.errors.interval_seconds}>
                                <select
                                    value={editForm.data.interval_seconds}
                                    onChange={(event) => editForm.setData('interval_seconds', event.target.value)}
                                    className={inputClass}
                                >
                                    {intervalOptions.map((seconds) => (
                                        <option key={seconds} value={String(seconds)}>
                                            {seconds} seconds
                                        </option>
                                    ))}
                                </select>
                            </Field>

                            <Field label="Group" error={editForm.errors.server_group_id}>
                                <select
                                    value={editForm.data.server_group_id ?? ''}
                                    onChange={(event) =>
                                        editForm.setData(
                                            'server_group_id',
                                            event.target.value === '' ? null : Number(event.target.value),
                                        )
                                    }
                                    className={inputClass}
                                >
                                    <option value="">Ungrouped</option>
                                    {groups.map((group) => (
                                        <option key={group.id} value={String(group.id)}>
                                            {group.name}
                                        </option>
                                    ))}
                                </select>
                            </Field>

                            <div className="flex items-end md:col-span-2">
                                <button
                                    type="submit"
                                    disabled={editForm.processing}
                                    className="h-[38px] rounded-md bg-[#1b1b18] px-4 text-sm font-medium text-white transition hover:bg-black disabled:opacity-60 dark:bg-[#EDEDEC] dark:text-[#1b1b18] dark:hover:bg-white"
                                >
                                    {editForm.processing ? 'Saving...' : 'Save changes'}
                                </button>
                            </div>
                        </form>
                    )}

                    <section className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <Stat label="Uptime" value={`${stats.uptime_percentage.toFixed(2)}%`} />
                        <Stat label="Checks" value={String(stats.total)} />
                        <Stat label="Up" value={String(stats.up)} tone="up" />
                        <Stat label="Down" value={String(stats.down)} tone="down" />
                        <Stat label="Avg response" value={`${stats.avg_response_time_ms.toFixed(0)} ms`} />
                    </section>

                    <section className="mt-8 rounded-xl border border-[#e3e3e0] p-5 dark:border-[#3E3E3A]">
                        <div className="flex flex-wrap items-end justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold">Activity</h2>
                                <p className="mt-0.5 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                    Monitored for {active_days} {active_days === 1 ? 'day' : 'days'} · daily status of
                                    the last 91 days
                                </p>
                            </div>

                            <div className="flex items-center gap-2 text-[11px] text-[#706f6c] dark:text-[#A1A09A]">
                                <Legend className="bg-emerald-500" label="Up" />
                                <Legend className="bg-red-500" label="Down" />
                                <Legend className="bg-[#ececea] dark:bg-[#2a2a28]" label="No checks" />
                            </div>
                        </div>

                        <div className="mt-5">
                            <ActivityGrid days={days} />
                        </div>
                    </section>

                    <section className="mt-8 rounded-xl border border-[#e3e3e0] p-5 dark:border-[#3E3E3A]">
                        <div className="flex flex-wrap items-end justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold">Response time</h2>
                                <p className="mt-0.5 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                    {chartChecks.length > 0
                                        ? `Last ${chartChecks.length} checks`
                                        : 'Waiting for the first check'}
                                </p>
                            </div>
                            <span className="text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                Peak {Math.max(0, ...chartChecks.map((check) => check.response_time_ms))} ms
                            </span>
                        </div>

                        <div className="mt-4">
                            <ResponseChart checks={chartChecks} />
                        </div>
                    </section>

                    <section className="mt-8 overflow-hidden rounded-xl border border-[#e3e3e0] dark:border-[#3E3E3A]">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e3e3e0] px-5 py-4 dark:border-[#3E3E3A]">
                            <div>
                                <h2 className="text-sm font-semibold">Detailed check history</h2>
                                <p className="mt-0.5 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                    Stored in MySQL. The latest 200 checks are available.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowLog((visible) => !visible)}
                                className="rounded-md border border-[#e3e3e0] px-3 py-1.5 text-xs font-medium transition hover:bg-[#f5f5f3] dark:border-[#3E3E3A] dark:hover:bg-[#1f1f1e]"
                            >
                                {showLog ? 'Hide log' : 'View detailed log'}
                            </button>
                        </div>

                        {showLog &&
                            (checks.length === 0 ? (
                                <div className="px-5 py-14 text-center text-sm text-[#706f6c] dark:text-[#A1A09A]">
                                    No checks yet. This page refreshes automatically.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[720px] text-left text-sm">
                                        <thead className="bg-[#f7f7f5] text-xs text-[#706f6c] dark:bg-[#161615] dark:text-[#A1A09A]">
                                            <tr>
                                                <th className="px-5 py-3 font-medium">Status</th>
                                                <th className="px-5 py-3 font-medium">Checked at</th>
                                                <th className="px-5 py-3 font-medium">Code</th>
                                                <th className="px-5 py-3 font-medium">Response</th>
                                                <th className="px-5 py-3 font-medium">Error</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {checks.map((check) => (
                                                <tr
                                                    key={check.id}
                                                    className="border-t border-[#e3e3e0] dark:border-[#3E3E3A]"
                                                >
                                                    <td className="px-5 py-3">
                                                        <span
                                                            className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
                                                                check.status === 'up'
                                                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                                                    : 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                                                            }`}
                                                        >
                                                            <span
                                                                className={`h-1.5 w-1.5 rounded-full ${
                                                                    check.status === 'up'
                                                                        ? 'bg-emerald-500'
                                                                        : 'bg-red-500'
                                                                }`}
                                                            />
                                                            {check.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-5 py-3 text-[#706f6c] dark:text-[#A1A09A]">
                                                        {formatDate(check.checked_at)}
                                                    </td>
                                                    <td className="px-5 py-3 tabular-nums">
                                                        {check.status_code ?? '—'}
                                                    </td>
                                                    <td className="px-5 py-3 tabular-nums">
                                                        {check.response_time_ms} ms
                                                    </td>
                                                    <td className="max-w-xs truncate px-5 py-3 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                                        {check.error ?? '—'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ))}
                    </section>
                </main>
            </div>
        </>
    );
}

const intervalOptions = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60];

const inputClass =
    'h-[38px] w-full rounded-md border border-[#e3e3e0] bg-white px-3 text-sm outline-none transition focus:border-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#161615] dark:focus:border-[#EDEDEC]';

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
    return (
        <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#706f6c] dark:text-[#A1A09A]">{label}</span>
            {children}
            {error && <span className="mt-1 block text-xs text-red-600 dark:text-red-400">{error}</span>}
        </label>
    );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'up' | 'down' }) {
    const color =
        tone === 'up'
            ? 'text-emerald-600 dark:text-emerald-400'
            : tone === 'down'
              ? 'text-red-600 dark:text-red-400'
              : 'text-[#1b1b18] dark:text-[#EDEDEC]';

    return (
        <div className="rounded-xl border border-[#e3e3e0] px-4 py-3 dark:border-[#3E3E3A]">
            <div className={`text-lg font-semibold tabular-nums ${color}`}>{value}</div>
            <div className="text-xs text-[#706f6c] dark:text-[#A1A09A]">{label}</div>
        </div>
    );
}

function ResponseChart({ checks }: { checks: Check[] }) {
    if (checks.length === 0) {
        return (
            <div className="flex h-24 items-center justify-center rounded-lg bg-[#f7f7f5] text-xs text-[#706f6c] dark:bg-[#161615] dark:text-[#A1A09A]">
                No response times recorded yet.
            </div>
        );
    }

    const peak = Math.max(1, ...checks.map((check) => check.response_time_ms));
    const step = checks.length > 1 ? 100 / (checks.length - 1) : 100;
    const points = checks
        .map(
            (check, index) =>
                `${(index * step).toFixed(2)},${(100 - (check.response_time_ms / peak) * 100).toFixed(2)}`,
        )
        .join(' ');

    return (
        <div className="relative h-28 w-full overflow-hidden rounded-lg bg-[#f7f7f5] dark:bg-[#161615]">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
                <polyline
                    points={points}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                    className="text-emerald-500"
                />
            </svg>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-between px-2 pb-1 text-[10px] text-[#706f6c] dark:text-[#A1A09A]">
                <span>{formatTime(checks[0].checked_at)}</span>
                <span>{formatTime(checks[checks.length - 1].checked_at)}</span>
            </div>
        </div>
    );
}

function ActivityGrid({ days }: { days: Day[] }) {
    if (days.length === 0) {
        return <p className="text-xs text-[#706f6c] dark:text-[#A1A09A]">No activity yet.</p>;
    }

    const offset = new Date(`${days[0].date}T00:00:00`).getDay();
    const cells: (Day | null)[] = [...Array<null>(offset).fill(null), ...days];

    return (
        <div className="overflow-x-auto pb-1">
            <div className="grid grid-flow-col auto-cols-max grid-rows-[repeat(7,0.875rem)] gap-1">
                {cells.map((day, index) =>
                    day === null ? (
                        <span key={`empty-${index}`} className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                        <span
                            key={day.date}
                            title={
                                day.total > 0
                                    ? `${day.date}: ${day.uptime.toFixed(2)}% uptime (${day.up} up, ${day.down} down)`
                                    : `${day.date}: no checks`
                            }
                            className={`h-3.5 w-3.5 rounded-[3px] ${activityColor(day)}`}
                        />
                    ),
                )}
            </div>
        </div>
    );
}

function activityColor(day: Day) {
    if (day.total === 0) {
        return 'bg-[#ececea] dark:bg-[#2a2a28]';
    }
    if (day.down > 0) {
        return 'bg-red-500';
    }

    return 'bg-emerald-500';
}

function Legend({ className, label }: { className: string; label: string }) {
    return (
        <span className="inline-flex items-center gap-1">
            <span className={`h-2.5 w-2.5 rounded-[2px] ${className}`} aria-hidden="true" />
            {label}
        </span>
    );
}

function StatusDot({ status }: { status?: 'up' | 'down' }) {
    const color = status === 'up' ? 'bg-emerald-500' : status === 'down' ? 'bg-red-500' : 'bg-zinc-400';

    return <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${color}`} aria-hidden="true" />;
}

function formatDate(value: string) {
    return new Date(value).toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'medium',
    });
}

function formatTime(value: string) {
    return new Date(value).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
    });
}
