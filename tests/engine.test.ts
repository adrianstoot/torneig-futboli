import { describe, it, expect } from "vitest";
import { initialState, type State } from "../src/engine/types";
import {
  draw,
  startGroups,
  standings,
  saveResult,
  advance,
  queue,
  rewind,
  validateState,
  roundRobin,
  qualifiers,
  hasSeedTies,
} from "../src/engine/tournament";
import { buildTournamentBracket, rewindablePhases } from "../src/engine/bracket";
const setup = (n: number) => {
  const s = initialState();
  s.teams = Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    name: `Pareja ${i}`,
    player1: `A${i}`,
    player2: `B${i}`,
    shortName: "",
    group: null,
  }));
  return s;
};
function finish(s: State) {
  for (const m of s.matches.filter(
    (m) => m.phase === s.phase && m.status !== "completed",
  ))
    s = saveResult(s, m.id, [
      { a: 10, b: 4 },
      { a: 10, b: 3 },
    ]);
  return s;
}
describe("Calendari adaptatiu", () => {
  for (const n of [6, 17, 18, 25, 26, 27, 28, 29, 30])
    it(`${n} parelles: sense duplicats, descansos ni pèrdua de participants`, () => {
      const s = startGroups(draw(setup(n)));
      const sizes = [1, 2, 3].map(
        (g) => s.teams.filter((t) => t.group === g).length,
      );
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      for (const g of [1, 2, 3]) {
        const ts = s.teams.filter((t) => t.group === g);
        const ms = s.matches.filter((m) => m.table === g);
        expect(ms).toHaveLength((ts.length * (ts.length - 1)) / 2);
        expect(new Set(ms.map((m) => [m.a, m.b].sort().join(":"))).size).toBe(
          ms.length,
        );
        for (const t of ts)
          expect(ms.filter((m) => m.a === t.id || m.b === t.id)).toHaveLength(
            ts.length - 1,
          );
      }
    });
  it("10 parelles = 45 enfrontaments i 90 partides", () =>
    expect(
      roundRobin(
        setup(10).teams.map((t) => t.id),
        1,
      ),
    ).toHaveLength(45));
});
describe("Resultats i fases", () => {
  it("compta partides, avança sols la seua taula i recalcula una correcció", () => {
    let s = startGroups(draw(setup(30)));
    const m = queue(s, 1)[0],
      other = queue(s, 2)[0].id;
    s = saveResult(s, m.id, [
      { a: 10, b: 7 },
      { a: 6, b: 10 },
    ]);
    expect(standings(s, 1).find((r) => r.id === m.a)?.points).toBe(1);
    expect(queue(s, 1)[0].id).not.toBe(m.id);
    expect(queue(s, 2)[0].id).toBe(other);
    s = saveResult(s, m.id, [
      { a: 10, b: 7 },
      { a: 10, b: 6 },
    ]);
    expect(standings(s, 1).find((r) => r.id === m.a)?.points).toBe(2);
    expect(standings(s, 1).find((r) => r.id === m.a)?.played).toBe(1);
  });
  it("rebutja empats, negatius i decimals", () => {
    const s = startGroups(draw(setup(26))),
      id = queue(s, 1)[0].id;
    for (const a of [-1, 2.5, 10])
      expect(() =>
        saveResult(s, id, [
          { a, b: 10 },
          { a: 10, b: 5 },
        ]),
      ).toThrow();
    expect(() => advance(s)).toThrow();
  });
  for (const n of [6, 17, 26, 27, 28, 30])
    it(`torneig complet de ${n} parelles fins al campió`, () => {
      let s = finish(startGroups(draw(setup(n))));
      expect(s.phase).toBe("GROUP_STAGE_COMPLETE");
      s.settings.tieOrder = s.teams.map((t) => t.id);
      s = advance(s);
      expect(s.seeds).toHaveLength(Math.min(n, 18));
      if (n >= 18) expect(qualifiers(s)).toHaveLength(18);
      s = advance(s);
      if (n >= 18) {
        expect(s.phase).toBe("PRELIMINARY");
        expect(
          s.matches
            .filter((m) => m.phase === "PRELIMINARY")
            .map((m) => [m.a, m.b]),
        ).toEqual([
          [s.seeds[0], s.seeds[17]],
          [s.seeds[1], s.seeds[16]],
        ]);
      }
      let safety = 0;
      while (s.phase !== "CHAMPION" && safety++ < 10) {
        s = finish(s);
        if (s.phase !== "CHAMPION") s = advance(s);
      }
      expect(s.champion).toBeTruthy();
      expect(s.phase).toBe("CHAMPION");
      expect(validateState(JSON.parse(JSON.stringify(s)))).toBeTruthy();
    });
  it("desempat obligatori en eliminatòries", () => {
    let s = finish(startGroups(draw(setup(30))));
    s.settings.tieOrder = s.teams.map((t) => t.id);
    s = advance(advance(s));
    const m = queue(s, 1)[0];
    expect(() =>
      saveResult(s, m.id, [
        { a: 10, b: 4 },
        { a: 4, b: 10 },
      ]),
    ).toThrow();
    s = saveResult(s, m.id, [
      { a: 10, b: 4 },
      { a: 4, b: 10 },
      { a: 8, b: 10 },
    ]);
    expect(s.matches.find((x) => x.id === m.id)?.winner).toBe(m.b);
  });
  it("bloqueja correccions que afectarien una fase posterior", () => {
    let s = finish(startGroups(draw(setup(30))));
    s.settings.tieOrder = s.teams.map((t) => t.id);
    s = advance(advance(s));
    expect(() =>
      saveResult(s, s.matches[0].id, [
        { a: 10, b: 1 },
        { a: 10, b: 2 },
      ]),
    ).toThrow();
  });
  it("rebutja còpies invàlides", () => {
    expect(() => validateState({ version: 1 })).toThrow();
    const s = startGroups(draw(setup(30)));
    s.matches[0].a = "missing";
    expect(() => validateState(s)).toThrow();
  });
});

