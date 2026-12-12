import { Head, Link, router, usePage, usePoll } from '@inertiajs/react';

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
    interval_seconds: number;
    is_active: boolean;
    latest: CheckResult | null;
}

interface Check {
    id: number;
    status: 'up' | 'down';
    status_code: number | null;
    response_time_ms: number;
    error: string | null;
    checked_at: string;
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
}

export default function ShowServer() {
    const { props } = usePage<ServerProps>();
    const { name, server, checks, stats, auth } = props;
    const user = auth?.user;

    usePoll(5000, { only: ['server', 'checks', 'stats'] });

    function destroy() {
        if (!confirm(`Stop monitoring ${server.name}?`)) {
            return;
        }

        router.delete(`/servers/${server.id}`);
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

                        <button
                            type="button"
                            onClick={destroy}
                            className="shrink-0 rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
                        >
                            Remove server
                        </button>
                    </div>

                    <section className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <Stat label="Uptime" value={`${stats.uptime_percentage.toFixed(2)}%`} />
                        <Stat label="Checks" value={String(stats.total)} />
                        <Stat label="Up" value={String(stats.up)} tone="up" />
                        <Stat label="Down" value={String(stats.down)} tone="down" />
                        <Stat label="Avg response" value={`${stats.avg_response_time_ms.toFixed(0)} ms`} />
                    </section>

                    <section className="mt-8 overflow-hidden rounded-xl border border-[#e3e3e0] dark:border-[#3E3E3A]">
                        <div className="flex items-center justify-between border-b border-[#e3e3e0] px-5 py-4 dark:border-[#3E3E3A]">
                            <div>
                                <h2 className="text-sm font-semibold">Detailed check history</h2>
                                <p className="mt-0.5 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                    Stored in MySQL. The latest 200 checks are shown.
                                </p>
                            </div>
                        </div>

                        {checks.length === 0 ? (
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
                                                                check.status === 'up' ? 'bg-emerald-500' : 'bg-red-500'
                                                            }`}
                                                        />
                                                        {check.status}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3 text-[#706f6c] dark:text-[#A1A09A]">
                                                    {formatDate(check.checked_at)}
                                                </td>
                                                <td className="px-5 py-3 tabular-nums">{check.status_code ?? '—'}</td>
                                                <td className="px-5 py-3 tabular-nums">{check.response_time_ms} ms</td>
                                                <td className="max-w-xs truncate px-5 py-3 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                                    {check.error ?? '—'}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </main>
            </div>
        </>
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
