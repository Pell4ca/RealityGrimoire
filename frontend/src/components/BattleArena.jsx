// 保存先: card-battle-app/frontend/src/components/BattleArena.jsx
import { useState } from "react";
import {
  ELEMENT_LABELS,
  SKILL_TYPE_LABELS,
  buildCpuDeck,
  createBattleUnit,
  executeBattleTurn,
} from "../utils/battleLogic";

export default function BattleArena({ cards, apiBaseUrl, onGoToScan }) {
  const [phase, setPhase] = useState("select"); // "select" | "battle" | "result"
  const [selectedDeckIds, setSelectedDeckIds] = useState([]);

  const [playerUnits, setPlayerUnits] = useState([]);
  const [enemyUnits, setEnemyUnits] = useState([]);
  const [turnNumber, setTurnNumber] = useState(1);
  const [logs, setLogs] = useState([]);
  const [winner, setWinner] = useState(null);

  const [selectedActorUid, setSelectedActorUid] = useState("");
  const [selectedActionType, setSelectedActionType] = useState("attack");
  const [selectedTargetUid, setSelectedTargetUid] = useState("");

  // デッキ選択のトグル（最大3枚）
  const handleToggleDeckCard = (cardId) => {
    setSelectedDeckIds((prev) => {
      if (prev.includes(cardId)) {
        return prev.filter((id) => id !== cardId);
      }
      if (prev.length >= 3) {
        return prev;
      }
      return [...prev, cardId];
    });
  };

  // バトル開始初期化
  const handleStartBattle = () => {
    if (selectedDeckIds.length !== 3) return;

    const chosenCards = selectedDeckIds
      .map((id) => cards.find((c) => c.id === id))
      .filter(Boolean);

    if (chosenCards.length !== 3) return;

    const pUnits = chosenCards.map((card, idx) =>
      createBattleUnit(card, "player", idx)
    );
    const eUnits = buildCpuDeck(cards);

    setPlayerUnits(pUnits);
    setEnemyUnits(eUnits);
    setTurnNumber(1);
    setLogs([
      "バトル開始！ 行動する自軍カード・コマンド・攻撃対象を選んでターンを実行してください。",
    ]);
    setWinner(null);

    setSelectedActorUid(pUnits[0].uid);
    setSelectedActionType("attack");
    setSelectedTargetUid(eUnits[0].uid);
    setPhase("battle");
  };

  // 行動する味方カードを変更したときの処理
  const handleSelectActor = (unit) => {
    if (unit.currentHp <= 0) return;
    setSelectedActorUid(unit.uid);
    if (unit.currentCooldown > 0 && selectedActionType === "skill") {
      setSelectedActionType("attack");
    }
  };

  // 1ターン実行ハンドラ
  const handleExecuteTurn = () => {
    const activeActor = playerUnits.find((u) => u.uid === selectedActorUid);
    if (!activeActor || activeActor.currentHp <= 0) return;

    const isSelfSkill =
      selectedActionType === "skill" &&
      (activeActor.card.skill_type === "heal" ||
        activeActor.card.skill_type === "buff_atk");

    const activeTarget = enemyUnits.find((u) => u.uid === selectedTargetUid);
    if (!isSelfSkill && (!activeTarget || activeTarget.currentHp <= 0)) {
      return;
    }

    const result = executeBattleTurn({
      playerUnits,
      enemyUnits,
      playerAction: {
        actorUid: activeActor.uid,
        actionType: selectedActionType,
        targetUid: activeTarget ? activeTarget.uid : null,
      },
      turnNumber,
    });

    setPlayerUnits(result.playerUnits);
    setEnemyUnits(result.enemyUnits);
    setLogs((prev) => [...prev, ...result.logs]);

    if (result.winner) {
      setWinner(result.winner);
      setPhase("result");
      return;
    }

    // 次ターン用に生存カードをデフォルト選択状態へ更新
    const nextAlivePlayer =
      result.playerUnits.find(
        (u) => u.uid === selectedActorUid && u.currentHp > 0
      ) || result.playerUnits.find((u) => u.currentHp > 0);

    const nextAliveEnemy =
      result.enemyUnits.find(
        (u) => u.uid === selectedTargetUid && u.currentHp > 0
      ) || result.enemyUnits.find((u) => u.currentHp > 0);

    if (nextAlivePlayer) {
      setSelectedActorUid(nextAlivePlayer.uid);
      if (nextAlivePlayer.currentCooldown > 0) {
        setSelectedActionType("attack");
      }
    }
    if (nextAliveEnemy) {
      setSelectedTargetUid(nextAliveEnemy.uid);
    }

    setTurnNumber((prev) => prev + 1);
  };

  // 1. 所持カードが3枚未満の場合
  if (cards.length < 3) {
    return (
      <section className="battle-empty-box">
        <h2>3vs3 バトルモード</h2>
        <p>
          バトルを開始するには最低 <strong>3枚</strong> のカードが必要です（現在{" "}
          {cards.length} 枚）。
        </p>
        <button type="button" className="generate-btn" onClick={onGoToScan}>
          カード生成画面へ戻る
        </button>
      </section>
    );
  }

  // 2. デッキ編成フェーズ
  if (phase === "select") {
    return (
      <section className="deck-select-section">
        <div className="deck-select-header">
          <div>
            <h2>デッキ編成（3枚選択してください）</h2>
            <p className="deck-select-sub">
              選択中: <strong>{selectedDeckIds.length} / 3 枚</strong>
              （相手チームは保存済みカードからランダムで3枚選出されます）
            </p>
          </div>
          <button
            type="button"
            className="generate-btn"
            disabled={selectedDeckIds.length !== 3}
            onClick={handleStartBattle}
          >
            この3枚でバトル開始
          </button>
        </div>

        <div className="deck-select-grid">
          {cards.map((card) => {
            const orderIndex = selectedDeckIds.indexOf(card.id);
            const isSelected = orderIndex !== -1;
            const isDisabled = !isSelected && selectedDeckIds.length >= 3;

            return (
              <button
                key={card.id}
                type="button"
                className={`deck-pick-card ${isSelected ? "selected" : ""}`}
                disabled={isDisabled}
                onClick={() => handleToggleDeckCard(card.id)}
              >
                {isSelected && (
                  <span className="deck-order-badge">{orderIndex + 1}番目</span>
                )}
                <div className="deck-pick-top">
                  <span className="deck-pick-rarity">{card.rarity}</span>
                  <span className="deck-pick-elem">
                    {ELEMENT_LABELS[card.element] || card.element}
                  </span>
                </div>
                <img
                  src={`${apiBaseUrl}${card.image_url}`}
                  alt={card.object_label}
                  className="deck-pick-img"
                />
                <div className="deck-pick-name">{card.name}</div>
                <div className="deck-pick-stats">
                  HP:{card.hp} / ATK:{card.atk} / DEF:{card.def} / SPD:{card.spd}
                </div>
                <div className="deck-pick-skill">
                  技: {card.skill_name} (CT:{card.skill_cooldown})
                </div>
              </button>
            );
          })}
        </div>
      </section>
    );
  }

  // 3. バトル進行 & リザルトフェーズ
  const activeActor = playerUnits.find((u) => u.uid === selectedActorUid);
  const isSelfTargetSkill =
    selectedActionType === "skill" &&
    activeActor &&
    (activeActor.card.skill_type === "heal" ||
      activeActor.card.skill_type === "buff_atk");

  return (
    <section className="battle-arena">
      <div className="battle-topbar">
        <span className="turn-badge">TURN {turnNumber}</span>
        <span className="battle-rule-hint">
          属性相性: 火＞木＞水＞火 / 光⇔闇 (1.5倍) ・ 1ターン1体行動
        </span>
        <button
          type="button"
          className="card-delete-btn"
          onClick={() => setPhase("select")}
        >
          デッキ編成へ戻る
        </button>
      </div>

      {/* 相手フィールド */}
      <div className="field-zone enemy-zone">
        <h3 className="zone-label">
          相手チーム（クリックで攻撃対象を選択）
        </h3>
        <div className="field-cards-row">
          {enemyUnits.map((unit) => {
            const isDead = unit.currentHp <= 0;
            const isTarget =
              !isDead && !isSelfTargetSkill && selectedTargetUid === unit.uid;
            const hpPercent = Math.max(
              0,
              Math.round((unit.currentHp / unit.maxHp) * 100)
            );

            return (
              <div
                key={unit.uid}
                role="button"
                tabIndex={isDead ? -1 : 0}
                onClick={() => {
                  if (!isDead) setSelectedTargetUid(unit.uid);
                }}
                onKeyDown={(e) => {
                  if (!isDead && (e.key === "Enter" || e.key === " ")) {
                    setSelectedTargetUid(unit.uid);
                  }
                }}
                className={`unit-card ${isDead ? "unit-dead" : ""} ${
                  isTarget ? "unit-target-selected" : ""
                }`}
              >
                <div className="unit-header">
                  <span className="unit-rarity">{unit.card.rarity}</span>
                  <span className="unit-name">{unit.card.name}</span>
                  <span className="unit-elem">
                    {ELEMENT_LABELS[unit.card.element] || unit.card.element}
                  </span>
                </div>

                <img
                  src={`${apiBaseUrl}${unit.card.image_url}`}
                  alt={unit.card.object_label}
                  className="unit-img"
                />

                <div className="hp-bar-wrap">
                  <div className="hp-bar-text">
                    <span>HP</span>
                    <span>
                      {unit.currentHp} / {unit.maxHp}
                    </span>
                  </div>
                  <div className="hp-bar-bg">
                    <div
                      className="hp-bar-fill enemy-hp"
                      style={{ width: `${hpPercent}%` }}
                    />
                  </div>
                </div>

                <div className="unit-mini-stats">
                  ATK:{unit.card.atk} / DEF:{unit.card.def} / SPD:{unit.card.spd}
                </div>

                <div className="unit-status-tags">
                  {isDead ? (
                    <span className="tag-dead">戦闘不能</span>
                  ) : (
                    <>
                      <span className="tag-ct">
                        {unit.currentCooldown === 0
                          ? "スキル可能"
                          : `CT:${unit.currentCooldown}`}
                      </span>
                      {unit.hasAtkBuff && (
                        <span className="tag-buff">ATK1.3倍中</span>
                      )}
                      {isTarget && (
                        <span className="tag-target">攻撃対象</span>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* コマンド操作パネル または 勝敗バナー */}
      {phase === "result" ? (
        <div
          className={`result-banner ${
            winner === "player" ? "result-win" : "result-lose"
          }`}
        >
          <h2>
            {winner === "player"
              ? "VICTORY! プレイヤーの勝利！"
              : "DEFEAT... プレイヤーの敗北..."}
          </h2>
          <div className="result-actions">
            <button
              type="button"
              className="generate-btn"
              onClick={handleStartBattle}
            >
              同じデッキで再戦する
            </button>
            <button
              type="button"
              className="card-delete-btn"
              onClick={() => setPhase("select")}
            >
              デッキを選び直す
            </button>
          </div>
        </div>
      ) : (
        <div className="command-panel">
          <div className="command-info">
            <p className="command-actor-line">
              行動カード:{" "}
              <strong>
                {activeActor ? activeActor.card.name : "未選択"}
              </strong>
              {activeActor && ` (SPD: ${activeActor.card.spd})`}
            </p>
            {activeActor && (
              <p className="command-skill-detail">
                スキル詳細: 【{activeActor.card.skill_name}】{" "}
                {SKILL_TYPE_LABELS[activeActor.card.skill_type]} —{" "}
                {activeActor.card.skill_description}
              </p>
            )}
          </div>

          <div className="command-buttons">
            <button
              type="button"
              className={`cmd-btn ${
                selectedActionType === "attack" ? "active" : ""
              }`}
              onClick={() => setSelectedActionType("attack")}
            >
              通常攻撃
            </button>

            <button
              type="button"
              className={`cmd-btn ${
                selectedActionType === "skill" ? "active" : ""
              }`}
              disabled={!activeActor || activeActor.currentCooldown > 0}
              onClick={() => setSelectedActionType("skill")}
            >
              {activeActor
                ? activeActor.currentCooldown === 0
                  ? `スキル: ${activeActor.card.skill_name}`
                  : `スキル使用不可 (残りCT: ${activeActor.currentCooldown})`
                : "スキル"}
            </button>

            <button
              type="button"
              className="execute-turn-btn"
              onClick={handleExecuteTurn}
            >
              {isSelfTargetSkill
                ? "自分に使用してターン実行"
                : "選択した対象へターン実行"}
            </button>
          </div>
        </div>
      )}

      {/* 自軍フィールド */}
      <div className="field-zone player-zone">
        <h3 className="zone-label">
          自軍チーム（クリックで行動するカードを選択）
        </h3>
        <div className="field-cards-row">
          {playerUnits.map((unit) => {
            const isDead = unit.currentHp <= 0;
            const isActor = !isDead && selectedActorUid === unit.uid;
            const hpPercent = Math.max(
              0,
              Math.round((unit.currentHp / unit.maxHp) * 100)
            );

            return (
              <div
                key={unit.uid}
                role="button"
                tabIndex={isDead ? -1 : 0}
                onClick={() => handleSelectActor(unit)}
                onKeyDown={(e) => {
                  if (!isDead && (e.key === "Enter" || e.key === " ")) {
                    handleSelectActor(unit);
                  }
                }}
                className={`unit-card ${isDead ? "unit-dead" : ""} ${
                  isActor ? "unit-actor-selected" : ""
                }`}
              >
                <div className="unit-header">
                  <span className="unit-rarity">{unit.card.rarity}</span>
                  <span className="unit-name">{unit.card.name}</span>
                  <span className="unit-elem">
                    {ELEMENT_LABELS[unit.card.element] || unit.card.element}
                  </span>
                </div>

                <img
                  src={`${apiBaseUrl}${unit.card.image_url}`}
                  alt={unit.card.object_label}
                  className="unit-img"
                />

                <div className="hp-bar-wrap">
                  <div className="hp-bar-text">
                    <span>HP</span>
                    <span>
                      {unit.currentHp} / {unit.maxHp}
                    </span>
                  </div>
                  <div className="hp-bar-bg">
                    <div
                      className="hp-bar-fill player-hp"
                      style={{ width: `${hpPercent}%` }}
                    />
                  </div>
                </div>

                <div className="unit-mini-stats">
                  ATK:{unit.card.atk} / DEF:{unit.card.def} / SPD:{unit.card.spd}
                </div>

                <div className="unit-status-tags">
                  {isDead ? (
                    <span className="tag-dead">戦闘不能</span>
                  ) : (
                    <>
                      <span className="tag-ct">
                        {unit.currentCooldown === 0
                          ? "スキル可能"
                          : `CT:${unit.currentCooldown}`}
                      </span>
                      {unit.hasAtkBuff && (
                        <span className="tag-buff">ATK1.3倍中</span>
                      )}
                      {isActor && <span className="tag-actor">行動選択中</span>}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* バトルログ */}
      <div className="battle-log-box">
        <h3>バトルログ</h3>
        <ul className="battle-log-list">
          {[...logs].reverse().map((entry, idx) => (
            <li key={`${turnNumber}-${idx}`}>{entry}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}