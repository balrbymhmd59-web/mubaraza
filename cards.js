/* ==========================================================================
   cards.js — بيانات اللعبة: الأبطال، الأوراق، الكلمات المفتاحية، والقواعد
   --------------------------------------------------------------------------
   عالم اللعبة من عندنا: صحرا ونيل وأساطير مصرية. الأسماء والقدرات كلها هنا
   عشان تعدّلها من مكان واحد.

   أنواع الأوراق (type):
     creature — مخلوق: له تكلفة مانا، هجوم (atk)، وحياة (hp)، وممكن يكون له
                كلمة مفتاحية أو قدرة تفعّلها بإيدك.
     spell    — تعويذة: بتتّلعب مرة واحدة وبعدين تروح للجراب.
     counter  — فخ: بيتحط على وشه لتحت في منطقة الفخاخ، وبيشتغل لوحده أول ما
                شرطه يحصل، وبعدها بيتشال.

   حقول الورقة:
     cost        تكلفة المانا.
     keywords    مصفوفة كلمات مفتاحية (شوف KEYWORDS تحت).
     skill       قدرة بتفعّلها بإيدك في دورك: {name, cost, kind, value, text}.
     spell       تعويذة: {kind, value, text}.
     counter     فخ: {trigger, value, text}.

   أنواع قدرات المخلوقات (skill.kind):
     damage        ضرر لمخلوق تختاره.
     heal          استعادة حياة (لمخلوق أو للبطل).
     buff          زيادة هجوم/حياة لمخلوق تاني (+value هجوم و +value2 حياة).
     draw          سحب ورقة.
     sacrifice     يدمّر نفسه ويستعيد حياة لبطلك.

   أنواع التعاويذ (spell.kind):
     damageTarget  ضرر لأي هدف (مخلوق أو بطل).
     healHero      استعادة حياة للبطل.
     shield        مخلوق يكسب «درع».
     draw          سحب أوراق.
     destroy       تدمير مخلوق.
     storm         ضرر لكل مخلوقات الخصم.
     silence       إلغاء قدرات وكلمات مخلوق.

   شروط الفخاخ (counter.trigger):
     attackHero    لما مخلوق الخصم يهجم على بطلك.
     enemySpell    لما الخصم يلعب تعويذة.
     lethal        لما مخلوق من مخلوقاتك ياخد ضرر قاتل.
   ========================================================================== */

/* --------------------------- الكلمات المفتاحية --------------------------- */
const KEYWORDS = {
  cleave: {
    name: 'اختراق',
    icon: '💥',
    text: 'لما يهجم على مخلوق، بيلحق نفس الضرر بالمخلوقين اللي جنبه كمان.'
  },
  vampirism: {
    name: 'امتصاص',
    icon: '🩸',
    text: 'لما يهجم، صاحبه يستعيد حياة بقدر الضرر اللي لحقه في الهدف.'
  },
  resurrect: {
    name: 'إحياء',
    icon: '♻️',
    text: 'أول مرة يتقتل، يرجع الملعب تاني بـ1 حياة.'
  },
  shield: {
    name: 'درع',
    icon: '🛡️',
    text: 'أول ضرر يجيله ما بيأثرش عليه خالص.'
  },
  silence: {
    name: 'صمت',
    icon: '🤫',
    text: 'لما يضرب مخلوق، بيلغي قدرته وكل كلماته المفتاحية.'
  }
};

/* ------------------------------- الأبطال ------------------------------- */
const HEROES = {
  me: {
    name: 'حارسة الشمس',
    art: '☀️',
    img: 'hero-me.webp',
    hp: 30,
    power: {
      name: 'شعاع الشمس',
      cost: 2,
      kind: 'damage',
      value: 2,
      text: 'تلحق 2 ضرر بأي هدف: مخلوق أو بطل الخصم.'
    }
  },
  opp: {
    name: 'سيد الرمال',
    art: '🌪️',
    img: 'hero-opp.webp',
    hp: 30,
    power: {
      name: 'خادم الرمال',
      cost: 2,
      kind: 'summon',
      tokenId: 'sandServant',
      text: 'يستدعي «خادم الرمال» 2/1 لو فيه مكان في ملعبه.'
    }
  }
};

