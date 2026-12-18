// 保存先: card-battle-app/frontend/src/components/BattleArena.jsx
import { useState } from "react";
import {
  ELEMENT_LABELS,
  SKILL_TYPE_LABELS,
  applyEndOfTurnEffects,
  buildCpuDeck,
  buildTurnActionQueue,
  createBattleUnit,
  executeSingleStep,
  getActiveTauntUnit,
  isSelfTargetSkillType,
} from "../utils/battleLogic";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function BattleEffectOverlay({ effect }) {
  if (!effect) return null;

  return (
    <div className={`fx-overlay fx-type-${effect.type}`} aria-hidden="true">
      {effect.type === "slash" && (
        <svg viewBox="0 0 120 120" className="fx-svg">
          <path
            d="M 18 102 L 102 18"
            className="fx-slash-line"
            strokeLinecap="round"
          />
          <path
            d="M 28 108 L 108 28"
            className="fx-slash-subline"
            strokeLinecap="round"
          />
        </svg>
      )}

      {effect.type === "heavy_slash" && (
        <svg viewBox="0 0 120 120" className="fx-svg">
          <path
            d="M 15 105 L 105 15"
            className="fx-heavy-line-1"
            strokeLinecap="round"
          />
          <path
            d="M 15 15 L 105 105"
            className="fx-heavy-line-2"
            strokeLinecap="round"
          />
        </svg>
      )}

      {effect.type === "pierce" && (
        <svg viewBox="0 0 120 120" className="fx-svg">
          <polygon
            points="60,8 72,60 60,112 48,60"
            className="fx-pierce-spear"
          />
          <circle cx="60" cy="60" r="34" className="fx-pierce-ring" />
        </svg>
      )}

      {effect.type === "buff" && (
        <svg viewBox="0 0 120 120" className="fx-svg">
          <polygon
            points="60,12 102,36 102,84 60,108 18,84 18,36"
            className="fx-buff-shield"
          />
          <path
            d="M 60 85 L 60 35 M 42 52 L 60 35 L 78 52"
            className="fx-buff-arrow"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {effect.type === "heal" && (
        <svg viewBox="0 0 120 120" className="fx-svg">
          <path
            d="M 60 22 L 60 98 M 22 60 L 98 60"
            className="fx-heal-cross"
            strokeLinecap="round"
          />
          <circle cx="32" cy="36" r="5" className="fx-heal-dot" />
          <circle cx="88" cy="34" r="4" className="fx-heal-dot" />
          <circle cx="36" cy="86" r="4" className="fx-heal-dot" />
          <circle cx="86" cy="84" r="5" className="fx-heal-dot" />
        </svg>
      )}

      {effect.type === "taunt_guard" && (
        <svg viewBox="0 0 120 120" className="fx-svg">
          <path
            d="M 60 10 L 104 26 L 98 72 C 94 92 78 105 60 112 C 42 105 26 92 22 72 L 16 26 Z"
            className="fx-taunt-shield"
          />
          <circle cx="60" cy="58" r="22" className="fx-taunt-target-ring" />
          <path
            d="M 60 28 L 60 44 M 60 72 L 60 88 M 30 58 L 46 58 M 74 58 L 90 58"
            className="fx-taunt-crosshair"
            strokeLinecap="round"
          />
        </svg>
      )}

      <span
        className={`fx-popup-text ${
          effect.type === "taunt_guard"
            ? "fx-popup-taunt"
            : effect.isPositive
            ? "fx-popup-positive"
            : "fx-popup-damage"
        }`}
      >
        {effect.popupText}
      </span>
    </div>
  );
}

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

  const [isAnimating, setIsAnimating] = useState(false);
  const [activeEffect, setActiveEffect] = useState(null);
  const [turnBannerText, setTurnBannerText] = useState("");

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
      "決闘開始！ 行動する自軍カード・コマンド・攻撃対象を選んでターンを実行してください。",
    ]);
    setWinner(null);
    setActiveEffect(null);
    setTurnBannerText("");
    setIsAnimating(false);

    setSelectedActorUid(pUnits[0].uid);
    setSelectedActionType("attack");
    setSelectedTargetUid(eUnits[0].uid);
    setPhase("battle");
  };

  const handleSelectActor = (unit) => {
    if (unit.currentHp <= 0 || isAnimating) return;
    setSelectedActorUid(unit.uid);
    if (unit.currentCooldown > 0 && selectedActionType === "skill") {
      setSelectedActionType("attack");
    }
  };

  const handleExecuteTurn = async () => {
    if (isAnimating) return;

    const activeActor = playerUnits.find((u) => u.uid === selectedActorUid);
    if (!activeActor || activeActor.currentHp <= 0) return;

    const isSelfSkill =
      selectedActionType === "skill" &&
      isSelfTargetSkillType(activeActor.card.skill_type);

    const activeEnemyTaunter = getActiveTauntUnit(enemyUnits);
    const resolvedTargetUid = activeEnemyTaunter
      ? activeEnemyTaunter.uid
      : selectedTargetUid;
    const activeTarget = enemyUnits.find((u) => u.uid === resolvedTargetUid);

    if (!isSelfSkill && (!activeTarget || activeTarget.currentHp <= 0)) {
      return;
    }

    setIsAnimating(true);

    let currentPlayers = playerUnits;
    let currentEnemies = enemyUnits;

    const queue = buildTurnActionQueue({
      playerUnits: currentPlayers,
      enemyUnits: currentEnemies,
      playerAction: {
        actorUid: activeActor.uid,
        actionType: selectedActionType,
        targetUid: activeTarget ? activeTarget.uid : null,
      },
    });

    setLogs((prev) => [...prev, `--- 第 ${turnNumber} ターン ---`]);

    for (let i = 0; i < queue.length; i += 1) {
      const step = queue[i];
      const orderLabel = i === 0 ? "先攻" : "後攻";
      const sideLabel = step.side === "player" ? "自軍の行動" : "相手の行動";
      setTurnBannerText(`${orderLabel}：${sideLabel}`);

      const stepResult = executeSingleStep({
        playerUnits: currentPlayers,
        enemyUnits: currentEnemies,
        step,
      });

      currentPlayers = stepResult.playerUnits;
      currentEnemies = stepResult.enemyUnits;

      setPlayerUnits(currentPlayers);
      setEnemyUnits(currentEnemies);

      if (stepResult.log) {
        setLogs((prev) => [...prev, stepResult.log]);
      }

      if (stepResult.effect) {
        setActiveEffect(stepResult.effect);
        await sleep(900);
        setActiveEffect(null);
      } else {
        await sleep(450);
      }

      if (stepResult.winner) {
        const endMsg =
          stepResult.winner === "player"
            ? "相手チームが全滅した！ プレイヤーの勝利！"
            : "自軍チームが全滅した... プレイヤーの敗北...";
        setLogs((prev) => [...prev, endMsg]);
        setWinner(stepResult.winner);
        setTurnBannerText("");
        setIsAnimating(false);
        setPhase("result");
        return;
      }

      if (i < queue.length - 1) {
        await sleep(250);
      }
    }

    // ターン終了時のCTおよび防御＆挑発ターン減少
    const afterTurn = applyEndOfTurnEffects({
      playerUnits: currentPlayers,
      enemyUnits: currentEnemies,
    });
    currentPlayers = afterTurn.playerUnits;
    currentEnemies = afterTurn.enemyUnits;
    setPlayerUnits(currentPlayers);
    setEnemyUnits(currentEnemies);

    // 次ターン用に生存カード（敵に挑発者がいれば最優先）をデフォルト選択
    const nextAlivePlayer =
      currentPlayers.find(
        (u) => u.uid === selectedActorUid && u.currentHp > 0
      ) || currentPlayers.find((u) => u.currentHp > 0);

    const nextTaunter = getActiveTauntUnit(currentEnemies);
    const nextAliveEnemy =
      nextTaunter ||
      currentEnemies.find(
        (u) => u.uid === selectedTargetUid && u.currentHp > 0
      ) ||
      currentEnemies.find((u) => u.currentHp > 0);

    if (nextAlivePlayer) {
      setSelectedActorUid(nextAlivePlayer.uid);
      if (nextAlivePlayer.currentCooldown > 0) {
        setSelectedActionType("attack");
      }
    }
    if (nextAliveEnemy) {
      setSelectedTargetUid(nextAliveEnemy.uid);
    }

    setTurnBannerText("");
    setTurnNumber((prev) => prev + 1);
    setIsAnimating(false);
  };

  if (cards.length < 3) {
    return (
      <section className="battle-empty-box">
        <h2>3vs3 魔導決闘</h2>
        <p>
          決闘を開始するには最低 <strong>3枚</strong> のカードが必要です（現在{" "}
          {cards.length} 枚）。
        </p>
        <button type="button" className="generate-btn" onClick={onGoToScan}>
          召喚画面へ戻る
        </button>
      </section>
    );
  }

  if (phase === "select") {
    return (
      <section className="deck-select-section">
        <div className="deck-select-header">
          <div>
            <h2>魔導デッキ編成（3枚選択してください）</h2>
            <p className="deck-select-sub">
              選択中: <strong>{selectedDeckIds.length} / 3 枚</strong>
              （相手チームは魔導図鑑からランダムで3枚選出されます）
            </p>
          </div>
          <button
            type="button"
            className="generate-btn"
            disabled={selectedDeckIds.length !== 3}
            onClick={handleStartBattle}
          >
            この3枚で決闘開始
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

  const activeActor = playerUnits.find((u) => u.uid === selectedActorUid);
  const isSelfTargetSkill =
    selectedActionType === "skill" &&
    activeActor &&
    isSelfTargetSkillType(activeActor.card.skill_type);

  const activeEnemyTaunter = getActiveTauntUnit(enemyUnits);
  const effectiveTargetUid = activeEnemyTaunter
    ? activeEnemyTaunter.uid
    : selectedTargetUid;

  return (
    <section className="battle-arena">
      <div className="battle-topbar">
        <span className="turn-badge">TURN {turnNumber}</span>
        {turnBannerText ? (
          <span className="turn-action-indicator">{turnBannerText}</span>
        ) : (
          <span className="battle-rule-hint">
            属性相性: 火＞木＞水＞火 / 光⇔闇 (1.5倍) ・ 1ターン1体行動
          </span>
        )}
        <button
          type="button"
          className="card-delete-btn"
          disabled={isAnimating}
          onClick={() => setPhase("select")}
        >
          デッキ編成へ戻る
        </button>
      </div>

      {/* 相手フィールド */}
      <div className="field-zone enemy-zone">
        <h3 className="zone-label">
          {activeEnemyTaunter
            ? `相手チーム（挑発発動中：攻撃対象が「${activeEnemyTaunter.card.name}」に固定されています）`
            : "相手チーム（クリックで攻撃対象を選択）"}
        </h3>
        <div className="field-cards-row">
          {enemyUnits.map((unit) => {
            const isDead = unit.currentHp <= 0;
            const isTaunting = !isDead && unit.tauntGuardTurns > 0;
            const isTauntLockedOut =
              !isDead &&
              Boolean(activeEnemyTaunter) &&
              activeEnemyTaunter.uid !== unit.uid;
            const isTarget =
              !isDead &&
              !isSelfTargetSkill &&
              !isAnimating &&
              effectiveTargetUid === unit.uid;
            const isActingNow = activeEffect?.actorUid === unit.uid;
            const targetEffect =
              activeEffect?.targetUid === unit.uid ? activeEffect : null;
            const hpPercent = Math.max(
              0,
              Math.round((unit.currentHp / unit.maxHp) * 100)
            );
            const canClickEnemy = !isDead && !isAnimating && !isTauntLockedOut;

            return (
              <div
                key={unit.uid}
                role="button"
                tabIndex={canClickEnemy ? 0 : -1}
                onClick={() => {
                  if (canClickEnemy) setSelectedTargetUid(unit.uid);
                }}
                onKeyDown={(e) => {
                  if (canClickEnemy && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    setSelectedTargetUid(unit.uid);
                  }
                }}
                className={[
                  "unit-card",
                  isDead ? "unit-dead" : "",
                  isTaunting ? "unit-taunting" : "",
                  isTauntLockedOut ? "unit-taunt-locked" : "",
                  isTarget ? "unit-target-selected" : "",
                  isActingNow ? "unit-lunge-down" : "",
                  targetEffect && !targetEffect.isPositive
                    ? "unit-hit-shake"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <BattleEffectOverlay effect={targetEffect} />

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
                  ATK:{unit.card.atk} / DEF:
                  {isTaunting
                    ? `${unit.card.def}→${unit.card.def * 2}`
                    : unit.card.def}{" "}
                  / SPD:{unit.card.spd}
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
                      {isTaunting && (
                        <span className="tag-taunt">
                          挑発＆DEF2倍(残{unit.tauntGuardTurns}T)
                        </span>
                      )}
                      {isActingNow && (
                        <span className="tag-acting">行動中!</span>
                      )}
                      {isTarget && (
                        <span className="tag-target">
                          {activeEnemyTaunter ? "強制対象" : "攻撃対象"}
                        </span>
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
              ? "VICTORY — 魔導決闘に勝利！"
              : "DEFEAT — 魔導決闘に敗北..."}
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
              disabled={isAnimating}
              onClick={() => setSelectedActionType("attack")}
            >
              通常攻撃
            </button>

            <button
              type="button"
              className={`cmd-btn ${
                selectedActionType === "skill" ? "active" : ""
              }`}
              disabled={
                isAnimating || !activeActor || activeActor.currentCooldown > 0
              }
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
              disabled={isAnimating}
              onClick={handleExecuteTurn}
            >
              {isAnimating
                ? "ターン演出中..."
                : isSelfTargetSkill
                ? "自分に使用してターン実行"
                : activeEnemyTaunter
                ? `「${activeEnemyTaunter.card.name}」へターン実行`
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
            const isTaunting = !isDead && unit.tauntGuardTurns > 0;
            const isActor =
              !isDead && !isAnimating && selectedActorUid === unit.uid;
            const isActingNow = activeEffect?.actorUid === unit.uid;
            const targetEffect =
              activeEffect?.targetUid === unit.uid ? activeEffect : null;
            const hpPercent = Math.max(
              0,
              Math.round((unit.currentHp / unit.maxHp) * 100)
            );

            return (
              <div
                key={unit.uid}
                role="button"
                tabIndex={isDead || isAnimating ? -1 : 0}
                onClick={() => handleSelectActor(unit)}
                onKeyDown={(e) => {
                  if (
                    !isDead &&
                    !isAnimating &&
                    (e.key === "Enter" || e.key === " ")
                  ) {
                    e.preventDefault();
                    handleSelectActor(unit);
                  }
                }}
                className={[
                  "unit-card",
                  isDead ? "unit-dead" : "",
                  isTaunting ? "unit-taunting" : "",
                  isActor ? "unit-actor-selected" : "",
                  isActingNow ? "unit-lunge-up" : "",
                  targetEffect && !targetEffect.isPositive
                    ? "unit-hit-shake"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <BattleEffectOverlay effect={targetEffect} />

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
                  ATK:{unit.card.atk} / DEF:
                  {isTaunting
                    ? `${unit.card.def}→${unit.card.def * 2}`
                    : unit.card.def}{" "}
                  / SPD:{unit.card.spd}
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
                      {isTaunting && (
                        <span className="tag-taunt">
                          挑発＆DEF2倍(残{unit.tauntGuardTurns}T)
                        </span>
                      )}
                      {isActingNow && (
                        <span className="tag-acting">行動中!</span>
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
        <h3>魔導決闘ログ</h3>
        <ul className="battle-log-list">
          {[...logs].reverse().map((entry, idx) => {
            const originalIndex = logs.length - 1 - idx;
            return <li key={originalIndex}>{entry}</li>;
          })}
        </ul>
      </div>
    </section>
  );
}