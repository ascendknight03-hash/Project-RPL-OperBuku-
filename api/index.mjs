import { createApp } from "../server/app.mjs";
import { createDatabase } from "../server/db.mjs";

// Koneksi database dibuat sekali per instance serverless, lalu dipakai ulang.
let handlerPromise = null;

function getHandler() {
  if (!handlerPromise) {
    handlerPromise = createDatabase()
      .then((db) => createApp({ db }))
      .catch((error) => {
        handlerPromise = null; // izinkan percobaan ulang pada request berikutnya
        throw error;
      });
  }
  return handlerPromise;
}

export default async function handler(req, res) {
  try {
    const handleRequest = await getHandler();
    await handleRequest(req, res);
  } catch (error) {
    console.error("[api] Gagal menyiapkan server:", error);
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify({ error: "Server belum siap. Periksa konfigurasi database." }));
  }
}
