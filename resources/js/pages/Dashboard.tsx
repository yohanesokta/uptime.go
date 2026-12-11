import { Head, Link, usePage } from '@inertiajs/react';

interface User {
    id: number;
    name: string;
    email: string;
}

interface SharedProps {
    [key: string]: unknown;
    name: string;
    auth: {
        user: User | null;
    };
}

export default function Dashboard() {
    const { props } = usePage<SharedProps>();
    const { name, auth } = props;
    const user = auth?.user;

    return (
        <>
            <Head title="Dashboard" />

            <div className="min-h-screen bg-[#FDFDFC] text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <header className="border-b border-[#e3e3e0] dark:border-[#3E3E3A]">
                    <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
                        <span className="text-sm font-semibold tracking-tight">{name}</span>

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

                <main className="mx-auto max-w-5xl px-6 py-12">
                    <h1 className="text-2xl font-semibold tracking-tight">
                        Welcome back{user ? `, ${user.name}` : ''}
                    </h1>
                    <p className="mt-2 text-sm text-[#706f6c] dark:text-[#A1A09A]">
                        Your uptime monitoring dashboard is ready. Add your first server to start tracking it.
                    </p>

                    <div className="mt-10 rounded-xl border border-dashed border-[#e3e3e0] px-8 py-16 text-center dark:border-[#3E3E3A]">
                        <p className="text-sm font-medium">No servers yet</p>
                        <p className="mx-auto mt-2 max-w-sm text-sm text-[#706f6c] dark:text-[#A1A09A]">
                            Server management is coming in the next phase. Once you add a server, we&apos;ll check it on
                            a schedule and keep a full uptime history.
                        </p>
                    </div>
                </main>
            </div>
        </>
    );
}
