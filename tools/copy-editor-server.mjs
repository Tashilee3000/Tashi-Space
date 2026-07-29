import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const copyPath = path.join(rootDir, "copy.json");
const port = Number(process.env.PORT || 8766);

const mimeTypes = new Map([
  [".html", "text/html; charset=utf-8"],
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".gif", "image/gif"],
  [".webp", "image/webp"],
  [".svg", "image/svg+xml"],
  [".mp4", "video/mp4"],
  [".webm", "video/webm"],
  [".glb", "model/gltf-binary"],
  [".gltf", "model/gltf+json"]
]);

const send = (response, status, body, type = "text/plain; charset=utf-8") => {
  response.writeHead(status, {
    "Content-Type": type,
    "Access-Control-Allow-Origin": "*"
  });
  response.end(body);
};

const readBody = (request) => new Promise((resolve, reject) => {
  let body = "";
  request.setEncoding("utf8");
  request.on("data", (chunk) => {
    body += chunk;
    if (body.length > 2_000_000) {
      reject(new Error("Request body is too large."));
      request.destroy();
    }
  });
  request.on("end", () => resolve(body));
  request.on("error", reject);
});

const readCopyConfig = async () => {
  try {
    return JSON.parse(await readFile(copyPath, "utf8"));
  } catch {
    return { version: 1, pages: {} };
  }
};

const server = createServer(async (request, response) => {
  try {
    if (request.method === "OPTIONS") {
      response.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type"
      });
      response.end();
      return;
    }

    const url = new URL(request.url || "/", `http://${request.headers.host}`);

    if (request.method === "POST" && url.pathname === "/__copy-editor/save") {
      const payload = JSON.parse(await readBody(request));
      if (!payload.pageKey || typeof payload.pageKey !== "string") {
        send(response, 400, "Missing pageKey.");
        return;
      }
      if (!payload.values || typeof payload.values !== "object" || Array.isArray(payload.values)) {
        send(response, 400, "Missing values.");
        return;
      }

      const config = await readCopyConfig();
      config.version = 1;
      config.pages = config.pages || {};
      config.pages[payload.pageKey] = payload.values;
      await mkdir(path.dirname(copyPath), { recursive: true });
      await writeFile(copyPath, `${JSON.stringify(config, null, 2)}\n`, "utf8");
      send(response, 200, JSON.stringify({ ok: true }), "application/json; charset=utf-8");
      return;
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      send(response, 405, "Method not allowed.");
      return;
    }

    const decodedPath = decodeURIComponent(url.pathname);
    const requestedPath = decodedPath === "/" ? "/index.html" : decodedPath;
    const filePath = path.resolve(rootDir, `.${requestedPath}`);

    if (!filePath.startsWith(rootDir) || !existsSync(filePath)) {
      send(response, 404, "Not found.");
      return;
    }

    const type = mimeTypes.get(path.extname(filePath).toLowerCase()) || "application/octet-stream";
    response.writeHead(200, {
      "Content-Type": type,
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store"
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }
    createReadStream(filePath).pipe(response);
  } catch (error) {
    send(response, 500, error instanceof Error ? error.message : "Server error.");
  }
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Copy editor preview: http://localhost:${port}/index.html`);
});
