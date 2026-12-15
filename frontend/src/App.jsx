// 保存先: card-battle-app/frontend/src/App.jsx
import { useEffect, useRef, useState } from "react";
import CardItem from "./components/CardItem";
import BattleArena from "./components/BattleArena";
import "./App.css";

const API_BASE_URL = "http://127.0.0.1:5001";

export default function App() {
  const [activeTab, setActiveTab] = useState("scan"); // "scan" | "battle"
  const [cards, setCards] = useState([]);
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [latestCard, setLatestCard] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isLoadingCards, setIsLoadingCards] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    let ignore = false;

    const loadInitialCards = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/api/cards`);
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.detail || "カード一覧の取得に失敗しました。");
        }
        if (!ignore) {
          setCards([...(data.cards || [])].reverse());
        }
      } catch (err) {
        if (!ignore) {
          setErrorMessage(err.message);
        }
      } finally {
        if (!ignore) {
          setIsLoadingCards(false);
        }
      }
    };

    loadInitialCards();

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    setErrorMessage("");

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    if (!file) {
      setSelectedFile(null);
      setPreviewUrl("");
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleGenerate = async (event) => {
    event.preventDefault();
    if (!selectedFile || isGenerating) {
      return;
    }

    setIsGenerating(true);
    setErrorMessage("");

    const formData = new FormData();
    formData.append("image", selectedFile);

    try {
      const response = await fetch(`${API_BASE_URL}/api/generate-card`, {
        method: "POST",
        body: formData,
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "カード生成に失敗しました。");
      }

      setLatestCard(data);
      setCards((prev) => [data, ...prev]);

      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
      setSelectedFile(null);
      setPreviewUrl("");
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDeleteCard = async (cardId, cardName) => {
    if (!window.confirm(`「${cardName}」を削除しますか？`)) {
      return;
    }

    setErrorMessage("");
    try {
      const response = await fetch(`${API_BASE_URL}/api/cards/${cardId}`, {
        method: "DELETE",
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "カードの削除に失敗しました。");
      }

      setCards((prev) => prev.filter((card) => card.id !== cardId));
      if (latestCard?.id === cardId) {
        setLatestCard(null);
      }
    } catch (err) {
      setErrorMessage(err.message);
    }
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="header-top-row">
          <div>
            <h1>Object Scan Card Battler</h1>
            <p className="app-subtitle">
              現実の物体写真をスキャンしてバトルカードを生成・対戦します
            </p>
          </div>

          <nav className="tab-nav" aria-label="メインメニュー">
            <button
              type="button"
              className={`tab-btn ${activeTab === "scan" ? "active" : ""}`}
              onClick={() => setActiveTab("scan")}
            >
              カード生成・一覧 ({cards.length})
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === "battle" ? "active" : ""}`}
              onClick={() => setActiveTab("battle")}
            >
              3vs3 バトル
            </button>
          </nav>
        </div>
      </header>

      {errorMessage && (
        <div className="error-banner" role="alert">
          エラー: {errorMessage}
        </div>
      )}

      {activeTab === "scan" ? (
        <main className="main-content">
          <section className="scan-section">
            <div className="scan-panel">
              <h2>1. 物体スキャン・カード生成</h2>
              <form onSubmit={handleGenerate} className="upload-form">
                <label className="file-input-label">
                  <span>画像ファイルを選択（JPEG / PNG / WebP）</span>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    disabled={isGenerating}
                  />
                </label>

                {previewUrl && (
                  <div className="preview-box">
                    <img
                      src={previewUrl}
                      alt="選択中のプレビュー"
                      className="preview-image"
                    />
                    <span className="preview-filename">
                      {selectedFile?.name}
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  className="generate-btn"
                  disabled={!selectedFile || isGenerating}
                >
                  {isGenerating
                    ? "AI解析・カード生成中..."
                    : "カードを召喚する"}
                </button>
              </form>
            </div>

            {latestCard && (
              <div className="latest-card-panel">
                <h2>最新の生成カード</h2>
                <CardItem
                  card={latestCard}
                  apiBaseUrl={API_BASE_URL}
                  onDelete={handleDeleteCard}
                />
              </div>
            )}
          </section>

          <section className="deck-section">
            <div className="section-header-row">
              <h2>2. 生成済みカード一覧（{cards.length}枚）</h2>
              <span className="deck-hint">
                3vs3バトルには最低3枚のカードが必要です
              </span>
            </div>

            {isLoadingCards ? (
              <p className="status-text">カード一覧を読み込み中...</p>
            ) : cards.length === 0 ? (
              <p className="status-text">
                保存されたカードがありません。上のフォームから画像を送信してください。
              </p>
            ) : (
              <div className="cards-grid">
                {cards.map((card) => (
                  <CardItem
                    key={card.id}
                    card={card}
                    apiBaseUrl={API_BASE_URL}
                    onDelete={handleDeleteCard}
                  />
                ))}
              </div>
            )}
          </section>
        </main>
      ) : (
        <main className="main-content">
          <BattleArena
            cards={cards}
            apiBaseUrl={API_BASE_URL}
            onGoToScan={() => setActiveTab("scan")}
          />
        </main>
      )}
    </div>
  );
}