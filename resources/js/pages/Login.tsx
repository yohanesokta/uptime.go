import { Head, Link, usePage } from '@inertiajs/react';

interface SharedProps {
    [key: string]: unknown;
    name: string;
    status?: string | null;
}

export default function Login() {
    const { props } = usePage<SharedProps>();
    const { name, status } = props;

    return (
        <>
            <Head title="Sign in" />

            <div className="flex min-h-screen flex-col items-center justify-center bg-[#FDFDFC] px-6 py-12 text-[#1b1b18] dark:bg-[#0a0a0a] dark:text-[#EDEDEC]">
                <div className="w-full max-w-sm">
                    <div className="mb-10 text-center">
                        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#1b1b18] text-lg font-semibold text-white dark:bg-[#EDEDEC] dark:text-[#1b1b18]">
                            U
                        </div>
                        <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
                        <p className="mt-2 text-sm text-[#706f6c] dark:text-[#A1A09A]">
                            Monitor your servers. Know the moment they go down.
                        </p>
                    </div>

                    {status && (
                        <p className="mb-4 rounded-md bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                            {status}
                        </p>
                    )}

                    <Link
                        href="/auth/google/redirect"
                        className="flex w-full items-center justify-center gap-3 rounded-lg border border-[#e3e3e0] bg-white px-4 py-3 text-sm font-medium shadow-sm transition hover:bg-[#f5f5f3] dark:border-[#3E3E3A] dark:bg-[#161615] dark:hover:bg-[#1f1f1e]"
                    >
                        <GoogleIcon />
                        Continue with Google
                    </Link>

                    <p className="mt-8 text-center text-xs leading-relaxed text-[#706f6c] dark:text-[#A1A09A]">
                        We only support Google sign-in. No passwords to remember.
                    </p>
                </div>
            </div>
        </>
    );
}

function GoogleIcon() {
    return (
        <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
            <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z"
            />
            <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"
            />
            <path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z" />
            <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z"
            />
        </svg>
    );
}
