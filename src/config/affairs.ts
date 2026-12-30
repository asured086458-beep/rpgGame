import { AffairDef, AffairId } from '../types';

export const AFFAIR_ORDER: AffairId[] = ['farm', 'taunt', 'bow', 'wall'];

/**
 * What can be done from the city wall. All four compete with towers for the same gold or the same
 * attention: farms and war letters raise the grain paid after every wave, crossbows and masonry
 * protect the gate itself. `costs` holds the price of each level; a war letter costs no gold.
 */
export const AFFAIRS: Record<AffairId, AffairDef> = {
  farm: { id: 'farm', name: '屯田', maxLevel: 4, costs: [25, 40, 55, 70] },
  taunt: { id: 'taunt', name: '战书', maxLevel: 5, costs: [] },
  bow: { id: 'bow', name: '床弩', maxLevel: 3, costs: [45, 75, 110] },
  wall: { id: 'wall', name: '筑城', maxLevel: 4, costs: [40, 60, 80, 100] },
};

/** Gold per wave from one farm, and from one war letter that was won. */
export const FARM_INCOME = 12;
export const TAUNT_INCOME = 7;
/** Those who answer a war letter are hardier than the rest of their wave. */
export const TAUNT_HP = 1.3;

/** One layer of masonry: more life for the gate, and more repair than that. */
export const WALL_MAX_HP = 10;
export const WALL_REPAIR = 20;

/** Crossbows cover this much road in front of the gate and shoot this often. */
export const BOW_RANGE = 200;
export const BOW_INTERVAL = 1.4;

/** Follows the life of the enemies, so that a bow bought early still counts later. */
export function getBowDamage(wave: number): number {
  return Math.round(40 * (1 + (wave - 1) * 0.45));
}

/** Enemies that answer a war letter, on top of those that come anyway. */
export function getTauntCount(wave: number): number {
  return Math.min(14, 6 + Math.floor(wave / 2));
}
