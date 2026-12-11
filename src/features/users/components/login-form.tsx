"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { Form, useZodForm } from "@/components/form/form";
import { TextField } from "@/components/form/text-field";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { loginSchema, type LoginInput } from "@/features/users/schemas";
import { api } from "@/lib/api-client";

/** Page demandée avant la connexion (`?next=`), seulement si elle reste sur notre site. */
function safeNextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next?.startsWith("/") || next.startsWith("//")) return "/";
  // `/\exemple.com` ou `/.//exemple.com` désignent un autre site : on vérifie après résolution.
  const url = new URL(next, window.location.origin);
  const path = `${url.pathname}${url.search}${url.hash}`;
  return url.origin === window.location.origin && !path.startsWith("//") ? path : "/";
}

export function LoginForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const form = useZodForm(loginSchema, { defaultValues: { username: "", password: "" } });

  async function login(values: LoginInput) {
    await api.post("/api/auth/login", values);
    queryClient.clear();
    router.replace(safeNextPath()); // "/" redirige vers la page d'accueil du rôle
    router.refresh();
  }

  return (
    <main className="bg-muted/40 flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1 className="text-xl font-semibold">Connexion</h1>
          </CardTitle>
          <CardDescription>Plateforme Événementielle</CardDescription>
        </CardHeader>
        <CardContent>
          <Form form={form} onSubmit={login} submitLabel="Se connecter">
            <TextField
              form={form}
              name="username"
              label="Identifiant"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
            />
            <TextField
              form={form}
              name="password"
              label="Mot de passe"
              type="password"
              autoComplete="current-password"
            />
          </Form>
        </CardContent>
      </Card>
    </main>
  );
}
