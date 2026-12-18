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
  taunt_guard: "防御＆挑発 (DEF2倍/2T)",
};

export function getElementMultiplier(attackerElement, defenderElement) {
  const relation = ELEMENT_ADVANTAGE[attackerElement];
  if (!relation) return 1.0;
  if (relation.strong === defenderElement) return 1.5;
  if (relation.weak === defenderElement) return 0.75;
  return 1.0;
}

/**
 * 自分対象スキル（敵ターゲット不要）かどうかを判定する
 */
export function isSelfTargetSkillType(skillType) {
  return (
    skillType === "heal" ||
    skillType === "buff_atk" ||
    skillType === "taunt_guard"
  );
}

/**
 * 指定チーム内で現在挑発状態（生存かつ残りターン > 0）のユニットを返す
 */
export function getActiveTauntUnit(units) {
  return units.find((u) => u.currentHp > 0 && u.tauntGuardTurns > 0) || null;
}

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
    tauntGuardTurns: 0,
  };
}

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
 * 基礎ダメージ計算:
 * - buff_atk中: ATK 1.3倍
 * - taunt_guard中: DEF 2.0倍（ただし ignoreDef=true の場合は上昇分も含めて DEF=0）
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
  const baseDef =
    defender.tauntGuardTurns > 0 ? defender.card.def * 2.0 : defender.card.def;
  const effectiveDef = ignoreDef ? 0 : baseDef;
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

function decideCpuAction(enemyUnits, playerUnits) {
  const aliveEnemies = enemyUnits.filter((u) => u.currentHp > 0);
  const alivePlayers = playerUnits.filter((u) => u.currentHp > 0);

  const actor = aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)];
  const actionType = actor.currentCooldown === 0 ? "skill" : "attack";

  const forcedTarget = getActiveTauntUnit(playerUnits);
  const target =
    forcedTarget ||
    alivePlayers[Math.floor(Math.random() * alivePlayers.length)];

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

export function buildTurnActionQueue({
  playerUnits,
  enemyUnits,
  playerAction,
}) {
  const cpuAction = decideCpuAction(enemyUnits, playerUnits);

  const pActorInit = playerUnits.find((u) => u.uid === playerAction.actorUid);
  const eActorInit = enemyUnits.find((u) => u.uid === cpuAction.actorUid);

  const playerFirst =
    (pActorInit?.card.spd ?? 0) >= (eActorInit?.card.spd ?? 0);

  return playerFirst
    ? [
        { side: "player", action: playerAction },
        { side: "enemy", action: cpuAction },
      ]
    : [
        { side: "enemy", action: cpuAction },
        { side: "player", action: playerAction },
      ];
}

