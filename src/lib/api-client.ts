// Client HTTP du front pour /api/*. À utiliser partout à la place de `fetch` :
//   const events = await api.getPage<EventListItemDto>("/api/events", { page: 1 });
// Toute erreur (API, réseau) est une `ApiError`, avec un message en français prêt à afficher.
import type { ApiResponse } from "@/lib/api/response";
import type { ErrorCode } from "@/lib/errors";
import type { PaginationMeta, Paginated } from "@/lib/pagination";

export type ApiErrorCode = ErrorCode | "NETWORK_ERROR";

export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string,
    /** Statut HTTP ; 0 si le serveur est injoignable. */
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** Messages par champ d'une erreur de validation (`details.fieldErrors`). */
  get fieldErrors(): Record<string, string[]> {
    const details = this.details as { fieldErrors?: Record<string, string[]> } | undefined;
    return details?.fieldErrors ?? {};
  }

  /** Messages de validation qui ne concernent aucun champ en particulier. */
  get formErrors(): string[] {
    const details = this.details as { formErrors?: string[] } | undefined;
    return details?.formErrors ?? [];
  }
}

/** Paramètres d'URL. `undefined`, `null` et `""` sont ignorés. */
export type QueryParams = Record<string, string | number | boolean | null | undefined>;

type RequestOptions = { params?: QueryParams; body?: unknown; signal?: AbortSignal };

function buildUrl(path: string, params: QueryParams = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== "") search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/** Envoie la requête ; lance `ApiError` si le serveur est injoignable ou répond une erreur. */
async function send(method: string, path: string, { params, body, signal }: RequestOptions) {
  const isForm = body instanceof FormData; // le navigateur pose lui-même le content-type
  let response: Response;
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      headers: body !== undefined && !isForm ? { "content-type": "application/json" } : undefined,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error; // requête annulée volontairement
    throw new ApiError(
      "NETWORK_ERROR",
      "Impossible de joindre le serveur. Vérifiez votre connexion.",
      0,
    );
  }
  if (response.ok) return response;

  const json = (await response.json().catch(() => null)) as ApiResponse<never> | null;
  if (json && !json.ok) {
    const { code, message, details } = json.error;
    throw new ApiError(code, message, response.status, details);
  }
  // Réponse hors enveloppe (page d'erreur de l'hébergeur, fichier trop gros…).
  throw new ApiError("INTERNAL_ERROR", `Erreur du serveur (${response.status})`, response.status);
}

async function request<T>(method: string, path: string, options: RequestOptions = {}) {
  const response = await send(method, path, options);
  if (response.status === 204) return { data: undefined as T, meta: undefined };
  const json = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  if (!json?.ok) {
    throw new ApiError("INTERNAL_ERROR", "Réponse du serveur illisible", response.status);
  }
  return { data: json.data, meta: json.meta };
}

export const api = {
  async get<T>(path: string, params?: QueryParams, signal?: AbortSignal): Promise<T> {
    return (await request<T>("GET", path, { params, signal })).data;
  },

  /** Pour les endpoints paginés : renvoie les éléments et `meta` (à donner à `DataTable`). */
  async getPage<T>(
    path: string,
    params?: QueryParams,
    signal?: AbortSignal,
  ): Promise<Paginated<T>> {
    const { data, meta } = await request<T[]>("GET", path, { params, signal });
    const fallback: PaginationMeta = {
      page: 1,
      pageSize: data.length,
      total: data.length,
      totalPages: 1,
    };
    return { items: data, meta: meta ?? fallback };
  },

  async post<T>(path: string, body?: unknown, params?: QueryParams): Promise<T> {
    return (await request<T>("POST", path, { body, params })).data;
  },

  async patch<T>(path: string, body: unknown): Promise<T> {
    return (await request<T>("PATCH", path, { body })).data;
  },

  async put<T>(path: string, body: unknown): Promise<T> {
    return (await request<T>("PUT", path, { body })).data;
  },

  async delete(path: string): Promise<void> {
    await request<void>("DELETE", path);
  },

  /** Envoi multipart, ex. `form.set("file", file)`. */
  async upload<T>(
    path: string,
    form: FormData,
    { method = "POST", params }: { method?: "POST" | "PUT"; params?: QueryParams } = {},
  ): Promise<T> {
    return (await request<T>(method, path, { body: form, params })).data;
  },

  /**
   * POST dont la réponse est un fichier (ex. badges en lot). Les téléchargements par GET
   * (QR, ZIP, export) se font avec un simple lien `<a href="/api/…">`.
   */
  async postForFile(path: string, body?: unknown): Promise<{ blob: Blob; filename: string }> {
    const response = await send("POST", path, { body });
    const disposition = response.headers.get("content-disposition") ?? "";
    const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "fichier";
    return { blob: await response.blob(), filename };
  },
};
