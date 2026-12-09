import { useState } from "react";

const API_BASE = "http://127.0.0.1:5001";

function App() {
  const [health, setHealth] = useState(null);
  const [aiReply, setAiReply] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const checkHealth = async () => {
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/health`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setHealth(data);
    } catch (e) {
      setError(`接続エラー: ${e.message}`);
    }
  };

  const testAi = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${API_BASE}/api/test-ai`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      setAiReply(`${data.reply} (Model: ${data.model})`);
    } catch (e) {
      setError(`AIテストエラー: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ padding: "24px", fontFamily: "sans-serif" }}>
      <h1>環境構築・疎通テスト</h1>
      <div style={{ display: "flex", gap: "12px", marginBottom: "16px" }}>
        <button onClick={checkHealth}>1. バックエンド疎通確認</button>
        <button onClick={testAi} disabled={loading}>
          {loading ? "通信中..." : "2. GPT-4.1-mini 疎通確認"}
        </button>
      </div>
      {health && <p>Health: {JSON.stringify(health)}</p>}
      {aiReply && <p>AI応答: {aiReply}</p>}
      {error && <p style={{ color: "red" }}>{error}</p>}
    </div>
  );
}

export default App;