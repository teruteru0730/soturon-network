// uploadLogs.js
const fs = require("fs");

const API = "http://localhost:3000";

function parseLogFile(path) {
  const text = fs.readFileSync(path, "utf8");

  const lines = text.split("\n");

  const logs = lines
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => {
      const [source_ip, dest_ip, protocol, port] = line.split(/\s+/);
      return {
        source_ip,
        dest_ip,
        protocol,
        port: port ? Number(port) : null,
      };
    });

  return logs;
}

async function main() {
  // ① sample.log をパースして配列にする
  const logs = parseLogFile("sample.log");
  console.log("parsed logs:", logs);

  if (logs.length === 0) {
    console.log("ログが0件なので何もしません。");
    return;
  }

  // ② bulk API にPOST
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
