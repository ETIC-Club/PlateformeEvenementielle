"use client";

// Providers côté client, branchés une seule fois dans `src/app/layout.tsx`.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/api-client";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Données considérées à jour pendant 10 s. Pour le temps réel : `refetchInterval`.
        staleTime: 10_000,
        // Une erreur 4xx (droits, validation, introuvable) ne se corrigera pas en réessayant.
        retry: (failureCount, error) =>
          failureCount < 2 &&
          !(error instanceof ApiError && error.status >= 400 && error.status < 500),
      },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  // useState : un seul client par onglet, conservé d'un rendu à l'autre.
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>{children}</TooltipProvider>
      <Toaster position="top-center" richColors />
    </QueryClientProvider>
  );
}
