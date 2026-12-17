/* ==========================================================================
   cards.js — بيانات الأوراق وقدراتها
   --------------------------------------------------------------------------
   كل ورقة كائن في CARDS ومفتاحه هو المعرّف (id).
   لتوسيع اللعبة: أضف ورقة هنا، وحط معرّفها في DECK_BLUEPRINT، وبعدين
   علّم المحرّك (game.js) وعقل الخصم (ai.js) بقدرتها لو القدرة جديدة.

   كل مخلوق له قدرة واحدة، وكل قدرة ليها توقيت (trigger):
     استدعاء — بتشتغل أول ما المخلوق ينزل الملعب.
     هجوم    — بتشتغل وقت ما المخلوق يهجم.
     تدمير   — بتشتغل وقت ما المخلوق يتدمّر.
     دائم    — شغالة على طول من غير توقيت.

   الحقول:
     ability.kind   — نوع القدرة (المحرّك بيفهمه).
     ability.label  — الكلمة اللي بتظهر على وش الورقة.
     ability.short  — سطر قصير على الورقة.
     ability.text   — الشرح الكامل اللي بيظهر في قواعد اللعبة.
     ability.value  — رقم القدرة (ضرر، سحب، زيادة...).

   أنواع قدرات المخلوقات:
     drawOnSummon      عند الاستدعاء: اسحب عدد أوراق.
     drawSpellOnSummon عند الاستدعاء: اسحب أول تعويذة من مجموعتك.
     rush              دائم: يهجم في نفس الدور اللي بيتستدعى فيه.
     onAttackDamage    عند الهجوم: ضرر مباشر للخصم قبل القتال.
     growOnKill        عند الهجوم: لو دمّر مخلوق، يكسب هجوم.
     retaliate         عند التدمير: يدمّر المخلوق اللي دمّره.
     onDestroyDamage   عند التدمير: ضرر مباشر للخصم.
     onDestroyHeal     عند التدمير: تستعيد نقاط حياة.
     returnToHand      عند التدمير: يرجع لإيدك بدل ما يتدمّر.
     reviveOnce        عند التدمير: يرجع الملعب في وضع الدفاع (مرة واحدة).
     stalwart          دائم: دفاعه بيتحسب دايماً، حتى وهو في وضع الهجوم.

   أنواع التعاويذ (spell.kind):
     extraAttack  مخلوقك يهجم مرتين في الدور ده.
     immune       مخلوقك ما يتدمّرش للآخر الدور ده.
     damage       ضرر مباشر على نقاط حياة الخصم.
     heal         استعادة نقاط حياة.
     destroy      تدمير مخلوق واحد من الخصم.
     draw         سحب أوراق من مجموعتك.
   ========================================================================== */

