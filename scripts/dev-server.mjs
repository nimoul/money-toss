import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");
const port = Number(process.env.PORT) || 8766;

const MIME = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "application/javascript",
  ".json": "application/json",
};

if (!fs.existsSync(path.join(dist, "index.html"))) {
  console.error("Run npm run build first");
  process.exit(1);
}

const mockPlayer = {
  id: "00000000-0000-4000-8000-000000000001",
  display_name: "Dev Player",
  avatar_emoji: "💵",
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  let filePath = path.join(dist, url.pathname === "/" ? "index.html" : url.pathname);

  if (!filePath.startsWith(dist)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  let body = fs.readFileSync(filePath);
  const ext = path.extname(filePath);

  if (ext === ".html") {
    const inject = `<script>
window.PATSMAN_GAME_ID = window.PATSMAN_GAME_ID || "dev-game-id";
window.PATSMAN_PLAYER = window.PATSMAN_PLAYER || ${JSON.stringify(mockPlayer)};
</script>`;
    body = Buffer.from(body.toString("utf8").replace("<head>", `<head>\n${inject}`));
  }

  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  res.end(body);
});

server.listen(port, () => {
  console.log(`Dev server: http://localhost:${port} (mock kiosk player injected)`);
});
