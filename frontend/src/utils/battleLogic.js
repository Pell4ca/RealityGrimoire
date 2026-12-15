// 保存先: card-battle-app/frontend/src/utils/battleLogic.js

const ELEMENT_ADVANTAGE = {
  fire: { strong: "wood", weak: "water" },
  wood: { strong: "water", weak: "fire" },
  water: { strong: "fire", weak: "wood" },
  light: { strong: "dark", weak: null },
  dark: { strong: "light", weak: null },
};

export const ELEMENT_LABELS = {
  fire: "炎",
  water: "水",
  wood: "木",
  light: "光",
  dark: "闇",
};

export const SKILL_TYPE_LABELS = {
  heavy_attack: "強攻撃 (1.5倍)",
  pierce: "防御貫通",
  buff_atk: "攻撃強化 (次撃1.3倍)",
  heal: "自己回復 (最大HP30%)",
};

/**
 * 属性相性倍率を返す（有利: 1.5, 不利: 0.75, 等倍: 1.0）
 */
export function getElementMultiplier(attackerElement, defenderElement) {
  const relation = ELEMENT_ADVANTAGE[attackerElement];
  if (!relation) return 1.0;
  if (relation.strong === defenderElement) return 1.5;
  if (relation.weak === defenderElement) return 0.75;
  return 1.0;
}

/**
 * カードデータから戦闘用ユニットオブジェクトを生成する
 * CPUで同一カードが重複選出された場合でも識別できるよう一意の uid を付与する
 */
export function createBattleUnit(card, side, slotIndex) {
  return {
    uid: `${side}-${slotIndex}-${card.id}`,
    side,
    slotIndex,
    card,
    currentHp: card.hp,
    maxHp: card.hp,
    currentCooldown: 0,
    hasAtkBuff: false,
  };
}

/**
 * CPU用の3枚デッキをランダムに選出する
 * 所持カードが6枚以上の場合は重複なし、6枚未満の場合は重複を許可して3枚選ぶ
 */
export function buildCpuDeck(allCards) {
  if (allCards.length === 0) return [];

  if (allCards.length >= 6) {
    const shuffled = [...allCards];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled
      .slice(0, 3)
      .map((card, idx) => createBattleUnit(card, "enemy", idx));
  }

  const selected = [];
  for (let i = 0; i < 3; i += 1) {
    const randomIndex = Math.floor(Math.random() * allCards.length);
    selected.push(createBattleUnit(allCards[randomIndex], "enemy", i));
  }
  return selected;
}

/**
 * 基礎ダメージ計算式:
 * max(5, floor((攻撃側ATK - 防御側DEF * 0.5) * 属性倍率 * スキル倍率))
 */
export function calculateDamage(
  attacker,
  defender,
  skillMultiplier = 1.0,
  ignoreDef = false
) {
  const effectiveAtk = attacker.hasAtkBuff
    ? attacker.card.atk * 1.3
    : attacker.card.atk;
  const effectiveDef = ignoreDef ? 0 : defender.card.def;
  const elementMult = getElementMultiplier(
    attacker.card.element,
    defender.card.element
  );

  const rawDamage =
    (effectiveAtk - effectiveDef * 0.5) * elementMult * skillMultiplier;
  const finalDamage = Math.max(5, Math.floor(rawDamage));

  return {
    damage: finalDamage,
    elementMult,
    usedBuff: attacker.hasAtkBuff,
  };
}

/**
 * CPUの行動を1手決定する
 * 生存カードからランダムで1枚選び、CTが0ならスキル優先、CT中なら通常攻撃
 */
function decideCpuAction(enemyUnits, playerUnits) {
  const aliveEnemies = enemyUnits.filter((u) => u.currentHp > 0);
  const alivePlayers = playerUnits.filter((u) => u.currentHp > 0);

  const actor =
    aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)];
  const target =
    alivePlayers[Math.floor(Math.random() * alivePlayers.length)];
  const actionType = actor.currentCooldown === 0 ? "skill" : "attack";

  return {
    actorUid: actor.uid,
    actionType,
    targetUid: target ? target.uid : null,
  };
}

function formatElementNote(mult) {
  if (mult > 1.0) return "【効果抜群!】";
  if (mult < 1.0) return "【いまひとつ...】";
  return "";
}

/**
 * 1ターン分の戦闘処理を実行し、更新後の状態とログ・勝敗を返す
 */
