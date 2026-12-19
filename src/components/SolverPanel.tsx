"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, ChevronDown, ChevronUp, Sparkles } from "lucide-react";
import { SolverResult } from "@/lib/math-solver";

interface SolverPanelProps {
  result: SolverResult | null;
  onSelectExample: (query: string) => void;
}

const CURRICULUM_EXAMPLES = [
  { label: "Class 6 · HCF & LCM", query: "HCF and LCM of 36 and 48" },
  { label: "Class 8 · Compound Interest", query: "compound interest of 10000 at 8% for 3 years" },
  { label: "Class 9 · Heron's Area", query: "area of triangle with sides 5, 12, 13" },
  { label: "Class 10 · Quadratic", query: "2x^2 - 5x + 2 = 0" },
  { label: "Class 10 · 2×2 System", query: "2x + 3y = 12; x - y = 1" },
  { label: "Class 11 · nCr", query: "10C3" },
  { label: "Class 12 · Determinant", query: "det([[2, 3, 1], [4, 1, 2], [1, 5, 3]])" },
  { label: "Class 12 · Statistics", query: "mean and standard deviation of 4, 8, 6, 5, 3, 10" },
  { label: "Class 12 · Calculus", query: "integrate x^2 from 0 to 3" },
];

export const SolverPanel: React.FC<SolverPanelProps> = ({
  result,
  onSelectExample,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="pointer-events-auto w-full max-w-3xl mx-auto bg-[#080808]/92 border border-[#1A1A1A] backdrop-blur-md text-[#FFFFFF]"
    >
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-[#1A1A1A]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="w-3.5 h-3.5 text-[#BDBDBD] shrink-0" />
          <span className="font-mono-tech text-[10px] tracking-[0.22em] text-[#EAEAEA] uppercase truncate">
            {result?.ok
              ? `${result.concept.gradeRange} // ${result.concept.name}`
              : "AXIOM UNIVERSAL SOLVER // CLASS 1–12+"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex items-center gap-1 font-mono-tech text-[10px] tracking-[0.16em] text-[#777777] hover:text-[#FFFFFF] uppercase cursor-pointer shrink-0"
        >
          <span>{collapsed ? "EXPAND" : "MINIMIZE"}</span>
          {collapsed ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="p-4 max-h-[44vh] overflow-y-auto flex flex-col gap-3">
              {/* Quick Curriculum Presets */}
              <div className="flex flex-wrap gap-1.5">
                {CURRICULUM_EXAMPLES.map((ex) => (
                  <button
                    key={ex.label}
                    type="button"
                    onClick={() => onSelectExample(ex.query)}
                    className="font-mono-tech text-[10px] tracking-wide px-2 py-1 bg-[#111111] hover:bg-[#1A1A1A] border border-[#1A1A1A] hover:border-[#777777] text-[#BDBDBD] hover:text-[#FFFFFF] transition-colors cursor-pointer"
                  >
                    {ex.label}
                  </button>
                ))}
              </div>

              {result && result.ok ? (
                <>
                  {/* Prerequisites & Concept Family */}
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-tech text-[#777777]">
                    <span className="uppercase tracking-[0.15em] text-[#BDBDBD]">
                      {result.concept.family}
                    </span>
                    <span>•</span>
                    <span>
                      PREREQUISITES: {result.concept.prerequisites.join(", ")}
                    </span>
                  </div>

                  {/* Step-by-step Derivation */}
                  <div className="flex flex-col gap-2">
                    {result.steps.map((step, i) => (
                      <div
                        key={i}
                        className="border-l border-[#777777]/50 pl-3 py-1 bg-[#111111]/60"
                      >
                        <div className="font-mono-tech text-[10px] tracking-[0.16em] text-[#777777] uppercase">
                          STEP {i + 1} — {step.title}
                        </div>
                        <div className="font-math text-sm sm:text-base text-[#FFFFFF] mt-0.5 break-words">
                          {step.math}
                        </div>
                        <div className="font-sans text-xs text-[#BDBDBD] mt-0.5">
                          {step.explanation}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Final Answer + Independent Verification */}
                  <div className="border border-[#777777]/40 bg-[#000000]/80 p-3 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tech text-[10px] tracking-[0.2em] text-[#777777] uppercase">
                        FINAL RESULT
                      </span>
                      <span className="font-mono-tech text-[9px] tracking-[0.18em] text-[#BDBDBD] uppercase">
                        {result.accuracy}
                      </span>
                    </div>
                    <div className="font-mono-tech text-sm sm:text-base text-[#FFFFFF] font-medium break-words">
                      {result.finalAnswer}
                    </div>
                    <div className="flex items-start gap-1.5 pt-1 border-t border-[#1A1A1A] font-mono-tech text-[10px] text-[#BDBDBD]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#EAEAEA] shrink-0 mt-0.5" />
                      <span>{result.verification}</span>
                    </div>
                  </div>
                </>
              ) : result && !result.ok ? (
                <div className="border border-[#1A1A1A] bg-[#111111] p-3 font-mono-tech text-xs text-[#BDBDBD]">
                  {result.error}
                </div>
              ) : (
                <div className="font-sans text-xs text-[#777777]">
                  Enter any arithmetic, algebra, geometry, matrix, statistics, combinatorics, or calculus problem below — or click a curriculum preset above.
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
};
