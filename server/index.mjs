import http from "node:http";
import { createApp } from "./app.mjs";
import { createDatabase } from "./db.mjs";

const port = Number(process.env.PORT || 3001);
const db = createDatabase();
const handleRequest = createApp({ db });

const server = http.createServer((req, res) => {
  handleRequest(req, res);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`OperBuku API berjalan di http://localhost:${port}`);
});
