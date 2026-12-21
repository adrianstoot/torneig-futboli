import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type CSSProperties,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BellRing,
  Check,
  ChevronRight,
  Columns3,
  History,
  Maximize,
  Music2,
  Plus,
  Radio,
  Settings,
  Shuffle,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  useTournament,
  commit,
  getState,
  recoveryError,
} from "../store";
import {
  addTeam,
  advance,
  draw,
  event,
  hasSeedTies,
  queue,
  saveResult,
  standings,
  startGroups,
  validateGames,
} from "../engine/tournament";
import {
  phaseNames,
  tables,
  uid,
  type Game,
  type Match,
  type Phase,
  type State,
  type TableId,
  type Team,
} from "../engine/types";
import { useEventAudio } from "../audio";
import { GlobalButtonAudio } from "./GlobalButtonAudio";
import { Table3D } from "./Table3D";
import { MascotActor } from "./MascotActor";
import { SponsorsScene } from "./SponsorsScene";
import { DrawResultBoard } from "./DrawResultBoard";
import {
  OpeningVideoSequence,
  SingleVideoOverlay,
} from "./OpeningVideoSequence";
import { QuickSettings } from "./QuickSettings";
import { Standings, TrophyArt, teamName } from "./TV";
import { MatchCard } from "./TournamentViews";
import {
  Dialog,
  Draw,
  ResultEditor,
  Results,
  TieResolver,
} from "./Admin";

type View = "live" | "final" | "champion";
type Panel = "teams" | "settings" | "results" | "ties" | null;
type Transition =
  | "sponsors"
  | "opening"
  | "instructions"
  | "qualification"
  | null;

