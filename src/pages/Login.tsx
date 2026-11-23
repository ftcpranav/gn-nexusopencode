import { useState } from "react";
import { useSignInWithUsernamePassword } from "@convex-dev/auth/methods/username-password/react";
import { api } from "../../convex/_generated/api";
import { useMutation } from "convex/react";

export function Login({ onSignup }: { onSignup: () => void }) {
  const { signIn, pending } = useSignInWithUsernamePassword(api.auth);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const result = await signIn({ username, password });
    if (result.status === "error") {
      setError(result.userError.error);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface">
      <div className="w-full max-w-md p-6 bg-surface-container rounded-xl border border-outline">
        <h1 className="text-xl font-semibold text-on-background mb-6">Sign in</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-on-surface-variant mb-1">
              Username
            </label>
            <input
              id="username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              required
              disabled={pending}
              className="w-full px-3 py-2 bg-surface border border-outline rounded text-on-background focus:border-primary outline-none"
            />
          </div>
          <div>
            <label className="block text-sm text-on-surface-variant mb-1">
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              disabled={pending}
              className="w-full px-3 py-2 bg-surface border border-outline rounded text-on-background focus:border-primary outline-none"
            />
          </div>
          {error && (
            <p className="text-sm text-error">{error}</p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="w-full px-4 py-2 bg-primary text-on-primary rounded font-medium disabled:opacity-50"
          >
            {pending ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="text-sm text-on-surface-variant mt-6 text-center">
          Don't have an account?{" "}
          <button
            type="button"
            onClick={onSignup}
            className="text-primary underline"
          >
            Sign up
          </button>
        </p>
      </div>
    </div>
  );
}
