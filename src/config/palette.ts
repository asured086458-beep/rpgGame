/**
 * 锁定 60/30/10 国风机关潮玩色板规范
 * - 60% 暖奶油白 #F6EFE3 + 薄荷山林绿 #A8D8B0
 * - 30% 哑光木纹 #8A6D4B、帆布青石 #D9C7A7、磨砂岩灰 #9AA5A0
 * - 10% 朱砂珊瑚橙 #FF6B35、泥金亮黄 #FFC53D
 * - 严禁荧光紫、蓝紫渐变、霓虹描边、玻璃拟态
 * - 全局唯一左上 45° 打光，右下深灰绿接地阴影 rgba(52, 74, 59, 0.35)
 */
export const PALETTE = {
  // 60% 主底色
  cream: '#F6EFE3',
  creamSoft: '#FAF6EE',
  creamDeep: '#EAE0CE',
  mint: '#A8D8B0',
  mintLight: '#CBEAD0',
  mintDeep: '#7EB688',
  mintForest: '#5C9267',

  // 30% 结构材质色
  wood: '#8A6D4B',
  woodDark: '#5B442C',
  woodLight: '#A88964',
  ink: '#35291E',
  inkSoft: '#635241',
  canvas: '#D9C7A7',
  canvasDeep: '#C2AD88',
  slate: '#9AA5A0',
  slateDark: '#6E7A75',
  slateLight: '#BCC5C1',

  // 10% 点睛高亮色
  coral: '#FF6B35',
  coralDark: '#D44D1C',
  coralSoft: '#FFE1D4',
  gold: '#FFC53D',
  goldDark: '#CF9211',
  goldSoft: '#FFF1C7',

  // 接地阴影与语义辅助色（全部约束在低饱和自然矿物色系内）
  contactShadow: 'rgba(52, 74, 59, 0.35)',
  softShadow: 'rgba(53, 41, 30, 0.16)',
  hpGreen: '#5D9E6A',
  hpWarn: '#E09A2B',
  hpDanger: '#D9542B',
  frostJade: '#84BEB4',
  poisonMoss: '#7DA352',
  shieldStone: '#7BA89E',
} as const;
