"use client";

import { categoryVertical } from "@/lib/utils";

export interface CategoryOption {
  id: string;
  name: string;
  type: string;
  parent_id: string | null;
}

interface CategorySelectProps {
  categories: CategoryOption[];
  /** Selected category id — either a main category or one of its subcategories. */
  value: string;
  onChange: (categoryId: string) => void;
  label?: string;
  subcategoryLabel?: string;
  id?: string;
}

const byName = (a: CategoryOption, b: CategoryOption) =>
  a.name.localeCompare(b.name);

/**
 * Two-level category picker: a main category, then an optional subcategory.
 *
 * Both controls are anchored on the *main* category (the selected row itself
 * when it is top-level, otherwise its parent). Deriving the parent select's
 * value this way is what stops it from snapping back to "Select category"
 * right after a choice — the bug the previous implementation had, which also
 * hid the subcategory section entirely.
 */
export function CategorySelect({
  categories,
  value,
  onChange,
  label = "Category",
  subcategoryLabel = "Subcategory",
  id = "category",
}: CategorySelectProps) {
  const roots = categories.filter((c) => !c.parent_id).sort(byName);
  const selected = categories.find((c) => c.id === value) ?? null;

  const activeRoot =
    (selected &&
      roots.find((r) => r.id === (selected.parent_id ?? selected.id))) ??
    null;
  const activeRootId = activeRoot?.id ?? "";

  const children = activeRootId
    ? categories.filter((c) => c.parent_id === activeRootId).sort(byName)
    : [];

  // "" means "the main category itself"; otherwise the selected child id.
  const childValue = selected?.parent_id === activeRootId ? selected.id : "";

  const selectClass =
    "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm";

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor={`${id}-main`} className="text-sm font-medium">
          {label}
        </label>
        <select
          id={`${id}-main`}
          value={activeRootId}
          onChange={(e) => onChange(e.target.value)}
          className={selectClass}
        >
          <option value="">Select category</option>
          {roots.map((root) => {
            const vertical = categoryVertical(root.type) ?? root.type;
            return (
              <option key={root.id} value={root.id}>
                {root.name}
                {vertical ? ` — ${vertical}` : ""}
              </option>
            );
          })}
        </select>
      </div>

      {activeRoot && (
        <div>
          <label htmlFor={`${id}-sub`} className="text-sm font-medium">
            {subcategoryLabel}{" "}
            <span className="text-muted-foreground">(optional)</span>
          </label>

          {children.length > 0 ? (
            <select
              id={`${id}-sub`}
              value={childValue}
              onChange={(e) => onChange(e.target.value || activeRootId)}
              className={selectClass}
            >
              <option value="">
                No {subcategoryLabel.toLowerCase()} — use {activeRoot.name}
              </option>
              {children.map((child) => (
                <option key={child.id} value={child.id}>
                  {child.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              No {subcategoryLabel.toLowerCase()}s under {activeRoot.name} yet.
              Add one in Admin → Subcategories and it will appear here.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
