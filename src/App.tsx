import { useState, useEffect } from "react";
import { useAuthToken } from "@convex-dev/auth/react";
import { useConvex } from "convex/react";
import { api } from "../convex/_generated/api";
import { useQuery } from "convex/react";
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
} from "react-router-dom";
import { Login } from "./pages/Login";
import { SignUp } from "./pages/SignUp";
import { CreateStore } from "./pages/CreateStore";
import { Dashboard } from "./pages/Dashboard";
import { Stock } from "./pages/Stock";
import { Orders } from "./pages/Orders";
import { WasteLog } from "./pages/WasteLog";
import { Reports } from "./pages/Reports";
import { Settings } from "./pages/Settings";
import { BottomNav } from "./components/BottomNav";
import { Sidebar } from "./components/Sidebar";
import { WelcomeScreen } from "./pages/WelcomeScreen";
import { useStore } from "./contexts/DataProvider";

const MODE_KEY = "gn-nexus-mode";

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthToken();
  return token ? <>{children}</> : <Navigate to="/login" replace />;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const token = useAuthToken();
  return token ? <Navigate to="/dashboard" replace /> : <>{children}</>;
}

function AppShell({ storeId }: { storeId: string | null }) {
  const convex = useConvex();
  const location = useLocation();
  const isMobile = window.innerWidth < 768;

  return (
    <div className="min-h-screen bg-surface text-on-background flex flex-col">
      {/* Desktop sidebar */}
      {!isMobile && (
        <Sidebar storeId={storeId} />
      )}

      {/* Main content area */}
      <div className={isMobile ? "flex-1" : "flex-1 pl-64"}>
        {!isMobile && (
          <div className="h-16 bg-surface border-b border-outline px-6 flex items-center justify-between">
            <h1 className="text-lg font-semibold">GN Nexus</h1>
            <div className="flex items-center gap-4">
              <button className="btn-ghost">
                <span className="sr-only">Notifications</span>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
              </button>
              <button className="btn-ghost">
                <span className="sr-only">User menu</span>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 3" />
                </svg>
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Routes>
            <Route path="/dashboard" element={<Dashboard storeId={storeId} />} />
            <Route path="/stock" element={<Stock storeId={storeId} />} />
            <Route path="/orders" element={<Orders storeId={storeId} />} />
            <Route path="/waste" element={<WasteLog storeId={storeId} />} />
            <Route path="/reports" element={<Reports storeId={storeId} />} />
            <Route path="/settings" element={<Settings storeId={storeId} />} />
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>

        {/* Mobile bottom nav */}
        {isMobile && (
          <BottomNav currentPath={location.pathname} />
        )}
      </div>
    </div>
  );
}

export function App() {
  const token = useAuthToken();
  const isAuthenticated = token !== null;
  const { mode, setMode, isLiveConfigured } = useStore();
  const [showWelcome, setShowWelcome] = useState(true);
  const [page, setPage] = useState<"login" | "signup" | "createStore" | "app">("login");

  // On first launch, show welcome screen unless mode already chosen
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedMode = localStorage.getItem("gn-nexus-mode");
      if (savedMode === "demo" || savedMode === "live") {
        setShowWelcome(false);
      }
    } catch {
      // localStorage blocked
    }
  }, []);

  // After sign-up, user is authenticated — move to store creation
  useEffect(() => {
    if (isAuthenticated && (page === "login" || page === "signup")) {
      setPage("createStore");
    }
  }, [isAuthenticated, page]);

  // Handle welcome screen completion
  const handleWelcomeDone = (selectedMode: "demo" | "live") => {
    if (selectedMode === "demo") {
      setShowWelcome(false);
      // Demo mode doesn't need auth
    } else {
      setShowWelcome(false);
      setPage("login");
    }
  };

  // Show welcome screen on first launch
  if (showWelcome) {
    return (
      <WelcomeScreen onComplete={handleWelcomeDone} />
    );
  }

  // Demo mode: no auth required, go straight to app
  if (mode === "demo") {
    return (
      <BrowserRouter>
        <AppShell storeId={null} />
      </BrowserRouter>
    );
  }

  // Live mode: require auth
  if (!isAuthenticated) {
    return (
      <BrowserRouter>
        <div className="min-h-screen flex items-center justify-center bg-surface">
          <Routes>
            <Route
              path="/login"
              element={
                <PublicRoute>
                  <Login onSignup={() => setPage("signup")} />
                </PublicRoute>
              }
            />
            <Route
              path="/signup"
              element={
                <PublicRoute>
                  <SignUp
                    onLogin={() => setPage("login")}
                    onSignupDone={() => setPage("createStore")}
                  />
                </PublicRoute>
              }
            />
            <Route path="/" element={<Navigate to="/login" replace />} />
          </Routes>
        </div>
      </BrowserRouter>
    );
  }

  if (page === "createStore") {
    return (
      <div className="min-h-screen bg-surface">
        <CreateStore onDone={() => setPage("app")} />
      </div>
    );
  }

  return (
    <BrowserRouter>
      <ProtectedRoute>
        <AppShell storeId={null} />
      </ProtectedRoute>
    </BrowserRouter>
  );
}
