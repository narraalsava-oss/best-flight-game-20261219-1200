// The campaign: 6 islands, 18 sorties (3 per island), 4 weathers. Mission goals differ on
// purpose — dogfight, sink the carrier, ring race, escort, ground strike, and the raider
// airship boss over the last island — so no two sorties ask for the same flying.

export const ISLANDS = [
  { name: 'EMBER CAY', x: 3200, y: 12400, radius: 1500, peak: 0.55, harbor: true, runwayHeading: 90 },
  { name: 'GULLHAVEN', x: 7200, y: 10800, radius: 1700, peak: 0.8, harbor: true, runwayHeading: 45 },
  { name: 'TERN ROCK', x: 11600, y: 12200, radius: 1300, peak: 1.0, harbor: false, runwayHeading: 0 },
  { name: 'BRASS SHOAL', x: 4800, y: 7200, radius: 1800, peak: 0.65, harbor: true, runwayHeading: 135 },
  { name: 'VESPER ISLE', x: 9800, y: 6400, radius: 1600, peak: 0.9, harbor: true, runwayHeading: 90 },
  { name: 'CROWN ATOLL', x: 7600, y: 2600, radius: 2100, peak: 0.75, harbor: true, runwayHeading: 180 },
];

const GOAL_TEXT = {
  patrol: 'CLEAR THE SKY',
  carrier: 'SINK THE CARRIER',
  rings: 'FLY THE RING COURSE',
  escort: 'ESCORT THE MAIL PLANE',
  strike: 'STRIKE THE HARBOR GUNS',
  boss: 'DOWN THE RAIDER AIRSHIP',
};

function sortie(islandIndex, kind, weather, enemies, parScore) {
  return {
    islandIndex,
    kind,
    weather,
    enemies,
    parScore,
    goal: GOAL_TEXT[kind],
    title: `${ISLANDS[islandIndex].name} — ${GOAL_TEXT[kind]}`,
  };
}

export const SORTIES = [
  sortie(0, 'patrol', 'golden', 3, 6000),
  sortie(0, 'rings', 'dawn', 0, 7000),
  sortie(0, 'strike', 'golden', 2, 9000),
  sortie(1, 'escort', 'dawn', 3, 10000),
  sortie(1, 'patrol', 'storm', 4, 11000),
  sortie(1, 'carrier', 'golden', 3, 14000),
  sortie(2, 'rings', 'storm', 0, 12000),
  sortie(2, 'patrol', 'golden', 4, 13000),
  sortie(2, 'strike', 'night', 3, 15000),
  sortie(3, 'carrier', 'storm', 4, 17000),
  sortie(3, 'escort', 'golden', 4, 16000),
  sortie(3, 'carrier', 'dawn', 3, 22000),
  sortie(4, 'patrol', 'night', 5, 19000),
  sortie(4, 'rings', 'golden', 0, 15000),
  sortie(4, 'strike', 'storm', 4, 20000),
  sortie(5, 'carrier', 'night', 5, 24000),
  sortie(5, 'escort', 'storm', 5, 23000),
  sortie(5, 'boss', 'night', 4, 32000),
];

/** Pilot ranks by total score, shown in the hangar beside the medals. */
export const PILOT_RANKS = [
  { name: 'CADET', score: 0 },
  { name: 'WINGMAN', score: 15000 },
  { name: 'FLIGHT LEADER', score: 40000 },
  { name: 'SQUADRON ACE', score: 80000 },
  { name: 'ARCHIPELAGO ACE', score: 140000 },
];

export function pilotRankForScore(totalScore) {
  let rank = PILOT_RANKS[0];
  for (const candidate of PILOT_RANKS) if (totalScore >= candidate.score) rank = candidate;
  return rank.name;
}

/** Gold, silver or bronze for a finished sortie, by score against its par. */
export function medalForScore(score, parScore) {
  if (score >= parScore) return 'GOLD';
  if (score >= parScore * 0.7) return 'SILVER';
  if (score >= parScore * 0.4) return 'BRONZE';
  return 'NONE';
}
