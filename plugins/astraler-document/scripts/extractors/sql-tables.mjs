// Code side: tables that exist after running SQL migrations in file-name order.
// Follows CREATE TABLE, DROP TABLE and ALTER TABLE ... RENAME TO. Skips *.down.sql files and
// everything after a "-- +goose Down" or "-- migrate:down" marker.
const name = (s) => s.replace(/["`\[\]]/g, '').split('.').pop().toLowerCase();

export default function sqlTables({ files }) {
  const tables = new Map();
  for (const f of [...files].sort((a, b) => a.path.localeCompare(b.path))) {
    if (/\.down\.sql$/i.test(f.path)) continue;
    const lines = f.text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^--\s*(\+goose\s+Down|migrate:down|\+migrate\s+Down)/i.test(line.trim())) break;
      if (/^\s*--/.test(line)) continue;
      let m;
      if ((m = /CREATE\s+(?:UNLOGGED\s+|TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w."`\[\]]+)/i.exec(line))) tables.set(name(m[1]), { file: f.path, line: i + 1 });
      else if ((m = /DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?([\w."`\[\]]+)/i.exec(line))) tables.delete(name(m[1]));
      else if ((m = /ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?([\w."`\[\]]+)\s+RENAME\s+TO\s+([\w."`\[\]]+)/i.exec(line))) {
        const old = tables.get(name(m[1]));
        tables.delete(name(m[1]));
        tables.set(name(m[2]), old || { file: f.path, line: i + 1 });
      }
    }
  }
  return [...tables].map(([key, at]) => ({ key, ...at }));
}
