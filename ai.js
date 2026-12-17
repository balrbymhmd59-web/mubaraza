/* ==========================================================================
   ai.js — عقل الخصم (الكمبيوتر)
   --------------------------------------------------------------------------
   الخصم بيلعب بنفس القواعد اللي بتلعب بيها إنت، وما بيغشّ:
   بيشوف أوراقه هو وأوراقك اللي على الملعب بس.

   طريقة تفكيره:
     1) يستدعي أقوى مخلوق عنده (هجوم أو دفاع حسب موقفه).
     2) يلعب تعويذة واحدة لو فيه تعويذة مفيدة (قتل، ضرر، شفاء، تقوية، سحب).
     3) يقاتل لو حاله أحسن منك، ويدافع لو حاله أوحش.

   كل الدوال هنا بتنادي على "المحرّك" E (game.js) بأساليب محايدة للجانب،
   عشان نفس الكود يشتغل لو حبيت تخلي الكمبيوتر يلعب ضد نفسه.
   ========================================================================== */

const AI = (function () {
  const PAUSE = 700; // مدة الانتظار بين حركات الخصم بالمللي ثانية (عشان تشوف اللي بيحصل)

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /** مقياس قوة الجانب: مجموع هجوم مخلوقاته + نقاط حياته. */
  function strength(E, side) {
    const field = E.field(side);
    const atk = field.reduce((sum, c) => sum + c.atk, 0);
    return atk + E.lp(side) / 8;
  }

  /** أعلى قيمة هجوم في ملعب جانب معيّن (صفر لو الملعب فاضي). */
  function strongestAtk(E, side) {
    return E.field(side).reduce((max, c) => Math.max(max, c.atk), 0);
  }

  /** القيمة اللي بيتصدّى بيها المخلوق: هجومه لو مهاجم، دفاعه لو مدافع. */
  function defenceValue(card) {
    return card.position === 'defence' ? card.def : card.atk;
  }

  /**
   * اختيار وضع الاستدعاء.
   * لو الخصم متقدم أو ملعبك فاضي: هجوم. لو متأخر: دفاع لو دفاع المخلوق أعلى.
   */
  function choosePosition(E, me, foe, card) {
    const behind = strength(E, me) < strength(E, foe);
    const threatened = strongestAtk(E, foe) > card.atk;
    if (behind && threatened && card.def >= card.atk) return 'defence';
    return 'attack';
  }

  /** أقوى مخلوق في اليد (بالمجموع، عشان ياخد أكبر ورقة متاحة). */
  function bestCreature(cards) {
    return cards
      .filter((c) => c.type === 'creature')
      .sort((a, b) => b.atk + b.def - (a.atk + a.def))[0];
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
        // لو الضرر ده بيخلص المباراة، دي أحسن ورقة في الإيد.
        if (foeLP <= value) return { card, score: 100 };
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
        // يستاهل يقتل مخلوق كبير أو حيطة كبيرة.
        const worthIt = threat.atk >= 1300 || threat.def >= 1600;
        return { card, target: threat, score: worthIt ? 10 : 1 };
      }
      case 'buff_atk': {
        const attacker = myField.slice().sort((a, b) => b.atk - a.atk)[0];
        if (!attacker) return { card, score: 0 };
        const foeTop = strongestAtk(E, foe);
        // التقوية مفيدة لو بتخلي مخلوقنا يعدّي أقوى مخلوق عندك.
        const flips = attacker.atk <= foeTop && attacker.atk + value > foeTop;
        return { card, target: attacker, score: flips ? 8 : 4 };
      }
      case 'buff_def': {
        const weakest = myField.slice().sort((a, b) => a.def - b.def)[0];
        if (!weakest) return { card, score: 0 };
        const foeTop = strongestAtk(E, foe);
        const saves = weakest.def <= foeTop && weakest.def + value > foeTop;
        return { card, target: weakest, score: saves ? 6 : 2 };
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

    // المخلوقات اللي نقدر نكسرها من غير ما نخسر مخلوقنا.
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
    const myField = E.field(me);

    for (const creature of myField) {
      if (stopped()) return;

      if (!ahead && creature.position === 'attack' && !creature.hasAttacked) {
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
    }

    if (stopped()) return;
    await sleep(PAUSE / 2);
    if (stopped()) return;
    E.endTurn(me);
  }

  return { takeTurn, strength, chooseAttack, chooseSpell };
})();
