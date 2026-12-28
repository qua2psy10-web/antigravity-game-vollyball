/**
 * IGNITE VOLLEY - Game Configuration, Official Court Line Bounds, Character Roster & AI Presets
 */

export const WORLD = {
  WIDTH: 1280,
  HEIGHT: 720,
  FLOOR_Y: 632,
  WALL_LEFT: 36,        // Outer arena movement limit (maple free zone)
  WALL_RIGHT: 1244,     // Outer arena movement limit (maple free zone)
  COURT_LEFT: 104,      // Official Left White Baseline (outside = OUT!)
  COURT_RIGHT: 1176,    // Official Right White Baseline (outside = OUT!)
  NET_X: 640,
  NET_TOP_Y: 404,
  NET_HALF_WIDTH: 9,
  BLOCK_NET_ZONE: 126,
  GRAVITY: 1960,
  BALL_GRAVITY: 1230,
  BALL_RADIUS: 25,
  MAX_TOUCHES: 3,
};

export const CHARACTERS = [
  {
    id: 'allrounder',
    name: '翔 (ショウ)',
    shortName: '翔',
    number: '10',
    role: 'バランス型 / エース',
    summary: '走攻守すべてが高水準。相棒のトスから多彩なコースへ打ち分ける王道エース。',
    statsDisplay: { speed: 4, jump: 4, power: 4, control: 4 },
    moveSpeed: 480,
    jumpVelocity: 845,
    spikePower: 1.02,
    controlFactor: 1.02,
    blockReach: 1.0,
    bodyScale: 1.0,
    diveSpeed: 700,
    diveDuration: 0.28,
    diveRecovery: 0.15,
    radius: 34,
    hairStyle: 'spiky',
    hairColor: '#1a202c',
    headbandColor: '#f8fafc',
    skinColor: '#f6c69f',
    defaultPartnerId: 'technical',
  },
  {
    id: 'speed',
    name: '疾風 (ハヤテ)',
    shortName: '疾風',
    number: '1',
    role: 'スピード型 / 守護神',
    summary: '圧倒的俊足と高速ダイブ復帰でコート全域をカバー。速攻コンビにも滅法強い。',
    statsDisplay: { speed: 5, jump: 4, power: 3, control: 4 },
    moveSpeed: 585,
    jumpVelocity: 855,
    spikePower: 0.91,
    controlFactor: 1.06,
    blockReach: 0.95,
    bodyScale: 0.96,
    diveSpeed: 825,
    diveDuration: 0.26,
    diveRecovery: 0.08,
    radius: 32,
    hairStyle: 'swept',
    hairColor: '#3b2314',
    headbandColor: '#ffb703',
    skinColor: '#f5c299',
    defaultPartnerId: 'power',
  },
  {
    id: 'power',
    name: '巌 (イワオ)',
    shortName: '巌',
    number: '4',
    role: 'パワー型 / 重砲＆鉄壁',
    summary: 'レシーブを弾き飛ばす超重砲スパイクと、ネット際を制圧する高いブロック壁が武器。',
    statsDisplay: { speed: 3, jump: 3, power: 5, control: 3 },
    moveSpeed: 415,
    jumpVelocity: 795,
    spikePower: 1.22,
    controlFactor: 0.9,
    blockReach: 1.16,
    bodyScale: 1.08,
    diveSpeed: 630,
    diveDuration: 0.29,
    diveRecovery: 0.2,
    radius: 37,
    hairStyle: 'short',
    hairColor: '#12151a',
    headbandColor: '#ef4444',
    skinColor: '#eab68c',
    defaultPartnerId: 'technical',
  },
  {
    id: 'technical',
    name: '巧 (タクミ)',
    shortName: '巧',
    number: '7',
    role: 'テクニカル型 / 司令塔',
    summary: '最高到達点ジャンプと精密トス・鋭い変化球を操る天才セッター兼トリックスター。',
    statsDisplay: { speed: 3, jump: 5, power: 3, control: 5 },
    moveSpeed: 445,
    jumpVelocity: 910,
    spikePower: 0.94,
    controlFactor: 1.26,
    blockReach: 1.04,
    bodyScale: 0.99,
    diveSpeed: 675,
    diveDuration: 0.28,
    diveRecovery: 0.14,
    radius: 33,
    hairStyle: 'parted',
    hairColor: '#1e2f48',
    headbandColor: '#38bdf8',
    skinColor: '#f8cba6',
    defaultPartnerId: 'allrounder',
  },
];

export const CPU_PRESETS = {
  easy: {
    id: 'easy',
    label: '初級',
    reactionDelay: 0.22,
    aimError: 62,
    speedMult: 0.78,
    spikeChance: 0.45,
    diveChance: 0.3,
    blockChance: 0.22,
    tacticalSmartness: 0.25,
  },
  normal: {
    id: 'normal',
    label: '中級',
    reactionDelay: 0.11,
    aimError: 30,
    speedMult: 0.92,
    spikeChance: 0.75,
    diveChance: 0.65,
    blockChance: 0.52,
    tacticalSmartness: 0.58,
  },
  hard: {
    id: 'hard',
    label: '上級',
    reactionDelay: 0.045,
    aimError: 12,
    speedMult: 1.0,
    spikeChance: 0.92,
    diveChance: 0.88,
    blockChance: 0.78,
    tacticalSmartness: 0.84,
  },
  ace: {
    id: 'ace',
    label: '極級',
    reactionDelay: 0.015,
    aimError: 4,
    speedMult: 1.06,
    spikeChance: 0.98,
    diveChance: 0.98,
    blockChance: 0.92,
    tacticalSmartness: 0.97,
  },
};

export function getCharacterById(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}

export function getPartnerCharacter(mainCharId, explicitPartnerId = null) {
  if (explicitPartnerId && explicitPartnerId !== mainCharId) {
    return getCharacterById(explicitPartnerId);
  }
  const main = getCharacterById(mainCharId);
  return getCharacterById(main.defaultPartnerId);
}
