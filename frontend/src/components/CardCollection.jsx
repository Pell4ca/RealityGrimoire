// 保存先: card-battle-app/frontend/src/components/CardCollection.jsx
import { useEffect, useState } from "react";
import CardItem from "./CardItem";

const ELEMENT_LABELS = {
  fire: "炎",
  water: "水",
  wood: "木",
  light: "光",
  dark: "闇",
};

const SKILL_TYPE_LABELS = {
  heavy_attack: "強攻撃（1.5倍）",
  heal: "自己回復（最大HP30%）",
  buff_atk: "攻撃強化（次撃ATK1.3倍）",
  pierce: "防御貫通（DEF無視）",
  taunt_guard: "防御＆挑発（DEF2倍・2ターン全体挑発）",
};

function formatCreatedAt(isoString) {
  if (!isoString) return "記録なし";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function CardCollection({
  cards,
  isLoading,
  apiBaseUrl,
  onDelete,
  onGoToScan,
}) {
  const [selectedCardId, setSelectedCardId] = useState(null);

  const selectedCard =
    cards.find((card) => card.id === selectedCardId) || null;

  useEffect(() => {
    if (!selectedCardId) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setSelectedCardId(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedCardId]);

  const handleCloseModal = () => {
    setSelectedCardId(null);
  };

  return (
    <section className="collection-section">
      <div className="section-header-row">
        <div>
          <h2>魔導図鑑 — Card Collection</h2>
          <p className="collection-sub">
            記録済みカード: <strong>{cards.length} 枚</strong>
            （カードをクリックすると詳細を確認できます）
          </p>
        </div>
      </div>

      {isLoading ? (
        <p className="status-text">魔導図鑑を読み込み中...</p>
      ) : cards.length === 0 ? (
        <div className="collection-empty-box">
          <p className="status-text">
            記録されているカードがありません。召喚タブから現実の物体をスキャンしてください。
          </p>
          <button type="button" className="generate-btn" onClick={onGoToScan}>
            召喚画面へ移動
          </button>
        </div>
      ) : (
        <div className="cards-grid">
          {cards.map((card) => (
            <CardItem
              key={card.id}
              card={card}
              apiBaseUrl={apiBaseUrl}
              onDelete={onDelete}
              onSelect={(clickedCard) => setSelectedCardId(clickedCard.id)}
            />
          ))}
        </div>
      )}

      {selectedCard && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-card-title"
          onClick={handleCloseModal}
        >
          <div
            className={`card-detail-modal rarity-${(
              selectedCard.rarity || "N"
            ).toLowerCase()}`}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="modal-header">
              <div className="modal-title-group">
                <span
                  className={`card-rarity-badge rarity-${(
                    selectedCard.rarity || "N"
                  ).toLowerCase()}`}
                >
                  {selectedCard.rarity}
                </span>
                <h3 id="modal-card-title" className="modal-card-title">
                  {selectedCard.name}
                </h3>
                <span
                  className={`card-element-badge element-${selectedCard.element}`}
                >
                  {ELEMENT_LABELS[selectedCard.element] || selectedCard.element}
                </span>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                aria-label="閉じる"
                onClick={handleCloseModal}
              >
                ×
              </button>
            </header>

            <div className="modal-body">
              <div className="modal-image-col">
                <div className="modal-image-frame">
                  <img
                    src={`${apiBaseUrl}${selectedCard.image_url}`}
                    alt={selectedCard.object_label}
                    className="modal-image"
                  />
                </div>
                <p className="modal-meta-line">
                  認識物体: <strong>{selectedCard.object_label}</strong>
                </p>
                <p className="modal-meta-line">
                  召喚日時: {formatCreatedAt(selectedCard.created_at)}
                </p>
              </div>

              <div className="modal-info-col">
                <div className="modal-stats-block">
                  <div className="modal-stats-header">
                    <span>能力値</span>
                    <span>
                      合計:{" "}
                      {selectedCard.hp +
                        selectedCard.atk +
                        selectedCard.def +
                        selectedCard.spd}
                    </span>
                  </div>
                  <div className="card-stats-grid">
                    <div className="stat-box">
                      <span className="stat-label">HP</span>
                      <span className="stat-value">{selectedCard.hp}</span>
                    </div>
                    <div className="stat-box">
                      <span className="stat-label">ATK</span>
                      <span className="stat-value">{selectedCard.atk}</span>
                    </div>
                    <div className="stat-box">
                      <span className="stat-label">DEF</span>
                      <span className="stat-value">{selectedCard.def}</span>
                    </div>
                    <div className="stat-box">
                      <span className="stat-label">SPD</span>
                      <span className="stat-value">{selectedCard.spd}</span>
                    </div>
                  </div>
                </div>

                <div className="modal-skill-block">
                  <h4>固有魔導スキル</h4>
                  <div className="skill-header">
                    <span className="skill-name">
                      {selectedCard.skill_name}
                    </span>
                    <span className="skill-meta">
                      CT:{selectedCard.skill_cooldown}
                    </span>
                  </div>
                  <p className="modal-skill-type">
                    効果:{" "}
                    {SKILL_TYPE_LABELS[selectedCard.skill_type] ||
                      selectedCard.skill_type}
                  </p>
                  <p className="skill-desc">{selectedCard.skill_description}</p>
                </div>

                <div className="modal-flavor-block">
                  <h4>魔導書記述</h4>
                  <p className="modal-flavor-text">
                    {selectedCard.flavor_text}
                  </p>
                </div>
              </div>
            </div>

            <footer className="modal-footer">
              <button
                type="button"
                className="card-delete-btn"
                onClick={() => onDelete(selectedCard.id, selectedCard.name)}
              >
                このカードを図鑑から削除
              </button>
              <button
                type="button"
                className="generate-btn"
                onClick={handleCloseModal}
              >
                閉じる
              </button>
            </footer>
          </div>
        </div>
      )}
    </section>
  );
}