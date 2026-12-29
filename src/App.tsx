import { useState, useEffect } from "react";
import { useAuthToken } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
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
import { ProductForm } from "./pages/ProductForm";
import { ProductDetail } from "./pages/ProductDetail";
import { Stocktake } from "./pages/Stocktake";
import { Orders } from "./pages/Orders";
import { OrderDetail } from "./pages/OrderDetail";
import { ReceiveDelivery } from "./pages/ReceiveDelivery";
import { WasteLog } from "./pages/WasteLog";
import { Reports } from "./pages/Reports";
import { Settings } from "./pages/Settings";
import { SuppliersList } from "./pages/SuppliersList";
import { SupplierForm } from "./pages/SupplierForm";
import { More } from "./pages/More";
import { BottomNav } from "./components/BottomNav";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { ComingSoonProvider } from "./components/ComingSoon";
import { WelcomeScreen } from "./pages/WelcomeScreen";
import { useStore } from "./contexts/DataProvider";
import { isConvexConfigured } from "./convex/client";

const MODE_KEY = "gn-nexus-mode";

function AppShell({ storeId }: { storeId: string | null }) {
  const location = useLocation();
  const { mode } = useStore();
  const [isMobile, setIsMobile] = useState(() => window.innerWidth < 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const isStitchScreen = location.pathname === "/orders";

  return (
    <ComingSoonProvider>
      <div className="flex min-h-screen flex-col bg-background font-body-md text-body-md text-on-surface">
        {/* Desktop sidebar */}
        {!isMobile && <Sidebar storeId={storeId} />}

        {/* Main content area */}
        <div className={isMobile ? "flex-1 pb-20" : "min-w-0 flex-1 pl-64"}>
          {!isMobile && <TopBar />}

          {/* Mobile compact header */}
          {isMobile && (
            <header className="flex h-14 items-center gap-3 bg-surface-container-low px-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-container">
                <span className="material-symbols-outlined text-[20px] text-on-primary-container">
                  bakery_dining
                </span>
              </div>
              <div className="leading-tight">
                <div className="font-label-lg text-label-lg text-on-surface">GN Nexus</div>
                <div className="font-label-sm text-label-sm text-on-surface-variant">
                  {mode === "demo" ? "Demo · saved on this device" : "Live"}
                </div>
              </div>
            </header>
          )}

          <main
            className={
              isMobile
                ? "flex-1 overflow-y-auto"
                : isStitchScreen
                  ? "min-h-screen flex-1 overflow-y-auto bg-background pt-16"
                  : "min-h-screen flex-1 overflow-y-auto bg-background p-6 pt-22"
            }
          >
            <Routes>
              <Route path="/dashboard" element={<Dashboard storeId={storeId} />} />
              <Route path="/stock" element={<Stock storeId={storeId} />} />
              <Route path="/stock/new" element={<ProductForm />} />
              <Route path="/stock/stocktake" element={<Stocktake />} />
              <Route path="/stock/:id" element={<ProductDetail />} />
              <Route path="/stock/:id/edit" element={<ProductForm />} />
              <Route path="/orders" element={<Orders storeId={storeId} />} />
              <Route path="/orders/:id" element={<OrderDetail />} />
              <Route path="/orders/:id/receive" element={<ReceiveDelivery />} />
              <Route path="/waste" element={<WasteLog storeId={storeId} />} />
              <Route path="/reports" element={<Reports storeId={storeId} />} />
              <Route path="/settings" element={<Settings storeId={storeId} />} />
              <Route path="/settings/suppliers" element={<SuppliersList />} />
              <Route path="/settings/suppliers/new" element={<SupplierForm />} />
              <Route path="/settings/suppliers/:id" element={<SupplierForm />} />
              <Route path="/more" element={<More />} />
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </main>

          {/* Mobile bottom nav */}
          {isMobile && <BottomNav currentPath={location.pathname} />}
        </div>
      </div>
    </ComingSoonProvider>
  );
}

/** First-run welcome gate; reads the saved mode from localStorage. */
function WelcomeGate({ children }: { children: React.ReactNode }) {
  const { setMode } = useStore();
  const [showWelcome, setShowWelcome] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY);
      const valid = saved === "demo" || (saved === "live" && isConvexConfigured);
      setShowWelcome(!valid);
    } catch {
      setShowWelcome(true);
    }
  }, []);

  if (showWelcome === null) return null;
  if (showWelcome) {
    return (
      <WelcomeScreen
        onComplete={(selected) => {
          setMode(selected);
          setShowWelcome(false);
        }}
      />
    );
  }
  return <>{children}</>;
}

/** Demo-only app tree: no Convex providers or hooks are used here. */
function DemoApp() {
  return (
    <WelcomeGate>
      <BrowserRouter>
        <AppShell storeId={null} />
      </BrowserRouter>
    </WelcomeGate>
  );
}

/**
 * Live-app flow. Only rendered when VITE_CONVEX_URL is configured, so the
 * Convex auth hooks and providers are guaranteed to exist.
 */
function LiveApp() {
  const token = useAuthToken();
  const isAuthenticated = token !== null;
  const { configureLiveStore, isLiveStoreReady } = useStore();
  const [page, setPage] = useState<"login" | "signup" | "createStore" | "app">("login");

  const currentStore = useQuery(api.stores.getCurrentStore, {});

  useEffect(() => {
    configureLiveStore(currentStore?.id ?? null);
  }, [currentStore?.id, configureLiveStore]);

  // Unauthenticated: sign in or create an account
  if (!isAuthenticated) {
    if (page === "signup") {
      return (
        <SignUp
          onLogin={() => setPage("login")}
          onSignupDone={() => setPage("createStore")}
        />
      );
    }
    return <Login onSignup={() => setPage("signup")} />;
  }

  // Authenticated but store query still loading
  if (currentStore === undefined) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <p className="text-sm text-on-surface-variant">Loading your store…</p>
      </div>
    );
  }

  // Store creation wizard (explicit, or first authenticated visit with no store)
  if (page === "createStore" || (!currentStore && page !== "app")) {
    return (
      <div className="min-h-screen bg-surface">
        <CreateStore onDone={() => setPage("app")} />
      </div>
    );
  }

  // Just finished creating a store: wait for the reactive query to return it.
  if (!currentStore) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <p className="text-sm text-on-surface-variant">Setting up your store…</p>
      </div>
    );
  }

  // Wait for the store-scoped ConvexStore before rendering any pages.
  if (!isLiveStoreReady) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <p className="text-sm text-on-surface-variant">Connecting to your store…</p>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/login"
          element={<Navigate to="/dashboard" replace />}
        />
        <Route path="/*" element={<AppShell storeId={currentStore.id} />} />
      </Routes>
    </BrowserRouter>
  );
}

/** Full app when Convex is configured: honours demo vs live mode. */
function ConfiguredApp() {
  const { mode } = useStore();
  return (
    <WelcomeGate>
      {mode === "demo" ? (
        <BrowserRouter>
          <AppShell storeId={null} />
        </BrowserRouter>
      ) : (
        <LiveApp />
      )}
    </WelcomeGate>
  );
}

export function App() {
  // Without VITE_CONVEX_URL the app always runs in demo mode and never
  // touches Convex hooks or providers.
  if (!isConvexConfigured) {
    return <DemoApp />;
  }
  return <ConfiguredApp />;
}
