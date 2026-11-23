import { useState } from "react";
import { useSignUpWithUsernamePassword } from "@convex-dev/auth/methods/username-password/react";
import { api } from "../../convex/_generated/api";
import { DEFAULT_MIN_PASSWORD_LENGTH } from "@convex-dev/auth/methods/username-password";

export function SignUp({ onLogin, onSignupDone }: { onLogin: () => void; onSignupDone: () => void }) {
  const { signUp, pending } = useSignUpWithUsernamePassword(api.auth);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const result = await signUp({ username, password });
    if (result.status === "complete") {
      onSignupDone();
    } else if (result.status === "error") {
      setError(result.userError.error);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface">
      <div className="w-full max-w-md p-6 bg-surface-container rounded-xl border border-outline">
        <h1 className="text-xl font-semibold text-on-background mb-6">Create account</h1>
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
              autoComplete="new-password"
              minLength={DEFAULT_MIN_PASSWORD_LENGTH}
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
            {pending ? "Creating account…" : "Create account"}
          </button>
        </form>
        <p className="text-sm text-on-surface-variant mt-6 text-center">
          Already have an account?{" "}
          <button
            type="button"
            onClick={onLogin}
            className="text-primary underline"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
