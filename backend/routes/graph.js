import express from "express";
import pool from "../db.js";

const router = express.Router();

// GET /api/graph
router.get("/graph", async (req, res) => {
  try {
    // logs から必要な情報を全部取得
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
//new map はsetとgetで値の出し入れできる。
    const nodeMap = new Map(); // ip -> info
    const edgeMap = new Map(); // "src|dst" -> info

    for (const row of rows) {
      const src = row.source_ip;
      const dst = row.dest_ip;
      const time = row.logged_at;

      // --- ノード生成 or 更新 ---
      //new setは一意の値を格納する配列？
      //hasは値のチェック
      //ipアドレスをキーとしてオブジェクトを作ってる
      if (!nodeMap.has(src)) {
        nodeMap.set(src, {
          id: src,
          ip_address: src,
          degreeSet: new Set(),
          total_count: 0,
          last_seen: time,
        });
      }
      if (!nodeMap.has(dst)) {
        nodeMap.set(dst, {
          id: dst,
          ip_address: dst,
          degreeSet: new Set(),
          total_count: 0,
          last_seen: time,
        });
      }

      // ノード更新
      const srcNode = nodeMap.get(src);
      const dstNode = nodeMap.get(dst);

      srcNode.degreeSet.add(dst);
      dstNode.degreeSet.add(src);

      srcNode.total_count++;
      dstNode.total_count++;

      if (time > srcNode.last_seen) srcNode.last_seen = time;
      if (time > dstNode.last_seen) dstNode.last_seen = time;

      // --- エッジ生成 or 更新 ---
      const key = `${src}|${dst}`;
      if (!edgeMap.has(key)) {
        edgeMap.set(key, {
          source: src,
          target: dst,
          count: 1,
          last_seen: time,
        });
      } else {
        const e = edgeMap.get(key);
        e.count++;
        if (time > e.last_seen) e.last_seen = time;
      }
    }

    // --- Map を整形して出力用配列にする ---
    const nodes = Array.from(nodeMap.values()).map((n) => ({
      id: n.id,
      ip_address: n.ip_address,
      degree: n.degreeSet.size,
      total_count: n.total_count,
      last_seen: n.last_seen,
    }));

    const edges = Array.from(edgeMap.values());

    res.json({ nodes, edges });
  } catch (err) {
    console.error("GET /api/graph error:", err);
    res.status(500).json({ error: "Failed to build graph" });
  }
});

export default router;
