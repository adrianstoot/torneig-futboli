import { useEffect, useState } from "react";
import { Film, History, RotateCcw } from "lucide-react";
import { rewindablePhases } from "../engine/bracket";
import { rewind } from "../engine/tournament";
import { initialState, phaseNames, type Phase, type State } from "../engine/types";
import { commit } from "../store";

export function QuickSettings({
  s,
  run,
  confirm,
  onPlayInstructions,
  onAfterRewind,
  onReset,
}: {
  s: State;
  run: (fn: () => void | Promise<unknown>) => Promise<void>;
  confirm: (
    title: string,
    body: string,
    action: () => void | Promise<unknown>,
  ) => void;
  onPlayInstructions: () => void;
  onAfterRewind: (target: Phase) => void;
  onReset: () => void;
}) {
  const targets = rewindablePhases(s);
  const [selectedPhase, setSelectedPhase] = useState<Phase | "">(
    targets.at(-1) || "",
  );

  useEffect(() => {
    const valid = targets.includes(selectedPhase as Phase);
    if (!valid) {
      setSelectedPhase(targets.at(-1) || "");
    }
  }, [s.phase, targets.length]);

  const phaseLabel = (p: Phase) =>
    p === "DRAW" ? "Sorteig i patrocinadors" : phaseNames[p];

  return (
    <div className="quick-settings">
      <section className="qs-card">
        <div className="qs-copy">
          <h3>
            <Film size={18} /> Vídeo d’instruccions
          </h3>
          <p>Reproduïx el vídeo explicatiu del torneig a pantalla completa.</p>
        </div>
        <button
          type="button"
          className="arena-primary qs-btn"
          onClick={onPlayInstructions}
        >
          <Film size={16} />
          REPRODUIR VÍDEO
        </button>
      </section>

      <section className="qs-card">
        <div className="qs-copy">
          <h3>
            <History size={18} /> Tornar a una fase anterior
          </h3>
          <p>
            Fase actual: <b>{phaseNames[s.phase]}</b>. Les rondes posteriors a
            la fase triada s’eliminaran.
          </p>
        </div>
        <div className="qs-rewind-controls">
          <select
            aria-label="Seleccionar fase anterior"
            disabled={!targets.length}
            value={selectedPhase}
            onChange={(e) => setSelectedPhase(e.target.value as Phase)}
          >
            {targets.length ? (
              targets.map((p) => (
                <option key={p} value={p}>
                  {phaseLabel(p)}
                </option>
              ))
            ) : (
              <option value="">Cap fase anterior disponible</option>
            )}
          </select>
          <button
            type="button"
            className="arena-secondary qs-btn"
            disabled={!selectedPhase}
            onClick={() => {
              if (!selectedPhase) return;
              const target = selectedPhase;
              confirm(
                `Tornar a ${phaseLabel(target)}`,
                `S’eliminaran els resultats i creuaments posteriors a "${phaseLabel(target)}". Vols continuar?`,
                () =>
                  run(async () => {
                    await commit((current) => rewind(current, target));
                    onAfterRewind(target);
                  }),
              );
            }}
          >
            TORNAR A ESTA FASE
          </button>
        </div>
      </section>

      <section className="qs-card qs-danger">
        <div className="qs-copy">
          <h3>
            <RotateCcw size={18} /> Reiniciar torneig
          </h3>
          <p>Esborra totes les parelles i resultats per començar de zero.</p>
        </div>
        <button
          type="button"
          className="qs-reset-btn"
          onClick={() =>
            confirm(
              "Reiniciar torneig",
              "S’esborraran totes les parelles i tots els resultats del torneig actual. Esta acció no es pot desfer.",
              () =>
                run(async () => {
                  try {
                    Object.keys(localStorage)
                      .filter(
                        (k) =>
                          k.startsWith("futboli-score-") ||
                          k.startsWith("futboli-draft-"),
                      )
                      .forEach((k) => localStorage.removeItem(k));
                  } catch {
                    /* Ignore storage cleanup issues. */
                  }
                  await commit(() => initialState());
                  onReset();
                }),
            )
          }
        >
          <RotateCcw size={16} />
          REINICIAR TORNEIG
        </button>
      </section>
    </div>
  );
}
