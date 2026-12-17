/* ==========================================================================
   game.js — محرّك المبارزة
   --------------------------------------------------------------------------
   الجزء الأول: الحالة والقواعد (من غير أي لمس للـ DOM).
   الجزء الثاني (تحت): الواجهة والرسم والتفاعل.

   المحرّك بيشتغل على "جانبين": 'me' (اللاعب) و 'opp' (الكمبيوتر).
   كل دالة بتتحقق من صحة الحركة الأول، وبعدين تعدّل الحالة، وبعدين ترسم.
   الـ AI في ai.js بينادي على نفس الدوال دي، فمفيش قواعد خاصة بالكمبيوتر.
   ========================================================================== */

const Engine = (function () {
  /* ------------------------------- الحالة ------------------------------- */
  const state = {
    gen: 0,              // رقم المباراة (بيزيد مع كل «جديد») — بيمنع عقل الكمبيوتر القديم من اللعب
    turn: 'me',          // صاحب الدور الحالي
    turnNumber: 1,       // رقم الدور (بيزيد مع كل دور لأي لاعب)
    over: false,
    winner: null,        // 'me' أو 'opp'
    busy: false,         // true وقت ما الكمبيوتر بيلعب (لمنع تدخل اللاعب)
    players: {
      me:  { name: 'أنت',       lp: RULES.lifePoints, deck: [], hand: [], field: [] },
      opp: { name: 'الكمبيوتر', lp: RULES.lifePoints, deck: [], hand: [], field: [] }
    },
    flags: {
      me:  { summoned: false, cast: false },
      opp: { summoned: false, cast: false }
    },
    log: []
  };

  let uidSeq = 1;

  /** اسم الجانب في السجل (صيغة محايدة عشان الجملة تفضل سليمة). */
  const who = (side) => (side === 'me' ? 'إنت' : 'الكمبيوتر');

  /* ------------------------------ أدوات ------------------------------- */

  const other = (side) => (side === 'me' ? 'opp' : 'me');

  /** خلط عشوائي حقيقي (Fisher-Yates). */
  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  /** تحويل معرّف ورقة إلى نسخة قابلة للعب (لها uid وحالة خاصة بيها). */
  function makeCard(id) {
    const def = CARDS[id];
    return {
      uid: 'c' + uidSeq++,
      id: id,
      name: def.name,
      type: def.type,
      art: def.art,
      text: def.text,
      stars: def.stars || 0,
      atk: def.atk || 0,
      def: def.def || 0,
      spell: def.spell || null,
      position: def.type === 'creature' ? 'attack' : null,
      hasAttacked: false,
      summonedOnTurn: 0,        // الدور اللي اتستدعى فيه (مايهجمش نفس الدور)
      changedPositionOnTurn: 0  // الدور اللي غيّر وضعه فيه
    };
  }

  function buildDeck() {
    return shuffle(DECK_BLUEPRINT.map(makeCard));
  }

  function addLog(text, side) {
    state.log.push({ text: text, side: side || 'sys' });
    if (typeof UI !== 'undefined') UI.renderLog();
  }

  /* ------------------------- استعلامات للواجهة ------------------------- */

  const lp = (side) => state.players[side].lp;
  const field = (side) => state.players[side].field;
  const hand = (side) => state.players[side].hand;
  const deckCount = (side) => state.players[side].deck.length;
  const isOver = () => state.over;
  const currentTurn = () => state.turn;

  const canSummon = (side) =>
    !state.over && state.turn === side && !state.flags[side].summoned &&
    state.players[side].field.length < RULES.fieldLimit;

  const canCast = (side) =>
    !state.over && state.turn === side && !state.flags[side].cast;

  /** هل المخلوق يقدر يهجم دلوقتي؟ */
  function canAttack(side, card) {
    return !state.over &&
      state.turn === side &&
      card.type === 'creature' &&
      card.position === 'attack' &&
      !card.hasAttacked &&
      card.summonedOnTurn !== state.turnNumber &&
      card.changedPositionOnTurn !== state.turnNumber;
  }

  /** هل المخلوق يقدر يغيّر وضعه دلوقتي؟ (مرة واحدة في الدور) */
  function canChangePosition(side, card) {
    return !state.over &&
      state.turn === side &&
      card.type === 'creature' &&
      card.changedPositionOnTurn !== state.turnNumber &&
      !card.hasAttacked;
  }

  /* --------------------------- نقاط الحياة ---------------------------- */

  function changeLP(side, amount) {
    const p = state.players[side];
    p.lp = Math.max(0, Math.min(RULES.lifePoints, p.lp + amount));
    if (typeof UI !== 'undefined') {
      UI.floatNumber(side, amount);
    }
    if (p.lp <= 0) finish(other(side));
  }

  function finish(winner) {
    if (state.over) return;
    state.over = true;
    state.winner = winner;
    addLog(winner === 'me' ? '🎉 كسبت المبارزة!' : '💀 خسرت المبارزة.', winner);
    if (typeof UI !== 'undefined') UI.showResult(winner);
  }

  /* ------------------------------ السحب ------------------------------- */

  function draw(side, count) {
    const p = state.players[side];
    const drawn = [];
    for (let i = 0; i < (count || 1); i++) {
      if (p.deck.length === 0) {
        // خلصت أوراقه = خسر
        addLog(`${who(side)}: مفيش أوراق للسحب.`, side);
        finish(other(side));
        return drawn;
      }
      const card = p.deck.pop();
      p.hand.push(card);
      drawn.push(card);
    }
    return drawn;
  }

  /* --------------------------- حركات اللعب ---------------------------- */

  /** استدعاء مخلوق من اليد إلى الملعب. */
  function summon(side, card, position) {
    if (!canSummon(side)) return false;
    if (!card || card.type !== 'creature') return false;
    const p = state.players[side];
    const idx = p.hand.indexOf(card);
    if (idx === -1) return false;

    p.hand.splice(idx, 1);
    card.position = position === 'defence' ? 'defence' : 'attack';
    card.summonedOnTurn = state.turnNumber;
    card.hasAttacked = false;
    p.field.push(card);
    state.flags[side].summoned = true;

    addLog(`${who(side)}: استدعاء ${card.name} — وضع ${card.position === 'attack' ? 'الهجوم' : 'الدفاع'}.`, side);
    if (typeof UI !== 'undefined') UI.render();
    return true;
  }

  /** تفعيل تعويذة من اليد. target = مخلوق (لو التعويذة محتاجة هدف). */
  function castSpell(side, card, target) {
    if (!canCast(side)) return false;
    if (!card || card.type !== 'spell') return false;

    const p = state.players[side];
    const foe = state.players[other(side)];
    const idx = p.hand.indexOf(card);
    if (idx === -1) return false;

    const kind = card.spell.kind;
    const value = card.spell.value;

    // التحقق من الهدف
    if ((kind === 'buff_atk' || kind === 'buff_def') && (!target || p.field.indexOf(target) === -1)) return false;
    if (kind === 'destroy' && (!target || foe.field.indexOf(target) === -1)) return false;

    // التنفيذ
    switch (kind) {
      case 'buff_atk':
        target.atk += value;
        addLog(`${who(side)}: «${card.name}» على ${target.name} — الهجوم بقى ${target.atk}.`, side);
        break;
      case 'buff_def':
        target.def += value;
        addLog(`${who(side)}: «${card.name}» على ${target.name} — الدفاع بقى ${target.def}.`, side);
        break;
      case 'damage':
        addLog(`${who(side)}: «${card.name}» — ${value} ضرر مباشر.`, side);
        changeLP(other(side), -value);
        break;
      case 'heal':
        addLog(`${who(side)}: «${card.name}» — استرجاع ${value} نقطة حياة.`, side);
        changeLP(side, value);
        break;
      case 'destroy':
        foe.field.splice(foe.field.indexOf(target), 1);
        addLog(`${who(side)}: «${card.name}» يدمّر ${target.name}.`, side);
        break;
      case 'draw': {
        const drawn = draw(side, value);
        addLog(`${who(side)}: «${card.name}» — سحب ${drawn.length} ورقة.`, side);
        break;
      }
      default:
        return false;
    }

    p.hand.splice(idx, 1);
    state.flags[side].cast = true;
    if (typeof UI !== 'undefined') UI.render();
    return true;
  }

  /**
   * هجوم مخلوق.
   * target = null يعني هجوم مباشر (مسموح بس لو ملعب الخصم فاضي).
   */
  function attack(side, attacker, target) {
    if (state.over || state.turn !== side) return false;
    if (!canAttack(side, attacker)) return false;

    const foeSide = other(side);
    const foe = state.players[foeSide];
    const me = state.players[side];

    attacker.hasAttacked = true;

    // ------------------------- هجوم مباشر -------------------------
    if (!target) {
      if (foe.field.length > 0) {
        attacker.hasAttacked = false;
        return false;
      }
      addLog(`${who(side)}: ${attacker.name} يهجم مباشرة — ${attacker.atk} ضرر.`, side);
      changeLP(foeSide, -attacker.atk);
      if (typeof UI !== 'undefined') UI.render();
      return true;
    }

    // --------------------- مخلوق ضد مخلوق ------------------------
    if (foe.field.indexOf(target) === -1) {
      attacker.hasAttacked = false;
      return false;
    }

    const isDefence = target.position === 'defence';
    const targetValue = isDefence ? target.def : target.atk;
    const diff = attacker.atk - targetValue;

    if (diff > 0) {
      // المهاجم أقوى: الهدف بيتدمر
      foe.field.splice(foe.field.indexOf(target), 1);
      if (isDefence) {
        addLog(`${who(side)}: ${attacker.name} (${attacker.atk}) يدمّر ${target.name} المدافع (${target.def}).`, side);
      } else {
        addLog(`${who(side)}: ${attacker.name} (${attacker.atk}) يدمّر ${target.name} (${target.atk}) — ${diff} ضرر.`, side);
        changeLP(foeSide, -diff);
      }
    } else if (diff === 0) {
      // تعادل: الاتنين بيتدمروا
      foe.field.splice(foe.field.indexOf(target), 1);
      me.field.splice(me.field.indexOf(attacker), 1);
      addLog(`${who(side)}: ${attacker.name} و${target.name} اتدمّروا (${attacker.atk} = ${targetValue}).`, side);
    } else {
      // المهاجم أضعف: هو اللي بيتدمر، والفرق ضرر على صاحبه
      me.field.splice(me.field.indexOf(attacker), 1);
      if (isDefence) {
        addLog(`${who(side)}: ${attacker.name} (${attacker.atk}) ارتد عن ${target.name} المدافع (${target.def}) وتدمّر.`, side);
        changeLP(side, -Math.abs(diff));
      } else {
        addLog(`${who(side)}: ${attacker.name} (${attacker.atk}) ارتد عن ${target.name} (${target.atk}) — ${Math.abs(diff)} ضرر عليه.`, side);
        changeLP(side, -Math.abs(diff));
      }
    }

    if (typeof UI !== 'undefined') UI.render();
    return true;
  }

  /** تحويل وضع المخلوق (هجوم <-> دفاع). */
  function changePosition(side, card, position) {
    if (!canChangePosition(side, card)) return false;
    if (card.position === position) return false;
    card.position = position;
    card.changedPositionOnTurn = state.turnNumber;
    addLog(`${who(side)}: ${card.name} بقى في وضع ${position === 'attack' ? 'الهجوم' : 'الدفاع'}.`, side);
    if (typeof UI !== 'undefined') UI.render();
    return true;
  }

  /* ---------------------------- إدارة الأدوار --------------------------- */

  /** بداية دور: تصفير الأعلام + سحب ورقة. */
  function beginTurn(side) {
    if (state.over) return;
    state.turn = side;
    state.flags[side].summoned = false;
    state.flags[side].cast = false;

    state.players[side].field.forEach((c) => {
      c.hasAttacked = false;
    });

    addLog(`— دور ${who(side)} —`, 'sys');
    const drawn = draw(side, RULES.drawPerTurn);
    if (state.over) {
      if (typeof UI !== 'undefined') UI.render();
      return;
    }
    if (drawn.length) {
      addLog(`${who(side)}: سحب ورقة.`, side);
    }

    if (typeof UI !== 'undefined') UI.render();

    // لو الدور للكمبيوتر، نادي على عقله
    if (side === 'opp' && !state.over) {
      state.busy = true;
      if (typeof UI !== 'undefined') UI.render();
      setTimeout(function () {
        AI.takeTurn(Engine, 'opp');
      }, 500);
    } else {
      state.busy = false;
    }
  }

  /** إنهاء الدور الحالي. */
  function endTurn(side) {
    if (state.over || state.turn !== side) return false;
    state.turnNumber += 1;
    beginTurn(other(side));
    return true;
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
    state.flags = { me: { summoned: false, cast: false }, opp: { summoned: false, cast: false } };

    ['me', 'opp'].forEach(function (side) {
      state.players[side].lp = RULES.lifePoints;
      state.players[side].deck = buildDeck();
      state.players[side].hand = [];
      state.players[side].field = [];
    });

    // أوراق البداية
    draw('me', RULES.handSize);
    draw('opp', RULES.handSize);

    addLog('بدأت المبارزة! كل لاعب عنده ' + RULES.lifePoints + ' نقطة حياة.', 'sys');
    beginTurn('me');
  }

  /* --------------------------- الواجهة العامة --------------------------- */

  return {
    // حالة للقراءة
    state: state,
    other: other,
    lp: lp,
    field: field,
    hand: hand,
    deckCount: deckCount,
    isOver: isOver,
    currentTurn: currentTurn,
    canSummon: canSummon,
    canCast: canCast,
    canAttack: canAttack,
    canChangePosition: canChangePosition,
    // حركات
    summon: summon,
    castSpell: castSpell,
    attack: attack,
    changePosition: changePosition,
    endTurn: endTurn,
    start: start,
    addLog: addLog
  };
})();

