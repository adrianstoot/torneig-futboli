import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, ChevronRight, Music2, Shuffle, Users } from "lucide-react";

type ParticleKind = "bokeh" | "spark" | "star";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  phase: number;
  twinkleSpeed: number;
  driftAmp: number;
  driftSpeed: number;
  kind: ParticleKind;
  color: [number, number, number];
}

const PALETTE: [number, number, number][] = [
  [255, 224, 92], // gold
  [255, 200, 64], // warm amber
  [78, 220, 255], // cyan glow
  [255, 255, 255], // crisp white
  [255, 162, 74], // falla orange accent
];

function createParticles(count: number): Particle[] {
  return Array.from({ length: count }, (_, index) => {
    const roll = Math.random();
    const kind: ParticleKind =
      roll < 0.22 ? "bokeh" : roll < 0.8 ? "spark" : "star";
    const color =
      kind === "bokeh"
        ? PALETTE[index % 3 === 0 ? 2 : index % 3 === 1 ? 0 : 1]
        : PALETTE[Math.floor(Math.random() * PALETTE.length)];

    // Slightly favor edges, crest/title band, and mascot grass area so the screen sparkles naturally.
    let x = Math.random();
    let y = Math.random();
    if (index % 3 === 0) {
      if (Math.random() < 0.55) {
        y = Math.random() * 0.34;
      } else {
        x = Math.random() * 0.36;
        y = 0.2 + Math.random() * 0.8;
      }
    }

    const baseRadius =
      kind === "bokeh"
        ? 10 + Math.random() * 20
        : kind === "star"
          ? 2.2 + Math.random() * 2.6
          : 1.1 + Math.random() * 2.3;

    const vy =
      kind === "bokeh"
        ? -(0.009 + Math.random() * 0.015)
        : kind === "star"
          ? -(0.014 + Math.random() * 0.022)
          : -(0.022 + Math.random() * 0.045);

    return {
      x,
      y,
      vx: (Math.random() - 0.5) * 0.008,
      vy,
      radius: baseRadius,
      alpha:
        kind === "bokeh"
          ? 0.09 + Math.random() * 0.14
          : kind === "star"
            ? 0.5 + Math.random() * 0.45
            : 0.42 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.1 + Math.random() * 2.8,
      driftAmp: 0.004 + Math.random() * 0.014,
      driftSpeed: 0.35 + Math.random() * 0.8,
      kind,
      color,
    };
  });
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outer: number,
) {
  const inner = outer * 0.24;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / 4;
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function SponsorsScene({
  onEditTeams,
  onEditDraw,
  onContinue,
  showcase = false,
  musicEnabled = true,
  onToggleMusic,
}: {
  onEditTeams?: () => void;
  onEditDraw: () => void;
  onContinue: () => void;
  showcase?: boolean;
  musicEnabled?: boolean;
  onToggleMusic?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!showcase) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onContinue();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showcase, onContinue]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const particles = createParticles(115);
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let frameId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = now / 1000;
      const scale = Math.max(0.55, Math.min(1.4, width / 1280));

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";

      for (const p of particles) {
        if (!reducedMotion) {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.y < -0.06) {
            p.y = 1.05;
            p.x = Math.random();
          }
          if (p.x < -0.04) p.x = 1.04;
          if (p.x > 1.04) p.x = -0.04;
        }

        const swayX =
          p.x + Math.sin(elapsed * p.driftSpeed + p.phase) * p.driftAmp;
        const px = swayX * width;
        const py = p.y * height;

        // Soft edge fade vertically so particles appear and vanish seamlessly.
        const edgeFade = Math.min(
          1,
          Math.max(0, (p.y + 0.04) / 0.12),
          Math.max(0, (1.04 - p.y) / 0.12),
        );
        const twinkle =
          0.55 + 0.45 * Math.sin(elapsed * p.twinkleSpeed + p.phase);

        // Gently calm particles directly over the sponsor cards so every logo stays sharp.
        const overCards =
          swayX > 0.34 && swayX < 0.96 && p.y > 0.34 && p.y < 0.95;
        const clarity = overCards ? (p.kind === "bokeh" ? 0.28 : 0.55) : 1;

        const alpha = p.alpha * edgeFade * twinkle * clarity;
        if (alpha <= 0.008) continue;

        const [r, g, b] = p.color;
        const radius = p.radius * scale;

        if (p.kind === "bokeh") {
          const grad = ctx.createRadialGradient(px, py, 0, px, py, radius);
          grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${alpha})`);
          grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${alpha * 0.45})`);
          grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, radius, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === "star") {
          const glowR = radius * 3.4;
          const grad = ctx.createRadialGradient(px, py, 0, px, py, glowR);
          grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
          grad.addColorStop(0.35, `rgba(${r}, ${g}, ${b}, ${alpha * 0.55})`);
          grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, glowR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, alpha * 1.15)})`;
          drawFourPointStar(ctx, px, py, radius * (1.8 + 0.55 * twinkle));
        } else {
          const glowR = radius * 3.6;
          const grad = ctx.createRadialGradient(px, py, 0, px, py, glowR);
          grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
          grad.addColorStop(0.3, `rgba(${r}, ${g}, ${b}, ${alpha * 0.65})`);
          grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, glowR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, alpha * 1.1)})`;
          ctx.beginPath();
          ctx.arc(px, py, radius * 0.72, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalCompositeOperation = "source-over";
      if (!reducedMotion) {
        frameId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    frameId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(frameId);
      observer.disconnect();
    };
  }, []);

  return (
    <motion.div
      className="tournament-transition sponsors-screen"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45 }}
      role="dialog"
      aria-label="Empreses patrocinadores"
    >
      <motion.img
        className="sponsors-image"
        src={`${import.meta.env.BASE_URL}assets/patrocinadores.jpg`}
        alt="Empreses patrocinadores del Torneig Futbolí 2027"
        initial={{ scale: 1.035 }}
        animate={{ scale: 1 }}
        transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
      />
      <div className="sponsors-sheen" aria-hidden="true" />
      <canvas
        ref={canvasRef}
        className="sponsors-particles"
        aria-hidden="true"
      />
      {onToggleMusic && (
        <button
          type="button"
          className="sponsors-music-btn"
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
          onClick={onToggleMusic}
        >
          <Music2 className={musicEnabled ? "music-active" : "music-muted"} />
        </button>
      )}
      <div className="sponsors-left-actions">
        {!showcase && onEditTeams && (
          <button
            className="tournament-transition-skip sponsors-action-btn sponsors-teams-btn"
            onClick={onEditTeams}
          >
            <Users />
            MODIFICAR PARELLES
          </button>
        )}
        <button
          className="tournament-transition-skip sponsors-action-btn sponsors-draw-btn"
          onClick={onEditDraw}
        >
          <Shuffle />
          {showcase ? "TABLA CLASIFICACIÓ" : "RESULTAT DEL SORTEIG"}
        </button>
      </div>
      <button
        className="tournament-transition-skip sponsors-continue"
        onClick={onContinue}
      >
        {showcase ? (
          <>
            <ArrowLeft />
            TORNAR AL TORNEIG
          </>
        ) : (
          <>
            CONTINUAR
            <ChevronRight />
          </>
        )}
      </button>
    </motion.div>
  );
}
