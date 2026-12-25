import { cn } from "@krizaka/ui/cn";
import type { ReactNode } from "react";

/**
 * A plain tile around a recording or a still: no browser bar, whose address would be invented.
 * krizaka-internal#8032 decides whether @krizaka/ui takes it (`DeviceFrame` always draws a device).
 */
export function PlainFrame({ className, children }: Readonly<{ className?: string; children: ReactNode }>) {
  return (
    <div className={cn("relative overflow-hidden rounded-lg border border-border-default bg-surface-1", className)}>
      {children}
    </div>
  );
}
