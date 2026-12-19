"use client";

import React, { useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronUp, CornerDownLeft, Sigma, X } from "lucide-react";
import { OperationParams, OperationType } from "@/lib/math-types";
import { detectSmartOperation } from "@/lib/math-engine";
import { MathFieldHandle, MathFieldInput } from "./MathFieldInput";
import { SymbolPalette } from "./SymbolPalette";

interface EquationComposerProps {
  params: OperationParams;
  onParamsChange: (next: OperationParams) => void;
  onExecute: () => void;
  onClear: () => void;
}

const OPERATIONS: {
  id: OperationType;
  category: "BASIC" | "CALCULUS" | "ADVANCED";
  label: string;
  symbol: string;
  presetLatex: string;
  secondaryPreset?: string;
}[] = [
  {
    id: "solve",
    category: "BASIC",
    label: "Solve Problem",
    symbol: "⇒",
    presetLatex: "2x^2 - 5x + 2 = 0",
  },
  {
    id: "plot",
    category: "BASIC",
    label: "Function Plot",
    symbol: "f(x)",
    presetLatex: "\\sin\\left(x\\right)\\cdot e^{-0.1x^{2}}",
  },
  {
    id: "derivative",
    category: "CALCULUS",
    label: "Differentiation",
    symbol: "d/dx",
    presetLatex: "x^{3}-3x",
  },
  {
    id: "integral",
    category: "CALCULUS",
    label: "Integration",
    symbol: "∫",
    presetLatex: "x^{2}",
  },
  {
    id: "limit",
    category: "CALCULUS",
    label: "Limits",
    symbol: "lim",
    presetLatex: "\\frac{\\sin\\left(x\\right)}{x}",
  },
  {
    id: "summation",
    category: "ADVANCED",
    label: "Summation",
    symbol: "∑",
    presetLatex: "n^{2}",
  },
  {
    id: "product",
    category: "ADVANCED",
    label: "Product",
    symbol: "∏",
    presetLatex: "1+\\frac{1}{n^{2}}",
  },
  {
    id: "parametric",
    category: "ADVANCED",
    label: "Parametric",
    symbol: "(x,y)",
    presetLatex: "\\cos\\left(3t\\right)",
    secondaryPreset: "\\sin\\left(2t\\right)",
  },
  {
    id: "polar",
    category: "ADVANCED",
    label: "Polar",
    symbol: "r(θ)",
    presetLatex: "3\\cos\\left(4\\theta\\right)",
  },
  {
    id: "implicit",
    category: "ADVANCED",
    label: "Implicit",
    symbol: "F=0",
    presetLatex: "x^{2}+y^{2}=9",
  },
  {
    id: "piecewise",
    category: "ADVANCED",
    label: "Piecewise",
    symbol: "{ }",
    presetLatex: "x^{2} \\text{ if } x \\ge 0; -x \\text{ if } x < 0",
  },
];

