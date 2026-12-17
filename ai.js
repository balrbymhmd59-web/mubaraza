/* ==========================================================================
   ai.js — عقل الخصم (الكمبيوتر)
   --------------------------------------------------------------------------
   الخصم بيلعب بنفس القواعد وبيرتب أولوياته كده:
     1) قدرة البطل لو مفيدة.
     2) قدرات المخلوقات اللي بتحسم حاجة (قتل مخلوق، شفاء، سحب).
     3) الأوراق: يشيل خطر، ينزل مخلوق على المنحنى، يحط فخ بالباقي.
     4) الهجوم: يقتل مخلوق من غير ما يخسر اللي بيضرب، وإلا يضرب البطل.
     5) ينهي الدور.
   كل القرارات من بيانات اللعبة (cards.js)، فلو غيّرت الأرقام الخصم بيتعامل معاها.
   ========================================================================== */

const AI = (function () {
  const PAUSE = 650;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const creatureTarget = (card, side) => ({ type: 'creature', card: card, side: side });
  const heroTarget = (side) => ({ type: 'hero', side: side });

  /** أعلى قيمة هجوم في ملعب جانب. */
  function topAtk(E, side) {
    return E.board(side).reduce((max, c) => Math.max(max, c.atk), 0);
  }

  /* ----------------------------- قدرة البطل ----------------------------- */

  async function usePower(E, me, foe) {
    if (!E.canUsePower(me)) return false;
    const power = E.hero(me).power;

    if (power.kind === 'summon') {
      if (E.board(me).length >= RULES.boardLimit) return false;
      E.useHeroPower(me, null);
      await sleep(PAUSE);
      return true;
    }

    if (power.kind === 'damage') {
      const killable = E.board(foe).filter((c) => c.hp <= power.value).sort((a, b) => b.atk - a.atk)[0];
      if (killable) {
        E.useHeroPower(me, creatureTarget(killable, foe));
        await sleep(PAUSE);
        return true;
      }
      if (E.hero(foe).hp <= power.value) {
        E.useHeroPower(me, heroTarget(foe));
        await sleep(PAUSE);
        return true;
      }
    }
    return false;
  }

  /* --------------------------- قدرات المخلوقات --------------------------- */

  function skillPlan(E, me, foe, card) {
    const skill = card.skill;
    if (!skill || card.silenced) return null;
    const foeBoard = E.board(foe);

    switch (skill.kind) {
      case 'damage': {
        const kill = foeBoard.filter((c) => c.hp <= skill.value).sort((a, b) => b.atk - a.atk)[0];
        if (kill) return creatureTarget(kill, foe);
        return null;
      }
      case 'heal': {
        const hurt = E.board(me).filter((c) => c.hp < c.maxHp).sort((a, b) => (a.hp - a.maxHp) - (b.hp - b.maxHp))[0];
        if (hurt) return creatureTarget(hurt, me);
        if (E.hero(me).hp <= E.hero(me).maxHp - skill.value) return heroTarget(me);
        return null;
      }
      case 'buff': {
        const best = E.board(me).filter((c) => c !== card).sort((a, b) => b.atk - a.atk)[0];
        return best ? creatureTarget(best, me) : null;
      }
      case 'draw':
        return E.hand(me).length <= 6 ? heroTarget(me) : null;
      case 'sacrifice':
        return E.hero(me).hp <= 14 ? heroTarget(me) : null;
      default:
        return null;
    }
  }

  async function useSkills(E, me, foe) {
    let used = 0;
    for (const card of E.board(me).slice()) {
      if (used >= 2) break;
      if (!E.canUseSkill(me, card)) continue;
      const target = skillPlan(E, me, foe, card);
      if (!target) continue;
      E.useSkill(me, card, target);
      used += 1;
      await sleep(PAUSE / 1.5);
    }
  }

  /* ---------------------------- تقييم الأوراق ---------------------------- */

  function scoreCard(E, me, foe, card) {
    const foeBoard = E.board(foe);
    const myBoard = E.board(me);

    if (card.type === 'creature') {
      // المخلوقات الأغلى أقوى: نفضّلها، والمخلوقات الرخيصة تملأ المنحنى
      return 4 + card.cost;
    }

    if (card.type === 'counter') {
      // فخ بالباقي، وأولوية لو الخصم عنده مخلوقات كبيرة
      return topAtk(E, foe) >= 4 ? 6 : 2;
    }

    const v = card.spell.value;
    switch (card.spell.kind) {
      case 'damageTarget': {
        const killable = foeBoard.filter((c) => c.hp <= v).sort((a, b) => b.atk - a.atk)[0];
        if (killable) return 10 + killable.atk;
        if (E.hero(foe).hp <= v) return 20;
        return 0;
      }
      case 'destroy':
        return foeBoard.length ? 11 : 0;
      case 'storm':
        return foeBoard.length >= 2 ? 12 : 0;
      case 'silence': {
        const good = foeBoard.find((c) => (c.skill && !c.silenced) || c.keywords.length);
        return good ? 8 : 0;
      }
      case 'shield':
        return myBoard.length ? 5 : 0;
      case 'healHero':
        return E.hero(me).hp <= 18 ? 7 : 0;
      case 'draw':
        return E.hand(me).length <= 4 ? 6 : 0;
      default:
        return 0;
    }
  }

  function spellTarget(E, me, foe, card) {
    const foeBoard = E.board(foe);
    const myBoard = E.board(me);
    const v = card.spell.value;

    switch (card.spell.kind) {
      case 'damageTarget': {
        const killable = foeBoard.filter((c) => c.hp <= v).sort((a, b) => b.atk - a.atk)[0];
        if (killable) return creatureTarget(killable, foe);
        return heroTarget(foe);
      }
      case 'destroy':
        return foeBoard.length ? creatureTarget(foeBoard.slice().sort((a, b) => b.atk - a.atk)[0], foe) : null;
      case 'silence': {
        const good = foeBoard.filter((c) => (c.skill && !c.silenced) || c.keywords.length)
          .sort((a, b) => b.atk - a.atk)[0];
        return good ? creatureTarget(good, foe) : null;
      }
      case 'shield': {
        const best = myBoard.slice().sort((a, b) => b.atk - a.atk)[0];
        return best ? creatureTarget(best, me) : null;
      }
      default:
        return null;
    }
  }

  /** يختار أحسن ورقة تنفع تتلعب دلوقتي. */
  function chooseCard(E, me, foe) {
    let best = null;
    let bestScore = 0;
    for (const card of E.hand(me)) {
      if (!E.canPlay(me, card)) continue;
      const score = scoreCard(E, me, foe, card);
      if (score > bestScore) {
        const target = card.type === 'spell' ? spellTarget(E, me, foe, card) : null;
        if (card.type === 'spell' && card.spell.kind === 'damageTarget' && !target) continue;
        bestScore = score;
        best = { card: card, target: target };
      }
    }
    return best;
  }

  /* ------------------------------ الهجوم ------------------------------- */

  function chooseAttack(E, me, foe, creature) {
    const foeBoard = E.board(foe);
    if (!foeBoard.length) return heroTarget(foe);

    let best = null;
    let bestScore = -1;

    foeBoard.forEach(function (t) {
      const kills = creature.atk >= t.hp;
      const dies = t.atk >= creature.hp;
      let score = 0;
      if (kills && !dies) score = 10 + t.atk + t.cost;
      else if (kills && dies) score = 4 + t.cost;
      else if (!kills && !dies) score = 2;
      else score = 0;

      if (E.hasKeyword(creature, 'vampirism') && kills) score += 2;
      if (E.hasKeyword(creature, 'cleave') && foeBoard.length >= 2) score += 1;
      if (score > bestScore) { bestScore = score; best = t; }
    });

    if (bestScore >= 4) return creatureTarget(best, foe);
    return heroTarget(foe);
  }

  async function attackAll(E, me, foe) {
    // لو نقدر نخلص البطل، كل الهجمات على وشه
    const totalAtk = E.board(me).reduce((s, c) => s + (E.canAttack(me, c) ? c.atk : 0), 0);
    const goFace = totalAtk >= E.hero(foe).hp;

    for (const creature of E.board(me).slice()) {
      if (E.isOver()) return;
      if (!E.canAttack(me, creature)) continue;
      const target = goFace ? heroTarget(foe) : chooseAttack(E, me, foe, creature);
      E.attack(me, creature, target);
      await sleep(PAUSE);
    }
  }

  /* ------------------------------ الدور ------------------------------- */

  async function takeTurn(E, side) {
    const me = side || 'opp';
    const foe = me === 'opp' ? 'me' : 'opp';
    const gen = E.state.gen;
    const stopped = () => E.state.gen !== gen || E.isOver();

    await sleep(PAUSE);
    if (stopped()) return;

    await usePower(E, me, foe);
    if (stopped()) return;

    await useSkills(E, me, foe);
    if (stopped()) return;

    // الأوراق: نلعب لحد ما المانا تخلص أو مفيش ورقة مفيدة
    for (let i = 0; i < 8; i++) {
      if (stopped()) return;
      const choice = chooseCard(E, me, foe);
      if (!choice) break;
      E.playCard(me, choice.card, choice.target);
      await sleep(PAUSE / 1.5);
    }

    if (stopped()) return;
    await attackAll(E, me, foe);

    if (stopped()) return;
    await sleep(PAUSE / 2);
    if (stopped()) return;
    E.endTurn(me);
  }

  return { takeTurn, chooseAttack, chooseCard, scoreCard };
})();
