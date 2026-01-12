import { useEffect, useRef, useState,useMemo } from 'react';
import { forceCollide } from 'd3-force';
import ForceGraph2D  from 'react-force-graph-2d';
import './App.css';

const API = "http://localhost:3000";

export default function App() {
  const [logs,setLogs] = useState([]);//fetchのdata格納先
  const [err,setErr] = useState("");//fetchエラー内容
  const [loading,setLoading] = useState(false);//ローディングの状態
  
  //グラフのstate
  const [graph,setGraph] = useState(null);//グラフのデータ格納先
  const [graphErr,setGraphErr] = useState("");//エラー内容
  const [graphLoading,setGraphLoading] = useState(false);//読み込み中の可否
  const fgRef = useRef();
  
  //選択中のノード
  const [selectedNode,setSelectedNode] = useState(null);
  
  //ログの統計api
  const [stats,setStats] = useState(null);
  const [statsErr,setStatsErr] = useState("");
  const [statsLoading,setStatsLoading] = useState(false);
  
const topIpSet = useMemo(() => {
  return new Set(stats?.top_talkers?.map((t) => t.ip) ?? []);
}, [stats]);

  
  const loadLogs  = async () => {
    setErr("");
    setLoading(true);
    try {
      const res = await fetch(`${API}/api/logs`);
      if(!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setLogs(data);
    } catch(e) {
      setErr(String(e.message));
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async () => {
    setStatsErr("");
    setStatsLoading(true);
    try{
      const res = await fetch(`${API}/api/stats`);
      if(!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setStats(data);
    } catch (e) {
      setStatsErr(String(e.message));
    } finally {
      setStatsLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
    loadStats();
  },[]);

  useEffect(() => {
  if (!fgRef.current || !graph) return;

  // 反発を強くして散らす（-が強いほど散る）
  fgRef.current.d3Force("charge").strength(-250);

  // リンク距離を伸ばして団子回避（countが多いほど少し短くして束ねてもOK）
  fgRef.current.d3Force("link").distance((link) => {
    const c = Number(link.count ?? 1);
    if (c >= 50) return 60;
    if (c >= 20) return 90;
    return 120;
  });

  // 衝突回避（ノードの半径+余白）
  fgRef.current.d3Force(
    "collide",
    forceCollide((node) => (topIpSet.has(node.ip_address) ? 18 : 10)).iterations(2)
  );

  // ちょっと安定させる（任意）
  fgRef.current.d3ReheatSimulation();
}, [graph, topIpSet]);


  const loadGragh = async () => {
    setGraphErr("");
    setGraphLoading(true);
    try {
      const res = await fetch(`${API}/api/graph`);
      if(!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setGraph(data);
    } catch(e) {
      setGraphErr(String(e.message));
    } finally {
      setGraphLoading(false);
    }
  };




  return (
    <div style={{justifyContent:"center",textAlign:"center"}}>
    <header style={{fontSize:"10px",marginTop:"5px"}}>
         <h1>Network Logs</h1>
    </header>
   <div className='top-page' style={{display:"flex",gap:"20px"}}>
       <div className='side-content' style={{ margin: "17px",padding:"0px",}}>
       {!selectedNode && <p>ノードをクリックすると情報を表示します。</p>}
          
          {selectedNode && (
            <div style={{ marginTop: "16px", padding: "8px", border: "1px solid #4f3333ff" }}>
              <h4>選択中ノード</h4>
              <p>IPアドレス: {selectedNode.ip_address}</p>
              <p>ノードID: {selectedNode.id}</p>
              <p>
                関連する通信回数:{" "}
                {
                  graph.edges.filter(
                    (e) => e.source === selectedNode.id || e.target === selectedNode.id
                  ).length
                }
              </p>
            </div>
            )}

            {/* サマリーデータ */}
     <h2>Summary</h2>
     <button onClick={loadStats} disabled={statsLoading}>
      {statsLoading ? "Loading..." : "Reload Stats"}
     </button>
     {statsErr && <p>Error : {statsErr}</p>}

    {stats && (
     <div>
      <p>総ログ数:{stats.total_logs}</p>
      <p>ユニークIP数: {stats.unique_ips}</p>

      <h3>よく通信しているIP　上位５つ</h3>
      <ol>
        {stats.top_talkers.map((t) => (
          <li key={t.ip}>
            {t.ip} (合計{t.total_count}回)
          </li>
        ))}
      </ol>
     </div>
    )}
    </div>
    {/*グラフ */}
    <div className='graph-side'>
     <button onClick={loadGragh} disabled={graphLoading}>
          {graphLoading ? "Loading..." :"Load Graph Data"}
     </button>
     {graphErr && <p>Error : {graphErr}</p>}
    {graph && (
    <div style={{maxWidth:"100%",height:"auto",border:"2px solid black",overflow:"hidden"}}>



<ForceGraph2D
 ref={fgRef}
  graphData={{
    nodes: graph.nodes.map((n) => ({
      id: n.id,
      ip_address: n.ip_address,
      label: n.ip_address,
    })),
    links: graph.edges.map((e) => ({
      source: e.source,
      target: e.target,
      count: e.count,
    })),
  }}
  nodeLabel="label"
  nodeAutoColorBy="id"
  onNodeClick={(node) => setSelectedNode(node)}

  //上位ノードの半径。比の左が上位で右がその他
  nodeVal={(node) => (topIpSet.has(node.ip_address) ? 10 : 2)}

  // ✅ 通信回数(count)で太さを変える + 上位5に絡むリンクはさらに強調
  linkWidth={(link) => {
    const srcId = typeof link.source === "object" ? link.source.id : link.source;
    const dstId = typeof link.target === "object" ? link.target.id : link.target;

    const c = Number(link.count ?? 1);
//
    let base = 1;
    if (c >= 50) base = 6;
    else if (c >= 20) base = 4;
    else if (c >= 5) base = 2;

    const hit = topIpSet.has(srcId) || topIpSet.has(dstId);
    return hit ? base + 2 : base;
  }}

  // ✅ 上位5ノードだけIPを常時表示
  nodeCanvasObject={(node, ctx, globalScale) => {
    if (!topIpSet.has(node.ip_address)) return;

    const label = node.ip_address;
    const fontSize = 12 / globalScale;
    //表示されるIPアドレスのサイズと位置
    ctx.font = `${fontSize}px Sans-Serif`;
    ctx.fillText(label, node.x + 10, node.y + 10    );
  }}
  nodeCanvasObjectMode={() => "after"}
/>


    </div>
    )}
    </div>
    </div>

    {/* 通信ログ */}

    <h2>通信ログ</h2>
     {err && <p>Error: {err}</p>}

     <button onClick={loadLogs} disabled={loading} style={{margin:"20px  10px 0 0"}}>
     {/* disabledはtrueの場合ボタンを無効にできる */}
     {loading ? "Loading..." : "Reload"}
     </button>

     <div style={{display:'flex',justifyContent:"center",textAlign:"center", height:"300px",overflowY:"scroll"}}>
     <table>
      <thead>
        {/* theadは表のヘッダー部分、trは表の行、thは表の要素名 */}
        <tr>
          <th>id</th>
          <th>logged_at</th>
          <th>source_ip</th>
          <th>dest_ip</th>
          <th>protocol</th>
          <th>port</th>
        </tr>
      </thead>
      <tbody>
        {logs.map((row) => (
      <tr key={row.id}>
        <td style={{padding:"6px 5px"}}>{row.id}</td>
        <td>{new Date(row.logged_at).toLocaleString("ja-JP")}</td>
        <td>{row.source_ip}</td>
        <td>{row.dest_ip}</td>
        <td>{row.protocol}</td>
        <td>{row.port ?? ""}</td>
      </tr>
        ))}
      </tbody>
     </table>
     </div>

     

     {/* グラフ関連のデータ */}
     
        
       

        

         
      {graph && (
     <div className='graph' style={{}}>
     
        {/*エッジリスト  */}
      <h3>Edges (IP → IP)</h3>
      <div className='graph-text' style={{height:"400px",fontSize:"20px",overflow:"auto", textAlign:"center",justifyContent:"center"}}>
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>source</th>
          <th>dest</th>
          <th>last_seen</th>
        </tr>
      </thead>
      <tbody>
        {graph.edges.map((e, idx) => {
          const src = graph.nodes.find((n) => n.id === e.source);
          const dst = graph.nodes.find((n) => n.id === e.target);
          return (
            <tr key={idx}>
              <td>{idx + 1}</td>
              <td>{src?.ip_address}</td>
              <td>{dst?.ip_address}</td>
              <td>{new Date(e.last_seen).toLocaleString("ja-JP")}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
    

  </div>
      )}

    
  
  <hr></hr>

     <div className='raw-data'>
        
            {/* デバック用 */}
            {graph && (
          // preは整形済みテキスト
          <pre>{JSON.stringify(graph,null,2)}</pre>
        )}
       </div>
       
    </div>
      
  );
}