export function executeBattleTurn({
  playerUnits,
  enemyUnits,
  playerAction,
  turnNumber,
}) {
  const nextPlayers = playerUnits.map((u) => ({ ...u }));
  const nextEnemies = enemyUnits.map((u) => ({ ...u }));
  const turnLogs = [`--- 第 ${turnNumber} ターン ---`];

  const cpuAction = decideCpuAction(nextEnemies, nextPlayers);

  const pActorInit = nextPlayers.find((u) => u.uid === playerAction.actorUid);
  const eActorInit = nextEnemies.find((u) => u.uid === cpuAction.actorUid);

  // 行動順決定: SPDが高い方が先攻（同値はプレイヤー先攻）
  const playerFirst =
    (pActorInit?.card.spd ?? 0) >= (eActorInit?.card.spd ?? 0);

  const steps = playerFirst
    ? [
        { side: "player", action: playerAction },
        { side: "enemy", action: cpuAction },
      ]
    : [
        { side: "enemy", action: cpuAction },
        { side: "player", action: playerAction },
      ];

  for (const step of steps) {
    const allies = step.side === "player" ? nextPlayers : nextEnemies;
    const opponents = step.side === "player" ? nextEnemies : nextPlayers;
    const sidePrefix = step.side === "player" ? "[自軍]" : "[相手]";

    const actor = allies.find((u) => u.uid === step.action.actorUid);
    if (!actor) continue;

    // 細部ルール1: 先攻の攻撃で後攻カードが倒れた場合は行動不能としてスキップ
    if (actor.currentHp <= 0) {
      turnLogs.push(
        `${sidePrefix} ${actor.card.name} は戦闘不能のため行動できなかった！`
      );
      continue;
    }

    const aliveOpponents = opponents.filter((u) => u.currentHp > 0);
    if (aliveOpponents.length === 0) {
      break;
    }

    let target = opponents.find((u) => u.uid === step.action.targetUid);
    if (!target || target.currentHp <= 0) {
      target = aliveOpponents[0];
    }

    if (step.action.actionType === "attack") {
      const { damage, elementMult, usedBuff } = calculateDamage(
        actor,
        target,
        1.0,
        false
      );
      target.currentHp = Math.max(0, target.currentHp - damage);
      if (usedBuff) {
        actor.hasAtkBuff = false;
      }

      const buffNote = usedBuff ? "(ATK1.3倍消費)" : "";
      const elemNote = formatElementNote(elementMult);
      const koNote =
        target.currentHp === 0 ? ` → ${target.card.name} は倒れた！` : "";

      turnLogs.push(
        `${sidePrefix} ${actor.card.name} の通常攻撃！ ${target.card.name} に ${damage} ダメージ${buffNote}${elemNote}${koNote}`
      );
    } else if (step.action.actionType === "skill") {
      const skillType = actor.card.skill_type;
      const skillName = actor.card.skill_name;

      if (skillType === "heavy_attack") {
        const { damage, elementMult, usedBuff } = calculateDamage(
          actor,
          target,
          1.5,
          false
        );
        target.currentHp = Math.max(0, target.currentHp - damage);
        if (usedBuff) {
          actor.hasAtkBuff = false;
        }

        const buffNote = usedBuff ? "(ATK1.3倍消費)" : "";
        const elemNote = formatElementNote(elementMult);
        const koNote =
          target.currentHp === 0 ? ` → ${target.card.name} は倒れた！` : "";

        turnLogs.push(
          `${sidePrefix} ${actor.card.name} のスキル「${skillName}」！ ${target.card.name} に ${damage} ダメージ${buffNote}${elemNote}${koNote}`
        );
      } else if (skillType === "pierce") {
        const { damage, elementMult, usedBuff } = calculateDamage(
          actor,
          target,
          1.0,
          true
        );
        target.currentHp = Math.max(0, target.currentHp - damage);
        if (usedBuff) {
          actor.hasAtkBuff = false;
        }

        const buffNote = usedBuff ? "(ATK1.3倍消費)" : "";
        const elemNote = formatElementNote(elementMult);
        const koNote =
          target.currentHp === 0 ? ` → ${target.card.name} は倒れた！` : "";

        turnLogs.push(
          `${sidePrefix} ${actor.card.name} のスキル「${skillName}」(防御貫通)！ ${target.card.name} に ${damage} ダメージ${buffNote}${elemNote}${koNote}`
        );
      } else if (skillType === "buff_atk") {
        actor.hasAtkBuff = true;
        turnLogs.push(
          `${sidePrefix} ${actor.card.name} のスキル「${skillName}」！ 次の攻撃1回のATKが1.3倍になる！`
        );
      } else if (skillType === "heal") {
        const healAmount = Math.floor(actor.maxHp * 0.3);
        const prevHp = actor.currentHp;
        actor.currentHp = Math.min(actor.maxHp, actor.currentHp + healAmount);
        const actualHeal = actor.currentHp - prevHp;
        turnLogs.push(
          `${sidePrefix} ${actor.card.name} のスキル「${skillName}」！ 自身のHPが ${actualHeal} 回復した！`
        );
      }

      // スキル使用後にクールタイムを設定
      actor.currentCooldown = actor.card.skill_cooldown;
    }

    // ステップごとの全滅判定
    const allEnemiesDefeated = nextEnemies.every((u) => u.currentHp <= 0);
    const allPlayersDefeated = nextPlayers.every((u) => u.currentHp <= 0);
    if (allEnemiesDefeated) {
      turnLogs.push("相手チームが全滅した！ プレイヤーの勝利！");
      return {
        playerUnits: nextPlayers,
        enemyUnits: nextEnemies,
        logs: turnLogs,
        winner: "player",
      };
    }
    if (allPlayersDefeated) {
      turnLogs.push("自軍チームが全滅した... プレイヤーの敗北...");
      return {
        playerUnits: nextPlayers,
        enemyUnits: nextEnemies,
        logs: turnLogs,
        winner: "enemy",
      };
    }
  }

  // 細部ルール3: ターン終了時に生存カード全員の残りCTを1減少（下限0）
  for (const unit of nextPlayers) {
    if (unit.currentHp > 0 && unit.currentCooldown > 0) {
      unit.currentCooldown = Math.max(0, unit.currentCooldown - 1);
    }
  }
  for (const unit of nextEnemies) {
    if (unit.currentHp > 0 && unit.currentCooldown > 0) {
      unit.currentCooldown = Math.max(0, unit.currentCooldown - 1);
    }
  }

  return {
    playerUnits: nextPlayers,
    enemyUnits: nextEnemies,
    logs: turnLogs,
    winner: null,
  };
}