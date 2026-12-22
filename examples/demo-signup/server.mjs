import http from "node:http";
import { isEmail } from "./src/validate-email.mjs";

const PORT = Number(process.env.PORT) || 3000;

/**
 * Read and parse a JSON request body.
 * @param {import("node:http").IncomingMessage} req
 * @returns {Promise<unknown>}
 */
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    const maxBytes = 1024 * 64;

    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const text = Buffer.concat(chunks).toString("utf8");
        resolve(JSON.parse(text));
      } catch (error) {
        reject(new Error("Invalid JSON body"));
      }
    });

    req.on("error", (error) => {
      reject(error);
    });
  });
}

/**
 * Send a JSON response.
 * @param {import("node:http").ServerResponse} res
 * @param {number} statusCode
 * @param {unknown} payload
 */
function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const start = process.hrtime.bigint();
  const method = req.method || "UNKNOWN";
  const url = req.url || "/";

  let statusCode = 404;

  try {
    if (method === "GET" && url === "/health") {
      statusCode = 200;
      sendJson(res, statusCode, { ok: true });
    } else if (method === "POST" && url === "/signup") {
      let body;
      try {
        body = await readJsonBody(req);
      } catch (error) {
        statusCode = 400;
        const message = error instanceof Error ? error.message : "Invalid request";
        sendJson(res, statusCode, { ok: false, error: message });
        return;
      }

      const email = body && typeof body === "object" ? /** @type {{email?: unknown}} */ (body).email : undefined;
      if (!isEmail(email)) {
        statusCode = 400;
        sendJson(res, statusCode, { ok: false, error: "Invalid email" });
      } else {
        statusCode = 201;
        sendJson(res, statusCode, { ok: true, email });
      }
    } else {
      statusCode = 404;
      sendJson(res, statusCode, { ok: false, error: "Not found" });
    }
  } catch (error) {
    statusCode = 500;
    const message = error instanceof Error ? error.message : "Internal server error";
    sendJson(res, statusCode, { ok: false, error: message });
  } finally {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    console.log(`${method} ${url} ${statusCode} ${durationMs.toFixed(2)}ms`);
  }
});

server.listen(PORT, () => {
  console.log(`demo-signup server listening on http://localhost:${PORT}`);
});
