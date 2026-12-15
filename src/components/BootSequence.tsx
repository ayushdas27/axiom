"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

interface BootSequenceProps {
  onComplete: () => void;
}

const MATH_GLYPHS = [
  "∫",
  "∑",
  "∏",
  "√",
  "∞",
  "∂",
  "∇",
  "∆",
  "π",
  "θ",
  "α",
  "β",
  "γ",
  "δ",
  "λ",
  "μ",
  "ω",
  "Ω",
  "σ",
  "φ",
  "ψ",
  "lim",
  "dx",
  "≠",
  "≈",
  "∈",
  "ℝ",
];

const SCRAMBLE_POOL = [
  "∫",
  "∑",
  "∏",
  "∂",
  "∇",
  "∆",
  "π",
  "θ",
  "λ",
  "Ω",
  "Φ",
  "Ψ",
  "Σ",
  "√",
  "∞",
  "α",
  "γ",
  "δ",
];

const BRAND_LETTERS = ["A", "X", "I", "O", "M"];

interface GlyphNode {
  id: number;
  char: string;
  angle: number;
  radiusStart: number;
  radiusMid: number;
  size: number;
  blur: number;
  opacity: number;
  rotationStart: number;
  rotationEnd: number;
  depth: number;
}

function seeded(i: number, offset: number): number {
  const x = Math.sin(i * 12.9898 + offset * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export const BootSequence: React.FC<BootSequenceProps> = ({ onComplete }) => {
  const [stage, setStage] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [pointer, setPointer] = useState({ x: 0, y: 0 });
  const [displayChars, setDisplayChars] = useState<string[]>(BRAND_LETTERS);
  const [lockedCount, setLockedCount] = useState<number>(0);

  const glyphs = useMemo<GlyphNode[]>(() => {
    return Array.from({ length: 34 }, (_, i) => {
      const r1 = seeded(i, 1);
      const r2 = seeded(i, 2);
      const r3 = seeded(i, 3);
      const r4 = seeded(i, 4);
      const r5 = seeded(i, 5);
      const angle = i * 2.3999632 + (r1 - 0.5) * 0.28;
      const depth = 0.4 + r2 * 0.85;
      const sharp = r3 > 0.38;

      return {
        id: i,
        char: MATH_GLYPHS[i % MATH_GLYPHS.length],
        angle,
        radiusStart: 120 + r4 * 340,
        radiusMid: 85 + r2 * 260,
        size: Math.round(16 + r5 * 34 * depth),
        blur: sharp ? 0 : 1.5 + r3 * 2.2,
        opacity: sharp ? 0.45 + r2 * 0.45 : 0.16 + r2 * 0.22,
        rotationStart: (r1 - 0.5) * 28,
        rotationEnd: (r4 - 0.5) * 14,
        depth,
      };
    });
  }, []);

  // Main 3.55s+ cinematic timeline
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (prefersReducedMotion) {
      setLockedCount(BRAND_LETTERS.length);
      setDisplayChars(BRAND_LETTERS);
      setStage(4);
      const t = setTimeout(() => {
        setStage(5);
        setTimeout(onComplete, 250);
      }, 650);
      return () => clearTimeout(t);
    }

    // Stage 1: 0.00s - 0.70s (System Awakening)
    // Stage 2: 0.70s - 1.65s (Mathematical Universe)
    // Stage 3: 1.65s - 2.85s (Brand Reveal with character-by-character scramble)
    // Stage 4: 2.85s - 3.55s (Welcome)
    // Stage 5: 3.55s - 4.00s (Fade out into workspace)
    const t2 = setTimeout(() => setStage(2), 700);
    const t3 = setTimeout(() => setStage(3), 1650);
    const t4 = setTimeout(() => setStage(4), 2850);
    const t5 = setTimeout(() => setStage(5), 3550);
    const tDone = setTimeout(onComplete, 4000);

    return () => {
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
      clearTimeout(t5);
      clearTimeout(tDone);
    };
  }, [onComplete]);

  // Character-by-character mathematical glyph shuffle for "AXIOM" during Stage 3
  useEffect(() => {
    if (stage < 3) {
      setLockedCount(0);
      return;
    }
    if (stage >= 4) {
      setLockedCount(BRAND_LETTERS.length);
      setDisplayChars(BRAND_LETTERS);
      return;
    }

    const start = performance.now();
    const lockDelayMs = 190; // Each character locks sequentially every 190ms
    const initialShuffleMs = 160; // Initial scramble before 'A' locks

    const interval = setInterval(() => {
      const elapsed = performance.now() - start;
      const locked = Math.min(
        BRAND_LETTERS.length,
        Math.max(0, Math.floor((elapsed - initialShuffleMs) / lockDelayMs) + 1)
      );
      setLockedCount(locked);

      setDisplayChars(
        BRAND_LETTERS.map((letter, idx) => {
          if (idx < locked) return letter;
          const randIdx = Math.floor(Math.random() * SCRAMBLE_POOL.length);
          return SCRAMBLE_POOL[randIdx];
        })
      );

      if (locked >= BRAND_LETTERS.length) {
        clearInterval(interval);
        setDisplayChars(BRAND_LETTERS);
      }
    }, 45);

    return () => clearInterval(interval);
  }, [stage]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      const ny = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
      setPointer({ x: nx, y: ny });
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setStage(5);
        setTimeout(onComplete, 180);
      }
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onComplete]);

  return (
    <AnimatePresence>
      <motion.div
        key="boot-overlay"
        initial={{ opacity: 1 }}
        animate={{ opacity: stage === 5 ? 0 : 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#000000]/92 overflow-hidden"
      >
        {/* Subtle Precision Hairline Crosshair Frame */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{
            opacity: stage >= 2 && stage < 5 ? 0.25 : 0,
            scale: stage >= 3 ? 1 : 0.98,
          }}
          transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-none absolute inset-6 sm:inset-12 border border-[#1A1A1A]"
        >
          <span className="absolute -top-px -left-px h-3 w-3 border-t border-l border-[#777777]" />
          <span className="absolute -top-px -right-px h-3 w-3 border-t border-r border-[#777777]" />
          <span className="absolute -bottom-px -left-px h-3 w-3 border-b border-l border-[#777777]" />
          <span className="absolute -bottom-px -right-px h-3 w-3 border-b border-r border-[#777777]" />
        </motion.div>

        {/* Stage 1 & 2: Kinetic Mathematical Universe */}
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
          style={{
            transform: `translate3d(${pointer.x * -10}px, ${pointer.y * -10}px, 0)`,
            transition: "transform 180ms ease-out",
          }}
        >
          {glyphs.map((g) => {
            const xStart = Math.cos(g.angle) * g.radiusStart;
            const yStart = Math.sin(g.angle) * g.radiusStart * 0.68;
            const xMid = Math.cos(g.angle + 0.32) * g.radiusMid;
            const yMid = Math.sin(g.angle + 0.32) * g.radiusMid * 0.68;
            const xEnd = Math.cos(g.angle + 0.6) * (g.radiusMid * 0.24);
            const yEnd = Math.sin(g.angle + 0.6) * (g.radiusMid * 0.24);

            const targetX = stage === 1 ? xStart : stage === 2 ? xMid : xEnd;
            const targetY = stage === 1 ? yStart : stage === 2 ? yMid : yEnd;
            const targetOpacity =
              stage === 1
                ? g.opacity * 0.55
                : stage === 2
                  ? g.opacity
                  : stage === 3
                    ? g.opacity * 0.14
                    : 0;

            return (
              <motion.span
                key={g.id}
                initial={{
                  x: xStart * 1.15,
                  y: yStart * 1.15,
                  opacity: 0,
                  rotate: g.rotationStart,
                  scale: 0.75,
                }}
                animate={{
                  x: targetX + pointer.x * 16 * g.depth,
                  y: targetY + pointer.y * 16 * g.depth,
                  opacity: targetOpacity,
                  rotate: stage >= 2 ? g.rotationEnd : g.rotationStart,
                  scale: stage >= 3 ? 0.6 : 1,
                }}
                transition={{
                  duration: stage === 1 ? 0.65 : stage === 2 ? 0.95 : 0.75,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="font-math absolute select-none text-[#EAEAEA]"
                style={{
                  fontSize: `${g.size}px`,
                  filter: g.blur > 0 ? `blur(${g.blur}px)` : "none",
                }}
              >
                {g.char}
              </motion.span>
            );
          })}
        </div>

        {/* Stage 3 & 4: Brand Reveal (Character-by-Character Shuffle) + Welcome */}
        <div className="relative z-10 flex flex-col items-center text-center px-6">
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{
              opacity: stage >= 3 && stage < 5 ? 0.65 : 0,
              y: stage >= 3 ? 0 : 6,
            }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="font-mono-tech text-[10px] tracking-[0.38em] text-[#777777] uppercase mb-4"
          >
            SYMBOLIC &amp; KINETIC ENGINE // V.01
          </motion.div>

          {/* Character-by-character scrambled wordmark */}
          <motion.h1
            initial={{ opacity: 0 }}
            animate={{ opacity: stage >= 3 && stage < 5 ? 1 : 0 }}
            transition={{ duration: 0.35 }}
            className="font-display text-5xl sm:text-7xl font-light inline-flex items-center justify-center gap-4 sm:gap-6 leading-none"
            aria-label="AXIOM"
          >
            {displayChars.map((ch, idx) => {
              const isLocked = idx < lockedCount;
              return (
                <span
                  key={idx}
                  className={`inline-flex items-center justify-center text-center transition-all duration-200 ${
                    isLocked
                      ? "text-[#FFFFFF] font-display w-auto min-w-[0.38em]"
                      : "text-[#777777] font-math w-[0.85em] scale-90"
                  }`}
                >
                  {ch}
                </span>
              );
            })}
          </motion.h1>

          <motion.div
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{
              scaleX: stage >= 3 && stage < 5 ? 1 : 0,
              opacity: stage >= 3 && stage < 5 ? 1 : 0,
            }}
            transition={{ duration: 0.65, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="h-px w-36 bg-[#777777]/50 my-6 origin-center"
          />

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{
              opacity: stage >= 4 && stage < 5 ? 1 : 0,
              y: stage >= 4 ? 0 : 8,
            }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col items-center gap-2"
          >
            <p className="font-mono-tech text-xs tracking-[0.32em] text-[#EAEAEA]">
              WELCOME.
            </p>
            <p className="font-display italic text-base sm:text-lg text-[#BDBDBD] tracking-wide">
              Where mathematics becomes visual.
            </p>
          </motion.div>
        </div>

        <button
          type="button"
          onClick={() => {
            setStage(5);
            setTimeout(onComplete, 180);
          }}
          className="fixed bottom-6 right-6 z-20 font-mono-tech text-[10px] tracking-[0.25em] uppercase text-[#777777] hover:text-[#FFFFFF] border border-[#1A1A1A] hover:border-[#777777] px-3 py-1.5 transition-colors cursor-pointer"
        >
          SKIP [ESC]
        </button>
      </motion.div>
    </AnimatePresence>
  );
};
