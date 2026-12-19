// The hangar roster: 12 dieselpunk prop-fighters, 8 unlocked at the start, each with its own
// speed, turn, armor, firepower and fuel. The crimson Emberwing Mk.I is the hero aircraft
// whose livery threads through every screenshot. Loadout parts (4 weapons x 4 armor x
// 4 engines = 64 combinations) bend those stats before a sortie.

export const AIRCRAFT = [
  { id: 'emberwing', name: 'EMBERWING Mk.I', role: 'ACE FIGHTER', speed: 8, turn: 8, armor: 6, fire: 8, fuel: 7, cost: 0, body: '#b3232e', accent: '#f2e3c2', trim: '#2b2f3a', silhouette: 0 },
  { id: 'gull', name: 'GULLWING S-2', role: 'SCOUT', speed: 7, turn: 9, armor: 4, fire: 5, fuel: 8, cost: 0, body: '#2e7d8c', accent: '#f2e3c2', trim: '#173f4e', silhouette: 1 },
  { id: 'brass', name: 'BRASSHORNET', role: 'INTERCEPTOR', speed: 9, turn: 6, armor: 5, fire: 7, fuel: 5, cost: 0, body: '#c98a2d', accent: '#3a2c18', trim: '#f2e3c2', silhouette: 2 },
  { id: 'tern', name: 'TERN DART', role: 'LIGHT FIGHTER', speed: 8, turn: 10, armor: 3, fire: 5, fuel: 6, cost: 0, body: '#e8e2d4', accent: '#2e7d8c', trim: '#b3232e', silhouette: 1 },
  { id: 'vesper', name: 'VESPER OWL', role: 'NIGHT FIGHTER', speed: 7, turn: 7, armor: 6, fire: 8, fuel: 7, cost: 0, body: '#33415e', accent: '#ffc95e', trim: '#10182c', silhouette: 3 },
  { id: 'harbor', name: 'HARBOR MULE', role: 'STRIKE', speed: 6, turn: 5, armor: 9, fire: 9, fuel: 8, cost: 0, body: '#4d6b4f', accent: '#e8cf9e', trim: '#24382a', silhouette: 3 },
  { id: 'corsair', name: 'CORSAIR K-7', role: 'DOGFIGHTER', speed: 8, turn: 8, armor: 5, fire: 7, fuel: 6, cost: 0, body: '#7a3b5e', accent: '#f2e3c2', trim: '#2b1830', silhouette: 0 },
  { id: 'albatross', name: 'ALBATROSS', role: 'LONG PATROL', speed: 6, turn: 6, armor: 7, fire: 6, fuel: 10, cost: 0, body: '#8a9ba8', accent: '#b3232e', trim: '#33424e', silhouette: 2 },
  { id: 'ember2', name: 'EMBERWING Mk.II', role: 'ACE FIGHTER', speed: 9, turn: 9, armor: 7, fire: 9, fuel: 7, cost: 12000, body: '#8f1d27', accent: '#ffc95e', trim: '#1c1f28', silhouette: 0 },
  { id: 'kraken', name: 'KRAKEN B-9', role: 'TORPEDO BOMBER', speed: 5, turn: 4, armor: 10, fire: 10, fuel: 9, cost: 18000, body: '#27503f', accent: '#ffc95e', trim: '#122a20', silhouette: 3 },
  { id: 'zephyr', name: 'ZEPHYR X', role: 'RACER', speed: 10, turn: 9, armor: 3, fire: 6, fuel: 5, cost: 24000, body: '#e8875a', accent: '#1d4e6b', trim: '#f4f7fa', silhouette: 1 },
  { id: 'crown', name: 'CROWN ACE', role: 'FLAGSHIP', speed: 9, turn: 9, armor: 8, fire: 10, fuel: 8, cost: 36000, body: '#1c1f28', accent: '#ffc95e', trim: '#b3232e', silhouette: 2 },
];

export const LOADOUT_PARTS = {
  weapon: [
    { name: 'TWIN .50s', fire: 0, missiles: 6 },
    { name: 'CANNON PODS', fire: 2, missiles: 4 },
    { name: 'ROCKET RAILS', fire: 1, missiles: 8 },
    { name: 'SEEKER RACK', fire: 0, missiles: 10 },
  ],
  armor: [
    { name: 'CANVAS SKIN', armor: 0, speed: 1 },
    { name: 'BRASS PLATE', armor: 2, speed: 0 },
    { name: 'KEVLAR WEAVE', armor: 1, speed: 0 },
    { name: 'IRONCLAD', armor: 4, speed: -1 },
  ],
  engine: [
    { name: 'STOCK RADIAL', speed: 0, fuel: 0 },
    { name: 'TURBOCHARGED', speed: 1, fuel: -1 },
    { name: 'LONG-RANGE TANKS', speed: 0, fuel: 3 },
    { name: 'RACING TUNED', speed: 2, fuel: -2 },
  ],
};

/** The stats a sortie actually flies with: airframe plus the three fitted loadout parts. */
export function effectiveStats(aircraftIndex, loadout) {
  const plane = AIRCRAFT[aircraftIndex];
  const weapon = LOADOUT_PARTS.weapon[loadout.weapon];
  const armor = LOADOUT_PARTS.armor[loadout.armor];
  const engine = LOADOUT_PARTS.engine[loadout.engine];
  const clampStat = (value) => Math.max(1, Math.min(12, value));
  return {
    speed: clampStat(plane.speed + armor.speed + engine.speed),
    turn: clampStat(plane.turn),
    armor: clampStat(plane.armor + armor.armor),
    fire: clampStat(plane.fire + weapon.fire),
    fuel: clampStat(plane.fuel + engine.fuel),
    missiles: weapon.missiles,
    maxSpeedKt: 260 + clampStat(plane.speed + armor.speed + engine.speed) * 22,
    stallSpeedKt: 118 - plane.turn * 4,
    hull: 60 + clampStat(plane.armor + armor.armor) * 9,
    fuelCapacity: 46 + clampStat(plane.fuel + engine.fuel) * 8,
  };
}

/** How many of the 12 aircraft the pilot may fly: 8 from the start, the rest bought with score. */
export function unlockedAircraftCount(totalScore) {
  return AIRCRAFT.filter((plane) => plane.cost === 0 || totalScore >= plane.cost).length;
}

export function isAircraftUnlocked(aircraftIndex, totalScore) {
  const plane = AIRCRAFT[aircraftIndex];
  return plane.cost === 0 || totalScore >= plane.cost;
}
