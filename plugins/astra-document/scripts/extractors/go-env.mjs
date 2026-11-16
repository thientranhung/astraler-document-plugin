// Code side: environment variables a Go service reads.
//   os.Getenv("X")  os.LookupEnv("X")  struct tags `envconfig:"X"` and `env:"X,required"`
// options.prefix: prepended to struct-tag names, for envconfig.Process("PREFIX", &cfg).
export default function goEnv({ files, options = {} }) {
  const out = [];
  const prefix = options.prefix ? `${options.prefix}_` : '';
  for (const f of files) {
    f.text.split('\n').forEach((raw, i) => {
      const line = raw.replace(/^\s*\/\/.*$/, '');
      for (const m of line.matchAll(/os\.(?:Getenv|LookupEnv)\(\s*"([^"]+)"/g)) out.push({ key: m[1], file: f.path, line: i + 1 });
      for (const m of line.matchAll(/\b(?:envconfig|env):"([A-Za-z_][A-Za-z0-9_]*)[",]/g)) out.push({ key: prefix + m[1], file: f.path, line: i + 1 });
    });
  }
  return out;
}
