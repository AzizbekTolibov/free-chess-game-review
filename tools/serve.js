// Tiny static server for testing the panel outside Chrome: node tools/serve.js  (PORT env optional)
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", "chess-review-ext");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".wasm": "application/wasm", ".json": "application/json" };
const port = process.env.PORT || 8765;
http.createServer((q, r) => {
  const p = path.join(root, decodeURIComponent(q.url.split("?")[0]));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": types[path.extname(p)] || "application/octet-stream" });
  fs.createReadStream(p).pipe(r);
}).listen(port, () => console.log("Serving chess-review-ext on http://localhost:" + port));
