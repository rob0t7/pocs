import Link from "next/link";
import { Suspense } from "react";
import { SignOutButton } from "@/components/sign-out-button";
import { requireSession } from "@/lib/session";

// Shell for signed-in pages. The user menu reads the session behind a Suspense boundary, so the
// rest of the shell renders first. This is not the access check: each page calls
// requireSession() itself, because a layout doesn't re-run on client navigation.
export default function ProtectedLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between border-b px-8 py-4">
        <nav className="flex items-center gap-6">
          <Link href="/accounts" className="font-semibold">
            Prototype
          </Link>
          <Link href="/accounts">Accounts</Link>
          <Link href="/client-demo">Client demo</Link>
        </nav>
        <Suspense fallback={<span className="text-zinc-500">…</span>}>
          <UserMenu />
        </Suspense>
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-8">{children}</main>
    </div>
  );
}

async function UserMenu() {
  const { user } = await requireSession();
  return (
    <div className="flex items-center gap-4">
      <span>{user.name}</span>
      <SignOutButton />
    </div>
  );
}
