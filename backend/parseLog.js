const fs = require("fs");

// ① sample.log を全部文字列として読む
const text = fs.readFileSync("sample.log", "utf8");

// ② 行ごとに分割
const lines = text.split("\n");

// ③ 各行を { source_ip, dest_ip, protocol, port } に変換
const logs = lines
  .map((line) => line.trim())
  .filter((line) => line.length > 0) // 空行除去
  .map((line) => {
    const [source_ip, dest_ip, protocol, port] = line.split(" ");
    return {
      source_ip,
      dest_ip,
      protocol,
      port: port ? Number(port) : null,
    };
  });

// ④ 結果を確認
console.log(logs);
