"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Eye,
  EyeOff,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { computeMathOperation, formatNumber } from "@/lib/math-engine";
import { MathComputationResult, OperationParams } from "@/lib/math-types";
import { solveMathProblem, SolverResult } from "@/lib/math-solver";
import { initRustWasm } from "@/lib/rust-wasm";
import { BootSequence } from "./BootSequence";
import { EquationComposer } from "./EquationComposer";
import { GrainBackground } from "./GrainBackground";
import { MathGraph, Viewport } from "./MathGraph";
import { SolverPanel } from "./SolverPanel";

const DEFAULT_VIEWPORT: Viewport = {
  xMin: -8,
  xMax: 8,
  yMin: -5,
  yMax: 5,
};

const INITIAL_PARAMS: OperationParams = {
  operation: "derivative",
  latex: "x^{3}-3x",
  secondaryLatex: "\\sin\\left(2t\\right)",
  variable: "x",
  derivativeOrder: 1,
  tangentX: 1.15,
  lowerBound: 0,
  upperBound: 3,
  isDefinite: true,
  limitTarget: 0,
  paramMin: 0,
  paramMax: 6.28318,
};

export const Workspace: React.FC = () => {
  const [booted, setBooted] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [wasmReady, setWasmReady] = useState(false);

  const [params, setParams] = useState<OperationParams>(INITIAL_PARAMS);
  const [result, setResult] = useState<MathComputationResult | null>(null);
  const [solverResult, setSolverResult] = useState<SolverResult | null>(null);
  const [viewport, setViewport] = useState<Viewport>(DEFAULT_VIEWPORT);

  const [isPlaying, setIsPlaying] = useState(true);
  const [animSpeed, setAnimSpeed] = useState<number>(1);
  const [animTrigger, setAnimTrigger] = useState<number>(0);
  const [showPrimary, setShowPrimary] = useState(true);
  const [showSecondary, setShowSecondary] = useState(true);
  const [hoverCoords, setHoverCoords] = useState<{
    x: number;
    y: number;
    fx?: number;
  } | null>(null);

  const handleBootComplete = useCallback(() => {
    setShowIntro(false);
    setBooted(true);
    setAnimTrigger((t) => t + 1);
  }, []);

  useEffect(() => {
    initRustWasm().then((instance) => {
      if (instance) {
        setWasmReady(true);
      }
    });
  }, []);

  // Prevent browser/display zoom (Ctrl+Wheel, pinch, Ctrl +/-/0) while allowing graph zoom
  useEffect(() => {
    const onWindowWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === "+" || e.key === "-" || e.key === "=" || e.key === "0")
      ) {
        e.preventDefault();
      }
    };
    const preventGesture = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener("wheel", onWindowWheel, { passive: false });
    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("gesturestart", preventGesture, { passive: false });
    window.addEventListener("gesturechange", preventGesture, { passive: false });
    return () => {
      window.removeEventListener("wheel", onWindowWheel);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("gesturestart", preventGesture);
      window.removeEventListener("gesturechange", preventGesture);
    };
  }, []);

  // Recompute whenever params change or Rust WASM finishes loading
  useEffect(() => {
    if (!wasmReady) return;
    const timer = setTimeout(() => {
      if (params.operation === "solve") {
        const solved = solveMathProblem(params.latex);
        setSolverResult(solved);
        if (solved.ok && solved.graphAction) {
          const graphParams: OperationParams = {
            ...params,
            ...solved.graphAction,
          };
          setResult(computeMathOperation(graphParams));
        } else {
          setResult(null);
        }
      } else {
        setSolverResult(null);
        const computed = computeMathOperation(params);
        setResult(computed);
      }
    }, 100);
    return () => clearTimeout(timer);
  }, [params, wasmReady]);

  const handleExecute = useCallback(() => {
    if (params.operation === "solve") {
      const solved = solveMathProblem(params.latex);
      setSolverResult(solved);
      if (solved.ok && solved.graphAction) {
        const graphParams: OperationParams = {
          ...params,
          ...solved.graphAction,
        };
        setResult(computeMathOperation(graphParams));
      } else {
        setResult(null);
      }
    } else {
      setSolverResult(null);
      const computed = computeMathOperation(params);
      setResult(computed);
    }
    setIsPlaying(true);
    setAnimTrigger((t) => t + 1);
  }, [params]);

  const handleClear = useCallback(() => {
    setParams((prev) => ({ ...prev, latex: "", secondaryLatex: "" }));
    setResult(null);
    setSolverResult(null);
  }, []);

  const zoom = (factor: number) => {
    const cx = (viewport.xMin + viewport.xMax) / 2;
    const cy = (viewport.yMin + viewport.yMax) / 2;
    const hw = ((viewport.xMax - viewport.xMin) / 2) * factor;
    const hh = ((viewport.yMax - viewport.yMin) / 2) * factor;
    setViewport({
      xMin: cx - hw,
      xMax: cx + hw,
      yMin: cy - hh,
      yMax: cy + hh,
    });
  };

  const resetViewport = () => {
    setViewport(DEFAULT_VIEWPORT);
  };

  const cycleSpeed = () => {
    setAnimSpeed((s) => (s === 1 ? 2 : s === 2 ? 0.5 : 1));
  };

  return (
    <main className="relative h-[100dvh] w-screen overflow-hidden bg-[#000000] text-[#FFFFFF]">
      {/* Layer 0: Interactive Monochromatic Film Grain */}
      <GrainBackground intensity={showIntro ? 1.35 : 0.95} />

      {/* Layer 1: Cinematic Boot Sequence */}
      {showIntro && <BootSequence onComplete={handleBootComplete} />}

      {/* Layer 2: Unified Mathematical Workspace */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: booted ? 1 : 0 }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 h-full w-full flex flex-col"
      >
        {/* Full-Screen Graph Canvas */}
        <div className="absolute inset-0">
          <MathGraph
            result={result}
            params={params}
            viewport={viewport}
            onViewportChange={setViewport}
            isPlaying={isPlaying}
            animSpeed={animSpeed}
            animTrigger={animTrigger}
            showPrimary={showPrimary}
            showSecondary={showSecondary}
            onHoverCoords={setHoverCoords}
          />
        </div>

        {/* Top-Left Brand & Telemetry HUD */}
        <header className="pointer-events-none relative z-20 flex items-start justify-between p-4 sm:p-6">
          <div className="pointer-events-auto flex flex-col gap-1">
            <div className="flex items-center gap-3">
              <span className="font-display text-xl sm:text-2xl tracking-[0.28em] font-light text-[#FFFFFF]">
                AXIOM
              </span>
              <span className="hidden sm:inline-block h-3 w-px bg-[#1A1A1A]" />
              <span className="hidden sm:inline-block font-mono-tech text-[10px] tracking-[0.22em] text-[#777777] uppercase">
                {params.operation}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowIntro(true);
              }}
              className="self-start font-mono-tech text-[9px] tracking-[0.2em] text-[#777777] hover:text-[#EAEAEA] uppercase transition-colors cursor-pointer"
            >
              ↺ REPLAY SEQUENCE
            </button>
          </div>

          {/* Top-Right Contextual Mathematical Readout */}
          <div className="pointer-events-auto max-w-[16rem] sm:max-w-sm bg-[#080808]/88 border border-[#1A1A1A] px-3.5 py-2.5 backdrop-blur-sm">
            {result ? (
              result.ok ? (
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono-tech text-[9px] tracking-[0.2em] text-[#777777] uppercase">
                      {result.accuracy}
                    </span>
                    {(result.operation === "derivative" ||
                      result.operation === "integral" ||
                      result.operation === "summation" ||
                      result.operation === "product") && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowPrimary((v) => !v)}
                          title="Toggle primary curve"
                          className="font-mono-tech text-[9px] text-[#BDBDBD] hover:text-[#FFFFFF] flex items-center gap-0.5 cursor-pointer"
                        >
                          {showPrimary ? (
                            <Eye className="w-3 h-3" />
                          ) : (
                            <EyeOff className="w-3 h-3 text-[#777777]" />
                          )}
                          <span>f</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowSecondary((v) => !v)}
                          title="Toggle secondary visualization"
                          className="font-mono-tech text-[9px] text-[#BDBDBD] hover:text-[#FFFFFF] flex items-center gap-0.5 cursor-pointer"
                        >
                          {showSecondary ? (
                            <Eye className="w-3 h-3" />
                          ) : (
                            <EyeOff className="w-3 h-3 text-[#777777]" />
                          )}
                          <span>
                            {result.operation === "derivative" ? "f'" : "II"}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="font-math text-xs sm:text-sm text-[#BDBDBD] truncate">
                    {result.originalDisplay}
                  </div>

                  <div className="font-mono-tech text-xs sm:text-sm text-[#FFFFFF] break-words border-t border-[#1A1A1A] pt-1.5">
                    {result.resultDisplay}
                  </div>

                  {result.operation === "derivative" &&
                    result.numericValue !== undefined && (
                      <div className="font-mono-tech text-[10px] text-[#777777]">
                        Slope at x₀={params.tangentX.toFixed(2)}:{" "}
                        <span className="text-[#EAEAEA]">
                          {formatNumber(result.numericValue, 5)}
                        </span>
                      </div>
                    )}

                  {result.note && (
                    <div className="font-sans text-[10px] text-[#777777] leading-snug">
                      {result.note}
                    </div>
                  )}
                </div>
              ) : (
                <div className="font-mono-tech text-[11px] text-[#BDBDBD]">
                  {result.error}
                </div>
              )
            ) : (
              <div className="font-mono-tech text-[10px] tracking-[0.18em] text-[#777777] uppercase">
                AWAITING EXPRESSION
              </div>
            )}

            {/* Live Coordinate Readout */}
            <div className="mt-2 pt-1.5 border-t border-[#1A1A1A] flex items-center justify-between gap-3 font-mono-tech text-[10px] text-[#777777]">
              <span>
                x:{" "}
                <span className="text-[#EAEAEA]">
                  {hoverCoords ? formatNumber(hoverCoords.x, 4) : "—"}
                </span>
              </span>
              <span>
                y:{" "}
                <span className="text-[#EAEAEA]">
                  {hoverCoords ? formatNumber(hoverCoords.y, 4) : "—"}
                </span>
              </span>
              {hoverCoords?.fx !== undefined && (
                <span>
                  f(x):{" "}
                  <span className="text-[#FFFFFF]">
                    {formatNumber(hoverCoords.fx, 4)}
                  </span>
                </span>
              )}
            </div>
          </div>
        </header>

        {/* Bottom Dock: Solver Panel (when active) + Viewport Controls + Persistent Equation Composer */}
        <div className="pointer-events-none mt-auto relative z-20 px-3 pb-3 sm:px-6 sm:pb-5 flex flex-col gap-2.5">
          {params.operation === "solve" && (
            <SolverPanel
              result={solverResult}
              onSelectExample={(query) => {
                const next: OperationParams = {
                  ...params,
                  operation: "solve",
                  latex: query,
                };
                setParams(next);
              }}
            />
          )}

          {/* Compact Viewport & Animation Controls */}
          <div className="pointer-events-auto flex items-center justify-between max-w-3xl w-full mx-auto">
            <div className="flex items-center gap-1 bg-[#080808]/88 border border-[#1A1A1A] p-1 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => zoom(0.75)}
                title="Zoom In"
                className="h-7 w-7 flex items-center justify-center text-[#BDBDBD] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] transition-colors cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => zoom(1.33)}
                title="Zoom Out"
                className="h-7 w-7 flex items-center justify-center text-[#BDBDBD] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] transition-colors cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={resetViewport}
                title="Reset Viewport"
                className="h-7 w-7 flex items-center justify-center text-[#BDBDBD] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-1 bg-[#080808]/88 border border-[#1A1A1A] p-1 backdrop-blur-sm">
              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                title={isPlaying ? "Pause animation" : "Play animation"}
                className="h-7 w-7 flex items-center justify-center text-[#BDBDBD] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] transition-colors cursor-pointer"
              >
                {isPlaying ? (
                  <Pause className="w-3.5 h-3.5" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(true);
                  setAnimTrigger((t) => t + 1);
                }}
                title="Replay graph drawing"
                className="h-7 w-7 flex items-center justify-center text-[#BDBDBD] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={cycleSpeed}
                title="Cycle animation speed"
                className="h-7 px-2 font-mono-tech text-[10px] text-[#BDBDBD] hover:text-[#FFFFFF] hover:bg-[#1A1A1A] transition-colors cursor-pointer"
              >
                {animSpeed}×
              </button>
            </div>
          </div>

          {/* Persistent Equation Composer */}
          <div className="pointer-events-auto">
            <EquationComposer
              params={params}
              onParamsChange={setParams}
              onExecute={handleExecute}
              onClear={handleClear}
            />
          </div>
        </div>
      </motion.div>
    </main>
  );
};