export function executeSingleStep({ playerUnits, enemyUnits, step }) {
  const nextPlayers = playerUnits.map((u) => ({ ...u }));
  const nextEnemies = enemyUnits.map((u) => ({ ...u }));

  const allies = step.side === "player" ? nextPlayers : nextEnemies;
  const opponents = step.side === "player" ? nextEnemies : nextPlayers;
  const sidePrefix = step.side === "player" ? "[自軍]" : "[相手]";

  const actor = allies.find((u) => u.uid === step.action.actorUid);
  if (!actor) {
    return {
      playerUnits: nextPlayers,
      enemyUnits: nextEnemies,
      log: null,
      winner: null,
      effect: null,
    };
  }

  if (actor.currentHp <= 0) {
    return {
      playerUnits: nextPlayers,
      enemyUnits: nextEnemies,
      log: `${sidePrefix} ${actor.card.name} は戦闘不能のため行動できなかった！`,
      winner: null,
      effect: null,
    };
  }

  const aliveOpponents = opponents.filter((u) => u.currentHp > 0);
  if (aliveOpponents.length === 0) {
    return {
      playerUnits: nextPlayers,
      enemyUnits: nextEnemies,
      log: null,
      winner: step.side === "player" ? "player" : "enemy",
      effect: null,
    };
  }

  // 相手チームに挑発中のユニットがいる場合、攻撃行動のターゲットを強制上書き
  const activeTaunter = getActiveTauntUnit(opponents);
  let target = activeTaunter || opponents.find((u) => u.uid === step.action.targetUid);
  if (!target || target.currentHp <= 0) {
    target = aliveOpponents[0];
  }

  let log = "";
  let effect = null;

  if (step.action.actionType === "attack") {
    const { damage, elementMult, usedBuff } = calculateDamage(
      actor,
      target,
      1.0,
      false
    );
    target.currentHp = Math.max(0, target.currentHp - damage);
    if (target.currentHp === 0) {
      target.tauntGuardTurns = 0;
    }
    if (usedBuff) {
      actor.hasAtkBuff = false;
    }

    const tauntNote = activeTaunter ? "(挑発により対象強制)" : "";
    const buffNote = usedBuff ? "(ATK1.3倍消費)" : "";
    const elemNote = formatElementNote(elementMult);
    const koNote =
      target.currentHp === 0 ? ` → ${target.card.name} は倒れた！` : "";

    log = `${sidePrefix} ${actor.card.name} の通常攻撃！ ${target.card.name} に ${damage} ダメージ${tauntNote}${buffNote}${elemNote}${koNote}`;
    effect = {
      actorUid: actor.uid,
      actorSide: step.side,
      targetUid: target.uid,
      type: "slash",
      popupText: `-${damage}${elementMult > 1 ? "!" : ""}`,
      isPositive: false,
    };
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
      if (target.currentHp === 0) {
        target.tauntGuardTurns = 0;
      }
      if (usedBuff) {
        actor.hasAtkBuff = false;
      }

      const tauntNote = activeTaunter ? "(挑発により対象強制)" : "";
      const buffNote = usedBuff ? "(ATK1.3倍消費)" : "";
      const elemNote = formatElementNote(elementMult);
      const koNote =
        target.currentHp === 0 ? ` → ${target.card.name} は倒れた！` : "";

      log = `${sidePrefix} ${actor.card.name} のスキル「${skillName}」！ ${target.card.name} に ${damage} ダメージ${tauntNote}${buffNote}${elemNote}${koNote}`;
      effect = {
        actorUid: actor.uid,
        actorSide: step.side,
        targetUid: target.uid,
        type: "heavy_slash",
        popupText: `-${damage}!!`,
        isPositive: false,
      };
    } else if (skillType === "pierce") {
      const { damage, elementMult, usedBuff } = calculateDamage(
        actor,
        target,
        1.0,
        true
      );
      target.currentHp = Math.max(0, target.currentHp - damage);
      if (target.currentHp === 0) {
        target.tauntGuardTurns = 0;
      }
      if (usedBuff) {
        actor.hasAtkBuff = false;
      }

      const tauntNote = activeTaunter ? "(挑発により対象強制)" : "";
      const buffNote = usedBuff ? "(ATK1.3倍消費)" : "";
      const elemNote = formatElementNote(elementMult);
      const koNote =
        target.currentHp === 0 ? ` → ${target.card.name} は倒れた！` : "";

      log = `${sidePrefix} ${actor.card.name} のスキル「${skillName}」(防御貫通)！ ${target.card.name} に ${damage} ダメージ${tauntNote}${buffNote}${elemNote}${koNote}`;
      effect = {
        actorUid: actor.uid,
        actorSide: step.side,
        targetUid: target.uid,
        type: "pierce",
        popupText: `-${damage} 貫通`,
        isPositive: false,
      };
    } else if (skillType === "buff_atk") {
      actor.hasAtkBuff = true;
      log = `${sidePrefix} ${actor.card.name} のスキル「${skillName}」！ 次の攻撃1回のATKが1.3倍になる！`;
      effect = {
        actorUid: actor.uid,
        actorSide: step.side,
        targetUid: actor.uid,
        type: "buff",
        popupText: "ATK 1.3倍!",
        isPositive: true,
      };
    } else if (skillType === "heal") {
      const healAmount = Math.floor(actor.maxHp * 0.3);
      const prevHp = actor.currentHp;
      actor.currentHp = Math.min(actor.maxHp, actor.currentHp + healAmount);
      const actualHeal = actor.currentHp - prevHp;
      log = `${sidePrefix} ${actor.card.name} のスキル「${skillName}」！ 自身のHPが ${actualHeal} 回復した！`;
      effect = {
        actorUid: actor.uid,
        actorSide: step.side,
        targetUid: actor.uid,
        type: "heal",
        popupText: `+${actualHeal}`,
        isPositive: true,
      };
    } else if (skillType === "taunt_guard") {
      // 同一チーム内の複数挑発は後発で上書き（最大1体）
      for (const ally of allies) {
        ally.tauntGuardTurns = 0;
      }
      // 発動ターンを含め2ターン持続（ターン終了時に-1される）
      actor.tauntGuardTurns = 2;
      log = `${sidePrefix} ${actor.card.name} のスキル「${skillName}」！ DEFが2倍になり、敵全体を2ターン挑発した！`;
      effect = {
        actorUid: actor.uid,
        actorSide: step.side,
        targetUid: actor.uid,
        type: "taunt_guard",
        popupText: "DEF2倍＆挑発!",
        isPositive: true,
      };
    }

    actor.currentCooldown = actor.card.skill_cooldown;
  }

  let winner = null;
  if (nextEnemies.every((u) => u.currentHp <= 0)) {
    winner = "player";
  } else if (nextPlayers.every((u) => u.currentHp <= 0)) {
    winner = "enemy";
  }

  return {
    playerUnits: nextPlayers,
    enemyUnits: nextEnemies,
    log,
    winner,
    effect,
  };
}

/**
 * ターン終了時の状態更新:
 * - 生存カード全員の残りCTを1減少（下限0）
 * - 生存カードの防御＆挑発残りターンを1減少（下限0）
 */
export function applyEndOfTurnEffects({ playerUnits, enemyUnits }) {
  const tickUnit = (unit) => {
    if (unit.currentHp <= 0) {
      return { ...unit, tauntGuardTurns: 0 };
    }
    return {
      ...unit,
      currentCooldown: Math.max(0, unit.currentCooldown - 1),
      tauntGuardTurns: Math.max(0, unit.tauntGuardTurns - 1),
    };
  };

  return {
    playerUnits: playerUnits.map(tickUnit),
    enemyUnits: enemyUnits.map(tickUnit),
  };
}