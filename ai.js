/* ==========================================================================
   ai.js — عقل الخصم (الكمبيوتر)
   --------------------------------------------------------------------------
   الخصم بيلعب بنفس القواعد اللي بتلعب بيها إنت، وما بيغشّ: بيشوف أوراقه هو
   وأوراقك اللي على الملعب بس.

   طريقة تفكيره:
     1) يستدعي أقوى مخلوق عنده، وبيختار الوضع حسب قدرته وموقفه.
     2) يلعب تعويذة واحدة لو فيه تعويذة ليها لازمة دلوقتي.
     3) يقاتل لو حاله أحسن منك، ويدافع لو حاله أوحش.

   القدرات: كل قدرة ليها وزن بسيط هنا (ABILITIES) عشان الخصم يعرف قيمة
   أوراقه، والوزن ده بيأثر على قرار الاستدعاء والهجوم والتعاويذ.
   ========================================================================== */

const AI = (function () {
  const PAUSE = 700; // مدة الانتظار بين حركات الخصم بالمللي ثانية

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* قيمة تقديرية لكل قدرة، بتتضاف لقوة الجانب ولاختيار الوضع. */
  const ABILITY_VALUE = {
    reviveOnce: 700,       // بيرجع تاني، فصعب يتشال
    stalwart: 450,         // بيهجم وبيتصدّى بدفاعه
    onAttackDamage: 250,   // ضرر مضمون مع كل هجوم
    growOnKill: 200,       // بيكبر مع كل قتل
    onDestroyDamage: 200,  // ضرر حتى لو اتشال
    onDestroyHeal: 200,
    returnToHand: 250,     // مش بيتشال خلاص
    rush: 150,             // بيأثر في نفس الدور
    onSummonDamage: 150,
    drawOnSummon: 150,
    drawSpellOnSummon: 150
  };

  function abilityBonus(card) {
    const ab = card.ability;
    return ab ? (ABILITY_VALUE[ab.kind] || 0) : 0;
  }

  /** مقياس قوة الجانب: هجوم مخلوقاته + قيم قدراتهم + نقاط حياته. */
  function strength(E, side) {
    const field = E.field(side);
    const atk = field.reduce((sum, c) => sum + c.atk, 0);
    const abilities = field.reduce((sum, c) => sum + abilityBonus(c), 0);
    return atk + abilities / 4 + E.lp(side) / 8;
  }

  /** أعلى قيمة هجوم في ملعب جانب معيّن (صفر لو الملعب فاضي). */
  function strongestAtk(E, side) {
    return E.field(side).reduce((max, c) => Math.max(max, c.atk), 0);
  }

  /** القيمة اللي بيتصدّى بيها المخلوق — نفس حساب المحرّك بالظبط. */
  function defenceValue(card) {
    if (card.ability && card.ability.kind === 'stalwart') return Math.max(card.atk, card.def);
    return card.position === 'defence' ? card.def : card.atk;
  }

  /**
   * اختيار وضع الاستدعاء.
   * - قدرة «دفاعه دايماً» أو «يهجم فورًا»: هجوم دايماً.
   * - لو متأخر ومهدَّد ومخلوقه دفاعه أعلى: دفاع.
   */
  function choosePosition(E, me, foe, card) {
    const kind = card.ability ? card.ability.kind : null;
    if (kind === 'stalwart' || kind === 'rush') return 'attack';

    const behind = strength(E, me) < strength(E, foe);
    const threatened = strongestAtk(E, foe) > card.atk;
    if (behind && threatened && card.def >= card.atk) return 'defence';
    return 'attack';
  }

  /** أقوى مخلوق في اليد (هجوم + دفاع + قيمة قدرته). */
  function bestCreature(cards) {
    return cards
      .filter((c) => c.type === 'creature')
      .sort((a, b) => (b.atk + b.def + abilityBonus(b) / 4) - (a.atk + a.def + abilityBonus(a) / 4))[0];
  }

  /**
   * تقييم التعاويذ: بترجّع {card, target, score}.
   * الدرجة الأعلى = التعويذة الأنسب دلوقتي. أقل من 3 يعني مش مستحقة.
   */
  function evaluateSpell(E, me, foe, card) {
    const myField = E.field(me);
    const foeField = E.field(foe);
    const myLP = E.lp(me);
    const foeLP = E.lp(foe);
    const kind = card.spell.kind;
    const value = card.spell.value;

    switch (kind) {
      case 'damage': {
        if (foeLP <= value) return { card, score: 100 };          // ضربة قاضية
        if (foeLP <= 2000) return { card, score: 7 };
        return { card, score: 3 };
      }
      case 'heal': {
        if (myLP <= 1500) return { card, score: 9 };
        if (myLP <= 2500) return { card, score: 5 };
        return { card, score: 0 };
      }
      case 'destroy': {
        const threat = foeField.slice().sort((a, b) => b.atk - a.atk)[0];
        if (!threat) return { card, score: 0 };
        const worthIt = threat.atk >= 1300 || threat.def >= 1600 || abilityBonus(threat) > 300;
        return { card, target: threat, score: worthIt ? 10 : 1 };
      }
      case 'extraAttack': {
        // محتاجة مخلوق جاهز يهجم — وبتساوي أكتر لو ملعب الخصم فاضي.
        const ready = myField.filter((c) => E.canAttack(me, c));
        if (!ready.length) return { card, score: 0 };
        const attacker = ready.sort((a, b) => b.atk - a.atk)[0];
        if (foeField.length === 0) return { card, target: attacker, score: 9 };
        const killable = foeField.filter((c) => attacker.atk > defenceValue(c)).length;
        return { card, target: attacker, score: killable >= 2 ? 8 : 5 };
      }
      case 'immune': {
        // تنفع لو أفضل مخلوق عندي هيتشال بسهولة.
        const best = myField.slice().sort((a, b) => (b.atk + abilityBonus(b)) - (a.atk + abilityBonus(a)))[0];
        if (!best) return { card, score: 0 };
        const doomed = strongestAtk(E, foe) >= defenceValue(best);
        const valuable = best.atk >= 1400 || abilityBonus(best) >= 450;
        return { card, target: best, score: doomed && valuable ? 8 : (valuable ? 4 : 1) };
      }
      case 'draw': {
        return { card, score: E.hand(me).length <= 3 ? 5 : 1 };
      }
      default:
        return { card, score: 0 };
    }
  }

  /** يختار أفضل تعويذة من اليد، أو null. */
  function chooseSpell(E, me, foe) {
    const scored = E.hand(me)
      .filter((c) => c.type === 'spell')
      .map((card) => evaluateSpell(E, me, foe, card))
      .sort((a, b) => b.score - a.score);
    const best = scored[0];
    return best && best.score >= 3 ? best : null;
  }

  /**
   * اختيار هدف الهجوم لمخلوق واحد.
   * بترجّع {type:'direct'} أو {type:'creature', target} أو null (مش هيهجم).
   */
  function chooseAttack(E, me, foe, attacker) {
    const foeField = E.field(foe);
    if (foeField.length === 0) return { type: 'direct' };

    const winnable = foeField.filter((c) => attacker.atk > defenceValue(c));
    if (winnable.length === 0) return null;

    // نفضّل نقتل أخطر حاجة نقدر عليها.
    const target = winnable.sort((a, b) => b.atk - a.atk)[0];
    return { type: 'creature', target };
  }

  /**
   * دور الكمبيوتر كامل.
   * E: المحرّك، side: الجانب اللي بيلعب (افتراضيًا 'opp').
   */
  async function takeTurn(E, side) {
    const me = side || 'opp';
    const foe = me === 'opp' ? 'me' : 'opp';
    const gen = E.state.gen;   // رقم المباراة الحالية

    // لو اللاعب بدأ مباراة جديدة في النص، العقل القديم يسكت.
    const stopped = () => E.state.gen !== gen || E.isOver();

    await sleep(PAUSE);
    if (stopped()) return;

    // ---------------------------- 1) الاستدعاء ----------------------------
    if (E.canSummon(me) && !stopped()) {
      const card = bestCreature(E.hand(me));
      if (card && E.field(me).length < RULES.fieldLimit) {
        E.summon(me, card, choosePosition(E, me, foe, card));
        await sleep(PAUSE);
      }
    }

    // ----------------------------- 2) التعاويذ ----------------------------
    if (E.canCast(me) && !stopped()) {
      const pick = chooseSpell(E, me, foe);
      if (pick) {
        E.castSpell(me, pick.card, pick.target || null);
        await sleep(PAUSE);
      }
    }

    // ------------------------- 3) القتال أو الدفاع ------------------------
    const ahead = strength(E, me) >= strength(E, foe);
    const myField = E.field(me).slice();

    for (const creature of myField) {
      if (stopped()) return;

      const kind = creature.ability ? creature.ability.kind : null;
      const staysToFight = kind === 'stalwart' || kind === 'rush';

      if (!ahead && creature.position === 'attack' && !creature.hasAttacked && !staysToFight) {
        // متأخر؟ يحوّل مخلوقاته لوضع الدفاع بدل ما يهجم ويخسرهم.
        if (E.changePosition(me, creature, 'defence')) {
          await sleep(PAUSE / 2);
          continue;
        }
      }

      if (creature.position !== 'attack') continue;

      const plan = chooseAttack(E, me, foe, creature);
      if (!plan) continue;

      if (plan.type === 'direct') {
        E.attack(me, creature, null);
      } else {
        E.attack(me, creature, plan.target);
      }
      await sleep(PAUSE);

      // «سيف النور» بتخلي المخلوق يهجم تاني — نستغل الفرصة لو لسه قادر.
      if (!stopped() && E.canAttack(me, creature)) {
        const again = chooseAttack(E, me, foe, creature);
        if (again) {
          if (again.type === 'direct') E.attack(me, creature, null);
          else E.attack(me, creature, again.target);
          await sleep(PAUSE);
        }
      }
    }

    if (stopped()) return;
    await sleep(PAUSE / 2);
    if (stopped()) return;
    E.endTurn(me);
  }

  return { takeTurn, strength, chooseAttack, chooseSpell, abilityBonus };
})();
