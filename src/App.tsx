import { useState } from "react";
import { useAuthToken } from "@convex-dev/auth/react";
import { Login } from "./pages/Login";
import { SignUp } from "./pages/SignUp";
import { CreateStore } from "./pages/CreateStore";

function Dashboard() {
  return (
    <div className="min-h-screen bg-surface text-on-background p-4">
      <div className="mb-6">
        <h1 className="text-lg font-semibold">GN Nexus</h1>
        <p className="text-sm text-on-surface-variant">
          Inventory &amp; Ordering for small shops
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-surface-container p-4 rounded-xl border border-outline">
          <h2 className="text-sm font-medium text-on-surface-variant mb-2">
            Needs reorder
          </h2>
          <p className="text-2xl font-semibold text-on-background">0</p>
        </div>
        <div className="bg-surface-container p-4 rounded-xl border border-outline">
          <h2 className="text-sm font-medium text-on-surface-variant mb-2">
            Expiring soon
          </h2>
          <p className="text-2xl font-semibold text-on-background">0</p>
        </div>
        <div className="bg-surface-container p-4 rounded-xl border border-outline">
          <h2 className="text-sm font-medium text-on-surface-variant mb-2">
            Today's sales
          </h2>
          <p className="text-2xl font-semibold text-on-background">$0.00</p>
        </div>
      </div>
    </div>
  );
}

export function App() {
  const token = useAuthToken();
  const isAuthenticated = token !== null;
  const [page, setPage] = useState<"login" | "signup" | "createStore" | "app">(
    "login"
  );

  // After sign-up, user is authenticated — move to store creation
  if (isAuthenticated && (page === "login" || page === "signup")) {
    setPage("createStore");
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        {page === "login" ? (
          <Login onSignup={() => setPage("signup")} />
        ) : (
          <SignUp onLogin={() => setPage("login")} onSignupDone={() => setPage("createStore")} />
        )}
      </div>
    );
  }

  if (page === "createStore") {
    return (
      <div className="min-h-screen bg-surface">
        <CreateStore onDone={() => setPage("app")} />
      </div>
    );
  }

  return <Dashboard />;
}
