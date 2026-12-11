"use client";

// Page « Comptes » (admin) : liste, ajout, nouveau mot de passe et suppression.
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRoundIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { DataTable } from "@/components/common/data-table";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CreateUserDialog, PasswordDialog } from "@/features/users/components/user-dialogs";
import type { SessionUserDto, UserDto } from "@/features/users/schemas";
import { api } from "@/lib/api-client";
import { ROLE_LABELS } from "@/lib/permissions";

export function UsersView() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const me = useQuery({
    queryKey: ["auth", "me"],
    queryFn: ({ signal }) => api.get<SessionUserDto>("/api/auth/me", undefined, signal),
  });
  const query = useQuery({
    queryKey: ["users", { page }],
    queryFn: ({ signal }) => api.getPage<UserDto>("/api/users", { page }, signal),
    placeholderData: keepPreviousData,
  });

  async function remove(user: UserDto) {
    await api.delete(`/api/users/${user.id}`);
    await queryClient.invalidateQueries({ queryKey: ["users"] });
    toast.success("Compte supprimé");
  }

  return (
    <>
      <PageHeader
        title="Comptes"
        description="Les agents de scan n'ont accès qu'à la page « Scan »."
        actions={
          <CreateUserDialog trigger={<Button />}>
            <PlusIcon aria-hidden />
            Ajouter un compte
          </CreateUserDialog>
        }
      />
      <DataTable
        columns={[
          {
            key: "name",
            header: "Nom",
            className: "whitespace-normal",
            cell: (user) => (
              <div className="min-w-0 break-words">
                <p className="font-medium">
                  {user.name}
                  {user.id === me.data?.id && (
                    <span className="text-muted-foreground font-normal"> (vous)</span>
                  )}
                </p>
                <p className="text-muted-foreground text-xs sm:hidden">{user.username}</p>
              </div>
            ),
          },
          {
            key: "username",
            header: "Identifiant",
            className: "hidden sm:table-cell",
            cell: (user) => user.username,
          },
          {
            key: "role",
            header: "Rôle",
            cell: (user) => (
              <Badge variant={user.role === "admin" ? "default" : "secondary"}>
                {ROLE_LABELS[user.role]}
              </Badge>
            ),
          },
          {
            key: "actions",
            header: <span className="sr-only">Actions</span>,
            className: "w-px",
            cell: (user) => {
              // Tant qu'on ne sait pas qui est connecté, on ne propose pas de supprimer.
              const isSelf = user.id === me.data?.id;
              return (
                <div className="flex justify-end">
                  <PasswordDialog
                    user={user}
                    isSelf={isSelf}
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Nouveau mot de passe pour ${user.name}`}
                      />
                    }
                  >
                    <KeyRoundIcon aria-hidden />
                  </PasswordDialog>
                  {me.data && !isSelf ? (
                    <ConfirmDialog
                      title={`Supprimer le compte « ${user.name} » ?`}
                      description="Ce compte ne pourra plus se connecter. Les scans déjà faits sont conservés."
                      onConfirm={() => remove(user)}
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Supprimer ${user.name}`}
                        />
                      }
                    >
                      <Trash2Icon aria-hidden />
                    </ConfirmDialog>
                  ) : (
                    <span className="size-7" /> // garde les icônes alignées
                  )}
                </div>
              );
            },
          },
        ]}
        rows={query.data?.items}
        meta={query.data?.meta}
        getRowId={(user) => user.id}
        onPageChange={setPage}
        isLoading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        emptyTitle="Aucun compte"
      />
    </>
  );
}
