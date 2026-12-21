import {
  phaseNames,
  tables,
  type Match,
  type Phase,
  type State,
  type TableId,
} from "./types";
import { qualifiers } from "./tournament";

export type KnockoutPhase =
  | "PRELIMINARY"
  | "ROUND_OF_16"
  | "QUARTER_FINALS"
  | "SEMI_FINALS"
  | "FINAL";

export const KNOCKOUT_PHASES: KnockoutPhase[] = [
  "PRELIMINARY",
  "ROUND_OF_16",
  "QUARTER_FINALS",
  "SEMI_FINALS",
  "FINAL",
];

export interface BracketSlot {
  teamId: string | null;
  label: string;
  seed: number | null;
  wins: number | null;
  isWinner: boolean;
  isLoser: boolean;
  isProvisional: boolean;
}

export interface BracketMatchNode {
  id: string;
  phase: KnockoutPhase;
  order: number;
  table: TableId;
  status: "completed" | "playing" | "scheduled" | "projected";
  a: BracketSlot;
  b: BracketSlot;
}

export interface BracketRoundColumn {
  phase: KnockoutPhase;
  title: string;
  shortTitle: string;
  isCurrent: boolean;
  isCompleted: boolean;
  isProjected: boolean;
  matches: BracketMatchNode[];
  byes: { teamId: string; name: string; seed: number }[];
}

export interface TournamentBracket {
  qualifierCount: number;
  isProvisionalSeeds: boolean;
  rounds: BracketRoundColumn[];
  champion: { teamId: string; name: string; seed: number | null } | null;
}

const SHORT_TITLES: Record<KnockoutPhase, string> = {
  PRELIMINARY: "PRÈVIA",
  ROUND_OF_16: "OCTAUS",
  QUARTER_FINALS: "QUARTS",
  SEMI_FINALS: "SEMIFINALS",
  FINAL: "GRAN FINAL",
};

const MATCH_PREFIX: Record<KnockoutPhase, string> = {
  PRELIMINARY: "P",
  ROUND_OF_16: "O",
  QUARTER_FINALS: "Q",
  SEMI_FINALS: "S",
  FINAL: "F",
};

function roundNameForCount(n: number): KnockoutPhase {
  if (n === 16) return "ROUND_OF_16";
  if (n === 8) return "QUARTER_FINALS";
  if (n === 4) return "SEMI_FINALS";
  return "FINAL";
}

function teamLabel(s: State, id: string): string {
  const t = s.teams.find((x) => x.id === id);
  return t ? t.shortName || t.name : "—";
}

interface SurvivorRef {
  teamId: string | null;
  label: string;
  seed: number;
  isProvisional: boolean;
}

function matchWins(m: Match): { a: number; b: number } | null {
  if (m.status !== "completed" || !m.games.length) return null;
  const a = m.games.filter((g) => g.a > g.b).length;
  return { a, b: m.games.length - a };
}

function roundOrderSequence(qualifierCount: number): {
  phases: KnockoutPhase[];
  extra: number;
  power: number;
} {
  if (qualifierCount < 2) return { phases: [], extra: 0, power: 0 };
  const power = 2 ** Math.floor(Math.log2(qualifierCount));
  const extra = qualifierCount - power;
  const phases: KnockoutPhase[] = [];
  if (extra > 0) phases.push("PRELIMINARY");
  let count = power;
  while (count >= 2) {
    phases.push(roundNameForCount(count));
    count = count / 2;
  }
  return { phases, extra, power };
}

