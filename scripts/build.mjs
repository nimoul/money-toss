import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const dist = path.join(root, "dist");

function loadEnv() {
  const envPath = path.join(root, ".env");
  const env = {};
  if (!fs.existsSync(envPath)) return env;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const i = trimmed.indexOf("=");
    if (i === -1) continue;
    env[trimmed.slice(0, i).trim()] = trimmed.slice(i + 1).trim();
  }
  return env;
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else fs.copyFileSync(from, to);
  }
}

function rmDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) rmDir(target);
    else fs.unlinkSync(target);
  }
  fs.rmdirSync(dir);
}

const env = { ...loadEnv(), ...process.env };
const anonKey = env.PATSMAN_SUPABASE_ANON_KEY || "";

rmDir(dist);
fs.mkdirSync(dist, { recursive: true });

fs.copyFileSync(path.join(root, "index.html"), path.join(dist, "index.html"));
fs.copyFileSync(path.join(root, "patsman-game-sdk.js"), path.join(dist, "patsman-game-sdk.js"));
copyDir(path.join(root, "js"), path.join(dist, "js"));
if (fs.existsSync(path.join(root, "assets"))) {
  copyDir(path.join(root, "assets"), path.join(dist, "assets"));
}

const configPath = path.join(dist, "js", "config.js");
let config = fs.readFileSync(configPath, "utf8");
config = config.replace("__BUILD_ANON_KEY__", anonKey.replace(/\\/g, "\\\\").replace(/"/g, '\\"'));
fs.writeFileSync(configPath, config);

if (!anonKey) {
  console.warn("Warning: PATSMAN_SUPABASE_ANON_KEY not set — session submit will fail until you rebuild with .env");
}

console.log("Built dist/ for ZeroCam Play Console");
