import { SignInButton } from "./sign-in-button";

export default function LoginPage() {
  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 p-8">
      <h1 className="text-2xl font-semibold">Sign in</h1>
      <p>You sign in with your company account.</p>
      <SignInButton />
    </main>
  );
}