/* ==========================================================================
   الجزء الثاني: الواجهة
   --------------------------------------------------------------------------
   كل الرسم بيتم من الحالة (state) — مفيش تعديل مباشر على الـ DOM من برّه.
   أي حركة بتمر على المحرّك، والمحرّك بينادي UI.render() بعدها.
   ========================================================================== */

const UI = (function () {
  const el = {};            // عناصر الصفحة (بتتجاب مرة واحدة في init)
  let selection = null;     // {kind:'hand'|'field', card}
  let pending = null;       // {kind:'attack', attacker} أو {kind:'spell', card, need}
  let toastTimer = null;

  const $ = (id) => document.getElementById(id);

  /* ------------------------------ الأدوات ------------------------------ */

  function toast(text) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 1800);
  }

  /** رقم طاير فوق شريط اللاعب (ضرر أو شفاء). */
  function floatNumber(side, amount) {
    if (!amount) return;
    const anchor = side === 'me' ? el.myRow : el.oppRow;
    if (!anchor) return;
    const r = anchor.getBoundingClientRect();
    const a = el.app.getBoundingClientRect();
    const div = document.createElement('div');
    div.className = 'floater' + (amount > 0 ? ' heal' : '');
    div.textContent = (amount > 0 ? '+' : '') + amount;
    div.style.left = Math.round(r.left - a.left + r.width / 2 - 12) + 'px';
    div.style.top = Math.round(r.top - a.top - 4) + 'px';
    el.fx.appendChild(div);
    setTimeout(() => div.remove(), 1100);
  }

  /* ------------------------------ رسم ورقة ----------------------------- */

  function buildCard(card, opts) {
    opts = opts || {};
    const div = document.createElement('div');
    div.className = 'card ' + card.type;
    div.dataset.uid = card.uid;
    div.setAttribute('role', 'button');

    if (card.type === 'creature') {
      if (card.position === 'defence') div.classList.add('defence');
      div.setAttribute('aria-label', `${card.name}، هجوم ${card.atk}، دفاع ${card.def}`);
    } else {
      div.setAttribute('aria-label', `${card.name}، تعويذة: ${card.text}`);
    }

    if (opts.selected) div.classList.add('selected');
    if (opts.targetable) div.classList.add('targetable');
    if (opts.playable) div.classList.add('playable');
    if (opts.used) div.classList.add('used');

    if (card.type === 'creature') {
      const stars = document.createElement('div');
      stars.className = 'stars';
      stars.textContent = '★'.repeat(Math.min(card.stars, 5));
      div.appendChild(stars);
    } else {
      const badge = document.createElement('div');
      badge.className = 'stars';
      badge.textContent = 'تعويذة';
      div.appendChild(badge);
    }

    const art = document.createElement('div');
    art.className = 'art';
    art.textContent = card.art;
    div.appendChild(art);

    const name = document.createElement('div');
    name.className = 'cname';
    name.textContent = card.name;
    div.appendChild(name);

    if (card.type === 'creature') {
      if (card.position === 'defence') {
        const badge = document.createElement('div');
        badge.className = 'badge';
        badge.textContent = '🛡️';
        div.appendChild(badge);
      }
      const stats = document.createElement('div');
      stats.className = 'stats';
      const atk = document.createElement('span');
      atk.className = 'atk';
      atk.textContent = card.atk;
      const def = document.createElement('span');
      def.className = 'def';
      def.textContent = card.def;
      stats.appendChild(atk);
      stats.appendChild(def);
      div.appendChild(stats);
    }

    return div;
  }

  /* ------------------------------ الرسم ------------------------------ */

  function renderPlayerRow(side) {
    const p = Engine.state.players[side];
    const pct = Math.max(0, Math.min(100, (p.lp / RULES.lifePoints) * 100));
    const row = side === 'me' ? el.myRow : el.oppRow;
    row.querySelector('.lp-value').textContent = p.lp;
    const bar = row.querySelector('.lp-bar');
    bar.classList.toggle('low', pct <= 35);
    bar.firstElementChild.style.width = pct + '%';
    row.querySelector('.pile-hand').textContent = '🖐️ ' + p.hand.length;
    row.querySelector('.pile-deck').textContent = '🂠 ' + p.deck.length;
  }

  function renderField(side) {
    const wrap = side === 'me' ? el.myField : el.oppField;
    wrap.textContent = '';
    const cards = Engine.field(side);
    const myTurn = Engine.currentTurn() === 'me';

    for (let i = 0; i < RULES.fieldLimit; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      const card = cards[i];
      if (!card) {
        slot.classList.add('empty');
      } else {
        const isSelected = selection && selection.kind === 'field' && selection.card.uid === card.uid;
        const isTarget = !!pending && pending.need === side;
        slot.appendChild(buildCard(card, {
          selected: isSelected,
          targetable: !!isTarget,
          used: side === 'me' && myTurn && card.type === 'creature' && card.hasAttacked
        }));
      }
      wrap.appendChild(slot);
    }
  }

  function renderHand() {
    el.hand.textContent = '';
    Engine.hand('me').forEach(function (card) {
      const playable = (card.type === 'creature' && Engine.canSummon('me')) ||
                       (card.type === 'spell' && Engine.canCast('me'));
      const selected = selection && selection.kind === 'hand' && selection.card.uid === card.uid;
      el.hand.appendChild(buildCard(card, { playable: playable, selected: selected }));
    });
  }

  function renderStatus() {
    const over = Engine.isOver();
    const myTurn = Engine.currentTurn() === 'me';
    const pill = el.turnPill;
    pill.textContent = over ? 'انتهت' : (myTurn ? 'دورك' : 'دور الخصم');
    pill.classList.toggle('opp', !myTurn);

    const last = Engine.state.log[Engine.state.log.length - 1];
    el.ticker.textContent = last ? last.text : 'ابدأ المبارزة';

    // أزرار أعلى الشاشة
    el.endTurnBtn.disabled = !myTurn || over;
  }

  function button(label, cls, onClick, disabled) {
    const b = document.createElement('button');
    b.className = 'btn ' + (cls || '');
    b.textContent = label;
    b.disabled = !!disabled;
    b.addEventListener('click', onClick);
    return b;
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
      if (pending.kind === 'attack') {
        hint.textContent = Engine.field('opp').length
          ? 'اختار مخلوق الخصم اللي تهجم عليه.'
          : 'ملعب الخصم فاضي — اضرب مباشرة.';
      } else {
        hint.textContent = pending.need === 'me'
          ? 'اختار مخلوق من مخلوقاتك.'
          : 'اختار مخلوق من مخلوقات الخصم.';
      }
      bar.appendChild(hint);

      if (pending.kind === 'attack' && Engine.field('opp').length === 0) {
        bar.appendChild(button('هجوم مباشر', 'danger', function () {
          const attacker = pending.attacker;
          pending = null;
          selection = null;
          Engine.attack('me', attacker, null);
        }));
      }

      bar.appendChild(button('إلغاء', 'ghost', function () {
        pending = null;
        render();
      }));
      return;
    }

    // ورقة مختارة من اليد
    if (selection && selection.kind === 'hand') {
      const card = selection.card;

      if (card.type === 'creature') {
        const canSummon = Engine.canSummon('me');
        const full = Engine.field('me').length >= RULES.fieldLimit;
        bar.appendChild(button('استدعاء هجوم', 'primary', function () {
          if (Engine.summon('me', card, 'attack')) { selection = null; }
          render();
        }, !canSummon));
        bar.appendChild(button('استدعاء دفاع', '', function () {
          if (Engine.summon('me', card, 'defence')) { selection = null; }
          render();
        }, !canSummon));
        if (!canSummon) {
          const hint = document.createElement('div');
          hint.className = 'hint';
          hint.textContent = full ? 'ملعبك مليان (٣ مخلوقات).' : 'استدعيت مخلوق خلاص في الدور ده.';
          bar.appendChild(hint);
        }
      } else {
        bar.appendChild(button('تفعيل التعويذة', 'primary', function () {
          const kind = card.spell.kind;
          if (kind === 'buff_atk' || kind === 'buff_def') {
            if (Engine.field('me').length === 0) { toast('محتاج مخلوق في ملعبك الأول'); return; }
            pending = { kind: 'spell', card: card, need: 'me' };
            selection = null;
            render();
          } else if (kind === 'destroy') {
            if (Engine.field('opp').length === 0) { toast('ملعب الخصم فاضي'); return; }
            pending = { kind: 'spell', card: card, need: 'opp' };
            selection = null;
            render();
          } else {
            if (Engine.castSpell('me', card, null)) { selection = null; }
            render();
          }
        }, !Engine.canCast('me')));

        if (!Engine.canCast('me')) {
          const hint = document.createElement('div');
          hint.className = 'hint';
          hint.textContent = 'لعبت تعويذة خلاص في الدور ده.';
          bar.appendChild(hint);
        }
      }

      bar.appendChild(button('إلغاء', 'ghost', function () {
        selection = null;
        render();
      }));
      return;
    }

    // مخلوق مختار من الملعب
    if (selection && selection.kind === 'field') {
      const card = selection.card;
      const canAttack = Engine.canAttack('me', card);
      bar.appendChild(button('هجوم', 'danger', function () {
        pending = { kind: 'attack', attacker: card, need: 'opp' };
        selection = null;
        render();
      }, !canAttack));

      const otherPos = card.position === 'attack' ? 'defence' : 'attack';
      bar.appendChild(button(otherPos === 'attack' ? 'حوّل للهجوم' : 'حوّل للدفاع', '', function () {
        Engine.changePosition('me', card, otherPos);
        selection = null;
        render();
      }, !Engine.canChangePosition('me', card)));

      const hint = document.createElement('div');
      hint.className = 'hint';
      if (canAttack) {
        hint.textContent = 'اختار «هجوم» وبعدين اضغط على مخلوق الخصم.';
      } else if (card.summonedOnTurn === Engine.state.turnNumber) {
        hint.textContent = 'المخلوق ده اتستدعى الدور ده — يهجم من الدور الجاي.';
      } else if (card.hasAttacked) {
        hint.textContent = 'المخلوق ده هجم خلاص في الدور ده.';
      } else if (card.changedPositionOnTurn === Engine.state.turnNumber) {
        hint.textContent = 'المخلوق ده غيّر وضعه الدور ده، فمش هيهجم.';
      } else {
        hint.textContent = 'المخلوق ده في وضع الدفاع — حوّله للهجوم عشان يهجم.';
      }
      bar.appendChild(hint);

      bar.appendChild(button('إلغاء', 'ghost', function () {
        selection = null;
        render();
      }));
      return;
    }

    // ولا حاجة مختارة
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = 'دوس على ورقة في إيدك عشان تستدعيها أو تلعبها، أو على مخلوق في ملعبك عشان يهجم.';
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
    Engine.state.log.slice(-60).forEach(function (entry) {
      const li = document.createElement('li');
      li.className = entry.side;
      li.textContent = entry.text;
      list.appendChild(li);
    });
    list.scrollTop = list.scrollHeight;
  }

  function render() {
    renderPlayerRow('me');
    renderPlayerRow('opp');
    renderField('me');
    renderField('opp');
    renderHand();
    renderStatus();
    renderActions();
    el.busy = Engine.state.busy;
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
      dialog(
        won ? 'كسبت! 🎉' : 'خسرت 💀',
        won
          ? '<p>خلصت نقاط حياة الكمبيوتر. لعبة نضيفة.</p>'
          : '<p>الكمبيوتر خلّص نقاط حياتك. جرّب تاني — غيّر خطتك وحافظ على مخلوقاتك في وضع الدفاع لما تكون متأخر.</p>',
        [
          { label: 'مبارزة جديدة', cls: 'primary', onClick: function () { newGame(); } },
          { label: 'أشوف الملعب', cls: 'ghost', onClick: null }
        ]
      );
    }, 600);
  }

  function showRules() {
    dialog('إزاي تلعب', `
      <ul>
        <li>كل لاعب عنده <b>${RULES.lifePoints}</b> نقطة حياة، وأول واحد نقاطه توصل صفر يخسر.</li>
        <li>في بداية دورك بتسحب ورقة، وعندك <b>استدعاء واحد</b> و<b>تعويذة واحدة</b> في الدور.</li>
        <li>المخلوق اللي بيتستدعى ما يقدرش يهجم في نفس الدور.</li>
        <li>مخلوق في وضع <b>الهجوم</b> يقدر يهجم. في وضع <b>الدفاع</b> بيحميك: لو الخصم هجم عليه، بيقارن هجومه بدفاعك.</li>
        <li>الهجوم على مخلوق: الأعلى بيكسر الأقل، والفرق ضرر على صاحب الأقل. لو متساويين الاتنين بيتكسروا.</li>
        <li>لو ملعب الخصم فاضي، الهجوم المباشر بياخد من نقاط حياته على طول.</li>
        <li>لو خلصت أوراقك ومش قادر تسحب، بتخسر.</li>
      </ul>
      <p>ملعبك فيه ٣ خانات. التعاويذ: تقوية، ضرر، شفاء، تدمير، وسحب أوراق.</p>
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

  function onClick(event) {
    const cardNode = event.target.closest('.card');
    if (!cardNode) return;

    const uid = cardNode.dataset.uid;
    const inHand = !!cardNode.closest('.hand');
    const inOppField = !!cardNode.closest('#oppField');
    const inMyField = !!cardNode.closest('#myField');

    if (Engine.isOver()) return;
    if (Engine.state.busy || Engine.currentTurn() !== 'me') {
      toast('استنى دورك.');
      return;
    }

    // ---------- ضغط على مخلوق الخصم ----------
    if (inOppField) {
      const target = Engine.field('opp').find((c) => c.uid === uid);
      if (!target) return;

      if (pending && pending.kind === 'attack') {
        const attacker = pending.attacker;
        pending = null;
        Engine.attack('me', attacker, target);
        render();
        return;
      }
      if (pending && pending.kind === 'spell' && pending.need === 'opp') {
        const spell = pending.card;
        pending = null;
        Engine.castSpell('me', spell, target);
        render();
        return;
      }
      toast('ده مخلوق الخصم.');
      return;
    }

    // ---------- ضغط على مخلوق في ملعبك ----------
    if (inMyField) {
      const card = Engine.field('me').find((c) => c.uid === uid);
      if (!card) return;

      if (pending && pending.kind === 'spell' && pending.need === 'me') {
        const spell = pending.card;
        pending = null;
        Engine.castSpell('me', spell, card);
        render();
        return;
      }
      if (pending && pending.kind === 'attack') {
        toast('اختار مخلوق من ملعب الخصم.');
        return;
      }
      selection = selection && selection.card.uid === uid ? null : { kind: 'field', card: card };
      render();
      return;
    }

    // ---------- ضغط على ورقة في إيدك ----------
    if (inHand) {
      if (Engine.currentTurn() !== 'me') { toast('استنى دورك.'); return; }
      const card = Engine.hand('me').find((c) => c.uid === uid);
      if (!card) return;
      selection = selection && selection.card.uid === uid ? null : { kind: 'hand', card: card };
      pending = null;
      render();
    }
  }

  /* ------------------------------ التشغيل ---------------------------- */

  function init() {
    el.app = $('app');
    el.oppRow = $('oppRow');
    el.myRow = $('myRow');
    el.oppField = $('oppField');
    el.myField = $('myField');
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

    // أي ضغطة على ورقة (تفويض حدث واحد للصفحة كلها)
    document.addEventListener('click', onClick);

    el.endTurnBtn.addEventListener('click', function () {
      if (Engine.currentTurn() !== 'me' || Engine.isOver()) return;
      selection = null;
      pending = null;
      Engine.endTurn('me');
    });

    $('logBtn').addEventListener('click', function () {
      el.logSheet.classList.toggle('open');
    });
    $('logClose').addEventListener('click', function () {
      el.logSheet.classList.remove('open');
    });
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
    showResult: showResult,
    toast: toast
  };
})();

document.addEventListener('DOMContentLoaded', UI.init);
