import { neon } from "@neondatabase/serverless";
import { normalizeBetterAuthUser, type User, type UserRole } from "@/lib/auth-types";

export type { User, UserRole };

export type DbError = {
  message: string;
  code?: string;
  details?: string;
};

export type QueryResult<T> = {
  data: T | null;
  error: DbError | null;
  count?: number | null;
};

const ALLOWED_TABLES = new Set([
  "user_settings",
  "resumes",
  "cover_letters",
  "applications",
  "interviews",
  "saved_opportunities",
  "essays",
  "recommenders",
  "contact_messages",
  "opportunity_catalog",
]);

const JSONB_COLUMNS = new Set([
  "data",
  "meta",
  "prep_questions",
  "fields",
  "extra_links",
]);
const DATE_ONLY_COLUMNS = new Set(["date", "deadline", "due_date"]);
const IDENTIFIER_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function getDatabaseUrl(): string {
  const url =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.POSTGRES_URL_NON_POOLING ||
    "";
  return url.trim();
}

export function isNeonConfigured(): boolean {
  const url = getDatabaseUrl();
  return url.startsWith("postgres://") || url.startsWith("postgresql://");
}

let cachedSqlUrl: string | null = null;
let cachedSqlExecutor: ReturnType<typeof neon> | null = null;

function getSqlExecutor() {
  const url = getDatabaseUrl();
  if (!url) {
    throw new Error("DATABASE_URL is not configured. Connect Neon Postgres in .env.local or Vercel.");
  }
  if (cachedSqlExecutor && cachedSqlUrl === url) {
    return cachedSqlExecutor;
  }
  cachedSqlUrl = url;
  cachedSqlExecutor = neon(url);
  return cachedSqlExecutor;
}

export async function rawQuery<T = Record<string, unknown>>(
  queryText: string,
  params: unknown[] = []
): Promise<T[]> {
  const sql = getSqlExecutor();
  const rows = await sql.query(queryText, params);
  return (rows as T[]).map((row) => normalizeRow(row));
}

function normalizeRow<T>(row: T): T {
  if (!row || typeof row !== "object") return row;
  const copy: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const [k, v] of Object.entries(copy)) {
    if (v instanceof Date) {
      copy[k] = DATE_ONLY_COLUMNS.has(k) ? v.toISOString().slice(0, 10) : v.toISOString();
    } else if (typeof v === "string" && DATE_ONLY_COLUMNS.has(k) && /^\d{4}-\d{2}-\d{2}T/.test(v)) {
      copy[k] = v.slice(0, 10);
    }
  }
  return copy as T;
}

function sanitizeTable(table: string): string {
  if (!ALLOWED_TABLES.has(table)) {
    throw new Error(`Invalid table name: ${table}`);
  }
  return `public.${table}`;
}

function sanitizeColumn(col: string): string {
  const trimmed = col.trim();
  if (!IDENTIFIER_RE.test(trimmed)) {
    throw new Error(`Invalid column identifier: ${col}`);
  }
  return `"${trimmed}"`;
}

function sanitizeSelectList(columns: string): string {
  const trimmed = (columns || "*").trim();
  if (trimmed === "*") return "*";
  return trimmed
    .split(",")
    .map((part) => sanitizeColumn(part))
    .join(", ");
}

function toDbError(err: unknown): DbError {
  if (err && typeof err === "object") {
    const code = "code" in err && typeof err.code === "string" ? err.code : undefined;
    const message = "message" in err && typeof err.message === "string" ? err.message : "Database error";
    const details = "detail" in err && typeof err.detail === "string" ? err.detail : undefined;
    return { message, code, details };
  }
  return { message: String(err || "Database error") };
}

type WhereClause = {
  build: (nextParam: (val: unknown) => string) => string;
};

type OrderClause = {
  column: string;
  ascending: boolean;
  nullsFirst?: boolean;
};

class NeonQueryBuilder<T = unknown> implements PromiseLike<QueryResult<T>> {
  private table: string;
  private operation: "select" | "insert" | "update" | "upsert" | "delete" = "select";
  private selectColumns = "*";
  private wantCount = false;
  private headOnly = false;
  private valuesPayload: Record<string, unknown> | Array<Record<string, unknown>> | null = null;
  private conflictTarget: string | null = null;
  private hasReturningSelect = false;
  private whereClauses: WhereClause[] = [];
  private orderClauses: OrderClause[] = [];
  private limitCount: number | null = null;
  private offsetCount: number | null = null;
  private rowMode: "many" | "single" | "maybeSingle" = "many";

  constructor(table: string) {
    this.table = table;
  }

