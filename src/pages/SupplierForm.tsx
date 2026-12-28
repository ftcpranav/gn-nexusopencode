import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { DELIVERY_DAYS } from "../core/supplier-days";
import { formatMoneyInput, parseMoneyInput, parseNonNegativeInt } from "../lib/format";
import type { Supplier } from "../core/types";

interface Fields {
  name: string;
  contactMethod: Supplier["contactMethod"];
  contact: string;
  deliveryDays: string[];
  orderCutoff: string;
  leadTimeDays: string;
  minOrder: string;
}

const EMPTY: Fields = {
  name: "",
  contactMethod: "email",
  contact: "",
  deliveryDays: [],
  orderCutoff: "17:00",
  leadTimeDays: "1",
  minOrder: "0.00",
};

function fieldsFromSupplier(supplier: Supplier): Fields {
  return {
    name: supplier.name,
    contactMethod: supplier.contactMethod,
    contact: supplier.contact,
    deliveryDays: supplier.deliveryDays,
    orderCutoff: supplier.orderCutoff,
    leadTimeDays: String(supplier.leadTimeDays),
    minOrder: formatMoneyInput(supplier.minOrder),
  };
}

export function SupplierForm() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const { store } = useStore();
  const navigate = useNavigate();

  const { data, loading, error } = useStoreData(async () => {
    const suppliers = await store.getSuppliers();
    return { supplier: id ? suppliers.find((s) => s.id === id) ?? null : null };
  }, [id]);

  const [fields, setFields] = useState<Fields>(EMPTY);
  const [initialized, setInitialized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    if (data.supplier) setFields(fieldsFromSupplier(data.supplier));
    setInitialized(true);
  }, [data, initialized]);

  const setField = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const toggleDay = (key: string) => {
    setFields((prev) => ({
      ...prev,
      deliveryDays: prev.deliveryDays.includes(key)
        ? prev.deliveryDays.filter((d) => d !== key)
        : [...prev.deliveryDays, key],
    }));
  };

  const validate = (): { payload?: Omit<Supplier, "id">; error?: string } => {
    if (!fields.name.trim()) return { error: "Supplier name is required." };
    if (!fields.contact.trim()) {
      return {
        error:
          fields.contactMethod === "email"
            ? "Email address is required."
            : "Phone or messaging handle is required.",
      };
    }
    if (!/^\d{2}:\d{2}$/.test(fields.orderCutoff)) {
      return { error: "Enter an order cutoff time (HH:MM)." };
    }
    const leadTimeDays = parseNonNegativeInt(fields.leadTimeDays);
    if (leadTimeDays === null) {
      return { error: "Lead time must be a whole number of days (0 or more)." };
    }
    const minOrder = parseMoneyInput(fields.minOrder);
    if (minOrder === null) {
      return { error: "Enter a valid minimum order amount (e.g. 50.00)." };
    }
    return {
      payload: {
        name: fields.name.trim(),
        contactMethod: fields.contactMethod,
        contact: fields.contact.trim(),
        deliveryDays: DELIVERY_DAYS.map((d) => d.key).filter((key) =>
          fields.deliveryDays.includes(key)
        ),
        orderCutoff: fields.orderCutoff,
        leadTimeDays,
        minOrder,
      },
    };
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    const { payload, error: validationError } = validate();
    if (!payload) {
      setSubmitError(validationError ?? "Please check the form.");
      return;
    }
    setBusy(true);
    try {
      if (isEdit && id) {
        await store.updateSupplier(id, payload);
      } else {
        await store.createSupplier(payload);
      }
      navigate("/settings/suppliers", { replace: true });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not save supplier.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="card text-center py-8">
        <p className="text-base text-on-surface-variant">Loading supplier…</p>
      </div>
    );
  }

  if (error) {
    return <InlineMessage tone="error">Could not load supplier: {error}</InlineMessage>;
  }

  if (isEdit && data && !data.supplier) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Supplier not found"
          back={{ to: "/settings/suppliers", label: "Suppliers" }}
        />
        <InlineMessage tone="error">
          This supplier no longer exists.
        </InlineMessage>
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader
        title={isEdit ? "Edit supplier" : "Add supplier"}
        subtitle={
          isEdit
            ? "Update contact details and ordering schedule."
            : "Add delivery days and cutoffs to plan purchase orders."
        }
        back={{ to: "/settings/suppliers", label: "Suppliers" }}
      />

      {submitError && <InlineMessage tone="error">{submitError}</InlineMessage>}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="card p-4 sm:p-5 space-y-4">
          <h2 className="text-lg font-semibold text-on-background">Contact</h2>

          <div>
            <label htmlFor="supplier-name" className="label">
              Supplier name <span className="text-error">*</span>
            </label>
            <input
              id="supplier-name"
              className="input"
              value={fields.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="e.g. Flour & Co"
              autoFocus={!isEdit}
            />
          </div>

          <div>
            <span className="label">Contact method</span>
            <div className="flex gap-2" role="group" aria-label="Contact method">
              {(
                [
                  { value: "email", label: "Email" },
                  { value: "message", label: "Message" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setField("contactMethod", option.value)}
                  aria-pressed={fields.contactMethod === option.value}
                  className={`min-h-[44px] px-5 rounded-lg text-base font-medium border transition-colors ${
                    fields.contactMethod === option.value
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-surface border-outline text-on-surface-variant hover:bg-surface-bright"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="supplier-contact" className="label">
              {fields.contactMethod === "email" ? "Email address" : "Phone or messaging handle"}{" "}
              <span className="text-error">*</span>
            </label>
            <input
              id="supplier-contact"
              className="input"
              type={fields.contactMethod === "email" ? "email" : "text"}
              value={fields.contact}
              onChange={(e) => setField("contact", e.target.value)}
              placeholder={
                fields.contactMethod === "email"
                  ? "orders@supplier.example"
                  : "+1 555 0100"
              }
            />
          </div>
        </div>

        <div className="card p-4 sm:p-5 space-y-4">
          <h2 className="text-lg font-semibold text-on-background">Ordering schedule</h2>

          <div>
            <span className="label">Delivery days</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Delivery days">
              {DELIVERY_DAYS.map((day) => {
                const selected = fields.deliveryDays.includes(day.key);
                return (
                  <button
                    key={day.key}
                    type="button"
                    onClick={() => toggleDay(day.key)}
                    aria-pressed={selected}
                    aria-label={day.label}
                    className={`min-h-[44px] min-w-[56px] px-3 rounded-full text-base font-medium border transition-colors ${
                      selected
                        ? "bg-primary text-on-primary border-primary"
                        : "bg-surface border-outline text-on-surface-variant hover:bg-surface-bright"
                    }`}
                  >
                    {day.short}
                  </button>
                );
              })}
            </div>
            <p className="text-sm text-on-surface-variant mt-2">
              Choose every day this supplier delivers.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="supplier-cutoff" className="label">
                Order cutoff <span className="text-error">*</span>
              </label>
              <input
                id="supplier-cutoff"
                className="input"
                type="time"
                value={fields.orderCutoff}
                onChange={(e) => setField("orderCutoff", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="supplier-lead" className="label">
                Lead time (days) <span className="text-error">*</span>
              </label>
              <input
                id="supplier-lead"
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={fields.leadTimeDays}
                onChange={(e) => setField("leadTimeDays", e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="supplier-min" className="label">
                Minimum order ($)
              </label>
              <input
                id="supplier-min"
                className="input"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={fields.minOrder}
                onChange={(e) => setField("minOrder", e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Link to="/settings/suppliers" className="btn-ghost w-full sm:w-auto">
            Cancel
          </Link>
          <button type="submit" className="btn-primary w-full sm:w-auto" disabled={busy}>
            {busy ? "Saving…" : isEdit ? "Save changes" : "Add supplier"}
          </button>
        </div>
      </form>
    </div>
  );
}
