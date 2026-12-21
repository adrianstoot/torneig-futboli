import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Volume2 } from "lucide-react";

export function OpeningVideoSequence({
  busy,
  onComplete,
}: {
  busy: boolean;
  onComplete: () => void;
}) {
  const [step, setStep] = useState<0 | 1>(0);
  const [needsUnmute, setNeedsUnmute] = useState(false);
  const firstRef = useRef<HTMLVideoElement>(null);
  const secondRef = useRef<HTMLVideoElement>(null);
  const advancedRef = useRef(false);
  const finishedRef = useRef(false);

  const playWithAudio = async (
    video: HTMLVideoElement | null,
    onFail: () => void,
  ) => {
    if (!video) {
      onFail();
      return;
    }
    video.muted = false;
    video.volume = 1;
    try {
      await video.play();
      setNeedsUnmute(false);
    } catch {
      // Browser autoplay policy blocked unmuted playback: play muted and offer 1-click unmute.
      video.muted = true;
      setNeedsUnmute(true);
      try {
        await video.play();
      } catch {
        onFail();
      }
    }
  };

  const finishAll = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    firstRef.current?.pause();
    secondRef.current?.pause();
    onComplete();
  };

  const advanceToSecond = () => {
    if (advancedRef.current || finishedRef.current) return;
    advancedRef.current = true;
    firstRef.current?.pause();
    setStep(1);
    const second = secondRef.current;
    if (!second) {
      finishAll();
      return;
    }
    second.currentTime = 0;
    void playWithAudio(second, finishAll);
  };

  useEffect(() => {
    const first = firstRef.current;
    if (!first) return;
    first.currentTime = 0;
    void playWithAudio(first, advanceToSecond);
    return () => {
      first.pause();
      secondRef.current?.pause();
    };
  }, []);

  const enableSound = () => {
    const active = step === 0 ? firstRef.current : secondRef.current;
    if (!active) return;
    active.muted = false;
    active.volume = 1;
    void active.play().catch(() => undefined);
    setNeedsUnmute(false);
  };

  const handleSkip = () => {
    if (step === 0) {
      advanceToSecond();
      return;
    }
    finishAll();
  };

  return (
    <motion.div
      className="tournament-transition"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      role="dialog"
      aria-label="Instruccions i inici del torneig"
    >
      <video
        ref={firstRef}
        className={`tournament-transition-video ${step === 0 ? "is-active" : "is-hidden"}`}
        src={`${import.meta.env.BASE_URL}nuevo-futbolin-instrucciones.mp4`}
        playsInline
        preload="auto"
        onEnded={advanceToSecond}
        onError={advanceToSecond}
      />
      <video
        ref={secondRef}
        className={`tournament-transition-video ${step === 1 ? "is-active" : "is-hidden"}`}
        src={`${import.meta.env.BASE_URL}futbolin-transicion-inicio-torneo.mp4`}
        playsInline
        preload="auto"
        onEnded={finishAll}
        onError={finishAll}
      />
      {needsUnmute && (
        <button
          type="button"
          className="tournament-transition-unmute"
          onClick={enableSound}
        >
          <Volume2 />
          ACTIVAR SO
        </button>
      )}
      <button
        type="button"
        className="tournament-transition-skip"
        disabled={busy}
        onClick={handleSkip}
      >
        OMITIR
      </button>
    </motion.div>
  );
}

export function SingleVideoOverlay({
  src,
  label,
  busy,
  onComplete,
}: {
  src: string;
  label: string;
  busy: boolean;
  onComplete: () => void;
}) {
  const [needsUnmute, setNeedsUnmute] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const finishedRef = useRef(false);

  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    videoRef.current?.pause();
    onComplete();
  };

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = 0;
    video.muted = false;
    video.volume = 1;
    void video
      .play()
      .then(() => setNeedsUnmute(false))
      .catch(() => {
        video.muted = true;
        setNeedsUnmute(true);
        void video.play().catch(finish);
      });
    return () => {
      video.pause();
    };
  }, [src]);

  const enableSound = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    video.volume = 1;
    void video.play().catch(() => undefined);
    setNeedsUnmute(false);
  };

  return (
    <motion.div
      className="tournament-transition"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3 }}
      role="dialog"
      aria-label={label}
    >
      <video
        ref={videoRef}
        className="tournament-transition-video"
        src={src}
        playsInline
        preload="auto"
        onEnded={finish}
        onError={finish}
      />
      {needsUnmute && (
        <button
          type="button"
          className="tournament-transition-unmute"
          onClick={enableSound}
        >
          <Volume2 />
          ACTIVAR SO
        </button>
      )}
      <button
        type="button"
        className="tournament-transition-skip"
        disabled={busy}
        onClick={finish}
      >
        OMITIR
      </button>
    </motion.div>
  );
}
