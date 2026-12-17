/* ==========================================================================
   cards.js — بيانات الأوراق
   --------------------------------------------------------------------------
   كل ورقة كائن بسيط في الكائن CARDS، ومفتاحه هو المعرّف (id).
   لتوسيع اللعبة: أضف ورقة جديدة هنا، ثم ضع معرّفها في DECK_BLUEPRINT.

   أنواع الأوراق:
     type: 'creature' — مخلوق: له atk (هجوم) و def (دفاع) و stars (نجوم).
     type: 'spell'    — تعويذة: لها spell.kind و spell.value.

   أنواع التعاويذ (spell.kind):
     buff_atk  زيادة هجوم مخلوق بمقدار value (دائم).
     buff_def  زيادة دفاع مخلوق بمقدار value (دائم).
     damage    إلحاق value ضرر مباشر بنقاط حياة الخصم.
     heal      استعادة value نقطة حياة لك.
     destroy   تدمير مخلوق خصم واحد (يُختار).
     draw      سحب value أوراق من مجموعتك.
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
    text: 'أضعف المخلوقات، لكنه يظهر بسرعة.'
  },
  ghost: {
    name: 'شبح البيت المهجور',
    type: 'creature',
    stars: 1,
    atk: 800,
    def: 600,
    art: '👻',
    text: 'يمرّ من الحيطان ولا يخاف شيئًا.'
  },
  horse: {
    name: 'حصان الريح',
    type: 'creature',
    stars: 2,
    atk: 1000,
    def: 800,
    art: '🐎',
    text: 'سريع كالريح في الصحرا.'
  },
  falcon: {
    name: 'صقر الصحراء',
    type: 'creature',
    stars: 2,
    atk: 1100,
    def: 700,
    art: '🦅',
    text: 'يهجم من فوق، دفاعه ضعيف.'
  },
  lizard: {
    name: 'سحلية الرمال',
    type: 'creature',
    stars: 2,
    atk: 900,
    def: 1200,
    art: '🦎',
    text: 'بتستخبى في الرمل وتستحمل الضرب.'
  },
  statue: {
    name: 'تمثال الجرانيت',
    type: 'creature',
    stars: 3,
    atk: 700,
    def: 1800,
    art: '🗿',
    text: 'حيطة قدامك: دفاع عالي وهجوم ضعيف.'
  },
  scorpion: {
    name: 'عقرب النار',
    type: 'creature',
    stars: 3,
    atk: 1400,
    def: 1000,
    art: '🦂',
    text: 'لسعته بتولّع.'
  },
  wolf: {
    name: 'ذئب الليل',
    type: 'creature',
    stars: 3,
    atk: 1500,
    def: 1100,
    art: '🐺',
    text: 'بيصطاد لوحده ومابيرجعش.'
  },
  genie: {
    name: 'مارد القنديل',
    type: 'creature',
    stars: 4,
    atk: 1600,
    def: 1400,
    art: '🧞',
    text: 'قوي في الهجوم والدفاع مع بعض.'
  },
  sphinx: {
    name: 'أبو الهول',
    type: 'creature',
    stars: 4,
    atk: 1700,
    def: 2000,
    art: '🦁',
    text: 'حارس البوابة: أصعب مخلوق في تدميره.'
  },
  nileDragon: {
    name: 'تنين النيل',
    type: 'creature',
    stars: 4,
    atk: 1900,
    def: 1500,
    art: '🐉',
    text: 'بيطلع من المية ويحرق كل حاجة.'
  },
  phoenix: {
    name: 'طائر الفينيق',
    type: 'creature',
    stars: 5,
    atk: 2300,
    def: 1800,
    art: '🔥',
    text: 'أقوى ورقة في المجموعة.'
  },

  /* ------------------------------ تعاويذ ------------------------------- */
  sword: {
    name: 'سيف النور',
    type: 'spell',
    art: '🗡️',
    text: 'مخلوق واحد من مخلوقاتك يكسب +700 هجوم بشكل دائم.',
    spell: { kind: 'buff_atk', value: 700 }
  },
  shield: {
    name: 'درع الحجر',
    type: 'spell',
    art: '🛡️',
    text: 'مخلوق واحد من مخلوقاتك يكسب +700 دفاع بشكل دائم.',
    spell: { kind: 'buff_def', value: 700 }
  },
  fireball: {
    name: 'كرة النار',
    type: 'spell',
    art: '☄️',
    text: '800 ضرر مباشر على نقاط حياة الخصم.',
    spell: { kind: 'damage', value: 800 }
  },
  heal: {
    name: 'نسمة الشفاء',
    type: 'spell',
    art: '💚',
    text: 'تستعيد 1000 نقطة حياة.',
    spell: { kind: 'heal', value: 1000 }
  },
  wipe: {
    name: 'إبادة',
    type: 'spell',
    art: '💥',
    text: 'تدمّر مخلوق واحد من مخلوقات الخصم.',
    spell: { kind: 'destroy', value: 0 }
  },
  wisdom: {
    name: 'حكمة الكاتب',
    type: 'spell',
    art: '📜',
    text: 'تسحب ورقتين من مجموعتك.',
    spell: { kind: 'draw', value: 2 }
  }
};

/* --------------------------------------------------------------------------
   blueprint المجموعة: كل عنصر هو معرّف ورقة. التكرار = عدد النسخ.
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

/* إعدادات المبارزة — عدّلها لتغيير صعوبة اللعبة أو طولها */
const RULES = {
  lifePoints: 4000,     // نقاط حياة كل لاعب
  handSize: 5,          // أوراق البداية في اليد
  fieldLimit: 3,        // أقصى عدد مخلوقات في الملعب لكل لاعب
  summonPerTurn: 1,     // استدعاء واحد في الدور
  spellPerTurn: 1,      // تعويذة واحدة في الدور
  drawPerTurn: 1        // سحب ورقة واحدة في بداية الدور
};
