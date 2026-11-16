// Code side: HTTP routes registered in Go source, as "METHOD /path".
// Understands, by pattern matching rather than a Go parser:
//   chi       r.Get("/x", h)  r.Method("GET", "/x", h)  r.Route("/prefix", func(r chi.Router) { ... })
//   gin/echo  r.GET("/x", h)  v1 := r.Group("/v1")  v1.POST("/x", h)
//   net/http  mux.HandleFunc("GET /x", h)  http.Handle("/x", h)   (no method = any method)
// Not resolved: r.Mount with a sub-router built elsewhere, paths built from variables.
// List those routes in the drift ignore file, or add an extractor for the project.
// Path parameters ({id}, :id, *) compare equal whatever their name.
export const normalizePath = (p) => {
  const s = (`/${p}`).replace(/\/+/g, '/').replace(/\{[^}]*\}|:[A-Za-z_]\w*|\*\w*/g, '{}');
  return s.length > 1 ? s.replace(/\/$/, '') : s;
};
const VERBS = 'Get|Post|Put|Patch|Delete|Head|Options|GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS';

export default function goRoutes({ files }) {
  const out = [];
  for (const f of files) {
    const groups = new Map();   // variable name -> prefix (gin/echo Group)
    const stack = [];           // chi Route nesting: { prefix, depth }
    let depth = 0;
    f.text.split('\n').forEach((raw, i) => {
      const line = raw.replace(/\/\/.*$/, '');
      const prefix = () => stack.map((s) => s.prefix).join('');
      const add = (method, p, recv, anyMethod = false) => {
        const full = (groups.get(recv) ?? '') + prefix() + p;
        const pathKey = normalizePath(full);
        const shown = (`/${full}`).replace(/\/+/g, '/').replace(/(.)\/$/, '$1');
        out.push({ key: `${method} ${pathKey}`, label: `${method} ${shown}`, file: f.path, line: i + 1, anyMethod });
      };
      let m;
      if ((m = /(\w+)\s*:?=\s*(\w+)\.Group\(\s*"([^"]*)"/.exec(line))) groups.set(m[1], (groups.get(m[2]) ?? '') + m[3]);
      const route = /\.Route\(\s*"([^"]*)"\s*,\s*func/.exec(line);
      if (route) stack.push({ prefix: route[1], depth });
      else if ((m = new RegExp(`(?:(\\w+))?\\.(${VERBS})\\(\\s*"(\\/[^"]*|)"\\s*,`).exec(line))) add(m[2].toUpperCase(), m[3], m[1]);
      else if ((m = /(?:(\w+))?\.Method(?:Func)?\(\s*(?:"(\w+)"|http\.Method(\w+))\s*,\s*"([^"]*)"/.exec(line))) add((m[2] || m[3]).toUpperCase(), m[4], m[1]);
      else if ((m = /(?:(\w+))?\.Handle(?:Func)?\(\s*"(?:([A-Z]+) )?(\/[^"]*)"/.exec(line))) add(m[2] || 'ANY', m[3], m[1], !m[2]);
      for (const ch of line.replace(/"(?:[^"\\]|\\.)*"|`[^`]*`/g, '')) {
        if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
        }
      }
    });
  }
  return out;
}
