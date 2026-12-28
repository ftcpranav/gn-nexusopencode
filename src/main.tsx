import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexProvider } from "convex/react";
import { api } from "../convex/_generated/api";
import ReactDOM from "react-dom/client";
import { convex } from "./convex/client";
import { DataProvider } from "./contexts/DataProvider";
import { App } from "./App";
import "./index.css";

const appTree = (
  <DataProvider>
    <App />
  </DataProvider>
);

// Demo mode must work with zero configuration: only mount the Convex
// providers when VITE_CONVEX_URL is set, otherwise render the demo tree.
ReactDOM.createRoot(document.getElementById("root")!).render(
  convex ? (
    <ConvexProvider client={convex}>
      <ConvexAuthProvider
        client={convex}
        api={{
          refreshSession: api.auth.refreshSession,
          signOut: api.auth.signOut,
          isAuthenticated: api.auth.isAuthenticated,
        }}
      >
        {appTree}
      </ConvexAuthProvider>
    </ConvexProvider>
  ) : (
    appTree
  )
);

// Register service worker for PWA offline support
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("/sw.js").catch((err) => {
    console.log("Service worker registration failed:", err);
  });
}