/* ------------------------------ الأوراق ------------------------------- */
const CARDS = {
  /* ----------------------------- مخلوقات ----------------------------- */
  sandImp: {
    name: 'جني الرمال',
    type: 'creature',
    cost: 1,
    atk: 1,
    hp: 2,
    art: '👺',
    img: 'sand-imp.webp',
    skill: {
      name: 'تضحية',
      cost: 0,
      kind: 'sacrifice',
      value: 3,
      text: 'دمّر جني الرمال واستعيد 3 حياة لبطلك.'
    }
  },
  falcon: {
    name: 'صقر الصحراء',
    type: 'creature',
    cost: 2,
    atk: 2,
    hp: 1,
    art: '🦅',
    img: 'falcon.webp',
    keywords: ['cleave']
  },
  lizard: {
    name: 'سحلية الرمال',
    type: 'creature',
    cost: 2,
    atk: 1,
    hp: 3,
    art: '🦎',
    img: 'lizard.webp',
    keywords: ['shield']
  },
  scorpion: {
    name: 'عقرب النار',
    type: 'creature',
    cost: 3,
    atk: 3,
    hp: 2,
    art: '🦂',
    img: 'scorpion.webp',
    skill: {
      name: 'لسعة',
      cost: 1,
      kind: 'damage',
      value: 1,
      text: 'يلحق 1 ضرر بأي مخلوق.'
    }
  },
  ghost: {
    name: 'شبح البيت المهجور',
    type: 'creature',
    cost: 3,
    atk: 2,
    hp: 2,
    art: '👻',
    img: 'ghost.webp',
    keywords: ['resurrect']
  },
  priest: {
    name: 'كاهن النيل',
    type: 'creature',
    cost: 3,
    atk: 2,
    hp: 3,
    art: '🧙',
    img: 'priest.webp',
    skill: {
      name: 'بركة النيل',
      cost: 1,
      kind: 'heal',
      value: 2,
      text: 'استعد 2 حياة لمخلوق أو لبطلك.'
    }
  },
  wolf: {
    name: 'ذئب الليل',
    type: 'creature',
    cost: 4,
    atk: 4,
    hp: 3,
    art: '🐺',
    img: 'wolf.webp',
    keywords: ['vampirism']
  },
  statue: {
    name: 'تمثال الجرانيت',
    type: 'creature',
    cost: 4,
    atk: 2,
    hp: 6,
    art: '🗿',
    img: 'statue.webp',
    skill: {
      name: 'تدعيم',
      cost: 1,
      kind: 'buff',
      value: 0,
      value2: 2,
      text: 'مخلوق تاني يكسب +0/+2 لحد آخر المباراة.'
    }
  },
  genie: {
    name: 'مارد القنديل',
    type: 'creature',
    cost: 5,
    atk: 4,
    hp: 4,
    art: '🧞',
    img: 'genie.webp',
    skill: {
      name: 'أمنية',
      cost: 2,
      kind: 'draw',
      value: 1,
      text: 'اسحب ورقة.'
    }
  },
  sphinx: {
    name: 'أبو الهول',
    type: 'creature',
    cost: 5,
    atk: 4,
    hp: 5,
    art: '🦁',
    img: 'sphinx.webp',
    keywords: ['silence']
  },
  dragon: {
    name: 'تنين النيل',
    type: 'creature',
    cost: 6,
    atk: 6,
    hp: 5,
    art: '🐉',
    img: 'dragon.webp',
    keywords: ['cleave']
  },
  phoenix: {
    name: 'طائر الفينيق',
    type: 'creature',
    cost: 7,
    atk: 6,
    hp: 6,
    art: '🔥',
    img: 'phoenix.webp',
    keywords: ['resurrect']
  },

  /* ------------------------------ تعاويذ ------------------------------ */
  fireball: {
    name: 'كرة النار',
    type: 'spell',
    cost: 2,
    art: '☄️',
    img: 'fireball.webp',
    spell: { kind: 'damageTarget', value: 3, text: '3 ضرر لأي هدف: مخلوق أو بطل.' }
  },
  breeze: {
    name: 'نسمة الشفاء',
    type: 'spell',
    cost: 1,
    art: '💚',
    img: 'breeze.webp',
    spell: { kind: 'healHero', value: 3, text: 'استعد 3 حياة لبطلك.' }
  },
  sunShield: {
    name: 'درع الشمس',
    type: 'spell',
    cost: 1,
    art: '🛡️',
    img: 'sun-shield.webp',
    spell: { kind: 'shield', value: 0, text: 'مخلوق من مخلوقاتك يكسب «درع».' }
  },
  wisdom: {
    name: 'حكمة الكاتب',
    type: 'spell',
    cost: 2,
    art: '📜',
    img: 'wisdom.webp',
    spell: { kind: 'draw', value: 2, text: 'اسحب ورقتين.' }
  },
  storm: {
    name: 'عاصفة الرمال',
    type: 'spell',
    cost: 3,
    art: '🌪️',
    img: 'storm.webp',
    spell: { kind: 'storm', value: 2, text: '2 ضرر لكل مخلوقات الخصم.' }
  },
  eradicate: {
    name: 'إبادة',
    type: 'spell',
    cost: 4,
    art: '💀',
    img: 'eradicate.webp',
    spell: { kind: 'destroy', value: 0, text: 'دمّر مخلوق واحد من مخلوقات الخصم.' }
  },
  hush: {
    name: 'صمت',
    type: 'spell',
    cost: 1,
    art: '🤫',
    img: 'hush.webp',
    spell: { kind: 'silence', value: 0, text: 'ألغي قدرة مخلوق وكل كلماته المفتاحية.' }
  },

  /* ------------------------------- فخاخ ------------------------------- */
  sandTrap: {
    name: 'فخ الرمال',
    type: 'counter',
    cost: 1,
    art: '🕳️',
    img: 'sand-trap.webp',
    counter: {
      trigger: 'attackHero',
      value: 3,
      text: 'لما مخلوق يهجم على بطلك، ياخد 3 ضرر قبل ما يضرب.'
    }
  },
  mirror: {
    name: 'مرآة الغدر',
    type: 'counter',
    cost: 1,
    art: '🪞',
    img: 'mirror.webp',
    counter: {
      trigger: 'enemySpell',
      value: 0,
      text: 'لما الخصم يلعب تعويذة، تلغيها وتروح هي.'
    }
  },
  deathGuard: {
    name: 'حارس الموت',
    type: 'counter',
    cost: 2,
    art: '⚱️',
    img: 'death-guard.webp',
    counter: {
      trigger: 'lethal',
      value: 0,
      text: 'لما مخلوق من مخلوقاتك ياخد ضرر قاتل، يفضل عايش بـ1 حياة.'
    }
  }
};

