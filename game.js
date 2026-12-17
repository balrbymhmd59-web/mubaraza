/* ==========================================================================
   game.js — محرّك المبارزة (الجزء الأول: القواعد)
   --------------------------------------------------------------------------
   الجزء التاني تحت: الواجهة والرسم والتفاعل.

   المحرّك بيشتغل على جانبين: 'me' (اللاعب) و 'opp' (الكمبيوتر).
   كل دالة بتتحقق الأول، بعدين تعدّل الحالة، بعدين ترسم.
   عقل الخصم في ai.js بينادي على نفس الدوال، فمفيش قواعد خاصة بيه.

   ترتيب الضرر والتدمير:
     damageAny → damageCreature → destroyCreature (وبتشغّل «إحياء» والفخاخ)
   ========================================================================== */

const Engine = (function () {
  /* ------------------------------- الحالة ------------------------------- */
  const state = {
    gen: 0,
    turn: 'me',
    turnNumber: 1,
    over: false,
    winner: null,
    busy: false,
    players: {
      me:  { hero: null, mana: 0, maxMana: 0, deck: [], hand: [], board: [], counters: [], powerUsed: false },
      opp: { hero: null, mana: 0, maxMana: 0, deck: [], hand: [], board: [], counters: [], powerUsed: false }
    },
    log: []
  };

  let uidSeq = 1;
  const other = (side) => (side === 'me' ? 'opp' : 'me');
  const who = (side) => (side === 'me' ? 'إنت' : 'الكمبيوتر');

  /* ------------------------------ أدوات ------------------------------- */

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** نسخة قابلة للعب من الورقة (بحالتها الخاصة). */
  function makeCard(id) {
    const def = CARDS[id] || TOKENS[id];
    const card = {
      uid: 'c' + (uidSeq++),
      id: id,
      name: def.name,
      type: def.type,
      cost: def.cost || 0,
      art: def.art,
      img: def.img,
      atk: def.atk || 0,
      hp: def.hp || 0,
      maxHp: def.hp || 0,
      keywords: (def.keywords || []).slice(),
      skill: def.skill ? Object.assign({}, def.skill) : null,
      spell: def.spell ? Object.assign({}, def.spell) : null,
      counter: def.counter ? Object.assign({}, def.counter) : null,
      token: !!def.token,
      // حالة أثناء اللعب
      hasAttacked: false,
      summonedTurn: 0,
      skillUsedTurn: 0,
      silenced: false,
      shieldUp: (def.keywords || []).indexOf('shield') !== -1,
      resurrected: false
    };
    return card;
  }

  function buildDeck() {
    return shuffle(DECK_BLUEPRINT.map(makeCard));
  }

  function log(text, side) {
    state.log.push({ text: text, side: side || 'sys' });
    if (typeof UI !== 'undefined') UI.renderLog();
  }

  /* ------------------------- استعلامات للواجهة ------------------------- */

  const hero = (side) => state.players[side].hero;
  const board = (side) => state.players[side].board;
  const hand = (side) => state.players[side].hand;
  const counters = (side) => state.players[side].counters;
  const mana = (side) => state.players[side].mana;
  const maxMana = (side) => state.players[side].maxMana;
  const deckCount = (side) => state.players[side].deck.length;
  const isOver = () => state.over;
  const currentTurn = () => state.turn;

  /** هل الورقة تنفع تتلعب دلوقتي؟ */
  function canPlay(side, card) {
    if (state.over || state.turn !== side) return false;
    if (!card || state.players[side].hand.indexOf(card) === -1) return false;
    if (state.players[side].mana < card.cost) return false;
    if (card.type === 'creature' && board(side).length >= RULES.boardLimit) return false;
    if (card.type === 'counter' && counters(side).length >= RULES.counterLimit) return false;
    return true;
  }

  /** هل المخلوق يقدر يهجم؟ (المستدعى بيتعب دور) */
  function canAttack(side, card) {
    if (state.over || state.turn !== side) return false;
    if (!card || board(side).indexOf(card) === -1) return false;
    if (card.hasAttacked) return false;
    if (card.summonedTurn === state.turnNumber) return false;
    return true;
  }

  /** هل قدرة المخلوق متاحة؟ */
  function canUseSkill(side, card) {
    if (state.over || state.turn !== side) return false;
    if (!card || !card.skill || card.silenced) return false;
    if (board(side).indexOf(card) === -1) return false;
    if (card.skillUsedTurn === state.turnNumber) return false;
    if (state.players[side].mana < card.skill.cost) return false;
    return true;
  }

  const canUsePower = (side) =>
    !state.over && state.turn === side && !state.players[side].powerUsed &&
    state.players[side].mana >= hero(side).power.cost;

  /* ------------------------------- المانا ------------------------------ */

  function spendMana(side, amount) {
    state.players[side].mana = Math.max(0, state.players[side].mana - amount);
  }

  /* ------------------------------ الضرر ------------------------------- */

  /** ضرر على أي هدف: {type:'creature', card, side} أو {type:'hero', side}. */
  function damageAny(target, amount, sourceSide) {
    if (!target || amount <= 0 || state.over) return 0;
    if (target.type === 'hero') {
      damageHero(target.side, amount);
      return amount;
    }
    return damageCreature(target.side, target.card, amount, sourceSide);
  }

  function damageHero(side, amount) {
    const h = hero(side);
    h.hp = Math.max(0, h.hp - amount);
    if (typeof UI !== 'undefined') UI.floatNumber(side, -amount);
    if (h.hp <= 0) finish(other(side));
  }

  /**
   * ضرر على مخلوق، مع مراعاة «درع» و«حارس الموت».
   * بترجّع الضرر اللي اتطبّق فعلاً (مهم لـ«امتصاص»).
   */
  function damageCreature(side, card, amount, sourceSide) {
    if (!card || board(side).indexOf(card) === -1) return 0;

    if (card.shieldUp) {
      card.shieldUp = false;
      log(`${who(side)}: درع ${card.name} امتص الضربة.`, side);
      return 0;
    }

    // فخ «حارس الموت»: يمنع ضربة قاتلة مرة واحدة
    const guard = counters(side).find((c) => c && c.counter && c.counter.trigger === 'lethal');
    if (guard && amount >= card.hp) {
      fireCounter(side, guard, `${card.name} كان هيموت`);
      card.hp = 1;
      log(`${who(side)}: ${card.name} فضل عايش بـ1 حياة (فخ).`, side);
      return 0;
    }

    card.hp -= amount;
    if (typeof UI !== 'undefined') UI.floatCreature(card, -amount);
    if (card.hp <= 0) destroyCreature(side, card);
    return amount;
  }

  /** تدمير مخلوق (بيشغّل «إحياء»). */
  function destroyCreature(side, card) {
    const p = state.players[side];
    const index = p.board.indexOf(card);
    if (index === -1) return 'none';

    if (card.keywords.indexOf('resurrect') !== -1 && !card.resurrected) {
      card.resurrected = true;
      card.hp = 1;
      card.shieldUp = false;
      card.silenced = false;
      log(`${who(side)}: ${card.name} يرجع للملعب بـ1 حياة (إحياء).`, side);
      return 'resurrected';
    }

    p.board.splice(index, 1);
    log(`${who(side)}: ${card.name} اتدمّر.`, side);
    return 'destroyed';
  }

  /* ------------------------------- الفخاخ ------------------------------ */

  /** تشغيل فخ: بيتشال من منطقة الفخاخ وبينفّذ تأثيره. */
  function fireCounter(side, counter, reason) {
    const p = state.players[side];
    const i = p.counters.indexOf(counter);
    if (i === -1) return;
    p.counters.splice(i, 1);
    log(`${who(side)}: فخ «${counter.name}» اشتغل — ${reason}.`, side);
    if (typeof UI !== 'undefined') UI.flashCounter(counter.name);
  }

  /** هل عند الخصم فخ بيشتغل على الهجوم على البطل؟ */
  function triggerAttackHeroCounter(defenderSide, attackerCard) {
    const trap = counters(defenderSide).find((c) => c && c.counter && c.counter.trigger === 'attackHero');
    if (!trap) return false;
    fireCounter(defenderSide, trap, `${attackerCard.name} هجم على البطل`);
    damageCreature(other(defenderSide), attackerCard, trap.counter.value, defenderSide);
    return true;
  }

  /** هل عند الخصم فخ بيلغي التعويذة؟ */
  function triggerSpellCounter(casterSide, spellCard) {
    const defender = other(casterSide);
    const trap = counters(defender).find((c) => c && c.counter && c.counter.trigger === 'enemySpell');
    if (!trap) return false;
    fireCounter(defender, trap, `تعويذة «${spellCard.name}» اتلغت`);
    return true;
  }

  /* ------------------------------ السحب ------------------------------- */

  function draw(side, count) {
    const p = state.players[side];
    let drawn = 0;
    for (let i = 0; i < (count || 1); i++) {
      if (p.deck.length === 0) {
        log(`${who(side)}: مفيش أوراق — ${RULES.fatigue} ضرر إجهاد.`, side);
        damageHero(side, RULES.fatigue);
        continue;
      }
      const card = p.deck.pop();
      if (p.hand.length >= RULES.handLimit) {
        log(`${who(side)}: إيده مليانة، الورقة اتحرقت.`, side);
        continue;
      }
      p.hand.push(card);
      drawn += 1;
    }
    return drawn;
  }

  /* --------------------------- لعب الأوراق ---------------------------- */

  /**
   * لعب ورقة من اليد.
   * target (اختياري): {type:'creature', card, side} أو {type:'hero', side}.
   */
  function playCard(side, card, target) {
    if (!canPlay(side, card)) return false;
    const p = state.players[side];
    const foeSide = other(side);

    // التحقق من الهدف قبل ما نصرف المانا
    if (card.type === 'spell') {
      const kind = card.spell.kind;
      const needsCreature = (kind === 'shield');
      const needsEnemyCreature = (kind === 'destroy' || kind === 'silence');
      if (needsCreature && (!target || target.type !== 'creature' || target.side !== side)) return false;
      if (needsEnemyCreature && (!target || target.type !== 'creature' || target.side !== foeSide)) return false;
      if (kind === 'damageTarget' && !target) return false;
    }

    p.hand.splice(p.hand.indexOf(card), 1);
    spendMana(side, card.cost);

    if (card.type === 'creature') {
      card.summonedTurn = state.turnNumber;
      p.board.push(card);
      log(`${who(side)}: نزّل ${card.name} (${card.atk}/${card.hp}) بـ${card.cost} مانا.`, side);
      if (typeof UI !== 'undefined') UI.render();
      return true;
    }

    if (card.type === 'counter') {
      p.counters.push(card);
      log(`${who(side)}: حطّ فخ على وشه لتحت.`, side);
      if (typeof UI !== 'undefined') UI.render();
      return true;
    }

    // ----------------------------- تعويذة -----------------------------
    if (triggerSpellCounter(side, card)) {
      if (typeof UI !== 'undefined') UI.render();
      return true;
    }

    resolveSpell(side, card, target);
    if (typeof UI !== 'undefined') UI.render();
    return true;
  }

  function resolveSpell(side, card, target) {
    const foeSide = other(side);
    const kind = card.spell.kind;
    const value = card.spell.value;

    switch (kind) {
      case 'damageTarget':
        log(`${who(side)}: «${card.name}» — ${value} ضرر.`, side);
        damageAny(target, value, side);
        break;
      case 'healHero':
        hero(side).hp = Math.min(hero(side).maxHp, hero(side).hp + value);
        log(`${who(side)}: «${card.name}» — استرجاع ${value} حياة.`, side);
        if (typeof UI !== 'undefined') UI.floatNumber(side, value);
        break;
      case 'shield':
        target.card.shieldUp = true;
        if (target.card.keywords.indexOf('shield') === -1) target.card.keywords.push('shield');
        log(`${who(side)}: «${card.name}» على ${target.card.name}.`, side);
        break;
      case 'draw': {
        const n = draw(side, value);
        log(`${who(side)}: «${card.name}» — سحب ${n} ورقة.`, side);
        break;
      }
      case 'storm': {
        const targets = board(foeSide).slice();
        log(`${who(side)}: «${card.name}» — ${value} ضرر لكل مخلوقات الخصم.`, side);
        targets.forEach((c) => damageCreature(foeSide, c, value, side));
        break;
      }
      case 'destroy':
        log(`${who(side)}: «${card.name}» يدمّر ${target.card.name}.`, side);
        destroyCreature(foeSide, target.card);
        break;
      case 'silence':
        silenceCreature(target.card);
        log(`${who(side)}: «${card.name}» على ${target.card.name}.`, side);
        break;
      default:
        break;
    }
  }

  /** إلغاء قدرات المخلوق وكلماته المفتاحية. */
  function silenceCreature(card) {
    card.silenced = true;
    card.keywords = [];
    card.shieldUp = false;
  }

  /* ----------------------------- الهجوم ------------------------------- */

  /**
   * هجوم مخلوق على مخلوق أو على البطل.
   * target: {type:'creature', card, side} أو {type:'hero', side}.
   */
  function attack(side, attacker, target) {
    if (!canAttack(side, attacker)) return false;
    if (!target) return false;

    const foeSide = other(side);
    attacker.hasAttacked = true;

    // ------------------------- هجوم على البطل -------------------------
    if (target.type === 'hero') {
      if (target.side !== foeSide) return false;
      const trapped = triggerAttackHeroCounter(foeSide, attacker);
      if (board(side).indexOf(attacker) === -1) {
        // مات من الفخ قبل ما يضرب
        if (typeof UI !== 'undefined') UI.render();
        return true;
      }
      log(`${who(side)}: ${attacker.name} يهجم على البطل — ${attacker.atk} ضرر${trapped ? ' (فخ)' : ''}.`, side);
      damageHero(foeSide, attacker.atk);
      if (hasKeyword(attacker, 'vampirism')) {
        hero(side).hp = Math.min(hero(side).maxHp, hero(side).hp + attacker.atk);
        log(`${who(side)}: امتصاص — استرجاع ${attacker.atk} حياة.`, side);
      }
      if (typeof UI !== 'undefined') UI.render();
      return true;
    }

    // ----------------------- هجوم على مخلوق ------------------------
    const defender = target.card;
    if (target.side !== foeSide || board(foeSide).indexOf(defender) === -1) return false;

    const defenderBoard = board(foeSide);
    const index = defenderBoard.indexOf(defender);
    const dmgToDefender = attacker.atk;
    const dmgToAttacker = defender.atk;

    log(`${who(side)}: ${attacker.name} (${attacker.atk}/${attacker.hp}) يهجم على ${defender.name} (${defender.atk}/${defender.hp}).`, side);

    // «اختراق»: ضرر للمخلوقين اللي جنب الهدف
    if (hasKeyword(attacker, 'cleave')) {
      const neighbours = [defenderBoard[index - 1], defenderBoard[index + 1]].filter(Boolean);
      neighbours.forEach((n) => {
        log(`${who(side)}: اختراق — ${attacker.name} يضرب ${n.name} كمان.`, side);
        damageCreature(foeSide, n, attacker.atk, side);
      });
    }

    const appliedToDefender = damageCreature(foeSide, defender, dmgToDefender, side);
    damageCreature(side, attacker, dmgToAttacker, foeSide);

    if (hasKeyword(attacker, 'vampirism') && appliedToDefender > 0) {
      hero(side).hp = Math.min(hero(side).maxHp, hero(side).hp + appliedToDefender);
      log(`${who(side)}: امتصاص — استرجاع ${appliedToDefender} حياة.`, side);
    }

    // «صمت»: بيلغي قدرات اللي بيضربه
    if (hasKeyword(attacker, 'silence') && board(foeSide).indexOf(defender) !== -1) {
      silenceCreature(defender);
      log(`${who(side)}: صمت — قدرات ${defender.name} اتلغت.`, side);
    }

    if (typeof UI !== 'undefined') UI.render();
    return true;
  }

  /** هل المخلوق عنده كلمة مفتاحية شغالة؟ */
  function hasKeyword(card, key) {
    return !card.silenced && card.keywords.indexOf(key) !== -1;
  }

  /* ------------------------ قدرات المخلوقات --------------------------- */

  function useSkill(side, card, target) {
    if (!canUseSkill(side, card)) return false;
    const skill = card.skill;
    const foeSide = other(side);

    // تحقق من الهدف
    if (skill.kind === 'damage' && (!target || target.type !== 'creature')) return false;
    if (skill.kind === 'buff' && (!target || target.type !== 'creature' || target.side !== side || target.card === card)) return false;
    if (skill.kind === 'heal' && !target) return false;

    spendMana(side, skill.cost);
    card.skillUsedTurn = state.turnNumber;

    switch (skill.kind) {
      case 'damage':
        log(`${who(side)}: ${card.name} — «${skill.name}» ${skill.value} ضرر على ${target.card.name}.`, side);
        damageAny(target, skill.value, side);
        break;
      case 'heal':
        if (target.type === 'hero') {
          const h = hero(target.side);
          h.hp = Math.min(h.maxHp, h.hp + skill.value);
          if (typeof UI !== 'undefined') UI.floatNumber(target.side, skill.value);
        } else {
          target.card.hp = Math.min(target.card.maxHp, target.card.hp + skill.value);
          if (typeof UI !== 'undefined') UI.floatCreature(target.card, skill.value);
        }
        log(`${who(side)}: ${card.name} — «${skill.name}» استرجاع ${skill.value} حياة.`, side);
        break;
      case 'buff':
        target.card.atk += skill.value || 0;
        target.card.hp += skill.value2 || 0;
        target.card.maxHp += skill.value2 || 0;
        log(`${who(side)}: ${card.name} — «${skill.name}» على ${target.card.name} (+${skill.value || 0}/+${skill.value2 || 0}).`, side);
        break;
      case 'draw': {
        const n = draw(side, skill.value);
        log(`${who(side)}: ${card.name} — «${skill.name}» سحب ${n} ورقة.`, side);
        break;
      }
      case 'sacrifice': {
        const h = hero(side);
        h.hp = Math.min(h.maxHp, h.hp + skill.value);
        log(`${who(side)}: ${card.name} اتضحّى بيه — استرجاع ${skill.value} حياة.`, side);
        destroyCreature(side, card);
        if (typeof UI !== 'undefined') UI.floatNumber(side, skill.value);
        break;
      }
      default:
        break;
    }

    if (typeof UI !== 'undefined') UI.render();
    return true;
  }

  /* -------------------------- قدرة البطل ----------------------------- */

  function useHeroPower(side, target) {
    if (!canUsePower(side)) return false;
    const power = hero(side).power;
    const foeSide = other(side);

    if (power.kind === 'damage' && !target) return false;
    if (power.kind === 'summon' && board(side).length >= RULES.boardLimit) return false;

    spendMana(side, power.cost);
    state.players[side].powerUsed = true;

    if (power.kind === 'damage') {
      log(`${who(side)}: قدرة البطل «${power.name}» — ${power.value} ضرر.`, side);
      damageAny(target, power.value, side);
    } else if (power.kind === 'summon') {
      const token = makeCard(power.tokenId);
      token.summonedTurn = state.turnNumber;
      board(side).push(token);
      log(`${who(side)}: قدرة البطل «${power.name}» — نزّل ${token.name}.`, side);
    }

    if (typeof UI !== 'undefined') UI.render();
    return true;
  }

  /* ---------------------------- الأدوار ------------------------------- */

  function beginTurn(side) {
    if (state.over) return;
    const p = state.players[side];
    state.turn = side;
    p.maxMana = Math.min(RULES.maxMana, p.maxMana + 1);
    p.mana = p.maxMana;
    p.powerUsed = false;
    p.board.forEach((c) => { c.hasAttacked = false; });
    p.counters.forEach((c) => { /* الفخاخ بتفضل زي ما هي */ });

    log(`— دور ${who(side)} (${p.mana} مانا) —`, 'sys');
    draw(side, RULES.drawPerTurn);
    if (state.over) {
      if (typeof UI !== 'undefined') UI.render();
      return;
    }

    if (typeof UI !== 'undefined') UI.render();

    if (side === 'opp' && !state.over) {
      state.busy = true;
      if (typeof UI !== 'undefined') UI.render();
      setTimeout(function () { AI.takeTurn(Engine, 'opp'); }, 600);
    } else {
      state.busy = false;
    }
  }

  function endTurn(side) {
    if (state.over || state.turn !== side) return false;
    state.turnNumber += 1;
    beginTurn(other(side));
    return true;
  }

  function finish(winner) {
    if (state.over) return;
    state.over = true;
    state.winner = winner;
    log(winner === 'me' ? '🎉 كسبت المبارزة!' : '💀 خسرت المبارزة.', winner);
    if (typeof UI !== 'undefined') UI.showResult(winner);
  }

  /* ------------------------------ البدء ------------------------------ */

  function start() {
    state.gen += 1;
    state.turn = 'me';
    state.turnNumber = 1;
    state.over = false;
    state.winner = null;
    state.busy = false;
    state.log = [];

    ['me', 'opp'].forEach(function (side) {
      const p = state.players[side];
      p.hero = { name: HEROES[side].name, art: HEROES[side].art, img: HEROES[side].img, hp: RULES.heroHp, maxHp: RULES.heroHp, power: Object.assign({}, HEROES[side].power) };
      p.mana = 0;
      p.maxMana = 0;
      p.deck = buildDeck();
      p.hand = [];
      p.board = [];
      p.counters = [];
      p.powerUsed = false;
    });

    draw('me', RULES.handStartMe);
    draw('opp', RULES.handStartOpp);

    log('بدأت المبارزة! عندك 30 حياة ومانا بتزيد كل دور.', 'sys');
    beginTurn('me');
  }

  /* --------------------------- الواجهة العامة --------------------------- */

  return {
    state: state,
    other: other,
    who: who,
    hero: hero,
    board: board,
    hand: hand,
    counters: counters,
    mana: mana,
    maxMana: maxMana,
    deckCount: deckCount,
    isOver: isOver,
    currentTurn: currentTurn,
    canPlay: canPlay,
    canAttack: canAttack,
    canUseSkill: canUseSkill,
    canUsePower: canUsePower,
    hasKeyword: hasKeyword,
    playCard: playCard,
    attack: attack,
    useSkill: useSkill,
    useHeroPower: useHeroPower,
    endTurn: endTurn,
    start: start,
    log: log
  };
})();