  select(columns = "*", options?: { count?: "exact"; head?: boolean }) {
    if (this.operation === "insert" || this.operation === "update" || this.operation === "upsert") {
      this.selectColumns = columns;
      this.hasReturningSelect = true;
      return this;
    }
    this.operation = "select";
    this.selectColumns = columns;
    if (options?.count === "exact") this.wantCount = true;
    if (options?.head) this.headOnly = true;
    return this;
  }

  insert(values: Record<string, unknown> | Array<Record<string, unknown>>) {
    this.operation = "insert";
    this.valuesPayload = values;
    return this;
  }

  update(values: Record<string, unknown>) {
    this.operation = "update";
    this.valuesPayload = values;
    return this;
  }

  upsert(values: Record<string, unknown> | Array<Record<string, unknown>>, options?: { onConflict?: string }) {
    this.operation = "upsert";
    this.valuesPayload = values;
    this.conflictTarget = options?.onConflict || null;
    return this;
  }

  delete(options?: { count?: "exact" }) {
    this.operation = "delete";
    if (options?.count === "exact") this.wantCount = true;
    return this;
  }

  eq(column: string, value: unknown) {
    const col = sanitizeColumn(column);
    this.whereClauses.push({
      build: (nextParam) => (value === null ? `${col} IS NULL` : `${col} = ${nextParam(value)}`),
    });
    return this;
  }

  neq(column: string, value: unknown) {
    const col = sanitizeColumn(column);
    this.whereClauses.push({
      build: (nextParam) =>
        value === null ? `${col} IS NOT NULL` : `${col} IS DISTINCT FROM ${nextParam(value)}`,
    });
    return this;
  }

  ilike(column: string, pattern: string) {
    const col = sanitizeColumn(column);
    this.whereClauses.push({
      build: (nextParam) => `${col} ILIKE ${nextParam(pattern)}`,
    });
    return this;
  }

  in(column: string, values: readonly unknown[]) {
    const col = sanitizeColumn(column);
    const list = Array.from(values);
    this.whereClauses.push({
      build: (nextParam) => {
        if (list.length === 0) return "FALSE";
        const placeholders = list.map((item) => nextParam(item)).join(", ");
        return `${col} IN (${placeholders})`;
      },
    });
    return this;
  }

  gte(column: string, value: unknown) {
    const col = sanitizeColumn(column);
    this.whereClauses.push({
      build: (nextParam) => `${col} >= ${nextParam(value)}`,
    });
    return this;
  }

  lte(column: string, value: unknown) {
    const col = sanitizeColumn(column);
    this.whereClauses.push({
      build: (nextParam) => `${col} <= ${nextParam(value)}`,
    });
    return this;
  }

  not(column: string, operator: string, value: unknown) {
    const col = sanitizeColumn(column);
    const op = operator.trim().toLowerCase();
    this.whereClauses.push({
      build: (nextParam) => {
        if (op === "is" && value === null) {
          return `${col} IS NOT NULL`;
        }
        return `NOT (${col} = ${nextParam(value)})`;
      },
    });
    return this;
  }

  order(column: string, options?: { ascending?: boolean; nullsFirst?: boolean }) {
    this.orderClauses.push({
      column: sanitizeColumn(column),
      ascending: options?.ascending ?? true,
      nullsFirst: options?.nullsFirst,
    });
    return this;
  }

  limit(count: number) {
    this.limitCount = Math.max(0, Math.floor(count));
    return this;
  }

  range(from: number, to: number) {
    const start = Math.max(0, Math.floor(from));
    const end = Math.max(start, Math.floor(to));
    this.offsetCount = start;
    this.limitCount = end - start + 1;
    return this;
  }

  single<R = T>() {
    this.rowMode = "single";
    return this as unknown as NeonQueryBuilder<R>;
  }

  maybeSingle<R = T>() {
    this.rowMode = "maybeSingle";
    return this as unknown as NeonQueryBuilder<R>;
  }

  private buildWhereSql(nextParam: (val: unknown) => string): string {
    if (this.whereClauses.length === 0) return "";
    return ` WHERE ${this.whereClauses.map((w) => w.build(nextParam)).join(" AND ")}`;
  }

  private buildOrderSql(): string {
    if (this.orderClauses.length === 0) return "";
    const parts = this.orderClauses.map((o) => {
      const dir = o.ascending ? "ASC" : "DESC";
      const nulls =
        o.nullsFirst === undefined ? "" : o.nullsFirst ? " NULLS FIRST" : " NULLS LAST";
      return `${o.column} ${dir}${nulls}`;
    });
    return ` ORDER BY ${parts.join(", ")}`;
  }

