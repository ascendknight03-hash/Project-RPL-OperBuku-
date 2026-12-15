import { spawn } from "node:child_process";

const isWindows = process.platform === "win32";
const children = [];

function start(command, args) {
  const child = spawn(command, args, {
    stdio: "inherit",
    shell: isWindows
  });
  children.push(child);
  child.on("exit", (code) => {
    for (const proc of children) {
      if (proc !== child && !proc.killed) {
        proc.kill();
      }
    }
    process.exit(code ?? 0);
  });
  return child;
}

start("node", ["server/index.mjs"]);
start("npx", ["vite", "--host", "0.0.0.0"]);

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    for (const proc of children) {
      if (!proc.killed) proc.kill();
    }
    process.exit(0);
  });
}
