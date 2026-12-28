import type { Metadata } from "next";
import { Box } from "@/components/ui/Box";
import { safeNextPath } from "@/lib/auth";

export const metadata: Metadata = { title: "Locked · Interview Tracker" };

interface LoginProps {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginProps) {
  const { next, error } = await searchParams;

  return (
    <div className="grid min-h-[70dvh] place-items-center">
      <Box className="w-full max-w-sm space-y-4 p-6">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center border-2 border-ink bg-amber-300 text-sm font-black text-neutral-900">
            IT
          </span>
          <h1 className="text-lg font-black tracking-tight">Interview Tracker</h1>
        </div>
        <form method="post" action="/api/login" className="space-y-3">
          <input type="hidden" name="next" value={safeNextPath(typeof next === "string" ? next : undefined)} />
          <label htmlFor="password" className="block text-sm font-bold">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            required
            autoFocus
            autoComplete="current-password"
            className="h-11 w-full border-2 border-ink bg-surface px-3 text-sm outline-none focus:ring-2 focus:ring-ink focus:ring-offset-1 focus:ring-offset-page"
          />
          {error && (
            <p role="alert" className="text-sm font-semibold text-red-600 dark:text-red-400">
              Wrong password. Try again.
            </p>
          )}
          <button
            type="submit"
            className="h-11 w-full border-2 border-ink bg-ink text-sm font-bold text-surface shadow-[2px_2px_0_0_var(--ink-muted)] hover:opacity-85"
          >
            Unlock
          </button>
          <p className="text-xs text-ink-muted">You stay unlocked on this device for about a year.</p>
        </form>
      </Box>
    </div>
  );
}
