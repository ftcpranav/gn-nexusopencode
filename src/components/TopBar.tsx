import { useState } from "react";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { useComingSoon } from "./ComingSoon";

export function TopBar() {
  const { store } = useStore();
  const { notify } = useComingSoon();
  const { data: storeName } = useStoreData(() => store.getStoreName(), []);
  const [query, setQuery] = useState("");

  return (
    <header className="fixed left-64 right-0 top-0 z-40 flex h-16 items-center justify-between bg-surface/80 px-space-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] backdrop-blur-xl">
      <div className="flex items-center gap-space-sm">
        <button
          type="button"
          onClick={() => notify("Store switcher")}
          className="flex items-center gap-space-xs rounded-lg bg-surface-container px-space-md py-space-xs font-label-md text-label-md text-on-surface-variant"
        >
          <span className="material-symbols-outlined text-[18px] text-primary">storefront</span>
          <span className="font-label-md text-label-md text-on-surface">
            {storeName ?? "Maria's Bakery"}
          </span>
          <span className="text-outline">·</span>
          <span className="font-label-md text-label-md text-on-surface-variant">Main Kitchen</span>
          <span className="material-symbols-outlined ml-space-xs text-[16px] text-on-surface-variant">
            expand_more
          </span>
        </button>
      </div>

      <div className="flex items-center gap-space-lg">
        <form
          className="relative flex w-72 items-center"
          onSubmit={(e) => {
            e.preventDefault();
            notify("Search");
          }}
        >
          <span className="material-symbols-outlined pointer-events-none absolute left-space-md text-[18px] text-on-surface-variant">
            search
          </span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Quick search items, batches..."
            aria-label="Quick search items, batches"
            className="w-full rounded-xl bg-surface-container-low py-space-xs pl-10 pr-space-md font-label-md text-label-md text-on-surface outline-none transition-colors placeholder:text-outline focus:bg-surface-container"
          />
        </form>
        <div className="flex items-center gap-space-md">
          <button
            type="button"
            aria-label="Notifications"
            onClick={() => notify("Notifications")}
            className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-surface-container text-on-surface-variant transition-colors hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[20px]">notifications</span>
            <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-primary" />
          </button>
          <button
            type="button"
            aria-label="Account"
            onClick={() => notify("Account")}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-primary"
          >
            <span className="material-symbols-outlined text-[18px] text-on-primary">person</span>
          </button>
        </div>
      </div>
    </header>
  );
}
