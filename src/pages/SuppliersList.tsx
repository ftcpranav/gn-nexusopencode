import { Link } from "react-router-dom";
import { Mail, MessageSquare, Plus, Truck } from "lucide-react";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { formatDeliveryDays } from "../core/supplier-days";
import { formatMoney } from "../lib/format";

export function SuppliersList() {
  const { store } = useStore();
  const { data, loading, error, reload } = useStoreData(async () => {
    const suppliers = await store.getSuppliers();
    return suppliers.sort((a, b) => a.name.localeCompare(b.name));
  }, []);

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title="Suppliers"
        subtitle="Contacts, delivery days and order cutoffs"
        back={{ to: "/settings", label: "Settings" }}
      >
        <Link to="/settings/suppliers/new" className="btn-primary">
          <Plus size={18} className="mr-2" /> Add supplier
        </Link>
      </PageHeader>

      {loading && !data && (
        <div className="card text-center py-8">
          <p className="text-base text-on-surface-variant">Loading suppliers…</p>
        </div>
      )}

      {error && (
        <InlineMessage tone="error">
          <p>Could not load suppliers: {error}</p>
          <button type="button" className="btn-outline mt-3" onClick={() => void reload()}>
            Try again
          </button>
        </InlineMessage>
      )}

      {data && data.length === 0 && (
        <div className="card text-center py-10 space-y-3">
          <Truck size={32} className="mx-auto text-on-surface-variant" />
          <h2 className="text-xl font-semibold text-on-background">No suppliers yet</h2>
          <p className="text-base text-on-surface-variant">
            Add a supplier to create purchase orders and track deliveries.
          </p>
          <Link to="/settings/suppliers/new" className="btn-primary inline-flex">
            <Plus size={18} className="mr-2" /> Add your first supplier
          </Link>
        </div>
      )}

      {data && data.length > 0 && (
        <div className="space-y-2">
          {data.map((supplier) => {
            const ContactIcon = supplier.contactMethod === "email" ? Mail : MessageSquare;
            return (
              <Link
                key={supplier.id}
                to={`/settings/suppliers/${supplier.id}`}
                className="card flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 hover:bg-surface-bright transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-base font-medium text-on-background">
                    {supplier.name}
                  </div>
                  <div className="flex items-center gap-1.5 text-sm text-on-surface-variant mt-0.5">
                    <ContactIcon size={15} className="flex-shrink-0" />
                    <span className="truncate">{supplier.contact}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 sm:justify-end">
                  <span className="text-sm px-2.5 py-1 rounded-full bg-surface-bright text-on-surface-variant border border-outline">
                    {formatDeliveryDays(supplier.deliveryDays)}
                  </span>
                  <span className="text-sm px-2.5 py-1 rounded-full bg-surface-bright text-on-surface-variant border border-outline">
                    Cutoff {supplier.orderCutoff}
                  </span>
                  <span className="text-sm px-2.5 py-1 rounded-full bg-surface-bright text-on-surface-variant border border-outline">
                    {supplier.leadTimeDays}d lead
                  </span>
                  {supplier.minOrder > 0 && (
                    <span className="text-sm px-2.5 py-1 rounded-full bg-surface-bright text-on-surface-variant border border-outline">
                      Min {formatMoney(supplier.minOrder)}
                    </span>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
