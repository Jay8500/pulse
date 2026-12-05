/**
 * Replace literals with `?` so stored SQL never contains user data (emails, phone numbers, tokens)
 * and identical statements group together.
 *   SELECT * FROM users WHERE email = 'a@b.c' AND id = 42  →  SELECT * FROM users WHERE email = ? AND id = ?
 * Placeholders like `$1` are kept.
 */
export function sanitizeSql(sql: string): string {
  return sql
    .slice(0, 2000)
    .replace(/'(?:[^']|'')*'/g, '?')
    .replace(/(?<![\w$.])-?\d+(?:\.\d+)?\b/g, '?')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

const VERB = /^\s*(select|insert|update|delete|with|begin|commit|rollback|create|alter|drop|truncate|call)\b/i;
const TABLE = /\b(?:from|into|update|join)\s+("?[\w.]+"?)/i;

/** Short label for charts: `SELECT users`, `INSERT orders`. */
export function labelFromSql(sql: string | undefined): string {
  if (!sql) return 'query';
  const verb = VERB.exec(sql)?.[1]?.toUpperCase() ?? 'SQL';
  const table = TABLE.exec(sql)?.[1]?.replace(/"/g, '');
  return table ? `${verb} ${table}` : verb;
}
