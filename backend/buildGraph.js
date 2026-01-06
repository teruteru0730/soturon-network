// buildGraph.js
require("dotenv").config();
const mysql = require("mysql2/promise");

async function main() {
  // ① MySQL に接続（server.js と同じ設定）
  const pool = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "appuser",
    password: process.env.DB_PASS || "app1234!",
    database: process.env.DB_NAME || "network_logs",
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0,
  });

  try {
    // ② logs テーブルから全部の通信を取得
    const [logs] = await pool.query(
      "SELECT source_ip, dest_ip, logged_at FROM logs"
    );
    console.log("logs rows:", logs.length);

    if (logs.length === 0) {
      console.log("logs が空なので何もしません。");
      return;
    }

    // ③ 出てきた IP を Set でユニーク化,何度も同じIPが出てくるが一つだけ登録したいから
    const ipSet = new Set();
    for (const row of logs) {
      ipSet.add(row.source_ip);
      ipSet.add(row.dest_ip);
    }

    console.log("unique IP count:", ipSet.size);//sizeメソッド≒lengthメソッド

    // ④ nodes テーブルに IP を登録（重複は無視）
    for (const ip of ipSet) {
      await pool.query(
        "INSERT IGNORE INTO nodes (ip_address) VALUES (?)",
        [ip]
      );
    }
    console.log("nodes inserted/kept.");

    // ⑤ nodes から ip_address → id のマップを作る
    const [nodes] = await pool.query(
      "SELECT id, ip_address FROM nodes"
    );
    const ipToId = new Map();
    //.setで("キー"、値)の関係で複数格納できる。
    // .get("キー")で値を取り出す事ができる。
    for (const node of nodes) {
      ipToId.set(node.ip_address, node.id);
    }

    // ⑥ logs から edges を登録
    let edgeCount = 0;
    for (const row of logs) {
      const sourceId = ipToId.get(row.source_ip);
      const destId = ipToId.get(row.dest_ip);
      if (!sourceId || !destId) continue;

      await pool.query(
        `INSERT INTO edges (source_node_id, dest_node_id, last_seen)
         VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE
           last_seen = GREATEST(last_seen, VALUES(last_seen))`,
        [sourceId, destId, row.logged_at]
      );
      //ON DUPRICATE KEY UPDATEは重複の場合最後の値だけ更新
      edgeCount++;
    }

    console.log("edges processed:", edgeCount);
  } catch (e) {
    console.error("buildGraph error:", e);
  } finally {
    await pool.end();
  }
}

main();
