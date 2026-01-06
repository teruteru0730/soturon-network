require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");

const app = express();
app.use(cors());
app.use(express.json());


const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "appuser",
  password: process.env.DB_PASS || "app1234!",
  database: process.env.DB_NAME || "network_logs",
  waitForConnections: true,
  connectionLimit: 5,
  queueLimit: 0,
});

app.get("/api/health", async (_req, res) => {
  try {
    const [rows] = await pool.query("SELECT NOW() AS now");
    res.json({ ok: true, now: rows[0].now });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

app.get("/api/logs", async (_req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, logged_at, source_ip, dest_ip, protocol, port FROM logs ORDER BY id DESC LIMIT 100"
    );
    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get("/api/stats",async(_req,res) => {
  try{
    //総ログ件数
    const [[totalRow]] = await pool.query(
      "SELECT COUNT(*) AS total_logs FROM logs"
    );

    //IP数
    const [[uniqueRow]] = await pool.query(
      `
      SELECT COUNT(DISTINCT ip) AS unique_ips
      FROM (
      SELECT source_ip AS ip FROM logs
      UNION
      SELECT dest_ip AS ip FROM logs
      ) AS t
       `
    );

    //たくさん通信しているip　上位５つ
    const [topTalkers] = await pool.query(
       `
      SELECT ip, SUM(cnt) AS total_count
      FROM (
        SELECT source_ip AS ip, COUNT(*) AS cnt
        FROM logs
        GROUP BY source_ip
        UNION ALL
        SELECT dest_ip AS ip, COUNT(*) AS cnt
        FROM logs
        GROUP BY dest_ip
      ) AS t
      GROUP BY ip
      ORDER BY total_count DESC
      LIMIT 5
      `
    );

    res.json({
      total_logs: totalRow.total_logs,
      unique_ips: uniqueRow.unique_ips,
      top_talkers: topTalkers,
    });
  } catch (e) {
    console.error("/api/stats/ error:",e);
    res.status(500).json({ error: "Failed to get stats" });
  }
});

app.post("/api/logs/bulk", async (req, res) => {
  const logs = req.body;

  // 配列じゃなかったらエラー
  if (!Array.isArray(logs)) {
    return res.status(400).json({ error: "Array of logs is required" });
  }

  let inserted = 0;

  try {
    // logという配列変数を定義し、logsから一つずつ格納
    for (const log of logs) {
      // 分割代入
      const {
        source_ip,
        dest_ip,
        protocol = "TCP",
        port = null,
        raw_line = null,
      } = log || {};

      // 必須チェック
      if (!source_ip || !dest_ip) {
        continue; // 足りない行はスキップ（本番でも扱いやすいように）
      }

      await pool.query(
        "INSERT INTO logs (source_ip, dest_ip, protocol, port, raw_line) VALUES (?,?,?,?,?)",
        [source_ip, dest_ip, protocol, port, raw_line]
      );
      inserted++;
    }

    res.status(201).json({ inserted });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

//フロントのグラフのデータ
//フロントのグラフのデータ（logs から動的に生成）
app.get("/api/graph", async (_req, res) => {
  try {
    // 1. logs から必要なカラムを全部取る
    const [rows] = await pool.query(
      `
      SELECT
        logged_at,
        source_ip,
        dest_ip
      FROM logs
      WHERE source_ip IS NOT NULL
        AND dest_ip IS NOT NULL
      `
    );

    // 2. ノード用の Map （IPごとに一つだけ）
    const nodeMap = new Map();
    // 3. エッジ用の Map （"src|dst" ごとに1件）
    const edgeMap = new Map();

    for (const row of rows) {
      const srcIp = row.source_ip;
      const dstIp = row.dest_ip;
      const loggedAt = row.logged_at;

      // --- nodes ---
      if (!nodeMap.has(srcIp)) {
        nodeMap.set(srcIp, {
          id: srcIp,          // ★ ID = IP
          ip_address: srcIp,
        });
      }
      if (!nodeMap.has(dstIp)) {
        nodeMap.set(dstIp, {
          id: dstIp,          // ★ ID = IP
          ip_address: dstIp,
        });
      }

      // --- edges ---
      const key = `${srcIp}|${dstIp}`;
      const existing = edgeMap.get(key);

      if (!existing) {
        // 初めての source→dest
        edgeMap.set(key, {
          source: srcIp,
          target: dstIp,
          last_seen: loggedAt,
          count: 1, // 通信回数
        });
      } else {
        // すでにあるなら last_seen と count を更新
        existing.count += 1;
        if (loggedAt > existing.last_seen) {
          existing.last_seen = loggedAt;
        }
      }
    }

    // 4. Map → 配列に変換
    const nodes = Array.from(nodeMap.values());
    const edges = Array.from(edgeMap.values());

    // 5. 必要ならソート（例：last_seen の新しい順）
    edges.sort((a, b) => (a.last_seen < b.last_seen ? 1 : -1));

    // 6. フロントに返す形
    res.json({
      nodes,
      edges,
    });
  } catch (err) {
    console.error("GET /api/graph error:", err);
    res.status(500).json({ error: "Failed to build graph" });
  }
});



const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`API running: http://localhost:${PORT}`));