  private prepareValue(key: string, val: unknown): { placeholder: (nextParam: (v: unknown) => string) => string } {
    if (val !== null && val !== undefined && JSONB_COLUMNS.has(key) && typeof val === "object") {
      return {
        placeholder: (nextParam) => `${nextParam(JSON.stringify(val))}::jsonb`,
      };
    }
    return {
      placeholder: (nextParam) => nextParam(val),
    };
  }

  async execute(): Promise<QueryResult<T>> {
    try {
      const tableSql = sanitizeTable(this.table);
      const params: unknown[] = [];
      const nextParam = (val: unknown) => {
        params.push(val);
        return `$${params.length}`;
      };

      if (this.operation === "select") {
        const whereSql = this.buildWhereSql(nextParam);
        let totalCount: number | null = null;

        if (this.wantCount) {
          const countParams = [...params];
          const countRows = await rawQuery<{ count: string | number }>(
            `SELECT COUNT(*)::int AS count FROM ${tableSql}${whereSql}`,
            countParams
          );
          totalCount = Number(countRows[0]?.count ?? 0);
        }

        if (this.headOnly) {
          return { data: null, error: null, count: totalCount ?? 0 };
        }

        const colsSql = sanitizeSelectList(this.selectColumns);
        const orderSql = this.buildOrderSql();
        const limitSql =
          this.limitCount !== null
            ? ` LIMIT ${this.limitCount}`
            : this.rowMode !== "many"
              ? " LIMIT 2"
              : "";
        const offsetSql = this.offsetCount !== null ? ` OFFSET ${this.offsetCount}` : "";

        const rows = await rawQuery<Record<string, unknown>>(
          `SELECT ${colsSql} FROM ${tableSql}${whereSql}${orderSql}${limitSql}${offsetSql}`,
          params
        );

        if (this.rowMode === "single") {
          if (rows.length === 0) {
            return { data: null, error: { message: "Row not found", code: "PGRST116" }, count: totalCount };
          }
          return { data: rows[0] as unknown as T, error: null, count: totalCount };
        }

        if (this.rowMode === "maybeSingle") {
          return { data: (rows[0] ?? null) as unknown as T, error: null, count: totalCount };
        }

        return { data: rows as unknown as T, error: null, count: totalCount };
      }

      if (this.operation === "insert" || this.operation === "upsert") {
        const records = Array.isArray(this.valuesPayload)
          ? this.valuesPayload
          : this.valuesPayload
            ? [this.valuesPayload]
            : [];

        if (records.length === 0 || typeof records[0] !== "object" || !records[0]) {
          return { data: null, error: { message: "Insert payload is required" } };
        }

        const keySet = new Set<string>();
        for (const rec of records) {
          for (const k of Object.keys(rec)) {
            if (rec[k] !== undefined) keySet.add(k);
          }
        }
        const keys = Array.from(keySet);
        if (keys.length === 0) {
          return { data: null, error: { message: "Insert payload has no columns" } };
        }

        const colNames = keys.map((k) => sanitizeColumn(k));
        const tupleStrings = records.map((rec) => {
          const vals = keys.map((k) =>
            this.prepareValue(k, rec[k] === undefined ? null : rec[k]).placeholder(nextParam)
          );
          return `(${vals.join(", ")})`;
        });

        let conflictSql = "";
        if (this.operation === "upsert" && this.conflictTarget) {
          const rawConflictCols = this.conflictTarget.split(",").map((c) => c.trim()).filter(Boolean);
          const conflictSet = new Set(rawConflictCols);
          const conflictColsSql = rawConflictCols.map((c) => sanitizeColumn(c)).join(", ");
          const updateAssignments = keys
            .filter((k) => !conflictSet.has(k))
            .map((k) => `${sanitizeColumn(k)} = EXCLUDED.${sanitizeColumn(k)}`);
          conflictSql =
            updateAssignments.length > 0
              ? ` ON CONFLICT (${conflictColsSql}) DO UPDATE SET ${updateAssignments.join(", ")}`
              : ` ON CONFLICT (${conflictColsSql}) DO NOTHING`;
        }

        const returningCols = this.hasReturningSelect ? sanitizeSelectList(this.selectColumns) : "*";
        const sqlText = `INSERT INTO ${tableSql} (${colNames.join(", ")}) VALUES ${tupleStrings.join(", ")}${conflictSql} RETURNING ${returningCols}`;
        const rows = await rawQuery<Record<string, unknown>>(sqlText, params);

        if (this.rowMode === "single") {
          if (rows.length === 0) {
            return { data: null, error: { message: "Row not found", code: "PGRST116" } };
          }
          return { data: rows[0] as unknown as T, error: null };
        }
        if (this.rowMode === "maybeSingle") {
          return { data: (rows[0] ?? null) as unknown as T, error: null };
        }
        return { data: rows as unknown as T, error: null };
      }

      if (this.operation === "update") {
        const record = this.valuesPayload as Record<string, unknown> | null;
        if (!record || typeof record !== "object") {
          return { data: null, error: { message: "Update payload is required" } };
        }

        const keys = Object.keys(record).filter((k) => record[k] !== undefined);
        if (keys.length === 0) {
          return { data: null, error: { message: "No fields to update" } };
        }

        const assignments = keys.map(
          (k) => `${sanitizeColumn(k)} = ${this.prepareValue(k, record[k]).placeholder(nextParam)}`
        );
        const whereSql = this.buildWhereSql(nextParam);
        const returningCols = this.hasReturningSelect ? sanitizeSelectList(this.selectColumns) : "*";
        const sqlText = `UPDATE ${tableSql} SET ${assignments.join(", ")}${whereSql} RETURNING ${returningCols}`;
        const rows = await rawQuery<Record<string, unknown>>(sqlText, params);

        if (this.rowMode === "single") {
          if (rows.length === 0) {
            return { data: null, error: { message: "Row not found", code: "PGRST116" } };
          }
          return { data: rows[0] as unknown as T, error: null };
        }
        if (this.rowMode === "maybeSingle") {
          return { data: (rows[0] ?? null) as unknown as T, error: null };
        }
        return { data: rows as unknown as T, error: null };
      }

      if (this.operation === "delete") {
        const whereSql = this.buildWhereSql(nextParam);
        const sqlText = `DELETE FROM ${tableSql}${whereSql} RETURNING id`;
        const rows = await rawQuery<{ id: string }>(sqlText, params);
        return {
          data: (rows as unknown as T) ?? null,
          error: null,
          count: rows.length,
        };
      }

      return { data: null, error: { message: "Unsupported query operation" } };
    } catch (err) {
      return { data: null, error: toDbError(err), count: null };
    }
  }

