import http from "node:http";
import { createApp } from "./app.mjs";
import { createDatabase } from "./db.mjs";

// Baca kredensial TiDB dari file .env (bila ada). Di Vercel variable diisi lewat dashboard.
try {
  process.loadEnvFile();
} catch {
  // tidak ada file .env -> pakai environment yang sudah ada
}

const port = Number(process.env.PORT || 3001);
const db = await createDatabase();
const handleRequest = createApp({ db });

const server = http.createServer((req, res) => {
  handleRequest(req, res);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`OperBuku API berjalan di http://localhost:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    server.close();
    await db.close().catch(() => {});
    process.exit(0);
  });
}