/* مخلوق مستدعى بقدرة البطل (مش من ضمن المجموعة) */
const TOKENS = {
  sandServant: {
    name: 'خادم الرمال',
    type: 'creature',
    cost: 0,
    atk: 2,
    hp: 1,
    art: '🗿',
    img: 'sand-servant.webp',
    token: true
  }
};

/* --------------------------------------------------------------------------
   المجموعة: 30 ورقة لكل لاعب.
   -------------------------------------------------------------------------- */
const DECK_BLUEPRINT = [
  // مخلوقات (20)
  'sandImp', 'sandImp',
  'falcon', 'falcon',
  'lizard', 'lizard',
  'scorpion', 'scorpion',
  'ghost', 'ghost',
  'priest', 'priest',
  'wolf', 'wolf',
  'statue',
  'genie',
  'sphinx',
  'dragon',
  'phoenix',
  // تعاويذ (8)
  'fireball', 'fireball',
  'breeze',
  'sunShield',
  'wisdom',
  'storm',
  'eradicate',
  'hush',
  // فخاخ (3)
  'sandTrap',
  'mirror',
  'deathGuard'
];

/* قواعد اللعبة — عدّلها من هنا */
const RULES = {
  heroHp: 30,        // حياة البطل
  boardLimit: 4,     // أقصى مخلوقات في الملعب لكل لاعب
  counterLimit: 2,   // أقصى فخاخ على وشها لتحت
  handStartMe: 3,    // أوراق البداية للاعب
  handStartOpp: 4,   // أوراق البداية للكمبيوتر (تعويض إنه بيلعب تاني)
  handLimit: 8,      // أقصى عدد أوراق في اليد
  maxMana: 10,       // أقصى مانا
  drawPerTurn: 1,    // سحب ورقة كل دور
  fatigue: 2         // ضرر على البطل لو حاول يسحب ومفيش أوراق
};