  then<TResult1 = QueryResult<T>, TResult2 = never>(
    onfulfilled?: ((value: QueryResult<T>) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

type BetterAuthUserRow = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  twoFactorEnabled: boolean | null;
  role: string | null;
  plan: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  createdAt: string;
  updatedAt: string;
};

export function createNeonClient() {
  return {
    from<T = Record<string, unknown>>(table: string) {
      return new NeonQueryBuilder<T>(table);
    },
    users: {
      async getById(userId: string): Promise<{ data: { user: User | null }; error: DbError | null }> {
        try {
          const rows = await rawQuery<BetterAuthUserRow>(
            `SELECT id, name, email, "emailVerified", image, "twoFactorEnabled",
                    role, plan, "stripeCustomerId", "stripeSubscriptionId", "createdAt", "updatedAt"
             FROM public."user"
             WHERE id = $1
             LIMIT 1`,
            [userId]
          );
          if (!rows[0]) {
            return { data: { user: null }, error: { message: "User not found" } };
          }
          return { data: { user: normalizeBetterAuthUser(rows[0]) }, error: null };
        } catch (err) {
          return { data: { user: null }, error: toDbError(err) };
        }
      },

      async updateProfile(userId: string, attrs: { name?: string }) {
        try {
          if (attrs.name !== undefined && attrs.name.trim()) {
            await rawQuery(
              `UPDATE public."user" SET name = $1, "updatedAt" = now() WHERE id = $2`,
              [attrs.name.trim(), userId]
            );
          }
          return await this.getById(userId);
        } catch (err) {
          return { data: { user: null }, error: toDbError(err) };
        }
      },

      async updateBilling(
        userId: string,
        attrs: {
          plan: "starter" | "pro" | "team";
          stripeCustomerId?: string | null;
          stripeSubscriptionId?: string | null;
        }
      ) {
        try {
          await rawQuery(
            `UPDATE public."user"
             SET plan = $1,
                 "stripeCustomerId" = COALESCE($2, "stripeCustomerId"),
                 "stripeSubscriptionId" = $3,
                 "updatedAt" = now()
             WHERE id = $4`,
            [
              attrs.plan,
              attrs.stripeCustomerId ?? null,
              attrs.stripeSubscriptionId ?? null,
              userId,
            ]
          );
          return await this.getById(userId);
        } catch (err) {
          return { data: { user: null }, error: toDbError(err) };
        }
      },
    },
  };
}

export type NeonClient = ReturnType<typeof createNeonClient>;

/**
 * Admin Neon client for background jobs and webhooks (e.g. Stripe webhook and
 * deadline reminder cron). Returns null only if DATABASE_URL is not configured.
 */
export function getNeonAdminClient(): NeonClient | null {
  if (!isNeonConfigured()) {
    return null;
  }
  return createNeonClient();
}