export const EquationComposer: React.FC<EquationComposerProps> = ({
  params,
  onParamsChange,
  onExecute,
  onClear,
}) => {
  const mathFieldRef = useRef<MathFieldHandle | null>(null);
  const [opMenuOpen, setOpMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const activeOp =
    OPERATIONS.find((o) => o.id === params.operation) || OPERATIONS[0];

  const selectOperation = (op: (typeof OPERATIONS)[number]) => {
    const next: OperationParams = {
      ...params,
      operation: op.id,
      latex: op.presetLatex,
      secondaryLatex: op.secondaryPreset ?? params.secondaryLatex,
      variable:
        op.id === "summation" || op.id === "product"
          ? "n"
          : op.id === "polar"
            ? "theta"
            : op.id === "parametric"
              ? "t"
              : "x",
      lowerBound: op.id === "summation" || op.id === "product" ? 1 : 0,
      upperBound: op.id === "summation" || op.id === "product" ? 10 : 3,
      paramMin: 0,
      paramMax: op.id === "polar" || op.id === "parametric" ? 6.28318 : 10,
      limitTarget: 0,
      tangentX: 1,
    };
    onParamsChange(next);
    setOpMenuOpen(false);
  };

  return (
    <div className="relative w-full max-w-3xl mx-auto">
      {/* Symbol Insertion Palette */}
      <SymbolPalette
        open={paletteOpen}
        onInsert={(latex) => mathFieldRef.current?.insertLatex(latex)}
        onClose={() => setPaletteOpen(false)}
      />

      {/* Operation Selector Popover */}
      <AnimatePresence>
        {opMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute bottom-full left-0 mb-2 w-full sm:w-[26rem] bg-[#080808]/95 border border-[#1A1A1A] p-3 backdrop-blur-sm z-30"
          >
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#1A1A1A]">
              <span className="font-mono-tech text-[10px] tracking-[0.22em] text-[#777777] uppercase">
                SELECT MATHEMATICAL OPERATION
              </span>
              <button
                type="button"
                onClick={() => setOpMenuOpen(false)}
                className="text-[#777777] hover:text-[#FFFFFF] cursor-pointer"
                aria-label="Close operation selector"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {(["BASIC", "CALCULUS", "ADVANCED"] as const).map((cat) => (
              <div key={cat} className="mb-2.5 last:mb-0">
                <div className="font-mono-tech text-[9px] tracking-[0.2em] text-[#777777] mb-1">
                  {cat}
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {OPERATIONS.filter((o) => o.category === cat).map((op) => {
                    const isActive = op.id === params.operation;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => selectOperation(op)}
                        className={`flex items-center justify-between px-2.5 py-1.5 text-left border transition-colors cursor-pointer ${
                          isActive
                            ? "bg-[#FFFFFF] text-[#000000] border-[#FFFFFF]"
                            : "bg-[#111111] text-[#EAEAEA] border-[#1A1A1A] hover:border-[#777777]"
                        }`}
                      >
                        <span className="text-xs font-medium tracking-tight">
                          {op.label}
                        </span>
                        <span
                          className={`font-math text-xs ${
                            isActive ? "text-[#000000]" : "text-[#777777]"
                          }`}
                        >
                          {op.symbol}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Composer Surface */}
      <div className="bg-[#080808]/92 border border-[#1A1A1A] backdrop-blur-sm">
        {/* Contextual Parameter Bar */}
        {(params.operation === "derivative" ||
          params.operation === "integral" ||
          params.operation === "limit" ||
          params.operation === "summation" ||
          params.operation === "product" ||
          params.operation === "parametric" ||
          params.operation === "polar") && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3 py-1.5 border-b border-[#1A1A1A] bg-[#000000]/60 font-mono-tech text-[11px] text-[#BDBDBD]">
            {params.operation === "derivative" && (
              <>
                <label className="flex items-center gap-1.5">
                  <span className="text-[#777777]">ORDER</span>
                  <select
                    value={params.derivativeOrder}
                    onChange={(e) =>
                      onParamsChange({
                        ...params,
                        derivativeOrder: Number(e.target.value),
                      })
                    }
                    className="bg-[#111111] border border-[#1A1A1A] text-[#FFFFFF] px-1.5 py-0.5 text-[11px] outline-none"
                  >
                    <option value={1}>1st (f&apos;)</option>
                    <option value={2}>2nd (f&apos;&apos;)</option>
                    <option value={3}>3rd (f&apos;&apos;&apos;)</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 flex-1 min-w-[160px]">
                  <span className="text-[#777777]">TANGENT x₀</span>
                  <input
                    type="range"
                    min={-6}
                    max={6}
                    step={0.05}
                    value={params.tangentX}
                    onChange={(e) =>
                      onParamsChange({
                        ...params,
                        tangentX: Number(e.target.value),
                      })
                    }
                    className="flex-1 accent-[#FFFFFF] h-1 bg-[#1A1A1A] cursor-pointer"
                  />
                  <span className="text-[#FFFFFF] w-11 text-right">
                    {params.tangentX.toFixed(2)}
                  </span>
                </label>
              </>
            )}

            {params.operation === "integral" && (
              <>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      onParamsChange({ ...params, isDefinite: true })
                    }
                    className={`px-2 py-0.5 border text-[10px] tracking-wider uppercase cursor-pointer ${
                      params.isDefinite
                        ? "bg-[#FFFFFF] text-[#000000] border-[#FFFFFF]"
                        : "bg-transparent text-[#777777] border-[#1A1A1A] hover:text-[#EAEAEA]"
                    }`}
                  >
                    DEFINITE
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onParamsChange({ ...params, isDefinite: false })
                    }
                    className={`px-2 py-0.5 border text-[10px] tracking-wider uppercase cursor-pointer ${
                      !params.isDefinite
                        ? "bg-[#FFFFFF] text-[#000000] border-[#FFFFFF]"
                        : "bg-transparent text-[#777777] border-[#1A1A1A] hover:text-[#EAEAEA]"
                    }`}
                  >
                    INDEFINITE
                  </button>
                </div>
                {params.isDefinite && (
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1">
                      <span className="text-[#777777]">a =</span>
                      <input
                        type="number"
                        step={0.5}
                        value={params.lowerBound}
                        onChange={(e) =>
                          onParamsChange({
                            ...params,
                            lowerBound: Number(e.target.value),
                          })
                        }
                        className="w-16 bg-[#111111] border border-[#1A1A1A] text-[#FFFFFF] px-1.5 py-0.5 outline-none"
                      />
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-[#777777]">b =</span>
                      <input
                        type="number"
                        step={0.5}
                        value={params.upperBound}
                        onChange={(e) =>
                          onParamsChange({
                            ...params,
                            upperBound: Number(e.target.value),
                          })
                        }
                        className="w-16 bg-[#111111] border border-[#1A1A1A] text-[#FFFFFF] px-1.5 py-0.5 outline-none"
                      />
                    </label>
                  </div>
                )}
              </>
            )}

            {params.operation === "limit" && (
              <label className="flex items-center gap-2">
                <span className="text-[#777777]">APPROACH x →</span>
                <input
                  type="number"
                  step={0.25}
                  value={params.limitTarget}
                  onChange={(e) =>
                    onParamsChange({
                      ...params,
                      limitTarget: Number(e.target.value),
                    })
                  }
                  className="w-20 bg-[#111111] border border-[#1A1A1A] text-[#FFFFFF] px-2 py-0.5 outline-none"
                />
              </label>
            )}

            {(params.operation === "summation" ||
              params.operation === "product") && (
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1">
                  <span className="text-[#777777]">n₀ =</span>
                  <input
                    type="number"
                    step={1}
                    value={params.lowerBound}
                    onChange={(e) =>
                      onParamsChange({
                        ...params,
                        lowerBound: Number(e.target.value),
                      })
                    }
                    className="w-14 bg-[#111111] border border-[#1A1A1A] text-[#FFFFFF] px-1.5 py-0.5 outline-none"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-[#777777]">n₁ =</span>
                  <input
                    type="number"
                    step={1}
                    value={params.upperBound}
                    onChange={(e) =>
                      onParamsChange({
                        ...params,
                        upperBound: Number(e.target.value),
                      })
                    }
                    className="w-14 bg-[#111111] border border-[#1A1A1A] text-[#FFFFFF] px-1.5 py-0.5 outline-none"
                  />
                </label>
              </div>
            )}

            {(params.operation === "parametric" ||
              params.operation === "polar") && (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-1">
                  <span className="text-[#777777]">
                    {params.operation === "polar" ? "θ min" : "t min"}
                  </span>
                  <input
                    type="number"
                    step={0.5}
                    value={params.paramMin}
                    onChange={(e) =>
                      onParamsChange({
                        ...params,
                        paramMin: Number(e.target.value),
                      })
                    }
                    className="w-16 bg-[#111111] border border-[#1A1A1A] text-[#FFFFFF] px-1.5 py-0.5 outline-none"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span className="text-[#777777]">
                    {params.operation === "polar" ? "θ max" : "t max"}
                  </span>
                  <input
                    type="number"
                    step={0.5}
                    value={params.paramMax}
                    onChange={(e) =>
                      onParamsChange({
                        ...params,
                        paramMax: Number(e.target.value),
                      })
                    }
                    className="w-16 bg-[#111111] border border-[#1A1A1A] text-[#FFFFFF] px-1.5 py-0.5 outline-none"
                  />
                </label>
              </div>
            )}
          </div>
        )}

        {/* Primary Input Row */}
        <div className="flex items-center gap-2 p-2 sm:px-3">
          {/* Operation Selector Button */}
          <button
            type="button"
            onClick={() => {
              setOpMenuOpen((v) => !v);
              setPaletteOpen(false);
            }}
            className="shrink-0 flex items-center gap-2 bg-[#111111] hover:bg-[#1A1A1A] border border-[#1A1A1A] hover:border-[#777777] px-2.5 py-2 transition-colors cursor-pointer"
          >
            <span className="font-math text-sm text-[#FFFFFF]">
              {activeOp.symbol}
            </span>
            <span className="hidden sm:inline font-mono-tech text-[10px] tracking-[0.16em] uppercase text-[#BDBDBD]">
              {activeOp.label}
            </span>
            <ChevronUp
              className={`w-3.5 h-3.5 text-[#777777] transition-transform ${
                opMenuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {/* MathLive Input(s) or Natural Math Solver Input */}
          <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-1.5 px-1">
            <div className="flex-1 min-w-0 flex items-center gap-2">
              {params.operation === "parametric" && (
                <span className="font-mono-tech text-[10px] text-[#777777] shrink-0">
                  x(t)=
                </span>
              )}
              {params.operation === "solve" ? (
                <input
                  type="text"
                  value={params.latex}
                  onChange={(e) =>
                    onParamsChange({ ...params, latex: e.target.value })
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      onExecute();
                    }
                  }}
                  placeholder="Ask or enter any math problem (e.g. 2x^2 - 5x + 2 = 0, HCF of 36 and 48, det([[1,2],[3,4]]))..."
                  aria-label="Universal math solver input"
                  className="w-full bg-transparent text-[#FFFFFF] placeholder:text-[#777777] font-mono-tech text-sm sm:text-base py-1.5 outline-none border-none select-text"
                />
              ) : (
                <MathFieldInput
                  ref={mathFieldRef}
                  value={params.latex}
                  onChange={(latex) => {
                    const detected = detectSmartOperation(latex, params.operation);
                    if (detected) {
                      onParamsChange({ ...params, latex, ...detected });
                    } else {
                      onParamsChange({ ...params, latex });
                    }
                  }}
                  onSubmit={onExecute}
                  placeholder="Enter any mathematical expression..."
                />
              )}
            </div>

            {params.operation === "parametric" && (
              <div className="flex-1 min-w-0 flex items-center gap-2 sm:border-l sm:border-[#1A1A1A] sm:pl-2">
                <span className="font-mono-tech text-[10px] text-[#777777] shrink-0">
                  y(t)=
                </span>
                <MathFieldInput
                  value={params.secondaryLatex || ""}
                  onChange={(secondaryLatex) =>
                    onParamsChange({ ...params, secondaryLatex })
                  }
                  onSubmit={onExecute}
                  placeholder="sin(t)"
                />
              </div>
            )}
          </div>

          {/* Action Controls */}
          <div className="shrink-0 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setPaletteOpen((v) => !v);
                setOpMenuOpen(false);
              }}
              title="Insert mathematical symbol"
              className={`h-9 w-9 flex items-center justify-center border transition-colors cursor-pointer ${
                paletteOpen
                  ? "bg-[#FFFFFF] text-[#000000] border-[#FFFFFF]"
                  : "bg-[#111111] text-[#BDBDBD] border-[#1A1A1A] hover:border-[#777777] hover:text-[#FFFFFF]"
              }`}
            >
              <Sigma className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                mathFieldRef.current?.clear();
                onClear();
              }}
              title="Clear expression"
              className="h-9 w-9 flex items-center justify-center bg-[#111111] text-[#777777] hover:text-[#FFFFFF] border border-[#1A1A1A] hover:border-[#777777] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onExecute}
              className="h-9 px-3 sm:px-4 flex items-center gap-1.5 bg-[#FFFFFF] hover:bg-[#EAEAEA] text-[#000000] font-mono-tech text-[10px] tracking-[0.2em] uppercase font-medium transition-colors cursor-pointer"
            >
              <span className="hidden sm:inline">
                {params.operation === "solve" ? "SOLVE" : "VISUALIZE"}
              </span>
              <CornerDownLeft className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