describe("Tornejos complets amb marcador 2-0 / 1-1 / 0-2, quadre dinàmic i rewind", () => {
  const scoreboardGroupResults = [
    [
      { a: 1, b: 0 },
      { a: 1, b: 0 },
    ], // 2-0
    [
      { a: 1, b: 0 },
      { a: 0, b: 1 },
    ], // 1-1
    [
      { a: 0, b: 1 },
      { a: 0, b: 1 },
    ], // 0-2
  ];
  const scoreboardKnockoutResults = [
    [
      { a: 1, b: 0 },
      { a: 1, b: 0 },
    ], // 2-0
    [
      { a: 1, b: 0 },
      { a: 0, b: 1 },
      { a: 1, b: 0 },
    ], // 2-1
    [
      { a: 1, b: 0 },
      { a: 0, b: 1 },
      { a: 0, b: 1 },
    ], // 1-2
    [
      { a: 0, b: 1 },
      { a: 0, b: 1 },
    ], // 0-2
  ];

  function playCurrentPhaseWithScoreboard(s: State, seedOffset: number): State {
    let idx = seedOffset;
    const phase = s.phase;
    while (s.phase === phase) {
      const next = [1, 2, 3].map((t) => queue(s, t as 1 | 2 | 3)[0]).find(Boolean);
      if (!next) break;
      const games =
        phase === "GROUP_STAGE"
          ? scoreboardGroupResults[idx % scoreboardGroupResults.length]
          : scoreboardKnockoutResults[idx % scoreboardKnockoutResults.length];
      s = saveResult(s, next.id, games);
      idx++;
    }
    return s;
  }

  // Exhaustive matrix: ALL 25 valid tournament sizes (6..30), explicitly covering
  // even unequal counts (8, 10, 14, 16, 20, 22, 26, 28), odd counts, and multiples of 3!
  const allSizes = Array.from({ length: 25 }, (_, i) => i + 6);
  for (const n of allSizes) {
    it(`torneig complet de ${n} parelles: repartiment, grups desiguals, regles 2-0/1-1/0-2 i desempat en eliminatòries`, () => {
      let s = startGroups(draw(setup(n)));
      expect(validateState(s)).toBeTruthy();

      // Verify balanced distribution across 3 tables (diff <= 1) and exact match counts
      const tableSizes = [1, 2, 3].map(
        (g) => s.teams.filter((t) => t.group === g).length,
      );
      expect(tableSizes.reduce((a, b) => a + b, 0)).toBe(n);
      expect(Math.max(...tableSizes) - Math.min(...tableSizes)).toBeLessThanOrEqual(1);
      for (const g of [1, 2, 3] as const) {
        const count = s.teams.filter((t) => t.group === g).length;
        const tableMatches = s.matches.filter(
          (m) => m.phase === "GROUP_STAGE" && m.table === g,
        );
        expect(tableMatches).toHaveLength((count * (count - 1)) / 2);
      }

      // Enforce group-stage scoring rule: 2-1 / 1-2 (3 games) MUST BE REJECTED!
      const firstGroupMatch = queue(s, 1)[0];
      expect(() =>
        saveResult(s, firstGroupMatch.id, [
          { a: 1, b: 0 },
          { a: 0, b: 1 },
          { a: 1, b: 0 },
        ]),
      ).toThrow();
      expect(() =>
        saveResult(s, firstGroupMatch.id, [
          { a: 1, b: 0 },
          { a: 0, b: 1 },
          { a: 0, b: 1 },
        ]),
      ).toThrow();

      // Provisional bracket during GROUP_STAGE
      const initialBracket = buildTournamentBracket(s);
      expect(initialBracket.isProvisionalSeeds).toBe(true);
      expect(initialBracket.qualifierCount).toBe(Math.min(n, 18));
      expect(initialBracket.rounds.at(-1)?.phase).toBe("FINAL");
      expect(initialBracket.rounds.at(-1)?.matches[0].table).toBe(1);

      // Play entire GROUP_STAGE with ONLY 2-0, 1-1, 0-2
      s = playCurrentPhaseWithScoreboard(s, n);
      expect(s.phase).toBe("GROUP_STAGE_COMPLETE");
      expect(validateState(s)).toBeTruthy();

      // Verify EVERY pair's PTS equals exactly its PG (1 pt per won game, 0 bonus)
      for (const g of [1, 2, 3] as const) {
        const rows = standings(s, g);
        const expectedPlayed = rows.length - 1;
        for (const r of rows) {
          expect(r.played).toBe(expectedPlayed);
          expect(r.points).toBe(r.won);
          expect(r.won + r.lost).toBe(expectedPlayed * 2);
        }
      }

      // Resolve ties cleanly if any occurred
      const hasTies =
        [1, 2, 3].some((t) => standings(s, t as 1 | 2 | 3).some((r) => r.tied)) ||
        hasSeedTies(s);
      if (hasTies) {
        const ranked = qualifiers(s).map((r) => r.id);
        const rest = s.teams
          .map((t) => t.id)
          .filter((id) => !ranked.includes(id));
        s.settings.tieOrder = [...ranked, ...rest];
      }

      // Advance from GROUP_STAGE_COMPLETE -> QUALIFIED -> first knockout round (same as BroadcastApp)
      s = advance(advance(s));
      expect(validateState(s)).toBeTruthy();
      expect(s.seeds).toHaveLength(Math.min(n, 18));

      // Enforce knockout scoring rule: 1-1 tie MUST BE REJECTED (requires 3rd game DESEMPAT -> 2-1 or 1-2)!
      const firstKoMatch = [1, 2, 3]
        .map((t) => queue(s, t as 1 | 2 | 3)[0])
        .find(Boolean)!;
      expect(() =>
        saveResult(s, firstKoMatch.id, [
          { a: 1, b: 0 },
          { a: 0, b: 1 },
        ]),
      ).toThrow();

      const reachedPhases: State["phase"][] = [s.phase];
      let safety = 0;

      while (s.phase !== "CHAMPION" && safety++ < 10) {
        const currentPhase = s.phase;
        const roundMatches = s.matches.filter((m) => m.phase === currentPhase);
        expect(roundMatches.length).toBeGreaterThan(0);

        // Mid-round bracket check: verify current matches + projected future rounds & tables
        if (roundMatches.length > 1) {
          const firstLive = [1, 2, 3]
            .map((t) => queue(s, t as 1 | 2 | 3)[0])
            .find(Boolean)!;
          s = saveResult(
            s,
            firstLive.id,
            scoreboardKnockoutResults[(safety + n) % scoreboardKnockoutResults.length],
          );
          const midBracket = buildTournamentBracket(s);
          expect(midBracket.isProvisionalSeeds).toBe(false);
          const currentRoundCol = midBracket.rounds.find(
            (r) => r.phase === currentPhase,
          )!;
          expect(currentRoundCol.isCurrent).toBe(true);
          expect(
            currentRoundCol.matches.some((m) => m.status === "completed"),
          ).toBe(true);
          for (const col of midBracket.rounds) {
            for (const node of col.matches) {
              expect([1, 2, 3]).toContain(node.table);
            }
          }
        }

        // Complete current knockout round
        s = playCurrentPhaseWithScoreboard(s, safety + n);
        expect(validateState(s)).toBeTruthy();

        if (s.phase !== "CHAMPION") {
          // Verify projected next round in bracket MATCHES actual next round created by advance()!
          const projectedBeforeAdvance = buildTournamentBracket(s);
          const nextState = advance(s);
          expect(validateState(nextState)).toBeTruthy();

          const nextPhase = nextState.phase;
          const projectedCol = projectedBeforeAdvance.rounds.find(
            (r) => r.phase === nextPhase,
          )!;
          const actualNextMatches = nextState.matches
            .filter((m) => m.phase === nextPhase)
            .sort((a, b) => a.order - b.order);

          expect(projectedCol.matches).toHaveLength(actualNextMatches.length);
          for (let i = 0; i < actualNextMatches.length; i++) {
            expect(projectedCol.matches[i].a.teamId).toBe(actualNextMatches[i].a);
            expect(projectedCol.matches[i].b.teamId).toBe(actualNextMatches[i].b);
            expect(projectedCol.matches[i].table).toBe(actualNextMatches[i].table);
          }

          s = nextState;
          reachedPhases.push(s.phase);
        }
      }

      expect(s.phase).toBe("CHAMPION");
      expect(s.champion).toBeTruthy();

      const finalBracket = buildTournamentBracket(s);
      expect(finalBracket.champion?.teamId).toBe(s.champion);
      expect(finalBracket.rounds.every((r) => r.isCompleted)).toBe(true);

      // Verify rewindablePhases & rewind to every earlier phase keeps state valid
      const targets = rewindablePhases(s);
      expect(targets).toContain("SETUP");
      expect(targets).toContain("DRAW");
      expect(targets).toContain("GROUP_STAGE");
      for (const target of targets) {
        const rewound = rewind(s, target);
        expect(validateState(rewound)).toBeTruthy();
        if (target === "SETUP") {
          expect(rewound.phase).toBe("SETUP");
          expect(rewound.teams).toHaveLength(n);
          expect(rewound.matches).toHaveLength(0);
        } else if (target === "DRAW") {
          expect(rewound.phase).toBe("DRAW");
          expect(rewound.teams).toHaveLength(n);
          expect(rewound.teams.every((t) => t.group !== null)).toBe(true);
        } else if (target === "GROUP_STAGE") {
          expect(rewound.phase).toBe("GROUP_STAGE_COMPLETE");
        } else {
          expect(rewound.phase).toBe(target);
        }
      }
      expect(reachedPhases.at(-1)).toBe("FINAL");
    });
  }

  for (const evenUnequal of [8, 10, 14, 16, 20, 22, 26, 28]) {
    it(`normalització justa en cas parell desigual (${evenUnequal} parelles): un invicte del grup menut supera un equip amb 1 derrota del grup gran`, () => {
      let s = startGroups(draw(setup(evenUnequal)));
      const sizes = [1, 2, 3].map(
        (g) => s.teams.filter((t) => t.group === g).length,
      );
      expect(Math.max(...sizes) - Math.min(...sizes)).toBe(1);
      const bigTable = ([1, 2, 3] as const).find(
        (g) => s.teams.filter((t) => t.group === g).length === Math.max(...sizes),
      )!;
      const smallTable = ([1, 2, 3] as const).find(
        (g) => s.teams.filter((t) => t.group === g).length === Math.min(...sizes),
      )!;

      const smallChampId = s.teams.find((t) => t.group === smallTable)!.id;
      const bigNearChampId = s.teams.find((t) => t.group === bigTable)!.id;

      // Play all group matches: smallChamp wins EVERY match 2-0 (2.0 pts/matchup);
      // bigNearChamp splits ONE match 1-1 and wins the rest 2-0 (< 2.0 pts/matchup).
      let bigSplitDone = false;
      for (const m of s.matches.filter((x) => x.phase === "GROUP_STAGE")) {
        let games: { a: number; b: number }[];
        if (m.a === smallChampId) {
          games = [
            { a: 1, b: 0 },
            { a: 1, b: 0 },
          ];
        } else if (m.b === smallChampId) {
          games = [
            { a: 0, b: 1 },
            { a: 0, b: 1 },
          ];
        } else if (
          !bigSplitDone &&
          (m.a === bigNearChampId || m.b === bigNearChampId)
        ) {
          bigSplitDone = true;
          games = [
            { a: 1, b: 0 },
            { a: 0, b: 1 },
          ];
        } else if (m.a === bigNearChampId) {
          games = [
            { a: 1, b: 0 },
            { a: 1, b: 0 },
          ];
        } else if (m.b === bigNearChampId) {
          games = [
            { a: 0, b: 1 },
            { a: 0, b: 1 },
          ];
        } else {
          games = [
            { a: 1, b: 0 },
            { a: 0, b: 1 },
          ];
        }
        // Save matches strictly in table queue order
        const nextOnTable = queue(s, m.table)[0];
        expect(nextOnTable).toBeTruthy();
        if (nextOnTable.id !== m.id) continue;
        s = saveResult(s, m.id, games);
      }
      // Drain any remaining matches in exact queue order
      while (s.phase === "GROUP_STAGE") {
        const next = [1, 2, 3].map((t) => queue(s, t as 1 | 2 | 3)[0]).find(Boolean)!;
        let games = [
          { a: 1, b: 0 },
          { a: 0, b: 1 },
        ];
        if (next.a === smallChampId)
          games = [
            { a: 1, b: 0 },
            { a: 1, b: 0 },
          ];
        else if (next.b === smallChampId)
          games = [
            { a: 0, b: 1 },
            { a: 0, b: 1 },
          ];
        else if (next.a === bigNearChampId || next.b === bigNearChampId) {
          if (!bigSplitDone) {
            bigSplitDone = true;
            games = [
              { a: 1, b: 0 },
              { a: 0, b: 1 },
            ];
          } else {
            games =
              next.a === bigNearChampId
                ? [
                    { a: 1, b: 0 },
                    { a: 1, b: 0 },
                  ]
                : [
                    { a: 0, b: 1 },
                    { a: 0, b: 1 },
                  ];
          }
        }
        s = saveResult(s, next.id, games);
      }

      expect(s.phase).toBe("GROUP_STAGE_COMPLETE");
      const ranked = qualifiers(s).map((r) => r.id);
      // Even though smallChamp played 1 fewer matchup (2 fewer possible raw points!),
      // normalized seeding ranks undefeated smallChamp STRICTLY ABOVE bigNearChamp!
      expect(ranked.indexOf(smallChampId)).toBeLessThan(
        ranked.indexOf(bigNearChampId),
      );
    });
  }
});