const CARDS = {
  /* ------------------------------ مخلوقات ------------------------------ */
  imp: {
    name: 'جني صغير',
    type: 'creature',
    stars: 1,
    atk: 600,
    def: 500,
    art: '👺',
    ability: {
      kind: 'drawOnSummon',
      value: 1,
      label: 'استدعاء',
      short: 'اسحب ورقة',
      text: 'عند الاستدعاء: تسحب ورقة من مجموعتك.'
    }
  },
  ghost: {
    name: 'شبح البيت المهجور',
    type: 'creature',
    stars: 1,
    atk: 800,
    def: 600,
    art: '👻',
    ability: {
      kind: 'returnToHand',
      label: 'تدمير',
      short: 'يرجع لإيدك',
      text: 'عند التدمير: يرجع لإيدك بدل ما يتدمّر، فتقدر تستدعيه تاني في دور جاي.'
    }
  },
  horse: {
    name: 'حصان الريح',
    type: 'creature',
    stars: 2,
    atk: 1000,
    def: 800,
    art: '🐎',
    ability: {
      kind: 'rush',
      label: 'دائم',
      short: 'يهجم فورًا',
      text: 'دائم: يقدر يهجم في نفس الدور اللي بيتستدعى فيه.'
    }
  },
  falcon: {
    name: 'صقر الصحراء',
    type: 'creature',
    stars: 2,
    atk: 1000,
    def: 700,
    art: '🦅',
    ability: {
      kind: 'onAttackDamage',
      value: 400,
      label: 'هجوم',
      short: '400 ضرر للخصم',
      text: 'عند الهجوم: يلحق 400 ضرر مباشر بنقاط حياة الخصم قبل القتال، حتى لو الهجوم على مخلوق.'
    }
  },
  lizard: {
    name: 'سحلية الرمال',
    type: 'creature',
    stars: 2,
    atk: 900,
    def: 1200,
    art: '🦎',
    ability: {
      kind: 'retaliate',
      label: 'تدمير',
      short: 'تدمّر مهاجمها',
      text: 'عند التدمير: تدمّر المخلوق اللي دمّرها معاها.'
    }
  },
  statue: {
    name: 'تمثال الجرانيت',
    type: 'creature',
    stars: 3,
    atk: 600,
    def: 1600,
    art: '🗿',
    ability: {
      kind: 'stalwart',
      label: 'دائم',
      short: 'دفاعه دايماً',
      text: 'دائم: دفاعه بيتحسب دايماً، حتى لو في وضع الهجوم — فبيهجم وبيتصدّى بدفاعه في نفس الوقت.'
    }
  },
  scorpion: {
    name: 'عقرب النار',
    type: 'creature',
    stars: 3,
    atk: 1400,
    def: 1000,
    art: '🦂',
    ability: {
      kind: 'onDestroyDamage',
      value: 600,
      label: 'تدمير',
      short: '600 ضرر للخصم',
      text: 'عند التدمير: يلحق 600 ضرر مباشر بنقاط حياة الخصم.'
    }
  },
  wolf: {
    name: 'ذئب الليل',
    type: 'creature',
    stars: 3,
    atk: 1500,
    def: 1100,
    art: '🐺',
    ability: {
      kind: 'growOnKill',
      value: 300,
      label: 'هجوم',
      short: '+300 لو دمّر',
      text: 'عند الهجوم: لو دمّر مخلوق، يكسب 300 هجوم بشكل دائم.'
    }
  },
  genie: {
    name: 'مارد القنديل',
    type: 'creature',
    stars: 4,
    atk: 1600,
    def: 1400,
    art: '🧞',
    ability: {
      kind: 'drawSpellOnSummon',
      value: 1,
      label: 'استدعاء',
      short: 'اسحب تعويذة',
      text: 'عند الاستدعاء: تسحب أول تعويذة من مجموعتك، فبتضمن إن عندك تعويذة في إيدك.'
    }
  },
  sphinx: {
    name: 'أبو الهول',
    type: 'creature',
    stars: 4,
    atk: 1700,
    def: 1900,
    art: '🦁',
    ability: {
      kind: 'onDestroyHeal',
      value: 1000,
      label: 'تدمير',
      short: '+1000 حياة',
      text: 'عند التدمير: تستعيد 1000 نقطة حياة.'
    }
  },
  nileDragon: {
    name: 'تنين النيل',
    type: 'creature',
    stars: 4,
    atk: 1800,
    def: 1500,
    art: '🐉',
    ability: {
      kind: 'onSummonDamage',
      value: 500,
      label: 'استدعاء',
      short: '500 ضرر',
      text: 'عند الاستدعاء: يلحق 500 ضرر مباشر بنقاط حياة الخصم.'
    }
  },
  phoenix: {
    name: 'طائر الفينيق',
    type: 'creature',
    stars: 5,
    atk: 2200,
    def: 1700,
    art: '🔥',
    ability: {
      kind: 'reviveOnce',
      label: 'تدمير',
      short: 'يرجع مدافع (مرة)',
      text: 'عند التدمير: يرجع للملعب في وضع الدفاع مرة واحدة في المباراة.'
    }
  },

  /* ------------------------------ تعاويذ ------------------------------- */
  sword: {
    name: 'سيف النور',
    type: 'spell',
    art: '🗡️',
    spell: {
      kind: 'extraAttack',
      value: 1,
      text: 'مخلوقك يهجم مرتين في الدور ده بدل مرة.'
    },
    text: 'مخلوقك يهجم مرتين في الدور ده.'
  },
  shield: {
    name: 'درع الحجر',
    type: 'spell',
    art: '🛡️',
    spell: {
      kind: 'immune',
      value: 1,
      text: 'مخلوقك ما يتدمّرش للآخر الدور ده — لا بالقتال ولا بالتعاويذ.'
    },
    text: 'مخلوقك ما يتدمّرش للآخر الدور ده.'
  },
  fireball: {
    name: 'كرة النار',
    type: 'spell',
    art: '☄️',
    spell: {
      kind: 'damage',
      value: 800,
      text: '800 ضرر مباشر على نقاط حياة الخصم.'
    },
    text: '800 ضرر مباشر على نقاط حياة الخصم.'
  },
  heal: {
    name: 'نسمة الشفاء',
    type: 'spell',
    art: '💚',
    spell: {
      kind: 'heal',
      value: 1000,
      text: 'تستعيد 1000 نقطة حياة.'
    },
    text: 'تستعيد 1000 نقطة حياة.'
  },
  wipe: {
    name: 'إبادة',
    type: 'spell',
    art: '💥',
    spell: {
      kind: 'destroy',
      value: 0,
      text: 'تدمّر مخلوق واحد من مخلوقات الخصم.'
    },
    text: 'تدمّر مخلوق واحد من مخلوقات الخصم.'
  },
  wisdom: {
    name: 'حكمة الكاتب',
    type: 'spell',
    art: '📜',
    spell: {
      kind: 'draw',
      value: 2,
      text: 'تسحب ورقتين من مجموعتك.'
    },
    text: 'تسحب ورقتين من مجموعتك.'
  }
};

/* --------------------------------------------------------------------------
   blueprint المجموعة: كل عنصر معرّف ورقة، والتكرار = عدد النسخ.
   24 ورقة لكل لاعب (16 مخلوق + 8 تعاويذ).
   -------------------------------------------------------------------------- */
const DECK_BLUEPRINT = [
  // مخلوقات
  'imp', 'imp',
  'ghost',
  'horse', 'horse',
  'falcon', 'falcon',
  'lizard',
  'statue',
  'scorpion', 'scorpion',
  'wolf',
  'genie',
  'sphinx',
  'nileDragon',
  'phoenix',
  // تعاويذ
  'sword', 'sword',
  'shield',
  'fireball', 'fireball',
  'heal',
  'wipe',
  'wisdom'
];

/* إعدادات المبارزة — عدّلها لتغيير طول اللعبة أو صعوبتها */
const RULES = {
  lifePoints: 4000,     // نقاط حياة كل لاعب
  handSize: 5,          // أوراق البداية في اليد
  fieldLimit: 3,        // أقصى عدد مخلوقات في الملعب لكل لاعب
  summonPerTurn: 1,     // استدعاء واحد في الدور
  spellPerTurn: 1,      // تعويذة واحدة في الدور
  drawPerTurn: 1        // سحب ورقة واحدة في بداية الدور
};
