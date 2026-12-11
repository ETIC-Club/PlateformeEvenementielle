// Chiffres clés et barres de progression (aperçu d'un événement, tableau de bord, sessions).
import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";

export function StatCard({
  label,
  value,
  children,
}: {
  label: string;
  value: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card>
      <CardContent className="space-y-2">
        <p className="text-muted-foreground text-sm">{label}</p>
        <p className="text-3xl font-semibold tabular-nums">{value}</p>
        {children}
      </CardContent>
    </Card>
  );
}

/** Barre de 0 à 100 % ; `rate` entre 0 et 1. */
export function RateBar({ rate, label }: { rate: number; label: string }) {
  const value = Math.round(rate * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
      className="bg-muted h-2 overflow-hidden rounded-full"
    >
      <div className="bg-primary h-full rounded-full" style={{ width: `${value}%` }} />
    </div>
  );
}
