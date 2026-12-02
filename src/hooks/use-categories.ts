"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export interface CategoryOption {
  id: string;
  name: string;
  type: string;
  parent_id: string | null;
}

async function fetchCategories(): Promise<CategoryOption[] | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, type, parent_id")
    .order("name");

  if (error || !data) return null;
  return data as CategoryOption[];
}

/**
 * Category source for the admin lot/product forms.
 *
 * The server component renders the rows it just queried, so the form paints
 * immediately. We then re-fetch on mount and whenever the tab regains focus,
 * so a category or subcategory created in another admin screen shows up
 * without a hard page reload (the Next.js router cache would otherwise keep
 * serving the list captured when the form page was first rendered).
 */
export function useCategories(initial: CategoryOption[]): CategoryOption[] {
  const [categories, setCategories] = useState<CategoryOption[]>(initial);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      const next = await fetchCategories();
      if (!cancelled && next) setCategories(next);
    };

    // Fire once on mount (catches anything created before navigation landed)
    // and again whenever the user returns to this tab.
    void load();
    const handleFocus = () => void load();
    window.addEventListener("focus", handleFocus);

    return () => {
      cancelled = true;
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  return categories;
}
