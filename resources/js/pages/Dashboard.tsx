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
    last_checked_at: string | null;
    latest: CheckResult | null;
}

interface ServerGroup {
    id: number;
    name: string;
    share_url: string;
    server_count: number;
}

interface Summary {
    total: number;
    up: number;
    down: number;
}

interface SharedProps {
    [key: string]: unknown;
    name: string;
    status?: string | null;
    auth: {
        user: User | null;
    };
}

interface DashboardProps extends SharedProps {
    servers: Server[];
    groups: ServerGroup[];
    summary: Summary;
}

export default function Dashboard() {
    const { props } = usePage<DashboardProps>();
    const { name, status, auth, servers, groups, summary } = props;
    const user = auth?.user;

    const serverForm = useForm({
        name: '',
        url: '',
        interval_seconds: '10',
        server_group_id: null as number | null,
    });

    const groupForm = useForm({
        name: '',
    });

    usePoll(5000, { only: ['servers', 'summary', 'groups'] });

    function submitServer(event: React.FormEvent) {
        event.preventDefault();

        serverForm.post('/servers', {
            onSuccess: () => serverForm.reset(),
        });
    }

    function submitGroup(event: React.FormEvent) {
        event.preventDefault();

        groupForm.post('/groups', {
            onSuccess: () => groupForm.reset(),
        });
    }

    function destroyServer(server: Server) {
        if (!confirm(`Stop monitoring ${server.name}?`)) {
            return;
        }

        router.delete(`/servers/${server.id}`);
    }

    function destroyGroup(group: ServerGroup) {
        if (!confirm(`Delete the group "${group.name}"? Its servers will stay but become ungrouped.`)) {
            return;
        }

        router.delete(`/groups/${group.id}`, { preserveScroll: true });
    }

    function shareGroup(group: ServerGroup) {
        router.post(`/groups/${group.id}/share`, {}, { preserveScroll: true });
    }

    function unshareGroup(group: ServerGroup) {
        if (!confirm(`Revoke the public link for "${group.name}"? The link will stop working immediately.`)) {
            return;
        }

        router.delete(`/groups/${group.id}/share`, { preserveScroll: true });
    }

    function moveServer(server: Server, groupID: string) {
        router.put(
            `/servers/${server.id}`,
            { server_group_id: groupID === '' ? null : Number(groupID) },
            { preserveScroll: true },
        );
    }

    return (
        <>
            <Head title="Dashboard" />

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
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                        <div>
                            <h1 className="text-2xl font-semibold tracking-tight">Servers</h1>
                            <p className="mt-1 text-sm text-[#706f6c] dark:text-[#A1A09A]">
                                Every check runs on its own schedule. Statuses refresh every few seconds.
                            </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-center">
                            <SummaryCard label="Monitored" value={summary.total} />
                            <SummaryCard label="Up" value={summary.up} tone="up" />
                            <SummaryCard label="Down" value={summary.down} tone="down" />
                        </div>
                    </div>

                    {status && (
                        <p className="mt-6 rounded-md bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                            {status}
                        </p>
                    )}

                    <section className="mt-8 rounded-xl border border-[#e3e3e0] p-5 dark:border-[#3E3E3A]">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h2 className="text-sm font-semibold">Server groups</h2>
                                <p className="mt-1 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                                    Group related servers and share a public status page with anyone.
                                </p>
                            </div>
                        </div>

                        <form onSubmit={submitGroup} className="mt-4 flex flex-col gap-2 sm:flex-row">
                            <input
                                value={groupForm.data.name}
                                onChange={(event) => groupForm.setData('name', event.target.value)}
                                placeholder="Production"
                                className={inputClass}
                            />
                            <button
                                type="submit"
                                disabled={groupForm.processing}
                                className="h-[38px] shrink-0 rounded-md border border-[#e3e3e0] px-4 text-sm font-medium transition hover:bg-[#f5f5f3] disabled:opacity-60 dark:border-[#3E3E3A] dark:hover:bg-[#1f1f1e]"
                            >
                                {groupForm.processing ? 'Creating...' : 'Create group'}
                            </button>
                        </form>
                        {groupForm.errors.name && (
                            <p className="mt-1 text-xs text-red-600 dark:text-red-400">{groupForm.errors.name}</p>
                        )}

                        {groups.length > 0 && (
                            <div className="mt-4 grid gap-3 lg:grid-cols-2">
                                {groups.map((group) => (
                                    <GroupCard
                                        key={group.id}
                                        group={group}
                                        onShare={() => shareGroup(group)}
                                        onUnshare={() => unshareGroup(group)}
                                        onDelete={() => destroyGroup(group)}
                                    />
                                ))}
                            </div>
                        )}
                    </section>

                    <section className="mt-8 rounded-xl border border-[#e3e3e0] p-5 dark:border-[#3E3E3A]">
                        <h2 className="text-sm font-semibold">Add a server</h2>

                        <form
                            onSubmit={submitServer}
                            className="mt-4 grid gap-3 md:grid-cols-[1fr_1.4fr_auto_auto_auto]"
                        >
                            <Field label="Name" error={serverForm.errors.name}>
                                <input
                                    value={serverForm.data.name}
                                    onChange={(event) => serverForm.setData('name', event.target.value)}
                                    placeholder="Production API"
                                    className={inputClass}
                                />
                            </Field>

                            <Field label="URL" error={serverForm.errors.url}>
                                <input
                                    value={serverForm.data.url}
                                    onChange={(event) => serverForm.setData('url', event.target.value)}
                                    placeholder="https://example.com/health"
                                    className={inputClass}
                                />
                            </Field>

                            <Field label="Check every" error={serverForm.errors.interval_seconds}>
                                <select
                                    value={serverForm.data.interval_seconds}
                                    onChange={(event) => serverForm.setData('interval_seconds', event.target.value)}
                                    className={inputClass}
                                >
                                    {intervalOptions.map((seconds) => (
                                        <option key={seconds} value={String(seconds)}>
                                            {seconds} seconds
                                        </option>
                                    ))}
                                </select>
                            </Field>

                            <Field label="Group" error={serverForm.errors.server_group_id}>
                                <select
                                    value={serverForm.data.server_group_id ?? ''}
                                    onChange={(event) =>
                                        serverForm.setData(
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

                            <div className="flex items-end">
                                <button
                                    type="submit"
                                    disabled={serverForm.processing}
                                    className="h-[38px] rounded-md bg-[#1b1b18] px-4 text-sm font-medium text-white transition hover:bg-black disabled:opacity-60 dark:bg-[#EDEDEC] dark:text-[#1b1b18] dark:hover:bg-white"
                                >
                                    {serverForm.processing ? 'Adding...' : 'Add server'}
                                </button>
                            </div>
                        </form>
                    </section>

                    <section className="mt-8">
                        {servers.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-[#e3e3e0] px-8 py-16 text-center dark:border-[#3E3E3A]">
                                <p className="text-sm font-medium">No servers yet</p>
                                <p className="mx-auto mt-2 max-w-sm text-sm text-[#706f6c] dark:text-[#A1A09A]">
                                    Add your first URL above. We&apos;ll check it as often as every five seconds.
                                </p>
                            </div>
                        ) : (
                            <div className="grid gap-4 lg:grid-cols-2">
                                {servers.map((server) => (
                                    <ServerCard
                                        key={server.id}
                                        server={server}
                                        groups={groups}
                                        onDelete={() => destroyServer(server)}
                                        onGroupChange={(groupID) => moveServer(server, groupID)}
                                    />
                                ))}
                            </div>
                        )}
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

function SummaryCard({ label, value, tone }: { label: string; value: number; tone?: 'up' | 'down' }) {
    const color =
        tone === 'up'
            ? 'text-emerald-600 dark:text-emerald-400'
            : tone === 'down'
              ? 'text-red-600 dark:text-red-400'
              : 'text-[#1b1b18] dark:text-[#EDEDEC]';

    return (
        <div className="min-w-20 rounded-lg border border-[#e3e3e0] px-3 py-2 dark:border-[#3E3E3A]">
            <div className={`text-lg font-semibold tabular-nums ${color}`}>{value}</div>
            <div className="text-[11px] text-[#706f6c] dark:text-[#A1A09A]">{label}</div>
        </div>
    );
}

function GroupCard({
    group,
    onShare,
    onUnshare,
    onDelete,
}: {
    group: ServerGroup;
    onShare: () => void;
    onUnshare: () => void;
    onDelete: () => void;
}) {
    const [copied, setCopied] = useState(false);

    async function copyLink() {
        try {
            await navigator.clipboard.writeText(group.share_url);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
        } catch {
            setCopied(false);
        }
    }

    return (
        <article className="rounded-lg border border-[#e3e3e0] p-4 dark:border-[#3E3E3A]">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="truncate text-sm font-medium">{group.name}</h3>
                    <p className="mt-0.5 text-xs text-[#706f6c] dark:text-[#A1A09A]">
                        {group.server_count} {group.server_count === 1 ? 'server' : 'servers'}
                    </p>
                </div>

                <button
                    type="button"
                    onClick={onDelete}
                    className="shrink-0 rounded-md border border-red-200 px-2.5 py-1 text-xs text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
                >
                    Delete
                </button>
            </div>

            {group.share_url ? (
                <div className="mt-3 space-y-2">
                    <div className="flex gap-2">
                        <input
                            readOnly
                            value={group.share_url}
                            onFocus={(event) => event.currentTarget.select()}
                            className="h-8 min-w-0 flex-1 rounded-md border border-[#e3e3e0] bg-[#f7f7f5] px-2 text-xs outline-none dark:border-[#3E3E3A] dark:bg-[#161615]"
                        />
                        <button
                            type="button"
                            onClick={copyLink}
                            className="h-8 shrink-0 rounded-md border border-[#e3e3e0] px-2.5 text-xs font-medium transition hover:bg-[#f5f5f3] dark:border-[#3E3E3A] dark:hover:bg-[#1f1f1e]"
                        >
                            {copied ? 'Copied' : 'Copy'}
                        </button>
                    </div>

                    <div className="flex items-center gap-2">
                        <a
                            href={group.share_url}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-md bg-[#1b1b18] px-2.5 py-1 text-xs font-medium text-white transition hover:bg-black dark:bg-[#EDEDEC] dark:text-[#1b1b18] dark:hover:bg-white"
                        >
                            Open page
                        </a>
                        <button
                            type="button"
                            onClick={onUnshare}
                            className="rounded-md border border-[#e3e3e0] px-2.5 py-1 text-xs transition hover:bg-[#f5f5f3] dark:border-[#3E3E3A] dark:hover:bg-[#1f1f1e]"
                        >
                            Revoke link
                        </button>
                    </div>
                </div>
            ) : (
                <button
                    type="button"
                    onClick={onShare}
                    className="mt-3 w-full rounded-md border border-dashed border-[#cfcfca] px-3 py-1.5 text-xs font-medium transition hover:bg-[#f5f5f3] dark:border-[#5a5a55] dark:hover:bg-[#1f1f1e]"
                >
                    Create public link
                </button>
            )}
        </article>
    );
}

function ServerCard({
    server,
    groups,
    onDelete,
    onGroupChange,
}: {
    server: Server;
    groups: ServerGroup[];
    onDelete: () => void;
    onGroupChange: (groupID: string) => void;
}) {
    const latest = server.latest;

    return (
        <article className="rounded-xl border border-[#e3e3e0] p-5 transition hover:border-[#cfcfca] dark:border-[#3E3E3A] dark:hover:border-[#5a5a55]">
            <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <StatusDot status={latest?.status} />
                        <h3 className="truncate text-sm font-semibold">{server.name}</h3>
                    </div>
                    <p className="mt-1 truncate text-xs text-[#706f6c] dark:text-[#A1A09A]">{server.url}</p>

                    <select
                        value={server.server_group_id ?? ''}
                        onChange={(event) => onGroupChange(event.target.value)}
                        className="mt-2 h-7 max-w-[180px] rounded-md border border-[#e3e3e0] bg-white px-2 text-xs outline-none transition focus:border-[#1b1b18] dark:border-[#3E3E3A] dark:bg-[#161615] dark:focus:border-[#EDEDEC]"
                    >
                        <option value="">Ungrouped</option>
                        {groups.map((group) => (
                            <option key={group.id} value={String(group.id)}>
                                {group.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <Link
                        href={`/servers/${server.id}`}
                        className="rounded-md border border-[#e3e3e0] px-3 py-1.5 text-xs transition hover:bg-[#f5f5f3] dark:border-[#3E3E3A] dark:hover:bg-[#1f1f1e]"
                    >
                        Details
                    </Link>
                    <button
                        type="button"
                        onClick={onDelete}
                        className="rounded-md border border-red-200 px-3 py-1.5 text-xs text-red-700 transition hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
                    >
                        Remove
                    </button>
                </div>
            </div>

            <dl className="mt-5 grid grid-cols-3 gap-3 text-xs">
                <div>
                    <dt className="text-[#706f6c] dark:text-[#A1A09A]">Status</dt>
                    <dd className="mt-1 font-medium capitalize">{latest?.status ?? 'Waiting'}</dd>
                </div>
                <div>
                    <dt className="text-[#706f6c] dark:text-[#A1A09A]">Response</dt>
                    <dd className="mt-1 font-medium tabular-nums">{latest ? `${latest.response_time_ms} ms` : '—'}</dd>
                </div>
                <div>
                    <dt className="text-[#706f6c] dark:text-[#A1A09A]">Every</dt>
                    <dd className="mt-1 font-medium">{server.interval_seconds}s</dd>
                </div>
            </dl>

            <p className="mt-4 border-t border-[#e3e3e0] pt-3 text-[11px] text-[#706f6c] dark:border-[#3E3E3A] dark:text-[#A1A09A]">
                {latest
                    ? `Checked ${formatDate(latest.checked_at)}${latest.error ? ` · ${latest.error}` : ''}`
                    : 'The first check is queued.'}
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