export function buildTournamentBracket(s: State): TournamentBracket {
  const hasRealSeeds = s.seeds.length > 0;
  const provisionalIds = qualifiers(s).map((r) => r.id);
  const seedIds = hasRealSeeds ? s.seeds : provisionalIds;
  const isProvisionalSeeds = !hasRealSeeds;
  const qualifierCount = seedIds.length;
  const seedIndexOf = (id: string) => {
    const idx = seedIds.indexOf(id);
    return idx >= 0 ? idx + 1 : 999;
  };

  if (qualifierCount < 2) {
    return {
      qualifierCount,
      isProvisionalSeeds,
      rounds: [],
      champion: null,
    };
  }

  const { phases, extra } = roundOrderSequence(qualifierCount);
  const rounds: BracketRoundColumn[] = [];

  // Track the ordered survivor pool entering each phase using the exact
  // re-seeding rules from engine/tournament.ts `advance()`.
  let incomingPool: SurvivorRef[] = seedIds.map((id, i) => ({
    teamId: id,
    label: teamLabel(s, id),
    seed: i + 1,
    isProvisional: isProvisionalSeeds,
  }));

  for (const phase of phases) {
    const actualMatches = s.matches
      .filter((m) => m.phase === phase)
      .sort((a, b) => a.order - b.order);

    const isCurrent = s.phase === phase;
    const isCompleted =
      actualMatches.length > 0 &&
      actualMatches.every((m) => m.status === "completed");
    const isProjected = actualMatches.length === 0;

    let nodes: BracketMatchNode[] = [];
    let byes: { teamId: string; name: string; seed: number }[] = [];
    let nextPool: SurvivorRef[] = [];

    if (!isProjected) {
      // Render exact matches created by the engine.
      nodes = actualMatches.map((m, idx) => {
        const score = matchWins(m);
        const seedA = seedIndexOf(m.a);
        const seedB = seedIndexOf(m.b);
        return {
          id: m.id,
          phase,
          order: idx,
          table: m.table,
          status: m.status,
          a: {
            teamId: m.a,
            label: teamLabel(s, m.a),
            seed: seedA < 999 ? seedA : null,
            wins: score ? score.a : null,
            isWinner: m.status === "completed" && m.winner === m.a,
            isLoser: m.status === "completed" && m.winner !== m.a,
            isProvisional: false,
          },
          b: {
            teamId: m.b,
            label: teamLabel(s, m.b),
            seed: seedB < 999 ? seedB : null,
            wins: score ? score.b : null,
            isWinner: m.status === "completed" && m.winner === m.b,
            isLoser: m.status === "completed" && m.winner !== m.b,
            isProvisional: false,
          },
        };
      });

      if (phase === "PRELIMINARY") {
        const playedIds = new Set(actualMatches.flatMap((m) => [m.a, m.b]));
        const byeIds = seedIds.filter((id) => !playedIds.has(id));
        byes = byeIds.map((id) => ({
          teamId: id,
          name: teamLabel(s, id),
          seed: seedIndexOf(id),
        }));
        nextPool.push(
          ...byeIds.map((id) => ({
            teamId: id,
            label: teamLabel(s, id),
            seed: seedIndexOf(id),
            isProvisional: false,
          })),
        );
      }

      for (let i = 0; i < actualMatches.length; i++) {
        const m = actualMatches[i];
        if (m.status === "completed" && m.winner) {
          nextPool.push({
            teamId: m.winner,
            label: teamLabel(s, m.winner),
            seed: seedIndexOf(m.winner),
            isProvisional: false,
          });
        } else {
          // Match is still playing or scheduled: hold its provisional slot at the
          // higher seed's rank so the upcoming round & foosball table stay visible.
          const topSeed = Math.min(seedIndexOf(m.a), seedIndexOf(m.b));
          nextPool.push({
            teamId: null,
            label: `Guanyador F${m.table} (${MATCH_PREFIX[phase]}${i + 1})`,
            seed: topSeed,
            isProvisional: true,
          });
        }
      }

      nextPool.sort((x, y) => x.seed - y.seed);
    } else {
      // Projected future round: mirrors `createRound()` and `advance()` identically.
      const pairCount =
        phase === "PRELIMINARY" ? extra : Math.floor(incomingPool.length / 2);

      if (phase === "PRELIMINARY") {
        const byeRefs = incomingPool.slice(extra, incomingPool.length - extra);
        byes = byeRefs
          .filter((r) => r.teamId !== null)
          .map((r) => ({
            teamId: r.teamId!,
            name: r.label,
            seed: r.seed,
          }));
        nextPool.push(...byeRefs);
      }

      for (let i = 0; i < pairCount; i++) {
        const left = incomingPool[i];
        const right = incomingPool[incomingPool.length - 1 - i];
        const table = tables[i % 3];
        nodes.push({
          id: `proj-${phase}-${i}`,
          phase,
          order: i,
          table,
          status: "projected",
          a: {
            teamId: left?.teamId ?? null,
            label: left?.label ?? `Classificat ${i + 1}`,
            seed: left && left.teamId ? left.seed : null,
            wins: null,
            isWinner: false,
            isLoser: false,
            isProvisional: left ? left.isProvisional : true,
          },
          b: {
            teamId: right?.teamId ?? null,
            label: right?.label ?? `Classificat ${incomingPool.length - i}`,
            seed: right && right.teamId ? right.seed : null,
            wins: null,
            isWinner: false,
            isLoser: false,
            isProvisional: right ? right.isProvisional : true,
          },
        });

        // For rounds beyond this projected round, emit a clean short placeholder
        // anchored at the higher provisional seed.
        const topSeed = Math.min(
          left?.seed ?? i + 1,
          right?.seed ?? incomingPool.length - i,
        );
        const isImmediateNext =
          (phase === "PRELIMINARY" &&
            ["GROUP_STAGE", "GROUP_STAGE_COMPLETE", "QUALIFIED"].includes(
              s.phase,
            )) ||
          (left?.teamId !== null && right?.teamId !== null);
        nextPool.push({
          teamId: null,
          label: isImmediateNext
            ? `Guanyador F${table} (${MATCH_PREFIX[phase]}${i + 1})`
            : "Per definir",
          seed: topSeed,
          isProvisional: true,
        });
      }

      nextPool.sort((x, y) => x.seed - y.seed);
    }

    rounds.push({
      phase,
      title: phaseNames[phase],
      shortTitle: SHORT_TITLES[phase],
      isCurrent,
      isCompleted,
      isProjected,
      matches: nodes,
      byes,
    });

    incomingPool = nextPool;
  }

  const champion = s.champion
    ? {
        teamId: s.champion,
        name: teamLabel(s, s.champion),
        seed: (() => {
          const idx = seedIndexOf(s.champion);
          return idx < 999 ? idx : null;
        })(),
      }
    : null;

  return {
    qualifierCount,
    isProvisionalSeeds,
    rounds,
    champion,
  };
}

export function rewindablePhases(s: State): Phase[] {
  const result: Phase[] = [];
  if (s.phase === "SETUP") return result;
  result.push("SETUP");
  if (s.phase !== "DRAW") result.push("DRAW");
  const matchOrder: Phase[] = [
    "GROUP_STAGE",
    "PRELIMINARY",
    "ROUND_OF_16",
    "QUARTER_FINALS",
    "SEMI_FINALS",
    "FINAL",
  ];
  const currentIdx =
    s.phase === "CHAMPION"
      ? matchOrder.length
      : s.phase === "QUALIFIED"
        ? 1
        : s.phase === "GROUP_STAGE_COMPLETE"
          ? 0
          : matchOrder.indexOf(s.phase);

  for (let i = 0; i < currentIdx; i++) {
    const phase = matchOrder[i];
    if (s.matches.some((m) => m.phase === phase)) {
      result.push(phase);
    }
  }
  return result;
}
