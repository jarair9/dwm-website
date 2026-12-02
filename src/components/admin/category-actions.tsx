"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { deleteStorageFiles } from "@/lib/storage";
import { categoryVertical, validateImageFile } from "@/lib/utils";

interface Category {
  id: string;
  name: string;
  slug: string;
  type: string;
  description: string | null;
  image_url: string | null;
  parent_id: string | null;
}

interface CategoryActionsProps {
  category?: Category;
  parentCategories?: { id: string; name: string; type: string }[];
}

export function CategoryActions({
  category,
  parentCategories = [],
}: CategoryActionsProps) {
  const router = useRouter();
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(category?.name || "");
  const [slug, setSlug] = useState(category?.slug || "");
  const [type, setType] = useState(category?.type || "gemstone");
  const [description, setDescription] = useState(category?.description || "");
  const [imageUrl, setImageUrl] = useState(category?.image_url || "");
  const [parentId, setParentId] = useState(category?.parent_id || "");
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isEditing = !!category;

  const generateSlug = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const err = validateImageFile(file);
    if (err) {
      toast.error(err);
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setUploading(true);
    const ext = file.name.split(".").pop();
    const path = `categories/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const oldUrl = imageUrl;

    const { error } = await supabase.storage
      .from("lot-images")
      .upload(path, file, { contentType: file.type });

    if (error) {
      toast.error("Upload failed: " + error.message);
    } else {
      const { data } = supabase.storage.from("lot-images").getPublicUrl(path);
      setImageUrl(data.publicUrl);
      // Delete old image only after new upload succeeds
      if (oldUrl) await deleteStorageFiles([oldUrl]);
      toast.success("Image uploaded");
    }

    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const data = {
      name,
      slug: slug || generateSlug(name),
      type,
      description: description || null,
      image_url: imageUrl || null,
      parent_id: parentId || null,
    };

    let error;
    if (isEditing) {
      const result = await supabase
        .from("categories")
        .update(data)
        .eq("id", category.id);
      error = result.error;
    } else {
      const result = await supabase.from("categories").insert(data);
      error = result.error;
    }

    if (error) {
      toast.error(`Failed to ${isEditing ? "update" : "create"} category`);
    } else {
      toast.success(
        `Category ${isEditing ? "updated" : "created"} successfully`
      );
      setOpen(false);
      setName("");
      setSlug("");
      setType("gemstone");
      setDescription("");
      setImageUrl("");
      setParentId("");
      router.refresh();
    }

    setLoading(false);
  };

  const handleDelete = async () => {
    if (!category) return;
    if (
      !confirm(
        "Delete this category and ALL subcategories under it? This cannot be undone."
      )
    )
      return;

    setDeleting(true);
    try {
      const { data: subs } = await supabase
        .from("categories")
        .select("id, image_url")
        .eq("parent_id", category.id);

      // Delete all storage images (parent + subs)
      await deleteStorageFiles([
        category.image_url,
        ...(subs?.map((s: { image_url: string | null }) => s.image_url).filter(Boolean) ?? []),
      ]);

      // Delete subcategories first (FK blocks parent delete otherwise)
      if (subs && subs.length > 0) {
        const { error: subErr } = await supabase
          .from("categories")
          .delete()
          .in("id", subs.map((s: { id: string }) => s.id));
        if (subErr) {
          toast.error("Failed to delete subcategories");
          return;
        }
      }

      // Unassign lots from this category and all subcategories
      const subIds = subs?.map((s: { id: string }) => s.id) ?? [];
      const allCategoryIds = [category.id, ...subIds];
      await supabase
        .from("lots")
        .update({ category_id: null })
        .in("category_id", allCategoryIds);

      // Delete parent category
      const { error } = await supabase
        .from("categories")
        .delete()
        .eq("id", category.id);

      if (error) {
        toast.error("Failed to delete category");
      } else {
        toast.success(
          subs && subs.length > 0
            ? `Category deleted (${subs.length} subcategories removed)`
            : "Category deleted"
        );
        router.refresh();
      }
    } finally {
      setDeleting(false);
    }
  };

  // Parents must belong to the same vertical as the child. Compare the
  // normalised value so legacy rows stored as "gemstones"/"minerals" (or with
  // no type at all, from the original seed) still match the form's
  // "gemstone"/"mineral".
  const typeVertical = categoryVertical(type);
  const filteredParents = parentCategories.filter((p) => {
    if (p.id === category?.id) return false;
    const parentVertical = categoryVertical(p.type);
    // Unknown/legacy types are offered — picking one copies its type below.
    return !parentVertical || !typeVertical || parentVertical === typeVertical;
  });

  const handleParentChange = (value: string) => {
    const next = value === "__none__" ? "" : value;
    setParentId(next);
    // A subcategory always inherits its parent's vertical; this also repairs
    // parents whose type was plural or missing.
    const parent = parentCategories.find((p) => p.id === next);
    if (parent?.type) {
      setType(categoryVertical(parent.type) ?? parent.type);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger>
        {isEditing ? (
          <span className="inline-flex items-center justify-center rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-secondary hover:text-foreground cursor-pointer">
            Edit
          </span>
        ) : (
          <span className="inline-flex items-center justify-center rounded-full bg-foreground px-4 py-2.5 text-sm font-medium text-background hover:bg-foreground/90 cursor-pointer">
            Add Category
          </span>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg max-h-[85dvh] overflow-y-auto pr-3">
        <DialogHeader className="sticky -top-4 -mt-4 z-10 bg-popover pt-4">
          <DialogTitle>
            {isEditing ? "Edit Category" : "New Category"}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Name</Label>
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!isEditing) setSlug(generateSlug(e.target.value));
              }}
              placeholder="Sapphires"
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Slug</Label>
            <Input
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="sapphires"
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Type</Label>
            <Select
              value={type}
              onValueChange={(v) => {
                if (v) {
                  setType(v);
                  setParentId("");
                }
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="gemstone">Gemstone</SelectItem>
                <SelectItem value="mineral">Mineral</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Parent Category — a subcategory inherits the parent's type */}
          <div className="space-y-2">
            <Label>Parent Category (optional)</Label>
            <Select
              value={parentId || "__none__"}
              onValueChange={(v) => v && handleParentChange(v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="None (top-level)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__none__">None (top-level)</SelectItem>
                {filteredParents.map((cat) => {
                  const vertical = categoryVertical(cat.type);
                  return (
                    <SelectItem key={cat.id} value={cat.id}>
                      {cat.name}
                      {vertical ? ` — ${vertical}` : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Leave empty for a top-level category. Selecting a parent makes
              this a subcategory and copies the parent&apos;s type.
            </p>
          </div>

          {/* Image Upload */}
          <div className="space-y-2">
            <Label>Category Image</Label>
            <div className="flex gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50"
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"
                  />
                </svg>
                {uploading ? "Uploading..." : "Upload Image"}
              </button>
            </div>
            <Input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Or paste image URL"
              className="mt-2"
            />
            {imageUrl && (
              <div className="relative mt-2 inline-block">
                <img
                  src={imageUrl}
                  alt=""
                  className="h-20 w-20 rounded-lg border border-border object-cover"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl("")}
                  className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-xs text-white hover:bg-red-600"
                >
                  x
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Description (optional)</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="flex gap-4">
            <Button type="submit" className="rounded-full" disabled={loading || deleting}>
              {loading ? "Saving..." : isEditing ? "Update" : "Create"}
            </Button>
            {isEditing && (
              <Button
                type="button"
                variant="destructive"
                onClick={handleDelete}
                disabled={deleting}
              >
                {deleting ? "Deleting..." : "Delete"}
              </Button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
