import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useStore } from "../contexts/DataProvider";
import { useStoreData } from "../hooks/useStoreData";
import { PageHeader } from "../components/PageHeader";
import { InlineMessage } from "../components/InlineMessage";
import { formatMoneyInput, parseMoneyInput, parseNonNegativeInt } from "../lib/format";
import type { Product } from "../core/types";

interface Fields {
  name: string;
  category: string;
  sku: string;
  barcode: string;
  unit: string;
  packSize: string;
  cost: string;
  price: string;
  lowStockBuffer: string;
  supplierId: string;
}

const EMPTY: Fields = {
  name: "",
  category: "",
  sku: "",
  barcode: "",
  unit: "each",
  packSize: "1",
  cost: "",
  price: "",
  lowStockBuffer: "0",
  supplierId: "",
};

function fieldsFromProduct(product: Product): Fields {
  return {
    name: product.name,
    category: product.category ?? "",
    sku: product.sku ?? "",
    barcode: product.barcode ?? "",
    unit: product.unit,
    packSize: String(product.packSize),
    cost: formatMoneyInput(product.cost),
    price: formatMoneyInput(product.price),
    lowStockBuffer: String(product.lowStockBuffer),
    supplierId: product.supplierId ?? "",
  };
}

export function ProductForm() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const { store } = useStore();
  const navigate = useNavigate();

  const { data, loading, error } = useStoreData(async () => {
    const [suppliers, product] = await Promise.all([
      store.getSuppliers(),
      isEdit && id ? store.getProduct(id) : Promise.resolve(null),
    ]);
    return { suppliers, product };
  }, [id]);

  const [fields, setFields] = useState<Fields>(EMPTY);
  const [initialized, setInitialized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (!data || initialized) return;
    if (data.product) setFields(fieldsFromProduct(data.product));
    setInitialized(true);
  }, [data, initialized]);

  const setField = (key: keyof Fields, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const validate = (): { payload?: Omit<Product, "id">; error?: string } => {
    if (!fields.name.trim()) return { error: "Product name is required." };
    if (!fields.unit.trim()) return { error: "Unit is required." };
    const packSize = parseNonNegativeInt(fields.packSize);
    if (packSize === null || packSize < 1) {
      return { error: "Pack size must be a whole number of at least 1." };
    }
    const cost = parseMoneyInput(fields.cost);
    if (cost === null) return { error: "Enter a valid cost per unit (e.g. 2.50)." };
    const price = parseMoneyInput(fields.price);
    if (price === null) return { error: "Enter a valid selling price (e.g. 4.00)." };
    const lowStockBuffer = parseNonNegativeInt(fields.lowStockBuffer);
    if (lowStockBuffer === null) {
      return { error: "Low stock buffer must be a whole number (0 or more)." };
    }
    return {
      payload: {
        name: fields.name.trim(),
        category: fields.category.trim() || null,
        sku: fields.sku.trim() || null,
        barcode: fields.barcode.trim() || null,
        unit: fields.unit.trim(),
        packSize,
        cost,
        price,
        lowStockBuffer,
        supplierId: fields.supplierId || null,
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
        await store.updateProduct(id, payload);
        navigate(`/stock/${id}`, { replace: true });
      } else {
        const newId = await store.createProduct(payload);
        navigate(`/stock/${newId}`, { replace: true });
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Could not save item.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="card text-center py-8">
        <p className="text-base text-on-surface-variant">Loading…</p>
      </div>
    );
  }

  if (error) {
    return (
      <InlineMessage tone="error">Could not load item: {error}</InlineMessage>
    );
  }

  if (isEdit && data && !data.product) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Item not found"
          back={{ to: "/stock", label: "Stock" }}
        />
        <InlineMessage tone="error">
          This product may have been deleted.
        </InlineMessage>
      </div>
    );
  }

  const suppliers = data?.suppliers ?? [];

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader
        title={isEdit ? "Edit item" : "Add item"}
        subtitle={
          isEdit
            ? "Update product details and reorder settings."
            : "Create a product to track stock, cost and price."
        }
        back={{
          to: isEdit && id ? `/stock/${id}` : "/stock",
          label: isEdit ? "Item details" : "Stock",
        }}
      />

      {submitError && <InlineMessage tone="error">{submitError}</InlineMessage>}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="card p-4 sm:p-5 space-y-4">
          <div>
            <label htmlFor="product-name" className="label">
              Name <span className="text-error">*</span>
            </label>
            <input
              id="product-name"
              className="input"
              value={fields.name}
              onChange={(e) => setField("name", e.target.value)}
              placeholder="e.g. Sourdough Loaf"
              autoFocus={!isEdit}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="product-category" className="label">
                Category
              </label>
              <input
                id="product-category"
                className="input"
                value={fields.category}
                onChange={(e) => setField("category", e.target.value)}
                placeholder="e.g. Bread"
              />
            </div>
            <div>
              <label htmlFor="product-supplier" className="label">
                Supplier
              </label>
              <select
                id="product-supplier"
                className="input"
                value={fields.supplierId}
                onChange={(e) => setField("supplierId", e.target.value)}
              >
                <option value="">No supplier</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="product-sku" className="label">
                SKU
              </label>
              <input
                id="product-sku"
                className="input"
                value={fields.sku}
                onChange={(e) => setField("sku", e.target.value)}
                placeholder="e.g. SRD-001"
              />
            </div>
            <div>
              <label htmlFor="product-barcode" className="label">
                Barcode
              </label>
              <input
                id="product-barcode"
                className="input"
                value={fields.barcode}
                onChange={(e) => setField("barcode", e.target.value)}
                placeholder="Optional"
              />
            </div>
          </div>
        </div>

        <div className="card p-4 sm:p-5 space-y-4">
          <h2 className="text-lg font-semibold text-on-background">Stock &amp; pricing</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="product-unit" className="label">
                Unit <span className="text-error">*</span>
              </label>
              <input
                id="product-unit"
                className="input"
                value={fields.unit}
                onChange={(e) => setField("unit", e.target.value)}
                placeholder="each, kg, box…"
              />
            </div>
            <div>
              <label htmlFor="product-pack-size" className="label">
                Pack size <span className="text-error">*</span>
              </label>
              <input
                id="product-pack-size"
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                value={fields.packSize}
                onChange={(e) => setField("packSize", e.target.value)}
              />
              <p className="text-sm text-on-surface-variant mt-1">
                Units per pack (use 1 if sold individually).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="product-cost" className="label">
                Cost per unit ($) <span className="text-error">*</span>
              </label>
              <input
                id="product-cost"
                className="input"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={fields.cost}
                onChange={(e) => setField("cost", e.target.value)}
                placeholder="0.00"
              />
            </div>
            <div>
              <label htmlFor="product-price" className="label">
                Selling price per unit ($) <span className="text-error">*</span>
              </label>
              <input
                id="product-price"
                className="input"
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                value={fields.price}
                onChange={(e) => setField("price", e.target.value)}
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="sm:max-w-xs">
            <label htmlFor="product-low-buffer" className="label">
              Low stock buffer
            </label>
            <input
              id="product-low-buffer"
              className="input"
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              value={fields.lowStockBuffer}
              onChange={(e) => setField("lowStockBuffer", e.target.value)}
            />
            <p className="text-sm text-on-surface-variant mt-1">
              Flag the item as low when stock is at or below this number.
            </p>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          <Link
            to={isEdit && id ? `/stock/${id}` : "/stock"}
            className="btn-ghost w-full sm:w-auto"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="btn-primary w-full sm:w-auto"
            disabled={busy}
          >
            {busy ? "Saving…" : isEdit ? "Save changes" : "Add item"}
          </button>
        </div>
      </form>
    </div>
  );
}
