// 保存先: card-battle-app/frontend/src/App.jsx
import { useEffect, useRef, useState } from "react";
import CardItem from "./components/CardItem";
import CardCollection from "./components/CardCollection";
import BattleArena from "./components/BattleArena";
import "./App.css";

const API_BASE_URL = "http://127.0.0.1:5001";

export default function App() {
  const [activeTab, setActiveTab] = useState("scan"); // "scan" | "collection" | "battle"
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
    if (!window.confirm(`「${cardName}」を図鑑から削除しますか？`)) {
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
        <div className="grimoire-title-block">
          <svg
            className="grimoire-crest"
            viewBox="0 0 120 24"
            aria-hidden="true"
          >
            <line x1="0" y1="12" x2="44" y2="12" />
            <polygon points="60,2 70,12 60,22 50,12" />
            <line x1="76" y1="12" x2="120" y2="12" />
          </svg>
          <h1 className="app-title-en">Reality Grimoire</h1>
          <p className="app-title-ja">— リアリティグリモワール —</p>
          <p className="app-subtitle">
            現世の物体を魔導書へ刻み、召喚したカードで3vs3の決闘を行う
          </p>
        </div>

        <nav className="tab-nav" aria-label="メインメニュー">
          <button
            type="button"
            className={`tab-btn ${activeTab === "scan" ? "active" : ""}`}
            onClick={() => setActiveTab("scan")}
          >
            召喚
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "collection" ? "active" : ""}`}
            onClick={() => setActiveTab("collection")}
          >
            魔導図鑑 ({cards.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === "battle" ? "active" : ""}`}
            onClick={() => setActiveTab("battle")}
          >
            3vs3バトル
          </button>
        </nav>
      </header>

      {errorMessage && (
        <div className="error-banner" role="alert">
          エラー: {errorMessage}
        </div>
      )}

      {activeTab === "scan" && (
        <main className="main-content">
          <section className="scan-section">
            <div className="scan-panel">
              <h2>召喚の儀式 — Object Scan</h2>
              <p className="scan-lead">
                現実の物体写真を読み込ませ、固有の属性・能力・魔導スキルを持つカードを召喚します。
              </p>

              <form onSubmit={handleGenerate} className="upload-form">
                <label className="file-input-label">
                  <span>媒介となる画像を選択（JPEG / PNG / WebP）</span>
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
                    ? "魔導解析・召喚詠唱中..."
                    : "カードを召喚する"}
                </button>
              </form>

              <div className="scan-status-bar">
                <span>現在の魔導図鑑登録数: {cards.length} 枚</span>
                <button
                  type="button"
                  className="link-inline-btn"
                  onClick={() => setActiveTab("collection")}
                >
                  魔導図鑑を見る →
                </button>
              </div>
            </div>

            <div className="latest-card-panel">
              <h2>最新の召喚カード</h2>
              {latestCard ? (
                <CardItem
                  card={latestCard}
                  apiBaseUrl={API_BASE_URL}
                  onDelete={handleDeleteCard}
                />
              ) : (
                <div className="latest-card-placeholder">
                  <p>
                    画像を送信すると、召喚されたカードがここに顕現します。
                  </p>
                  <p className="placeholder-sub">
                    召喚済みのカードは「魔導図鑑」タブから一覧・詳細を確認できます。
                  </p>
                </div>
              )}
            </div>
          </section>
        </main>
      )}

      {activeTab === "collection" && (
        <main className="main-content">
          <CardCollection
            cards={cards}
            isLoading={isLoadingCards}
            apiBaseUrl={API_BASE_URL}
            onDelete={handleDeleteCard}
            onGoToScan={() => setActiveTab("scan")}
          />
        </main>
      )}

      {activeTab === "battle" && (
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