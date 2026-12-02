"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

type NumberInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "value" | "onChange"
> & {
  value: number;
  onValueChange: (value: number) => void;
};

/**
 * Number input that doesn't fight the user while typing.
 *
 * Keeps the raw text as the source of what's displayed (so clearing the
 * field or typing doesn't produce "05" / stuck zeros), and only pushes
 * parsed numbers up to the parent when the text is a valid finite number.
 * While the text is empty/partial, the parent keeps its last valid value.
 */
export function NumberInput({ value, onValueChange, ...props }: NumberInputProps) {
  const [raw, setRaw] = useState(String(value));
  const [lastEmitted, setLastEmitted] = useState(value);

  // Resync the displayed text when the value changes from outside
  // (e.g. form reset) — React's "adjusting state during render" pattern.
  if (value !== lastEmitted) {
    setLastEmitted(value);
    setRaw(String(value));
  }

  return (
    <Input
      type="number"
      inputMode="numeric"
      value={raw}
      onChange={(e) => {
        const next = e.target.value;
        setRaw(next);
        const parsed = Number(next);
        if (next.trim() !== "" && Number.isFinite(parsed)) {
          onValueChange(parsed);
        }
      }}
      {...props}
    />
  );
}
