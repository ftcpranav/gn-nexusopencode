import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";

export function CreateStore({ onDone }: { onDone: (storeId: string) => void }) {
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const createStore = useMutation(api.stores.create);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError("Store name is required");
      return;
    }
    setPending(true);
    try {
      const storeId = await createStore({ name });
      onDone(storeId);
    } catch (err) {
      setError("Failed to create store");
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface">
      <div className="w-full max-w-md p-6 bg-surface-container rounded-xl border border-outline">
        <h1 className="text-xl font-semibold text-on-background mb-6">Set up your shop</h1>
        <p className="text-sm text-on-surface-variant mb-6">
          What's your store name?
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm text-on-surface-variant mb-1">
              Store name
            </label>
            <input
              id="store-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Maria's Bakery"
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
            disabled={pending || !name.trim()}
            className="w-full px-4 py-2 bg-primary text-on-primary rounded font-medium disabled:opacity-50"
          >
            {pending ? "Creating…" : "Create store"}
          </button>
        </form>
      </div>
    </div>
  );
}