export function BroadcastApp() {
  const s = useTournament();
  useEventAudio(s);
  const [view, setView] = useState<View>(
    s.phase === "CHAMPION" ? "champion" : "live",
  );
  const [panel, setPanel] = useState<Panel>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resultEditor, setResultEditor] = useState<Match | null>(null);
  const [confirmation, setConfirmation] = useState<{
    title: string;
    body: string;
    action: () => void | Promise<unknown>;
  } | null>(null);
  const [notice, setNotice] = useState<State["events"][number] | null>(null);
  const [interaction, setInteraction] = useState("");
  const [artReady, setArtReady] = useState(false);
  const [tournamentTransition, setTournamentTransition] =
    useState<Transition>(null);
  const [drawBoardOpen, setDrawBoardOpen] = useState(false);
  const transitionFinishing = useRef(false);
  const [musicEnabled, setMusicEnabled] = useState(
    () => localStorage.getItem("futboli-background-music") !== "off",
  );
  const musicRef = useRef<HTMLAudioElement>(null);
  const [clock, setClock] = useState(Date.now());
  const last = s.events.at(-1);
  const started = !["SETUP", "DRAW"].includes(s.phase);
  const isVideoPlaying =
    tournamentTransition === "opening" ||
    tournamentTransition === "instructions" ||
    tournamentTransition === "qualification";
  const round = s.matches.filter((m) => m.phase === s.phase);
  const roundDone =
    round.length > 0 && round.every((m) => m.status === "completed");
  const tied =
    started &&
    (tables.some((t) => standings(s, t).some((r) => r.tied)) || hasSeedTies(s));
  async function run(fn: () => void | Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "No s’ha pogut completar l’acció.",
      );
    } finally {
      setBusy(false);
    }
  }
  const confirm = (
    title: string,
    body: string,
    action: () => void | Promise<unknown>,
  ) => setConfirmation({ title, body, action });
  useEffect(() => {
    const image = new Image();
    image.onload = () => setArtReady(true);
    image.src = `${import.meta.env.BASE_URL}assets/arena-background.jpg`;
  }, []);
  useEffect(() => {
    const timer = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!last || Date.now() - last.at > 5000) return;
    setNotice(last);
    if (last.kind === "champion") setView("champion");
    const timer = setTimeout(
      () => setNotice(null),
      last.kind === "champion" ? 5000 : 3500,
    );
    return () => clearTimeout(timer);
  }, [last?.id]);
  useEffect(() => {
    const v =
      s.settings.view === "final" || s.settings.view === "champion"
        ? (s.settings.view as View)
        : "live";
    setView(v);
  }, [s.settings.view]);
  const resumeMusicIfAllowed = () => {
    const audio = musicRef.current;
    if (!audio || !musicEnabled) return;
    audio.muted = false;
    audio.volume = 0.42;
    void audio.play().catch(() => undefined);
  };
  useEffect(() => {
    const audio = musicRef.current;
    if (!audio) return;
    if (!musicEnabled || isVideoPlaying) {
      audio.pause();
      return;
    }
    audio.muted = false;
    audio.volume = 0.42;
    const tryPlay = () => {
      if (!audio.paused) return;
      audio.muted = false;
      audio.volume = 0.42;
      void audio.play().catch(() => undefined);
    };
    tryPlay();
    window.addEventListener("pointerdown", tryPlay);
    window.addEventListener("click", tryPlay);
    window.addEventListener("keydown", tryPlay);
    return () => {
      window.removeEventListener("pointerdown", tryPlay);
      window.removeEventListener("click", tryPlay);
      window.removeEventListener("keydown", tryPlay);
    };
  }, [musicEnabled, isVideoPlaying]);
  const toggleBackgroundMusic = () => {
    const next = !musicEnabled;
    setMusicEnabled(next);
    localStorage.setItem("futboli-background-music", next ? "on" : "off");
    const audio = musicRef.current;
    if (!audio) return;
    if (!next) {
      audio.pause();
    } else if (!isVideoPlaying) {
      audio.muted = false;
      audio.volume = 0.42;
      void audio.play().catch(() => undefined);
    }
  };
  const advancePhase = () =>
    run(async () => {
      await commit((current) => {
        const next = advance(current);
        // Keep the qualified seeds, then assign cup fixtures immediately.
        return next.phase === "QUALIFIED" ? advance(next) : next;
      });
      setNotice(getState().events.at(-1) || null);
      const phase = getState().phase;
      setView(phase === "CHAMPION" ? "champion" : "live");
      setPanel(null);
    });
  const beginQualificationTransition = () => {
    if (busy || tournamentTransition || s.phase !== "GROUP_STAGE_COMPLETE")
      return;
    if (tied) {
      setPanel("ties");
      return;
    }
    transitionFinishing.current = false;
    musicRef.current?.pause();
    setPanel(null);
    setTournamentTransition("qualification");
  };
  const finishTournamentTransition = () => {
    if (transitionFinishing.current) return;
    transitionFinishing.current = true;
    if (tournamentTransition === "instructions") {
      setTournamentTransition(null);
      resumeMusicIfAllowed();
      return;
    }
    if (tournamentTransition === "opening") {
      void run(async () => {
        await commit((current) =>
          current.phase === "DRAW" ? startGroups(current) : current,
        );
        setView("live");
        setNotice(getState().events.at(-1) || null);
      }).finally(() => {
        setTournamentTransition(null);
        resumeMusicIfAllowed();
      });
      return;
    }
    if (tournamentTransition === "qualification") {
      void run(async () => {
        await commit((current) => {
          if (current.phase !== "GROUP_STAGE_COMPLETE")
            throw Error("La fase de grups ha canviat. Revisa el torneig.");
          return advance(advance(current));
        });
        setView("live");
        setNotice(getState().events.at(-1) || null);
      }).finally(() => {
        setTournamentTransition(null);
        resumeMusicIfAllowed();
      });
      return;
    }
    setTournamentTransition(null);
    resumeMusicIfAllowed();
  };
  useEffect(() => {
    if (s.phase === "CHAMPION") setView("champion");
  }, [s.phase]);
  useEffect(() => {
    if (!interaction) return;
    const timer = setTimeout(() => setInteraction(""), 6500);
    return () => clearTimeout(timer);
  }, [interaction]);
  const guide = buildGuide(s, tied, roundDone);
  const finalMatch = s.matches.find((m) => m.phase === "FINAL");
  const hasDrawGroups = s.teams.some((t) => t.group !== null);
  const upcomingByTable = tables.map((table) => {
    const q = queue(s, table);
    const groupDone =
      s.phase === "GROUP_STAGE" &&
      q.length === 0 &&
      s.matches.some((m) => m.phase === "GROUP_STAGE" && m.table === table);
    return {
      table,
      next: q[1] || null,
      playing: Boolean(q[0]),
      groupDone,
    };
  });
  const guideAction = () => {
    if (s.phase === "SETUP") void run(() => commit(draw));
    else if (s.phase === "DRAW") void run(() => commit(startGroups));
    else if (s.phase === "GROUP_STAGE_COMPLETE")
      beginQualificationTransition();
    else if (s.phase === "CHAMPION") {
      setView("champion");
      void run(() =>
        commit((x) =>
          event(x, "champion", "CAMPEONS!", teamName(x, x.champion!), [
            x.champion!,
          ]),
        ),
      );
    } else advancePhase();
  };
  const drawFromRegistration = () =>
    run(async () => {
      await commit((current) => {
        if (current.teams.length > 0) return draw(current);
        const teams = Array.from({ length: 30 }, (_, i) => {
          const name = `Parella ${String(i + 1).padStart(2, "0")}`;
          return {
            id: uid(),
            name,
            player1: name,
            player2: name,
            shortName: "",
            group: null,
          };
        });
        return draw({ ...current, teams });
      });
      transitionFinishing.current = false;
      setTournamentTransition("sponsors");
    });
  return (
    <div
      className={`arena-app ${artReady ? "art-ready" : ""} ${started ? "tournament-started" : "pre-tournament"} view-${view}`}
    >
      <GlobalButtonAudio enabled={s.settings.sound} />
      <div
        className="arena-backdrop"
        style={{
          backgroundImage: `url("${import.meta.env.BASE_URL}assets/arena-background.jpg")`,
        }}
      />
      <div className="arena-energy" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <header className="arena-brand">
        <h1 className={artReady ? "sr-only" : ""}>
          TORNEIG <span>FUTBOLÍ</span> 2027
          <small>Falla L’Alquerieta i Museu Faller</small>
        </h1>
        <div className="arena-live">
          <Radio />
          {s.demo ? "MODE PROVA" : "EN DIRECTE"}
        </div>
      </header>
      <div className="arena-toolbar">
        <div className="rule-tokens">
          <span>
            <Users />
            {s.teams.length} <b>PARELLES</b>
          </span>
          <span>3 FUTBOLINS</span>
          <span>
            <Trophy />
            {phaseNames[s.phase]}
          </span>
          <span className="wide-rule">
            {["GROUP_STAGE", "GROUP_STAGE_COMPLETE"].includes(s.phase)
              ? "2 partides · 1 punt per partida guanyada"
              : ["SETUP", "DRAW"].includes(s.phase)
                ? "2 partides · 1 punt per partida guanyada"
                : "Eliminació directa · al millor de 3 partides"}
          </span>
        </div>
        <div className="arena-tools">
          <button
            title="So"
            aria-label={s.settings.sound ? "Desactivar so" : "Activar so"}
            onClick={() =>
              run(() =>
                commit(
                  (x) => ({
                    ...x,
                    settings: { ...x.settings, sound: !x.settings.sound },
                  }),
                  false,
                ),
              )
            }
          >
            {s.settings.sound ? <Volume2 /> : <VolumeX />}
          </button>
          <button
            title={
              musicEnabled
                ? "Desactivar música de fondo"
                : "Activar música de fondo"
            }
            aria-label={
              musicEnabled
                ? "Desactivar música de fondo"
                : "Activar música de fondo"
            }
            onClick={toggleBackgroundMusic}
          >
            <Music2 className={musicEnabled ? "music-active" : "music-muted"} />
          </button>
          <button
            title="Eines i còpies"
            aria-label="Ajustos"
            onClick={() => setPanel("settings")}
          >
            <Settings />
          </button>
          <button
            title="Pantalla completa"
            aria-label="Pantalla completa"
            onClick={() =>
              document.fullscreenElement
                ? document.exitFullscreen()
                : document.documentElement.requestFullscreen().catch(() => {})
            }
          >
            <Maximize />
          </button>
        </div>
      </div>
      {!started ? (
        <main className="arena-onboarding">
          {s.phase === "SETUP" ? (
            <Registration s={s} run={run} onDraw={drawFromRegistration} />
          ) : (
            <div className="arena-draw">
              <Draw
                s={s}
                run={run}
                onStart={() => run(() => commit(startGroups))}
              />
              <button className="arena-link" onClick={() => setPanel("teams")}>
                Editar parelles abans de començar
              </button>
            </div>
          )}
        </main>
      ) : (
        <main
          className="arena-tournament"
        >
          <div
            className={`arena-tables ${["final", "champion"].includes(view) ? "short-tables" : ""}`}
          >
            {tables.map((table) => (
              <LiveBoard
                key={table}
                s={s}
                table={table}
                view={view}
                controls
                onInteraction={setInteraction}
                onSave={async (match, games) => {
                  await commit((x) => {
                    if (queue(x, table)[0]?.id !== match.id)
                      throw Error(
                        "Este partit ja ha canviat. Revisa el nou enfrontament.",
                      );
                    return saveResult(x, match.id, games);
                  });
                  setInteraction("");
                }}
              />
            ))}
          </div>
          {["final", "champion"].includes(view) && (
            <div className="arena-stage-detail">
              <AnimatePresence mode="wait">
                <motion.div
                  className="arena-view"
                  key={view}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -15 }}
                  transition={{ duration: 0.38 }}
                >
                  {view === "final" ? (
                    <FinalScene s={s} />
                  ) : (
                    <Champion s={s} />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </main>
      )}
      <div className="arena-guide" aria-label="Pròximes parelles a preparar-se">
        <div className="prep-badge">
          <BellRing />
          <span>{started ? "A PREPARAR-SE" : "TORNEIG 2027"}</span>
        </div>
        {!started ? (
          <div className="prep-banner-text">
            {s.phase === "DRAW"
              ? "Sorteig realitzat · Reviseu els grups i comenceu el torneig"
              : "Inscriu les parelles (de 6 a 30) per a iniciar el sorteig"}
          </div>
        ) : s.phase === "FINAL" && finalMatch ? (
          <div className="prep-banner-text is-final">
            <b>GRAN FINAL · FUTBOLÍ {finalMatch.table}</b>
            <span>
              {teamName(s, finalMatch.a)} <em>VS</em> {teamName(s, finalMatch.b)}
            </span>
          </div>
        ) : (
          <div className="prep-grid">
            {upcomingByTable.map(({ table, next, playing, groupDone }) => (
              <div
                key={table}
                className={`prep-slot table-${table} ${next ? "" : "is-idle"}`}
              >
                <span className="prep-table">F{table}</span>
                {next ? (
                  <div className="prep-match">
                    <b title={teamName(s, next.a)}>{teamName(s, next.a)}</b>
                    <em>VS</em>
                    <b title={teamName(s, next.b)}>{teamName(s, next.b)}</b>
                  </div>
                ) : (
                  <span className="prep-idle">
                    {playing
                      ? "Últim partit en joc"
                      : groupDone
                        ? "Grup completat"
                        : "Esperant ronda"}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
        {guide.action && (s.phase as string) !== "SETUP" && (
          <div className="guide-actions">
            <button
              className="arena-primary"
              disabled={busy || (s.phase === "SETUP" && s.teams.length < 6)}
              onClick={guideAction}
            >
              {guide.action}
              <ChevronRight />
            </button>
          </div>
        )}
      </div>
      <AnimatePresence>
        {tournamentTransition === "sponsors" ? (
          <SponsorsScene
            key="sponsors"
            showcase={started}
            musicEnabled={musicEnabled}
            onToggleMusic={toggleBackgroundMusic}
            onEditTeams={started ? undefined : () => setPanel("teams")}
            onEditDraw={() => setDrawBoardOpen(true)}
            onContinue={() => {
              if (started) {
                setDrawBoardOpen(false);
                setTournamentTransition(null);
                return;
              }
              if (s.phase === "DRAW") {
                const sizes = tables.map(
                  (g) => s.teams.filter((t) => t.group === g).length,
                );
                if (
                  s.teams.length < 6 ||
                  s.teams.some((t) => t.group === null) ||
                  Math.min(...sizes) < 2 ||
                  Math.max(...sizes) - Math.min(...sizes) > 1
                ) {
                  setError(
                    "Equilibra els grups (6–30 parelles, màxim una de diferència) abans de començar.",
                  );
                  return;
                }
              }
              setError("");
              musicRef.current?.pause();
              transitionFinishing.current = false;
              setDrawBoardOpen(false);
              setTournamentTransition((current) =>
                current === "sponsors" ? "opening" : current,
              );
            }}
          />
        ) : tournamentTransition === "opening" ? (
          <OpeningVideoSequence
            key="opening"
            busy={busy}
            onComplete={finishTournamentTransition}
          />
        ) : tournamentTransition === "instructions" ? (
          <SingleVideoOverlay
            key="instructions"
            src={`${import.meta.env.BASE_URL}nuevo-futbolin-instrucciones.mp4`}
            label="Vídeo d’instruccions"
            busy={busy}
            onComplete={finishTournamentTransition}
          />
        ) : tournamentTransition ? (
          <SingleVideoOverlay
            key={tournamentTransition}
            src={`${import.meta.env.BASE_URL}transicion-clasificados.mp4`}
            label="Comença la fase classificatòria"
            busy={busy}
            onComplete={finishTournamentTransition}
          />
        ) : null}
      </AnimatePresence>
      <AnimatePresence>
        {drawBoardOpen && (
          <DrawResultBoard
            key="draw-board"
            s={s}
            onClose={() => setDrawBoardOpen(false)}
          />
        )}
      </AnimatePresence>
      <audio
        ref={musicRef}
        src={`${import.meta.env.BASE_URL}musica-fondo-app-tv.wav`}
        loop
        preload="auto"
        aria-hidden="true"
      />
      <footer className="arena-footer">
        <div className="footer-wordmark">
          JOC NET.<b>GRAN FALLA!</b>
        </div>
        <nav aria-label="Pestanyes del torneig">
          <button
            className={
              !drawBoardOpen && tournamentTransition !== "sponsors"
                ? "selected"
                : ""
            }
            onClick={() => {
              setDrawBoardOpen(false);
              if (tournamentTransition === "sponsors") {
                setTournamentTransition(null);
              }
            }}
          >
            <Trophy />
            Torneig
          </button>
          <button
            disabled={!hasDrawGroups}
            className={drawBoardOpen ? "selected" : ""}
            onClick={() => {
              if (tournamentTransition === "sponsors" && started) {
                setTournamentTransition(null);
              }
              setDrawBoardOpen(true);
            }}
          >
            <Columns3 />
            TABLA CLASIFICACIÓ
          </button>
          <button
            className={
              tournamentTransition === "sponsors" && !drawBoardOpen
                ? "selected"
                : ""
            }
            onClick={() => {
              setDrawBoardOpen(false);
              setTournamentTransition("sponsors");
            }}
          >
            <Sparkles />
            Empreses patrocinadores
          </button>
        </nav>
        <div className="footer-actions">
          <button
            title="Historial i correccions"
            aria-label="Resultats i historial"
            onClick={() => setPanel("results")}
          >
            <History />
          </button>
          <time>
            {new Date(clock).toLocaleTimeString("ca-ES", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        </div>
      </footer>
      {(error || recoveryError) && (
        <div className="arena-error" role="alert">
          <span>{error || recoveryError}</span>
          <button aria-label="Tancar avís" onClick={() => setError("")}>
            <X />
          </button>
        </div>
      )}
      {panel && (
        <Dialog
          title={
            {
              teams: "Parelles del torneig",
              settings: "Ajustos",
              results: "Resultats i correccions",
              ties: "Desempats i classificats",
            }[panel]
          }
          onClose={() => setPanel(null)}
        >
          <div className={`arena-panel panel-${panel}`}>
            {panel === "teams" ? (
              <Registration
                s={s}
                run={run}
                inModal
                onClose={() => setPanel(null)}
                onDraw={() =>
                  run(async () => {
                    await commit(draw);
                    setPanel(null);
                  })
                }
              />
            ) : panel === "settings" ? (
              <QuickSettings
                s={s}
                run={run}
                confirm={confirm}
                onPlayInstructions={() => {
                  setPanel(null);
                  setDrawBoardOpen(false);
                  musicRef.current?.pause();
                  transitionFinishing.current = false;
                  setTournamentTransition("instructions");
                }}
                onAfterRewind={(target: Phase) => {
                  setPanel(null);
                  setDrawBoardOpen(false);
                  setView("live");
                  if (target === "DRAW") {
                    setTournamentTransition("sponsors");
                  } else {
                    setTournamentTransition(null);
                  }
                }}
                onReset={() => {
                  setPanel(null);
                  setDrawBoardOpen(false);
                  setTournamentTransition(null);
                  setView("live");
                }}
              />
            ) : panel === "results" ? (
              <Results
                s={s}
                run={run}
                confirm={confirm}
                onEdit={(m) => {
                  setPanel(null);
                  setResultEditor(m);
                }}
              />
            ) : (
              <>
                <p className="tie-instructions">
                  Revisa els criteris i confirma l’ordre només per a les
                  parelles que continuen empatades. Després podràs anunciar els
                  classificats.
                </p>
                <TieResolver s={s} run={run} />
                <button
                  className="arena-primary"
                  disabled={tied || busy}
                  onClick={beginQualificationTransition}
                >
                  FASE CLASSIFICATÒRIA <Trophy />
                </button>
              </>
            )}
          </div>
        </Dialog>
      )}
      {confirmation && (
        <Dialog
          title={confirmation.title}
          onClose={() => setConfirmation(null)}
        >
          <p className="dialog-description">{confirmation.body}</p>
          <div className="dialog-actions">
            <button
              className="button subtle"
              onClick={() => setConfirmation(null)}
            >
              Cancel·lar
            </button>
            <button
              className="button yellow"
              onClick={() => {
                const action = confirmation.action;
                setConfirmation(null);
                void run(action);
              }}
            >
              CONFIRMAR
            </button>
          </div>
        </Dialog>
      )}
      {resultEditor && (
        <ResultEditor
          s={s}
          match={resultEditor}
          onClose={() => setResultEditor(null)}
          onSave={async (games) => {
            await commit((x) => saveResult(x, resultEditor.id, games));
            setResultEditor(null);
          }}
        />
      )}
    </div>
  );
}

function buildGuide(s: State, tied: boolean, roundDone: boolean) {
  if (s.phase === "SETUP")
    return {
      title: s.teams.length
        ? `${s.teams.length} parelles inscrites. Qui més s’apunta?`
        : "Comencem per les parelles!",
      detail:
        "Inscriu les parelles o activa el mode prova amb 30 equips creats automàticament.",
      action: "REALITZAR SORTEIG",
    };
  if (s.phase === "DRAW")
    return {
      title: "Ja tenim els tres grups!",
      detail:
        "Revisa el sorteig. Si hi ha una baixa, podem adaptar els grups abans de començar.",
      action: "CONFIRMAR I COMENÇAR",
    };
  if (s.phase === "GROUP_STAGE_COMPLETE")
    return {
      title: tied
        ? "Grups completats! Resolem els empats."
        : "Ja tenim les parelles classificades!",
      detail: tied
        ? "L’organització decidix els empats que els criteris esportius no han resolt."
        : "Els sis primers de cada futbolí passen als creuaments. En confirmar-ho, la classificació mostrarà els partits de copa assignats a cada futbolí.",
      action: tied ? "REVISAR DESEMPATS" : "FASE CLASSIFICATÒRIA",
    };
  if (s.phase === "QUALIFIED")
    return {
      title: `${s.seeds.length} parelles continuen el torneig!`,
      detail:
        "Els primers contra els últims. Preparem els enfrontaments de la següent fase.",
      action: "COMENÇAR ELIMINATÒRIES",
    };
  if (s.phase === "CHAMPION")
    return {
      title: `Enhorabona, ${teamName(s, s.champion!)}!`,
      detail: "Gràcies a totes les parelles. Joc, amistat i falla!",
      action: "REPETIR CELEBRACIÓ",
    };
  if (roundDone)
    return {
      title: `${phaseNames[s.phase]} completats. Endavant, campions!`,
      detail:
        "Tots els resultats estan guardats. Ja podem anunciar els supervivents.",
      action: "ANUNCIAR SEGÜENT RONDA",
    };
  return {
    title: "Posa el resultat directament en cada futbolí.",
    detail:
      s.phase === "GROUP_STAGE"
        ? "Escriu les dues partides i confirma. El sistema actualitza els punts i posa en joc la parella següent."
        : "Anota dues partides i, si queden empatades, juga la tercera. En confirmar, el sistema prepara el següent creuament d’este futbolí.",
    action: null,
  };
}

function Registration({
  s,
  run,
  onDraw,
  inModal = false,
  onClose,
}: {
  s: State;
  run: (fn: () => void | Promise<unknown>) => Promise<void>;
  onDraw: () => void;
  inModal?: boolean;
  onClose?: () => void;
}) {
  const [name, setName] = useState(""),
    [editing, setEditing] = useState<Team | null>(null),
    [bulk, setBulk] = useState(""),
    [bulkOpen, setBulkOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const locked = !["SETUP", "DRAW"].includes(s.phase);
  async function add(e: FormEvent) {
    e.preventDefault();
    await run(async () => {
      await commit((x) =>
        addTeam(x, {
          id: editing?.id || uid(),
          name: name.trim(),
          // Kept internally for backwards-compatible saved tournaments; never shown.
          player1: name.trim(),
          player2: name.trim(),
          shortName: editing?.shortName || "",
          group: editing?.group || null,
        }),
      );
      setName("");
      setEditing(null);
    });
  }
  return (
    <div className="reg-view">
      <div className="reg-top">
        <div className="reg-heading">
          <h2>
            {inModal ? "GESTIÓ DE" : "QUI JUGA"}{" "}
            <em>{inModal ? "PARELLES" : "ENGUANY?"}</em>
          </h2>
          <span className="reg-counter">
            <b>{s.teams.length}</b>/30
          </span>
        </div>

        <form className="reg-form" onSubmit={add}>
          <input
            ref={inputRef}
            required
            maxLength={80}
            value={name}
            disabled={locked || (!editing && s.teams.length >= 30)}
            onChange={(e) => setName(e.target.value)}
            placeholder={
              editing ? `Editar: ${editing.name}` : "Nom de la parella..."
            }
            aria-label="Nom de la parella"
          />
          <button
            className="arena-primary reg-submit"
            disabled={locked || (!editing && s.teams.length >= 30)}
            type="submit"
          >
            {editing ? <Check /> : <Plus />}
            {editing ? "GUARDAR" : "AFEGIR"}
          </button>
          {editing ? (
            <button
              type="button"
              className="arena-secondary reg-icon-btn"
              onClick={() => {
                setEditing(null);
                setName("");
              }}
              aria-label="Cancel·lar edició"
            >
              <X />
            </button>
          ) : (
            <button
              type="button"
              className={`arena-secondary reg-bulk-toggle ${bulkOpen ? "active" : ""}`}
              disabled={locked}
              onClick={() => setBulkOpen((v) => !v)}
            >
              LLISTA
            </button>
          )}
        </form>
      </div>

      {bulkOpen && (
        <div className="reg-bulk">
          <textarea
            value={bulk}
            onChange={(e) => setBulk(e.target.value)}
            placeholder="Una parella per línia..."
            aria-label="Llista de parelles"
            rows={3}
          />
          <div className="reg-bulk-actions">
            <button
              type="button"
              className="arena-secondary"
              onClick={() => {
                setBulkOpen(false);
                setBulk("");
              }}
            >
              Tancar
            </button>
            <button
              type="button"
              className="arena-primary"
              disabled={!bulk.trim()}
              onClick={() =>
                run(async () => {
                  await commit((x) => {
                    for (const line of bulk
                      .split("\n")
                      .filter((l) => l.trim())) {
                      const trimmed = line.trim();
                      if (!trimmed)
                        throw Error("Escriu el nom de cada parella.");
                      x = addTeam(x, {
                        id: uid(),
                        name: trimmed,
                        player1: trimmed,
                        player2: trimmed,
                        shortName: "",
                        group: null,
                      });
                    }
                    return x;
                  });
                  setBulk("");
                  setBulkOpen(false);
                })
              }
            >
              <Plus />
              AFEGIR TOTES
            </button>
          </div>
        </div>
      )}

      <div className="reg-grid">
        {s.teams.length ? (
          s.teams.map((t, i) => (
            <div
              className={`reg-card ${editing?.id === t.id ? "is-editing" : ""}`}
              key={t.id}
            >
              <span className="reg-num">{String(i + 1).padStart(2, "0")}</span>
              {t.group && (
                <i
                  className={`reg-dot table-${t.group}`}
                  title={`Futbolí ${t.group}`}
                  aria-label={`Futbolí ${t.group}`}
                />
              )}
              <button
                type="button"
                className="reg-name"
                disabled={locked}
                title={`Editar ${t.name}`}
                onClick={() => {
                  setEditing(t);
                  setName(t.name);
                  setBulkOpen(false);
                  inputRef.current?.focus();
                }}
              >
                <b>{t.name}</b>
              </button>
              <button
                type="button"
                className="reg-remove"
                title={`Retirar ${t.name}`}
                disabled={locked}
                aria-label={`Retirar ${t.name}`}
                onClick={() => {
                  if (editing?.id === t.id) {
                    setEditing(null);
                    setName("");
                  }
                  void run(() =>
                    commit((x) => ({
                      ...x,
                      teams: x.teams.filter((a) => a.id !== t.id),
                    })),
                  );
                }}
              >
                <X />
              </button>
            </div>
          ))
        ) : (
          <div className="reg-empty">
            <Users />
            <b>Cap parella inscrita</b>
            <span>Escriu el primer nom dalt</span>
          </div>
        )}
      </div>

      <div className="reg-footer">
        <span className="reg-hint">
          {editing
            ? `Editant: ${editing.name}`
            : s.teams.length
              ? "Clic en una parella per editar · 6–30 parelles"
              : "De 6 a 30 parelles"}
        </span>
        <div className="reg-footer-actions">
          {inModal && onClose && (
            <button
              type="button"
              className="arena-secondary reg-done"
              onClick={onClose}
            >
              LLEST
            </button>
          )}
          <button
            type="button"
            className="arena-start reg-draw-btn"
            disabled={locked}
            onClick={onDraw}
          >
            <Shuffle />
            {inModal ? "SORTEJAR DE NOU" : "REALITZAR SORTEIG"}
            <ChevronRight />
          </button>
        </div>
      </div>
    </div>
  );
}

function PlayerFigure({ blue = false }: { blue?: boolean }) {
  return (
    <svg className="board-player" viewBox="0 0 72 112" aria-hidden="true">
      <defs>
        <linearGradient id={`player-${blue ? "blue" : "red"}`}>
          <stop stopColor={blue ? "#0267dc" : "#db001a"} />
          <stop offset=".5" stopColor={blue ? "#29bbff" : "#ff3d26"} />
          <stop offset="1" stopColor={blue ? "#034488" : "#af0019"} />
        </linearGradient>
      </defs>
      <path d="M4 47h64" stroke="#10121c" strokeWidth="12" />
      <path d="M4 43h64" stroke="#a8b8c8" strokeWidth="3" />
      <ellipse
        cx="36"
        cy="21"
        rx="14"
        ry="17"
        fill="#10131b"
        stroke="#69758a"
        strokeWidth="2"
      />
      <ellipse cx="31" cy="13" rx="4" ry="5" fill="#fff7" />
      <path
        d="M20 37h32l3 32H17z"
        fill={`url(#player-${blue ? "blue" : "red"})`}
        stroke="#fff9"
        strokeWidth="2"
      />
      {!blue && (
        <path
          d="m24 38-2 29m13-29v29m12-29 2 29"
          stroke="#ffeb27"
          strokeWidth="5"
        />
      )}
      <path d="M23 69h26v12H23z" fill="#f6f9ff" />
      <path d="M27 81h18v22H27z" fill={blue ? "#057be4" : "#f52429"} />
      <path d="M22 99h28v10H22z" fill={blue ? "#087bd9" : "#cc101c"} />
    </svg>
  );
}

function LiveBoard({
  s,
  table,
  view,
  controls,
  onSave,
  onInteraction,
}: {
  s: State;
  table: TableId;
  view: View;
  controls: boolean;
  onSave: (m: Match, g: Game[]) => Promise<void>;
  onInteraction: (message: string) => void;
}) {
  const q = queue(s, table),
    match = q[0];
  const matchId = match?.id || `idle-${s.phase}`;
  const draftKey = `futboli-score-${matchId}`;
  const knockout = match ? match.phase !== "GROUP_STAGE" : false;
  const [scoreA, setScoreA] = useState("");
  const [scoreB, setScoreB] = useState("");
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [impact, setImpact] = useState(0),
    [celebrating, setCelebrating] = useState(false);
  const previousMatch = useRef(matchId);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(draftKey) || "null");
      if (
        saved &&
        typeof saved.a === "string" &&
        typeof saved.b === "string"
      ) {
        setScoreA(saved.a);
        setScoreB(saved.b);
      } else {
        setScoreA("");
        setScoreB("");
      }
    } catch {
      setScoreA("");
      setScoreB("");
    }
    setError("");
    if (previousMatch.current !== matchId) {
      setCelebrating(true);
      setTimeout(() => setCelebrating(false), 1800);
      previousMatch.current = matchId;
    }
  }, [matchId, draftKey]);

  const persistDraft = (a: string, b: string) => {
    try {
      if (!a && !b) localStorage.removeItem(draftKey);
      else localStorage.setItem(draftKey, JSON.stringify({ a, b }));
    } catch {
      /* Scores remain editable in memory. */
    }
  };

  const handleScoreChange = (side: "a" | "b", rawValue: string) => {
    const cleaned = rawValue.replace(/[^012]/g, "");
    const digit = cleaned.slice(-1);
    setError("");
    setImpact((i) => i + 1);
    if (!digit) {
      setScoreA("");
      setScoreB("");
      persistDraft("", "");
      return;
    }
    let nextA = scoreA;
    let nextB = scoreB;
    if (!knockout) {
      // Group stage: strictly 2-0, 1-1, or 0-2.
      const n = Number(digit);
      const other = String(2 - n);
      if (side === "a") {
        nextA = digit;
        nextB = other;
      } else {
        nextB = digit;
        nextA = other;
      }
    } else {
      // Knockout: best of 3 -> 2-0, 2-1, 1-2, or 0-2.
      if (side === "a") {
        nextA = digit;
        if (digit === "2") {
          nextB = scoreB === "1" ? "1" : "0";
        } else {
          nextB = "2";
        }
      } else {
        nextB = digit;
        if (digit === "2") {
          nextA = scoreA === "1" ? "1" : "0";
        } else {
          nextA = "2";
        }
      }
    }
    setScoreA(nextA);
    setScoreB(nextB);
    persistDraft(nextA, nextB);
    onInteraction(`Futbolí ${table}: marcador ${nextA}–${nextB}.`);
  };

  const clearScore = () => {
    setScoreA("");
    setScoreB("");
    setError("");
    persistDraft("", "");
  };

  const scorePairValid = (() => {
    if (scoreA === "" || scoreB === "") return false;
    const a = Number(scoreA);
    const b = Number(scoreB);
    if (!knockout) {
      return (a === 2 && b === 0) || (a === 1 && b === 1) || (a === 0 && b === 2);
    }
    return (
      (a === 2 && (b === 0 || b === 1)) ||
      (b === 2 && (a === 0 || a === 1))
    );
  })();

  const buildGames = (a: number, b: number): Game[] => {
    if (!knockout) {
      if (a === 2 && b === 0)
        return [
          { a: 1, b: 0 },
          { a: 1, b: 0 },
        ];
      if (a === 1 && b === 1)
        return [
          { a: 1, b: 0 },
          { a: 0, b: 1 },
        ];
      if (a === 0 && b === 2)
        return [
          { a: 0, b: 1 },
          { a: 0, b: 1 },
        ];
      throw Error("Només s’admet 2–0, 1–1 o 0–2.");
    }
    if (a === 2 && b === 0)
      return [
        { a: 1, b: 0 },
        { a: 1, b: 0 },
      ];
    if (a === 2 && b === 1)
      return [
        { a: 1, b: 0 },
        { a: 0, b: 1 },
        { a: 1, b: 0 },
      ];
    if (a === 1 && b === 2)
      return [
        { a: 1, b: 0 },
        { a: 0, b: 1 },
        { a: 0, b: 1 },
      ];
    if (a === 0 && b === 2)
      return [
        { a: 0, b: 1 },
        { a: 0, b: 1 },
      ];
    throw Error("En eliminatòries només s’admet 2–0, 2–1, 1–2 o 0–2.");
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!match || busy) return;
    setError("");
    try {
      if (!scorePairValid) {
        throw Error(
          knockout
            ? "Escriu 2–0, 2–1, 1–2 o 0–2 al marcador."
            : "Escriu 2–0, 1–1 o 0–2 al marcador.",
        );
      }
      const games = buildGames(Number(scoreA), Number(scoreB));
      validateGames(games, knockout);
      setBusy(true);
      await onSave(match, games);
      localStorage.removeItem(draftKey);
      setScoreA("");
      setScoreB("");
    } catch (err) {
      setError((err as Error).message);
      onInteraction(`Futbolí ${table}: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  }
  const rows = standings(s, table),
    groupMatches = s.matches.filter(
      (m) => m.table === table && m.phase === "GROUP_STAGE",
    ),
    done = groupMatches.filter((m) => m.status === "completed").length;
  const currentRound = s.matches.filter(
      (m) => m.table === table && m.phase === s.phase,
    ),
    roundCompleted = currentRound.filter(
      (m) => m.status === "completed",
    ).length;
  const groupPhase = ["GROUP_STAGE", "GROUP_STAGE_COMPLETE"].includes(s.phase);
  const inactive =
    ["PRELIMINARY", "ROUND_OF_16", "QUARTER_FINALS", "SEMI_FINALS", "FINAL"].includes(s.phase) &&
    currentRound.length === 0;
  const progressTotal = groupPhase ? groupMatches.length : currentRound.length,
    progressDone = groupPhase ? done : roundCompleted;
  const lastMatch = s.matches
    .filter((m) => m.table === table && m.status === "completed")
    .at(-1);
  const bigDetail = ["final", "champion"].includes(view);
  return (
    <section
      className={`arena-board table-${table} ${bigDetail ? "board-compact" : ""} ${celebrating ? "board-celebrating" : ""} ${inactive ? "board-inactive" : ""}`}
      aria-label={`Futbolí ${table}${inactive ? " · en pausa en esta ronda" : ""}`}
    >
      <div className="board-title">
        <PlayerFigure blue={table === 2} />
        <h2>
          FUTBOLÍ <b>{table}</b>
        </h2>
        <span className={`board-status ${match ? "playing" : ""}`}>
          <i />
          {match
            ? "EN JOC"
            : inactive
              ? "APAGAT"
              : s.phase === "CHAMPION"
                ? "FINALITZAT"
                : groupPhase && progressTotal > 0 && progressDone === progressTotal
                  ? "COMPLETAT"
                  : "EN ESPERA"}
        </span>
      </div>
      <form className="board-play-area" onSubmit={submit}>
        <div className="board-score-strip">
          <div className="score-team">
            <AnimatePresence mode="wait">
              <motion.strong
                key={match?.a || "a"}
                initial={{ opacity: 0, x: -15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
              >
                {match ? teamName(s, match.a) : "—"}
              </motion.strong>
            </AnimatePresence>
          </div>
          <div
            className="board-points"
            title={
              knockout
                ? "Resultat del marcador (2–0, 2–1, 1–2 o 0–2)"
                : "Resultat del marcador (2–0, 1–1 o 0–2)"
            }
          >
            <input
              className="score-box score-box-red"
              aria-label={`Futbolí ${table} marcador local`}
              type="text"
              inputMode="numeric"
              maxLength={2}
              placeholder="–"
              value={scoreA}
              disabled={!match || !controls || busy}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => handleScoreChange("a", e.target.value)}
            />
            <i>–</i>
            <input
              className="score-box score-box-blue"
              aria-label={`Futbolí ${table} marcador visitant`}
              type="text"
              inputMode="numeric"
              maxLength={2}
              placeholder="–"
              value={scoreB}
              disabled={!match || !controls || busy}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => handleScoreChange("b", e.target.value)}
            />
          </div>
          <div className="score-team">
            <AnimatePresence mode="wait">
              <motion.strong
                key={match?.b || "b"}
                initial={{ opacity: 0, x: 15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
              >
                {match ? teamName(s, match.b) : "—"}
              </motion.strong>
            </AnimatePresence>
          </div>
        </div>
        <div className="board-match-zone">
          <Table3D
            active={!!match}
            table={table}
            matchKey={matchId}
            impact={impact}
          />
          <AnimatePresence>
            {controls && match && scorePairValid && (
              <motion.div
                className="board-confirm-float"
                initial={{ opacity: 0, y: 10, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.94 }}
                transition={{ duration: 0.18 }}
              >
                <button
                  className="confirm-result"
                  disabled={busy}
                  type="submit"
                >
                  <Check />
                  GUARDAR {scoreA}–{scoreB}
                  {knockout &&
                    ((scoreA === "2" && scoreB === "1") ||
                      (scoreA === "1" && scoreB === "2")) &&
                    " · DESEMPAT"}
                </button>
                <button
                  type="button"
                  className="edit-again"
                  disabled={busy}
                  onClick={clearScore}
                  aria-label={`Esborrar marcador futbolí ${table}`}
                >
                  <X />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
          {!match && (
            <div className="idle-caption">
              {s.phase === "CHAMPION"
                ? "TORNEIG FINALITZAT"
                : s.phase === "FINAL"
                  ? `LA FINAL ES JUGA AL FUTBOLÍ ${s.matches.find((m) => m.phase === "FINAL")?.table ?? 1}`
                  : groupPhase &&
                      progressTotal > 0 &&
                      progressDone === progressTotal
                    ? "FASE DE GRUPS COMPLETADA"
                    : "PREPARAT PER A LA SEGÜENT RONDA"}
            </div>
          )}
          {error && (
            <div className="board-inline-error" role="alert">
              {error}
            </div>
          )}
        </div>
      </form>
      <div className="board-next">
        <span>
          PRÒXIM <ChevronRight />
        </span>
        <b>
          {q[1]
            ? `${teamName(s, q[1].a)} vs ${teamName(s, q[1].b)}`
            : match
              ? s.phase === "FINAL"
                ? "La gran final està en joc"
                : "Últim enfrontament de la fase"
              : s.phase === "CHAMPION"
                ? "Gràcies per participar!"
                : s.phase === "FINAL"
                  ? `Final al futbolí ${s.matches.find((m) => m.phase === "FINAL")?.table ?? 1}`
                  : "Esperant la següent fase"}
        </b>
      </div>
      {!bigDetail && (
        <div className="board-information">
          {groupPhase ? (
            <>
              <Standings s={s} table={table} full />
              <div className="board-qualified">
                <Trophy />
                <span>
                  {rows
                    .slice(0, 6)
                    .map((r) => teamName(s, r.id))
                    .join(" · ")}
                </span>
              </div>
            </>
          ) : (
            <div className="board-knockout-list">
              <div className="board-section-title">
                <Trophy /> {phaseNames[s.phase].toUpperCase()} · AL MILLOR DE 3
              </div>
              {currentRound.map((roundMatch) => (
                <MatchCard key={roundMatch.id} s={s} match={roundMatch} />
              ))}
              {!currentRound.length && (
                <p>
                  {s.phase === "FINAL"
                    ? `La gran final es juga al futbolí ${s.matches.find((m) => m.phase === "FINAL")?.table ?? 1}.`
                    : s.phase === "QUALIFIED"
                      ? "Preparant els creuaments de copa."
                      : "Este futbolí no té partits assignats en esta ronda."}
                </p>
              )}
            </div>
          )}
        </div>
      )}
      {!bigDetail && (
        <div className="board-progress">
          <FlagIcon />
          <span>
            {progressDone}/{progressTotal} enfrontaments
          </span>
          <div>
            <i
              style={{
                width: `${progressTotal ? (progressDone / progressTotal) * 100 : 0}%`,
              }}
            />
          </div>
          <b>
            {progressTotal
              ? Math.round((progressDone / progressTotal) * 100)
              : 0}
            %
          </b>
        </div>
      )}
      {bigDetail && lastMatch && (
        <div className="board-last-result">
          <span>ÚLTIM</span>
          {teamName(s, lastMatch.a)}{" "}
          <b>
            {(() => {
              const winsA = lastMatch.games.filter((g) => g.a > g.b).length;
              return `${winsA}–${lastMatch.games.length - winsA}`;
            })()}
          </b>{" "}
          {teamName(s, lastMatch.b)}
        </div>
      )}
      <AnimatePresence>
        {celebrating && (
          <motion.div
            className="board-result-fx"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.2 }}
          >
            <Check />
            <strong>RESULTAT GUARDAT</strong>
            <span>
              {match ? "SEGÜENT PARTIT EN JOC" : "ENFRONTAMENTS COMPLETATS"}
            </span>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
function FlagIcon() {
  return (
    <svg viewBox="0 0 24 24" className="flag-icon" aria-hidden="true">
      <path d="m3 22 5-20 13 3-4 13-12-3" fill="white" />
      <path
        d="m8 2 5 1-1 5-5-1zm8 7 5 1-2 4-4-1zM6 11l5 1-1 5-5-1zm6-3 5 1-1 5-5-1z"
        fill="#102749"
      />
    </svg>
  );
}
function FinalScene({ s }: { s: State }) {
  const match = s.matches.find((m) => m.phase === "FINAL");
  return (
    <div className="arena-final">
      <div className="final-team">
        <span>FINALISTA</span>
        <h2>{match ? teamName(s, match.a) : "Qui arribarà a la final?"}</h2>
        <p>La copa vos espera</p>
      </div>
      <div className="final-cup">
        <span>LA GRAN FINAL</span>
        <TrophyArt />
        <b>VS</b>
      </div>
      <div className="final-team">
        <span>FINALISTA</span>
        <h2>{match ? teamName(s, match.b) : "El torneig ho decidirà"}</h2>
        <p>Bona partida!</p>
      </div>
    </div>
  );
}
function Champion({ s }: { s: State }) {
  return (
    <div className="arena-champion">
      <div className="champion-confetti">
        {Array.from({ length: 40 }, (_, i) => (
          <i
            key={i}
            style={{ "--i": i, left: `${i * 2.6}%` } as CSSProperties}
          />
        ))}
      </div>
      <MascotActor mood="celebrate" />
      <div>
        <span>TORNEIG FUTBOLÍ 2027</span>
        <h2>{s.champion ? "CAMPEONS!" : "LA COPA VOS ESPERA"}</h2>
        <h3>
          {s.champion ? teamName(s, s.champion) : "Qui guanyarà el torneig?"}
        </h3>
        <p>Joc net. Bona companyia. Gran falla!</p>
      </div>
      <TrophyArt />
    </div>
  );
}
