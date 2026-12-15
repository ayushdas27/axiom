"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";

interface SymbolPaletteProps {
  open: boolean;
  onInsert: (latex: string) => void;
  onClose: () => void;
}

const SYMBOL_GROUPS: {
  label: string;
  items: { display: string; latex: string; title: string }[];
}[] = [
  {
    label: "STRUCTURE",
    items: [
      { display: "a/b", latex: "\\frac{#0}{#?}", title: "Fraction" },
      { display: "xⁿ", latex: "^{#0}", title: "Exponent" },
      { display: "xₙ", latex: "_{#0}", title: "Subscript" },
      { display: "√x", latex: "\\sqrt{#0}", title: "Square root" },
      { display: "ⁿ√x", latex: "\\sqrt[#0]{#?}", title: "nth root" },
      { display: "|x|", latex: "\\left|#0\\right|", title: "Absolute value" },
      { display: "( )", latex: "\\left(#0\\right)", title: "Parentheses" },
      { display: "[ ]", latex: "\\left[#0\\right]", title: "Brackets" },
    ],
  },
  {
    label: "OPERATORS & CALCULUS",
    items: [
      { display: "∫", latex: "\\int ", title: "Integral" },
      { display: "∑", latex: "\\sum ", title: "Summation" },
      { display: "∏", latex: "\\prod ", title: "Product" },
      { display: "∂", latex: "\\partial ", title: "Partial derivative" },
      { display: "∇", latex: "\\nabla ", title: "Nabla / Gradient" },
      { display: "∆", latex: "\\Delta ", title: "Delta" },
      { display: "∞", latex: "\\infty ", title: "Infinity" },
      { display: "≤", latex: "\\le ", title: "Less or equal" },
      { display: "≥", latex: "\\ge ", title: "Greater or equal" },
    ],
  },
  {
    label: "GREEK & CONSTANTS",
    items: [
      { display: "π", latex: "\\pi ", title: "Pi" },
      { display: "θ", latex: "\\theta ", title: "Theta" },
      { display: "α", latex: "\\alpha ", title: "Alpha" },
      { display: "β", latex: "\\beta ", title: "Beta" },
      { display: "γ", latex: "\\gamma ", title: "Gamma" },
      { display: "δ", latex: "\\delta ", title: "Delta" },
      { display: "λ", latex: "\\lambda ", title: "Lambda" },
      { display: "μ", latex: "\\mu ", title: "Mu" },
      { display: "ω", latex: "\\omega ", title: "Omega" },
      { display: "Ω", latex: "\\Omega ", title: "Capital Omega" },
      { display: "σ", latex: "\\sigma ", title: "Sigma" },
      { display: "φ", latex: "\\phi ", title: "Phi" },
      { display: "ψ", latex: "\\psi ", title: "Psi" },
      { display: "e", latex: "e", title: "Euler's number" },
    ],
  },
  {
    label: "FUNCTIONS",
    items: [
      { display: "sin", latex: "\\sin\\left(#0\\right)", title: "Sine" },
      { display: "cos", latex: "\\cos\\left(#0\\right)", title: "Cosine" },
      { display: "tan", latex: "\\tan\\left(#0\\right)", title: "Tangent" },
      { display: "ln", latex: "\\ln\\left(#0\\right)", title: "Natural log" },
      { display: "log", latex: "\\log\\left(#0\\right)", title: "Log base 10" },
      { display: "exp", latex: "e^{#0}", title: "Exponential" },
    ],
  },
];

export const SymbolPalette: React.FC<SymbolPaletteProps> = ({
  open,
  onInsert,
  onClose,
}) => {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="absolute bottom-full left-0 right-0 mb-2 bg-[#080808]/95 border border-[#1A1A1A] p-3 backdrop-blur-sm z-30"
        >
          <div className="flex items-center justify-between mb-2.5 pb-1.5 border-b border-[#1A1A1A]">
            <span className="font-mono-tech text-[10px] tracking-[0.22em] text-[#777777] uppercase">
              MATHEMATICAL NOTATION PALETTE
            </span>
            <button
              type="button"
              onClick={onClose}
              className="font-mono-tech text-[10px] tracking-[0.18em] text-[#777777] hover:text-[#FFFFFF] uppercase cursor-pointer"
            >
              CLOSE
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-56 overflow-y-auto pr-1">
            {SYMBOL_GROUPS.map((group) => (
              <div key={group.label}>
                <div className="font-mono-tech text-[9px] tracking-[0.2em] text-[#777777] mb-1.5">
                  {group.label}
                </div>
                <div className="flex flex-wrap gap-1">
                  {group.items.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      title={item.title}
                      onClick={() => onInsert(item.latex)}
                      className="font-math text-sm text-[#EAEAEA] hover:text-[#FFFFFF] bg-[#111111] hover:bg-[#1A1A1A] border border-[#1A1A1A] hover:border-[#777777] min-w-[2rem] h-8 px-2 flex items-center justify-center transition-colors cursor-pointer"
                    >
                      {item.display}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