/* ==========================================================================
   الجزء الثاني: الواجهة
   --------------------------------------------------------------------------
   كل الرسم من الحالة (state). أي حركة بتمر على المحرّك، والمحرّك بينادي
   UI.render() بعدها. مفيش تعديل مباشر على الـ DOM من برّه.
   ========================================================================== */

const UI = (function () {
  const el = {};
  let selection = null;   // {kind:'hand'|'board', card}
  let pending = null;     // {kind, card, attacker, need}
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  /* ------------------------------ أدوات ------------------------------- */

  function toast(text) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1900);
  }

  function flashCounter(name) {
    toast('الفخ اشتغل: ' + name);
  }

  function floater(targetEl, text, kind) {
    if (!targetEl) return;
    const r = targetEl.getBoundingClientRect();
    const a = el.app.getBoundingClientRect();
    const div = document.createElement('div');
    div.className = 'floater' + (kind === 'heal' ? ' heal' : '');
    div.textContent = text;
    div.style.left = Math.round(r.left - a.left + r.width / 2 - 12) + 'px';
    div.style.top = Math.round(r.top - a.top - 4) + 'px';
    el.fx.appendChild(div);
    setTimeout(() => div.remove(), 1100);
  }

  function floatNumber(side, amount) {
    const row = side === 'me' ? el.myHero : el.oppHero;
    floater(row, (amount > 0 ? '+' : '') + amount, amount > 0 ? 'heal' : 'dmg');
  }

  function floatCreature(card, amount) {
    const node = document.querySelector('[data-uid="' + card.uid + '"]');
    floater(node, (amount > 0 ? '+' : '') + amount, amount > 0 ? 'heal' : 'dmg');
  }

  /* ----------------------------- رسم ورقة ----------------------------- */

  function keywordLine(card) {
    if (card.silenced) return 'مصمت';
    if (card.skill) return card.skill.name + ' (' + card.skill.cost + ')';
    if (card.keywords.length) return card.keywords.map((k) => KEYWORDS[k].name).join(' · ');
    return '';
  }

  /* ------------------------------------------------------------------------
     صورة الورقة.
     بتبني غلاف (artwrap) جواه إيموجي بديل + صورة الورقة الحقيقية.
     الصورة بتتحمّل lazy وبتظهر بتلاشي لما تجهز، والمكان محجوز من الـ CSS
     (الغلاف absolute جوه الورقة) فما فيش أي إزاحة في الملعب أو اليد.
     لو الورقة لسه ما لهاش صورة، الإيموجي بيفضل ظاهر لوحده.
     ------------------------------------------------------------------------ */
  function artImage(imgFile, emoji, cls) {
    const wrap = document.createElement('span');
    wrap.className = 'artwrap ' + cls;

    const ph = document.createElement('span');
    ph.className = 'artph';
    ph.textContent = emoji || '';
    wrap.appendChild(ph);

    if (imgFile) {
      const img = document.createElement('img');
      img.className = 'artimg';
      img.src = 'art/' + imgFile;
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('load', function () { wrap.classList.add('loaded'); });
      wrap.appendChild(img);
    }
    return wrap;
  }

  function buildBoardCard(card, side) {
    const div = document.createElement('div');
    div.className = 'bcard' + (card.silenced ? ' silenced' : '');
    div.dataset.uid = card.uid;
    div.setAttribute('role', 'button');

    if (selectedCard() === card) div.classList.add('selected');
    if (isTargetable(side)) div.classList.add('targetable');
    if (side === 'me' && Engine.canAttack('me', card)) div.classList.add('can-attack');
    if (side === 'me' && Engine.canUseSkill('me', card)) div.classList.add('has-skill');

    const top = document.createElement('div');
    top.className = 'bcard-top';
    const atk = document.createElement('span');
    atk.className = 'atk';
    atk.textContent = card.atk;
    const hp = document.createElement('span');
    hp.className = 'hp' + (card.hp < card.maxHp ? ' hurt' : '');
    hp.textContent = card.hp;
    top.appendChild(atk);
    top.appendChild(hp);
    div.appendChild(top);

    div.appendChild(artImage(card.img, card.art, 'bcard-art'));

    const name = document.createElement('div');
    name.className = 'bcard-name';
    name.textContent = card.name;
    div.appendChild(name);

    const kw = document.createElement('div');
    kw.className = 'bcard-kw';
    kw.textContent = keywordLine(card);
    div.appendChild(kw);

    if (card.shieldUp) {
      const shield = document.createElement('span');
      shield.className = 'bcard-shield';
      shield.textContent = '🛡️';
      div.appendChild(shield);
    }

    div.setAttribute('aria-label', card.name + '، هجوم ' + card.atk + '، حياة ' + card.hp + (card.skill ? '، قدرة ' + card.skill.name : ''));
    return div;
  }

  function buildHandCard(card) {
    const playable = Engine.canPlay('me', card);
    const div = document.createElement('div');
    div.className = 'hcard type-' + card.type + (playable ? ' playable' : '') + (selectedCard() === card ? ' selected' : '');
    div.dataset.uid = card.uid;
    div.setAttribute('role', 'button');

    const cost = document.createElement('span');
    cost.className = 'hcost';
    cost.textContent = card.cost;
    div.appendChild(cost);

    div.appendChild(artImage(card.img, card.art, 'hart'));

    const name = document.createElement('div');
    name.className = 'hname';
    name.textContent = card.name;
    div.appendChild(name);

    const line = document.createElement('div');
    line.className = 'hline';
    if (card.type === 'creature') line.textContent = keywordLine(card) || 'مخلوق';
    else if (card.type === 'counter') line.textContent = card.counter.text;
    else line.textContent = card.spell.text;
    div.appendChild(line);

    if (card.type === 'creature') {
      const stats = document.createElement('div');
      stats.className = 'hstats';
      const a = document.createElement('span');
      a.className = 'atk';
      a.textContent = card.atk;
      const h = document.createElement('span');
      h.className = 'hp';
      h.textContent = card.hp;
      stats.appendChild(a);
      stats.appendChild(h);
      div.appendChild(stats);
    }

    div.setAttribute('aria-label', card.name + '، تكلفة ' + card.cost);
    return div;
  }

  function buildTrap(card, side) {
    const div = document.createElement('div');
    div.className = 'trap' + (side === 'me' ? ' mine' : '');
    div.dataset.trapUid = card.uid;
    if (side === 'me') {
      div.textContent = '';
      div.appendChild(artImage(card.img, '🂠', 'trap-thumb'));
      const label = document.createElement('span');
      label.textContent = card.name;
      div.appendChild(label);
      div.title = card.counter.text;
    } else {
      div.textContent = '🂠 فخ';
    }
    return div;
  }

  /* ---------------------------- حالة الاختيار -------------------------- */

  function selectedCard() {
    return selection ? selection.card : null;
  }

  /** هل ده جايبه الهدف دلوقتي؟ */
  function isTargetable(side) {
    if (!pending) return false;
    const need = pending.need;
    if (need === 'enemyCreature') return side === 'opp';
    if (need === 'myCreature') return side === 'me';
    if (need === 'anyCreature' || need === 'any') return true;
    return false;
  }

  function heroTargetable(side) {
    if (!pending) return false;
    if (pending.need !== 'any' && pending.need !== 'hero') return false;
    if (pending.kind === 'spell' || pending.kind === 'power') return side === 'opp';
    if (pending.kind === 'skill') return true;
    return false;
  }

  /* ------------------------------ الرسم ------------------------------ */

  function renderHero(side) {
    const p = Engine.state.players[side];
    const row = side === 'me' ? el.myHero : el.oppHero;
    const pct = Math.max(0, Math.min(100, (p.hero.hp / p.hero.maxHp) * 100));

    const heroArt = row.querySelector('.hero-art');
    heroArt.textContent = '';
    heroArt.appendChild(artImage(p.hero.img, p.hero.art, 'hero-avatar'));
    row.querySelector('.hero-name').textContent = p.hero.name;
    row.querySelector('.hp-num').textContent = p.hero.hp;
    const bar = row.querySelector('.hpbar');
    bar.classList.toggle('low', pct <= 35);
    bar.querySelector('i').style.width = pct + '%';
    const handPile = row.querySelector('.pile-hand');
    if (handPile) handPile.textContent = '🖐️ ' + p.hand.length;
    const deckPile = row.querySelector('.pile-deck');
    if (deckPile) deckPile.textContent = '🂠 ' + p.deck.length;

    // حبات المانا
    const pips = row.querySelector('.mana-pips');
    pips.textContent = '';
    for (let i = 0; i < p.maxMana; i++) {
      const pip = document.createElement('span');
      pip.className = 'pip' + (i < p.mana ? ' full' : '');
      pips.appendChild(pip);
    }
    if (p.maxMana === 0) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      pips.appendChild(pip);
    }

    row.classList.toggle('targetable-hero', heroTargetable(side));
  }

  function renderBoards() {
    ['me', 'opp'].forEach(function (side) {
      const wrap = side === 'me' ? el.myBoard : el.oppBoard;
      wrap.textContent = '';
      const cards = Engine.board(side);
      for (let i = 0; i < RULES.boardLimit; i++) {
        const slot = document.createElement('div');
        slot.className = 'bslot';
        if (cards[i]) slot.appendChild(buildBoardCard(cards[i], side));
        else slot.classList.add('empty');
        wrap.appendChild(slot);
      }

      const cwrap = side === 'me' ? el.myCounters : el.oppCounters;
      cwrap.textContent = '';
      Engine.counters(side).forEach(function (card) {
        cwrap.appendChild(buildTrap(card, side));
      });
      for (let i = Engine.counters(side).length; i < RULES.counterLimit; i++) {
        const empty = document.createElement('div');
        empty.className = 'trap empty';
        empty.textContent = '—';
        cwrap.appendChild(empty);
      }
    });
  }

  function renderHand() {
    el.hand.textContent = '';
    Engine.hand('me').forEach(function (card) {
      el.hand.appendChild(buildHandCard(card));
    });
  }

  function renderStatus() {
    const over = Engine.isOver();
    const myTurn = Engine.currentTurn() === 'me';
    el.turnPill.textContent = over ? 'انتهت' : (myTurn ? 'دورك' : 'دور الخصم');
    el.turnPill.classList.toggle('opp', !myTurn);
    const last = Engine.state.log[Engine.state.log.length - 1];
    el.ticker.textContent = last ? last.text : 'ابدأ المبارزة';
    el.endTurnBtn.disabled = !myTurn || over;

    // زر قدرة البطل
    const power = Engine.hero('me').power;
    el.powerBtn.textContent = power.name + ' (' + power.cost + ')';
    el.powerBtn.disabled = !Engine.canUsePower('me');
    el.powerBtn.classList.toggle('ready', Engine.canUsePower('me'));
  }

  function button(label, cls, onClick, disabled) {
    const b = document.createElement('button');
    b.className = 'btn ' + (cls || '');
    b.textContent = label;
    b.disabled = !!disabled;
    b.addEventListener('click', onClick);
    return b;
  }

  function cardInfoLine(bar, card) {
    const info = document.createElement('div');
    info.className = 'card-info';
    const strong = document.createElement('b');
    strong.textContent = card.name + ' (' + card.cost + ' مانا): ';
    info.appendChild(strong);
    const parts = [];
    if (card.type === 'creature') {
      parts.push('مخلوق ' + card.atk + '/' + card.hp);
      if (card.keywords.length) parts.push(card.keywords.map((k) => KEYWORDS[k].name + ' — ' + KEYWORDS[k].text).join(' '));
      if (card.skill) parts.push('قدرة «' + card.skill.name + '»: ' + card.skill.text);
    } else if (card.type === 'spell') {
      parts.push(card.spell.text);
    } else {
      parts.push('فخ: ' + card.counter.text);
    }
    info.appendChild(document.createTextNode(parts.join(' • ')));
    bar.appendChild(info);
  }

  function renderActions() {
    const bar = el.actions;
    bar.textContent = '';
    const over = Engine.isOver();
    const myTurn = Engine.currentTurn() === 'me';

    if (over) {
      bar.appendChild(button('مبارزة جديدة', 'primary', function () { newGame(); }));
      return;
    }

    if (!myTurn) {
      const hint = document.createElement('div');
      hint.className = 'hint';
      hint.textContent = 'الكمبيوتر بيلعب… استنى دورك.';
      bar.appendChild(hint);
      return;
    }

    // في وضع اختيار هدف
    if (pending) {
      const hint = document.createElement('div');
      hint.className = 'hint';
      const names = { enemyCreature: 'اختار مخلوق من الخصم.', myCreature: 'اختار مخلوق من مخلوقاتك.', anyCreature: 'اختار مخلوق.', any: 'اختار مخلوق أو بطل الخصم.', hero: 'اختار بطل.' };
      hint.textContent = names[pending.need] || 'اختار هدف.';
      bar.appendChild(hint);
      bar.appendChild(button('إلغاء', 'ghost', function () { pending = null; render(); }));
      return;
    }

    if (selection && selection.kind === 'hand') {
      const card = selection.card;
      cardInfoLine(bar, card);

      const playable = Engine.canPlay('me', card);
      let need = null;
      if (card.type === 'spell') {
        const k = card.spell.kind;
        if (k === 'shield') need = 'myCreature';
        else if (k === 'destroy' || k === 'silence') need = 'enemyCreature';
        else if (k === 'damageTarget') need = 'any';
      }

      bar.appendChild(button('لعب (' + card.cost + ' مانا)', 'primary', function () {
        if (need) {
          pending = { kind: 'spell', card: card, need: need };
          selection = null;
          render();
        } else if (Engine.playCard('me', card, null)) {
          selection = null;
          render();
        }
      }, !playable));

      if (!playable) {
        const why = document.createElement('div');
        why.className = 'hint';
        why.textContent = Engine.mana('me') < card.cost
          ? 'مانا مش كفاية (' + Engine.mana('me') + '/' + card.cost + ').'
          : (card.type === 'creature' ? 'ملعبك مليان (4 مخلوقات).' : 'عندك فخاخ كفاية (2).');
        bar.appendChild(why);
      }

      bar.appendChild(button('إلغاء', 'ghost', function () { selection = null; render(); }));
      return;
    }

    if (selection && selection.kind === 'board') {
      const card = selection.card;
      const mine = Engine.board('me').indexOf(card) !== -1;

      if (!mine) {
        toast('ده مخلوق الخصم.');
        selection = null;
        render();
        return;
      }

      cardInfoLine(bar, card);

      bar.appendChild(button('هجوم', 'danger', function () {
        pending = { kind: 'attack', attacker: card, need: 'any' };
        selection = null;
        render();
      }, !Engine.canAttack('me', card)));

      if (card.skill && !card.silenced) {
        bar.appendChild(button(card.skill.name + ' (' + card.skill.cost + ')', '', function () {
          const k = card.skill.kind;
          let need = 'anyCreature';
          if (k === 'buff') need = 'myCreature';
          if (k === 'heal') need = 'any';
          if (k === 'damage') need = 'anyCreature';
          if (k === 'draw' || k === 'sacrifice') {
            if (Engine.useSkill('me', card, k === 'sacrifice' ? null : { type: 'hero', side: 'me' })) { selection = null; }
            render();
            return;
          }
          pending = { kind: 'skill', card: card, need: need };
          selection = null;
          render();
        }, !Engine.canUseSkill('me', card)));
      }

      bar.appendChild(button('إلغاء', 'ghost', function () { selection = null; render(); }));
      return;
    }

    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = 'دوس على ورقة في إيدك عشان تلعبها، أو على مخلوق في ملعبك عشان يهجم أو يستخدم قدرته.';
    bar.appendChild(hint);
    bar.appendChild(button('إنهاء الدور', 'primary', function () {
      selection = null;
      pending = null;
      Engine.endTurn('me');
    }));
  }

  function renderLog() {
    const list = el.logList;
    if (!list) return;
    list.textContent = '';
    Engine.state.log.slice(-80).forEach(function (entry) {
      const li = document.createElement('li');
      li.className = entry.side;
      li.textContent = entry.text;
      list.appendChild(li);
    });
    list.scrollTop = list.scrollHeight;
  }

  function render() {
    renderHero('me');
    renderHero('opp');
    renderBoards();
    renderHand();
    renderStatus();
    renderActions();
  }

  /* ------------------------------ النوافذ ------------------------------ */

  function closeOverlay() {
    el.overlay.classList.remove('show');
    el.overlay.textContent = '';
  }

  function dialog(title, bodyHTML, buttons) {
    el.overlay.textContent = '';
    const box = document.createElement('div');
    box.className = 'dialog';
    const h = document.createElement('h2');
    h.textContent = title;
    box.appendChild(h);
    const body = document.createElement('div');
    body.innerHTML = bodyHTML;
    box.appendChild(body);
    const actions = document.createElement('div');
    actions.className = 'actions';
    (buttons || []).forEach(function (b) {
      actions.appendChild(button(b.label, b.cls, function () {
        if (b.keepOpen !== true) closeOverlay();
        if (b.onClick) b.onClick();
      }));
    });
    box.appendChild(actions);
    el.overlay.appendChild(box);
    el.overlay.classList.add('show');
  }

  function showResult(winner) {
    const won = winner === 'me';
    setTimeout(function () {
      dialog(won ? 'كسبت! 🎉' : 'خسرت 💀',
        won ? '<p>خلصت حياة بطل الكمبيوتر. لعبة نضيفة.</p>'
            : '<p>الكمبيوتر خلّص حياتك. جرّب تاني — وزّع المانا صح، واستخدم الفخاخ في الوقت المناسب.</p>',
        [{ label: 'مبارزة جديدة', cls: 'primary', onClick: function () { newGame(); } },
         { label: 'أشوف الملعب', cls: 'ghost' }]);
    }, 700);
  }

  function keywordRows() {
    return Object.keys(KEYWORDS).map(function (k) {
      return '<li><b>' + KEYWORDS[k].icon + ' ' + KEYWORDS[k].name + '</b> — ' + KEYWORDS[k].text + '</li>';
    }).join('');
  }

  function cardRows() {
    const rows = [];
    Object.keys(CARDS).forEach(function (id) {
      const c = CARDS[id];
      let detail = '';
      if (c.type === 'creature') {
        detail = c.atk + '/' + c.hp;
        if (c.keywords) detail += ' — ' + c.keywords.map((k) => KEYWORDS[k].name).join('، ');
        if (c.skill) detail += ' — قدرة «' + c.skill.name + '» (' + c.skill.cost + ' مانا): ' + c.skill.text;
      } else if (c.type === 'spell') {
        detail = c.spell.text;
      } else {
        detail = 'فخ: ' + c.counter.text;
      }
      const tag = c.type === 'creature' ? 'مخلوق' : (c.type === 'spell' ? 'تعويذة' : 'فخ');
      const thumb = c.img ? '<img class="rules-thumb" src="art/' + c.img + '" alt="" loading="lazy" decoding="async">' : '';
      rows.push('<li>' + thumb + '<span><b>' + c.name + '</b> <span class="tag">' + tag + ' · ' + c.cost + ' مانا</span> — ' + detail + '</span></li>');
    });
    return rows.join('');
  }

  function showRules() {
    dialog('إزاي تلعب', `
      <ul>
        <li>كل بطل عنده <b>${RULES.heroHp}</b> حياة. اللي حياته توصل صفر يخسر.</li>
        <li>المانا بتزيد <b>1 كل دور</b> لحد <b>${RULES.maxMana}</b>، وبتتملي كل دور من الأول. كل ورقة ليها تكلفة.</li>
        <li>في دورك: تلعب أوراق، تهجم بمخلوقاتك، تستخدم قدراتهم، وتستخدم قدرة بطلك مرة واحدة.</li>
        <li>المخلوق اللي بينزل النهاردة ما يهجمش غير من الدور الجاي.</li>
        <li>الملعب <b>${RULES.boardLimit}</b> خانات، والفخاخ <b>${RULES.counterLimit}</b>.</li>
        <li>الهجوم: المخلوق بيضرب الهدف، والهدف بيرد عليه بنفس الوقت. اللي حياته توصل صفر بيتشال.</li>
        <li>الفخ بيتحط على وشه لتحت، وبيشتغل لوحده أول ما شرطه يحصل، وبعدها بيتشال.</li>
        <li>لو حاولت تسحب ومفيش أوراق، بتاخد ${RULES.fatigue} ضرر إجهاد.</li>
      </ul>
      <p><b>الكلمات المفتاحية</b></p>
      <ul class="abilities">${keywordRows()}</ul>
      <p><b>الأوراق</b></p>
      <ul class="abilities">${cardRows()}</ul>
    `, [{ label: 'تمام', cls: 'primary' }]);
  }

  function newGame() {
    selection = null;
    pending = null;
    closeOverlay();
    Engine.start();
    render();
  }

  function confirmRestart() {
    dialog('مبارزة جديدة؟', '<p>هتسيب المبارزة الحالية وتبدأ من الأول.</p>', [
      { label: 'أيوه، ابدأ من جديد', cls: 'primary', onClick: function () { newGame(); } },
      { label: 'لأ، كمّل', cls: 'ghost' }
    ]);
  }

  /* ---------------------------- التفاعل ------------------------------ */

  function findCardByUid(uid) {
    let found = null;
    ['me', 'opp'].forEach(function (side) {
      Engine.board(side).forEach(function (c) { if (c.uid === uid) found = { card: c, side: side }; });
      Engine.hand(side).forEach(function (c) { if (c.uid === uid) found = { card: c, side: side }; });
    });
    return found;
  }

  /** تنفيذ الحركة المعلّقة على هدف. */
  function resolvePending(target) {
    if (!pending) return false;
    const p = pending;
    pending = null;

    if (p.kind === 'attack') {
      Engine.attack('me', p.attacker, target);
    } else if (p.kind === 'spell') {
      Engine.playCard('me', p.card, target);
    } else if (p.kind === 'skill') {
      Engine.useSkill('me', p.card, target);
    } else if (p.kind === 'power') {
      Engine.useHeroPower('me', target);
    }
    render();
    return true;
  }

  function onClick(event) {
    const trapNode = event.target.closest('[data-trap-uid]');
    if (trapNode) {
      toast('الفخ بيتشال لوحده أول ما شرطه يحصل.');
      return;
    }

    const heroNode = event.target.closest('[data-hero]');
    if (heroNode) {
      const side = heroNode.dataset.hero;
      if (Engine.isOver()) return;
      if (pending && heroTargetable(side)) {
        resolvePending({ type: 'hero', side: side });
        return;
      }
      if (pending) { toast('مش هدف صحيح.'); return; }
      toast(side === 'me' ? 'بطلبك: ' + Engine.hero('me').power.text : 'بطل الخصم: ' + Engine.hero('opp').power.text);
      return;
    }

    const node = event.target.closest('[data-uid]');
    if (!node) return;
    if (Engine.isOver()) return;

    const found = findCardByUid(node.dataset.uid);
    if (!found) return;

    if (Engine.state.busy || Engine.currentTurn() !== 'me') {
      toast('استنى دورك.');
      return;
    }

    // هدف لحركة معلّقة؟
    if (pending) {
      if (found.side === 'opp' && found.card.type !== 'creature') return;
      if (!isTargetable(found.side)) {
        toast('مش هدف صحيح للحركة دي.');
        return;
      }
      resolvePending({ type: 'creature', card: found.card, side: found.side });
      return;
    }

    // اختيار ورقة
    if (found.side === 'me' && Engine.hand('me').indexOf(found.card) !== -1) {
      selection = selectedCard() === found.card ? null : { kind: 'hand', card: found.card };
      render();
      return;
    }

    selection = selectedCard() === found.card ? null : { kind: 'board', card: found.card };
    render();
  }

  /* ------------------------------ التشغيل ---------------------------- */

  function init() {
    el.app = $('app');
    el.myHero = $('myHero');
    el.oppHero = $('oppHero');
    el.myBoard = $('myBoard');
    el.oppBoard = $('oppBoard');
    el.myCounters = $('myCounters');
    el.oppCounters = $('oppCounters');
    el.hand = $('hand');
    el.actions = $('actions');
    el.overlay = $('overlay');
    el.toast = $('toast');
    el.fx = $('fx');
    el.logList = $('logList');
    el.logSheet = $('logSheet');
    el.turnPill = $('turnPill');
    el.ticker = $('ticker');
    el.endTurnBtn = $('endTurnBtn');
    el.powerBtn = $('powerBtn');

    document.addEventListener('click', onClick);

    el.endTurnBtn.addEventListener('click', function () {
      if (Engine.currentTurn() !== 'me' || Engine.isOver()) return;
      selection = null;
      pending = null;
      Engine.endTurn('me');
    });

    el.powerBtn.addEventListener('click', function () {
      if (!Engine.canUsePower('me')) {
        toast('قدرة البطل مش جاهزة دلوقتي.');
        return;
      }
      const power = Engine.hero('me').power;
      if (power.kind === 'damage') {
        pending = { kind: 'power', need: 'any' };
        selection = null;
        render();
      } else {
        Engine.useHeroPower('me', null);
      }
    });

    $('logBtn').addEventListener('click', function () { el.logSheet.classList.toggle('open'); });
    $('logClose').addEventListener('click', function () { el.logSheet.classList.remove('open'); });
    $('rulesBtn').addEventListener('click', showRules);
    $('restartBtn').addEventListener('click', confirmRestart);

    Engine.start();
    render();
  }

  return {
    init: init,
    render: render,
    renderLog: renderLog,
    floatNumber: floatNumber,
    floatCreature: floatCreature,
    flashCounter: flashCounter,
    showResult: showResult,
    toast: toast
  };
})();

document.addEventListener('DOMContentLoaded', UI.init);
