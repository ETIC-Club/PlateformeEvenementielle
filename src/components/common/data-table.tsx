// Tableau paginé réutilisable, alimenté par `api.getPage` (voir src/lib/api-client.ts) :
//   const { data, error, isLoading, refetch } = useQuery({ queryKey: ["events", page], queryFn: … });
//   <DataTable columns={…} rows={data?.items} meta={data?.meta} onPageChange={setPage} … />
import type { ReactNode } from "react";

import { EmptyState, ErrorState, LoadingState } from "@/components/common/state-views";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PaginationMeta } from "@/lib/pagination";

export type DataTableColumn<Row> = {
  key: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  /** Classes de la colonne, ex. `hidden md:table-cell` pour la masquer sur mobile. */
  className?: string;
};

type DataTableProps<Row> = {
  columns: DataTableColumn<Row>[];
  rows: Row[] | undefined;
  getRowId: (row: Row) => string;
  meta?: PaginationMeta;
  onPageChange?: (page: number) => void;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
  emptyAction?: ReactNode;
};

export function DataTable<Row>({
  columns,
  rows,
  getRowId,
  meta,
  onPageChange,
  isLoading,
  error,
  onRetry,
  emptyTitle = "Aucun résultat",
  emptyDescription,
  emptyAction,
}: DataTableProps<Row>) {
  if (isLoading) return <LoadingState lines={5} />;
  if (error && !rows) return <ErrorState error={error} onRetry={onRetry} />;
  if (!rows || (rows.length === 0 && !meta?.total)) {
    return <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />;
  }

  return (
    <div className="space-y-3">
      {/* Actualisation ratée : on garde les dernières données et on le signale. */}
      {Boolean(error) && <ErrorState error={error} onRetry={onRetry} />}
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              {columns.map((column) => (
                <TableHead key={column.key} className={column.className}>
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="text-muted-foreground h-20 text-center"
                >
                  Aucun résultat sur cette page
                </TableCell>
              </TableRow>
            )}
            {rows.map((row) => (
              <TableRow key={getRowId(row)}>
                {columns.map((column) => (
                  <TableCell key={column.key} className={column.className}>
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {meta && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground text-sm" aria-live="polite">
            Page {meta.page} sur {Math.max(meta.totalPages, 1)} · {meta.total} résultat
            {meta.total > 1 ? "s" : ""}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={meta.page <= 1}
              onClick={() => onPageChange?.(Math.min(meta.page - 1, meta.totalPages))}
            >
              Précédent
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={meta.page >= meta.totalPages}
              onClick={() => onPageChange?.(meta.page + 1)}
            >
              Suivant
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
