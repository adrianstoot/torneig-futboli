import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Check, Columns3, GitBranch, Trophy } from "lucide-react";
import { buildTournamentBracket } from "../engine/bracket";
import { standings } from "../engine/tournament";
import { phaseNames, tables, type Phase, type State } from "../engine/types";

type BoardTab = "groups" | "bracket";

const KNOCKOUT_OR_POST_GROUP = new Set<Phase>([
  "GROUP_STAGE_COMPLETE",
  "QUALIFIED",
  "PRELIMINARY",
  "ROUND_OF_16",
  "QUARTER_FINALS",
  "SEMI_FINALS",
  "FINAL",
  "CHAMPION",
]);

export function DrawResultBoard({
  s,
  onClose,
}: {
  s: State;
  onClose: () => void;
}) {
  const defaultTab: BoardTab = KNOCKOUT_OR_POST_GROUP.has(s.phase)
    ? "bracket"
    : "groups";
  const [tab, setTab] = useState<BoardTab>(defaultTab);

  useEffect(() => {
    setTab(KNOCKOUT_OR_POST_GROUP.has(s.phase) ? "bracket" : "groups");
  }, [s.phase]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const started = !["SETUP", "DRAW"].includes(s.phase);
  const bracket = buildTournamentBracket(s);
  const canShowBracket = bracket.rounds.length > 0;
  const activeTab: BoardTab =
    tab === "bracket" && canShowBracket ? "bracket" : "groups";

  // Build real-time standings per table (always showing live PTS once tournament starts).
  const groups = tables.map((table) => {
    if (started) {
      const rows = standings(s, table).slice(0, 10);
      return {
        table,
        members: rows.map((row, idx) => {
          const team = s.teams.find((t) => t.id === row.id)!;
          const seedIndex = s.seeds.indexOf(row.id);
          return {
            id: row.id,
            name: team?.shortName || team?.name || "—",
            points: row.points,
            played: row.played,
            qualified: idx < 6,
            seed: seedIndex >= 0 ? seedIndex + 1 : null,
          };
        }),
      };
    }
    const members = s.teams
      .filter((t) => t.group === table)
      .slice(0, 10)
      .map((team) => ({
        id: team.id,
        name: team.shortName || team.name,
        points: null as number | null,
        played: 0,
        qualified: false,
        seed: null as number | null,
      }));
    return { table, members };
  });

  // Build the clear top Phase Stepper so everyone immediately sees WHERE we are!
  const groupDone = KNOCKOUT_OR_POST_GROUP.has(s.phase);
  const groupCurrent = s.phase === "GROUP_STAGE" || s.phase === "GROUP_STAGE_COMPLETE";
  const phaseSteps = [
    {
      id: "GROUP_STAGE",
      label: "GRUPS",
      status: groupDone && s.phase !== "GROUP_STAGE_COMPLETE"
        ? ("done" as const)
        : groupCurrent
          ? ("current" as const)
          : ("future" as const),
    },
    ...bracket.rounds.map((r) => ({
      id: r.phase,
      label: r.shortTitle,
      status: r.isCurrent
        ? ("current" as const)
        : r.isCompleted
          ? ("done" as const)
          : ("future" as const),
    })),
  ];

  // Expand the active round slightly so the eye goes straight to what is happening NOW.
  const bracketColumnsTemplate = bracket.rounds
    .map((r) => (r.isCurrent ? "1.35fr" : "1fr"))
    .join(" ");

  const shownCount = groups.reduce((acc, g) => acc + g.members.length, 0);

  return (
    <motion.section
      className="draw-board"
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      role="dialog"
      aria-modal="true"
      aria-label="Tabla classificació"
    >
      <div className="draw-board-bg" aria-hidden="true" />
      <div className="draw-board-lights" aria-hidden="true" />

      <header className="draw-board-header">
        <div className="draw-board-brand">
          <img
            src={`${import.meta.env.BASE_URL}assets/escudo.jpeg`}
            alt="Falla L’Alquerieta i Museu Faller"
            className="draw-board-crest"
          />
          <div className="draw-board-titles">
            <span>
              TORNEIG FUTBOLÍ 2027 · {phaseNames[s.phase].toUpperCase()}
            </span>
            <h2>
              {activeTab === "bracket" ? (
                <>
                  QUADRE DE <em>CREUAMENTS</em>
                </>
              ) : (
                <>
                  TABLA <em>CLASIFICACIÓ</em>
                </>
              )}
            </h2>
          </div>
        </div>

        {canShowBracket && (
          <div
            className="draw-board-tabs"
            role="tablist"
            aria-label="Vista de la classificació"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "groups"}
              className={activeTab === "groups" ? "active" : ""}
              onClick={() => setTab("groups")}
            >
              <Columns3 />
              Classificació
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "bracket"}
              className={activeTab === "bracket" ? "active" : ""}
              onClick={() => setTab("bracket")}
            >
              <GitBranch />
              Creuaments
            </button>
          </div>
        )}

        <div className="draw-board-header-right">
          <div className="draw-board-summary">
            {activeTab === "bracket" ? (
              <>
                <b>{bracket.qualifierCount}</b> CLASSIFICATS
                <i />
                <b>3</b> FUTBOLINS
              </>
            ) : (
              <>
                <b>{shownCount}</b> PARELLES
                <i />
                <b>3</b> FUTBOLINS
              </>
            )}
          </div>
          <button
            type="button"
            className="draw-board-back"
            onClick={onClose}
          >
            <ArrowLeft />
            TORNAR
          </button>
        </div>
      </header>

      {activeTab === "groups" ? (
        <div className="draw-board-grid">
          {groups.map(({ table, members }, colIndex) => (
            <motion.article
              key={table}
              className={`draw-board-col table-${table}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.32,
                delay: colIndex * 0.05,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <div className="draw-board-col-accent" aria-hidden="true" />
              <header className="draw-board-col-head">
                <div className="draw-board-col-label">
                  <span>FUTBOLÍ</span>
                  <b>{table}</b>
                </div>
                <small>
                  {started
                    ? `PASSEN ${Math.min(6, members.length)}`
                    : `${members.length} ${members.length === 1 ? "PARELLA" : "PARELLES"}`}
                </small>
              </header>

              <ol className="draw-board-list">
                {Array.from({ length: 10 }, (_, slotIndex) => {
                  const team = members[slotIndex];
                  if (!team) {
                    return (
                      <li
                        key={`empty-${table}-${slotIndex}`}
                        className="draw-board-row is-empty"
                        aria-hidden="true"
                      >
                        <span className="draw-board-rank">
                          {String(slotIndex + 1).padStart(2, "0")}
                        </span>
                        <span className="draw-board-pair">—</span>
                      </li>
                    );
                  }
                  const cutLine =
                    started && members.length > 6 && slotIndex === 5;
                  return (
                    <motion.li
                      key={team.id}
                      layout
                      className={`draw-board-row ${team.qualified ? "is-qualified" : ""} ${cutLine ? "is-cut" : ""} ${started && !team.qualified ? "is-out" : ""}`}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{
                        duration: 0.25,
                        delay: 0.04 + colIndex * 0.03 + slotIndex * 0.015,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    >
                      <span className="draw-board-rank">
                        {String(slotIndex + 1).padStart(2, "0")}
                      </span>
                      <span className="draw-board-pair" title={team.name}>
                        {team.name}
                      </span>
                      {team.seed !== null && (
                        <span className="draw-board-seed">#{team.seed}</span>
                      )}
                      {team.points !== null && (
                        <span
                          className={`draw-board-pts ${team.points > 0 ? "has-pts" : ""}`}
                        >
                          {team.points} PTS
                        </span>
                      )}
                    </motion.li>
                  );
                })}
              </ol>
            </motion.article>
          ))}
        </div>
      ) : (
        <div className="draw-bracket-wrap">
          <div className="phase-stepper" aria-label="Progrés de fases del torneig">
            <span className="phase-stepper-now">
              ARA ESTEM EN: <b>{phaseNames[s.phase].toUpperCase()}</b>
            </span>
            <ol className="phase-stepper-track">
              {phaseSteps.map((st, idx) => (
                <li
                  key={st.id}
                  className={`phase-step is-${st.status}`}
                >
                  {idx > 0 && <i className="phase-step-line" aria-hidden="true" />}
                  <span className="phase-step-pill">
                    {st.status === "done" ? (
                      <Check />
                    ) : st.status === "current" ? (
                      <em className="step-dot" />
                    ) : null}
                    {st.label}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div
            className="draw-bracket-grid"
            style={{ gridTemplateColumns: bracketColumnsTemplate }}
          >
            {bracket.rounds.map((round, roundIdx) => {
              const hasByesNote =
                round.phase === "PRELIMINARY" && round.byes.length > 0;
              const dense = round.matches.length >= 6;
              const isFinalRound = round.phase === "FINAL";
              const denseRowCount =
                round.matches.length + (hasByesNote ? 1 : 0);
              const stateClass = round.isCurrent
                ? "is-current"
                : round.isCompleted
                  ? "is-done"
                  : "is-future";
              return (
                <motion.article
                  key={round.phase}
                  className={`bracket-round ${stateClass} ${dense ? "is-dense" : ""} ${isFinalRound ? "is-final-col" : ""}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: roundIdx * 0.04,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <header className="bracket-round-head">
                    <h3>{round.shortTitle}</h3>
                    {round.isCurrent ? (
                      <span className="bracket-round-pill live">★ ARA</span>
                    ) : round.isCompleted ? (
                      <span className="bracket-round-pill done">✓ FET</span>
                    ) : (
                      <span className="bracket-round-count">
                        {round.matches.length}{" "}
                        {round.matches.length === 1 ? "partit" : "partits"}
                      </span>
                    )}
                  </header>

                  <div
                    className={`bracket-matches ${dense ? "dense-grid" : ""}`}
                    style={
                      dense
                        ? {
                            gridTemplateRows: `repeat(${denseRowCount}, minmax(0, 1fr))`,
                          }
                        : undefined
                    }
                  >
                    {round.matches.map((m) => (
                      <div
                        key={m.id}
                        className={`bracket-card table-${m.table} status-${m.status}`}
                      >
                        <div className="bracket-card-top">
                          <span className={`bracket-table-tag table-${m.table}`}>
                            F{m.table}
                          </span>
                          {m.status === "playing" && (
                            <span className="bracket-live-tag">
                              <i /> EN JOC
                            </span>
                          )}
                          {m.status === "completed" && (
                            <span className="bracket-done-tag">FINAL</span>
                          )}
                        </div>
                        <div className="bracket-card-teams">
                          <div
                            className={`bracket-team ${m.a.isWinner ? "is-win" : ""} ${m.a.isLoser ? "is-lose" : ""} ${m.a.isProvisional ? "is-proj" : ""}`}
                          >
                            {m.a.seed !== null && (
                              <span className="bracket-seed">#{m.a.seed}</span>
                            )}
                            <b title={m.a.label}>{m.a.label}</b>
                            {m.a.wins !== null && (
                              <strong className="bracket-score">
                                {m.a.wins}
                              </strong>
                            )}
                          </div>
                          <div
                            className={`bracket-team ${m.b.isWinner ? "is-win" : ""} ${m.b.isLoser ? "is-lose" : ""} ${m.b.isProvisional ? "is-proj" : ""}`}
                          >
                            {m.b.seed !== null && (
                              <span className="bracket-seed">#{m.b.seed}</span>
                            )}
                            <b title={m.b.label}>{m.b.label}</b>
                            {m.b.wins !== null && (
                              <strong className="bracket-score">
                                {m.b.wins}
                              </strong>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}

                    {round.phase === "PRELIMINARY" && round.byes.length > 0 && (
                      <p className="bracket-byes-note">
                        Els altres <b>{round.byes.length}</b> classificats passen
                        directe a la següent ronda →
                      </p>
                    )}

                    {isFinalRound && (
                      <div
                        className={`bracket-champion-card ${bracket.champion ? "crowned" : ""}`}
                      >
                        <Trophy />
                        <span>CAMPIÓ 2027</span>
                        <strong>
                          {bracket.champion
                            ? bracket.champion.name
                            : "PER DECIDIR"}
                        </strong>
                      </div>
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      )}

      <footer className="draw-board-footer">
        <span>
          {activeTab === "bracket"
            ? bracket.isProvisionalSeeds
              ? "CREUAMENTS PROVISIONALS · S’ACTUALITZEN EN DIRECTE AMB CADA RESULTAT"
              : "SEGUEIX EL TEU FUTBOLÍ (F1 · F2 · F3) FINS A LA GRAN FINAL"
            : started
              ? "PUNTS EN TEMPS REAL · ELS 6 PRIMERS DE CADA FUTBOLÍ PASSEN ALS CREUAMENTS"
              : "FALLA L’ALQUERIETA I MUSEU FALLER · CONSULTA EL TEU FUTBOLÍ"}
        </span>
        <span>
          <b className="dot t1" /> Futbolí 1
          <b className="dot t2" /> Futbolí 2
          <b className="dot t3" /> Futbolí 3
        </span>
      </footer>
    </motion.section>
  );
}
