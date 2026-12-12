import { Head, usePage, usePoll } from '@inertiajs/react';

interface CheckResult {
    status: 'up' | 'down';
    status_code: number | null;
    response_time_ms: number;
    error: string | null;
    checked_at: string;
}

interface PublicServer {
    name: string;
    url: string;
    interval_seconds: number;
    latest: CheckResult | null;
    uptime_percentage: number;
    recent_checks: number;
}

interface Summary {
    total: number;
    up: number;
    down: number;
}

interface PublicStatusProps {
    [key: string]: unknown;
    group: {
        name: string;
    };
    servers: PublicServer[];
    summary: Summary;
}

export default function PublicStatus() {
    const { props } = usePage<PublicStatusProps>();
    const { group, servers, summary } = props;

    usePoll(5000, { only: ['servers', 'summary'] });

    return (
        <>
            <Head title={`${group.name} status`} />

            <div className="min-h-screen bg-[#FDFDFC] text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <header className="border-b border-[#e3e3e0] dark:border-[#3E3E3A]">
                    <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-5">
                        <div className="min-w-0">
                            <p className="text-xs font-medium uppercase tracking-wider text-[#706f6c] dark:text-[#A1A09A]">
                                Public status
                            </p>
                            <h1 className="truncate text-xl font-semibold tracking-tight">{group.name}</h1>
                        </div>

                        <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                            <span className="relative flex h-2 w-2">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                            </span>
                            Live monitoring
                        </div>
                    </div>
                </header>

                <main className="mx-auto max-w-5xl px-6 py-10">
                    <p className="text-sm text-[#706f6c] dark:text-[#A1A09A]">
                        Live uptime for every server in this group. This page refreshes automatically.
                    </p>

                    <section className="mt-6 grid grid-cols-3 gap-3">
                        <SummaryCard label="Servers" value={summary.total} />
                        <SummaryCard label="Up" value={summary.up} tone="up" />
                        <SummaryCard label="Down" value={summary.down} tone="down" />
                    </section>

                    <section className="mt-8">
                        {servers.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-[#e3e3e0] px-8 py-16 text-center dark:border-[#3E3E3A]">
                                <p className="text-sm font-medium">No servers in this group</p>
                                <p className="mt-2 text-sm text-[#706f6c] dark:text-[#A1A09A]">
                                    The owner has not added any servers yet.
                                </p>
                            </div>
                        ) : (
                            <div className="grid gap-4 lg:grid-cols-2">
                                {servers.map((server) => (
                                    <ServerCard key={server.url} server={server} />
                                ))}
                            </div>
                        )}
                    </section>

                    <p className="mt-10 text-center text-xs text-[#706f6c] dark:text-[#A1A09A]">
                        Uptime percentages are calculated from the latest 30 checks.
                    </p>
                </main>
            </div>
        </>
    );
}

function SummaryCard({ label, value, tone }: { label: string; value: number; tone?: 'up' | 'down' }) {
    const color =
        tone === 'up'
            ? 'text-emerald-600 dark:text-emerald-400'
            : tone === 'down'
              ? 'text-red-600 dark:text-red-400'
              : 'text-[#1b1b18] dark:text-[#EDEDEC]';

    return (
        <div className="rounded-xl border border-[#e3e3e0] px-4 py-3 dark:border-[#3E3E3A]">
            <div className={`text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
            <div className="text-xs text-[#706f6c] dark:text-[#A1A09A]">{label}</div>
        </div>
    );
}

function ServerCard({ server }: { server: PublicServer }) {
    const latest = server.latest;

    return (
        <article className="rounded-xl border border-[#e3e3e0] p-5 dark:border-[#3E3E3A]">
            <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <StatusDot status={latest?.status} />
                        <h2 className="truncate text-sm font-semibold">{server.name}</h2>
                    </div>
                    <p className="mt-1 truncate text-xs text-[#706f6c] dark:text-[#A1A09A]">{server.url}</p>
                </div>

                <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium capitalize ${
                        latest?.status === 'up'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : latest?.status === 'down'
                              ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                              : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                >
                    {latest?.status ?? 'Waiting'}
                </span>
            </div>

            <dl className="mt-5 grid grid-cols-3 gap-3 text-xs">
                <div>
                    <dt className="text-[#706f6c] dark:text-[#A1A09A]">Uptime</dt>
                    <dd className="mt-1 font-medium tabular-nums">
                        {server.recent_checks > 0 ? `${server.uptime_percentage.toFixed(2)}%` : '—'}
                    </dd>
                </div>
                <div>
                    <dt className="text-[#706f6c] dark:text-[#A1A09A]">Response</dt>
                    <dd className="mt-1 font-medium tabular-nums">{latest ? `${latest.response_time_ms} ms` : '—'}</dd>
                </div>
                <div>
                    <dt className="text-[#706f6c] dark:text-[#A1A09A]">Check every</dt>
                    <dd className="mt-1 font-medium">{server.interval_seconds}s</dd>
                </div>
            </dl>

            <p className="mt-4 border-t border-[#e3e3e0] pt-3 text-[11px] text-[#706f6c] dark:border-[#3E3E3A] dark:text-[#A1A09A]">
                {latest
                    ? `Last checked ${formatDate(latest.checked_at)}${latest.error ? ` · ${latest.error}` : ''}`
                    : 'Waiting for the first check.'}
            </p>
        </article>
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
