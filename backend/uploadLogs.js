// uploadLogs.js
const fs = require("fs");
const fetch = require("node-fetch").default;

const API = "http://localhost:3000";

function parseLogFile(path) {
  const text = fs.readFileSync(path, "utf8");
  const lines = text.split("\n");

  const logs = lines
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      //  timestamp を追加
      const [logged_at, source_ip, dest_ip, protocol, port] = line.split(/\s+/);

      return {
        logged_at,
        source_ip,
        dest_ip,
        protocol,
        port: port ? Number(port) : null,
      };
    });

  return logs;
}

async function main() {
  const logs = parseLogFile("sample.log");
  console.log("parsed logs:", logs);

  if (logs.length === 0) {
    console.log("ログが0件なので何もしません。");
    return;
  }

  try {
    const res = await fetch(`${API}/api/logs/bulk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(logs),
    });

    const data = await res.json();
    console.log("API response status:", res.status);
    console.log("API response body:", data);
  } catch (e) {
    console.error("upload error:", e);
  }
}

main();
