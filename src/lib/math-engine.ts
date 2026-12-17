import {
  DiscreteTerm,
  MathComputationResult,
  OperationParams,
  OperationType,
  PiecewiseBranch,
} from "./math-types";
import {
  getRustWasmSync,
  rustCompileExpr,
  rustDiffSlot,
  rustEvalLimit,
  rustIntegrateNum,
  rustIntegrateSymSlot,
  rustMakeEvaluator,
  rustMakeImplicitEvaluator,
  rustMakeImplicitSegmentSolver,
  rustResetSlots,
} from "./rust-wasm";

function normalizeUnicodePreview(s: string): string {
  let out = "";
  for (const ch of s) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0x1d400 && code <= 0x1d6a3) {
      const inBlock = (code - 0x1d400) % 52;
      out += String.fromCharCode(inBlock < 26 ? 65 + inBlock : 97 + (inBlock - 26));
    } else if (code >= 0x1d7ce && code <= 0x1d7ff) {
      out += String.fromCharCode(48 + ((code - 0x1d7ce) % 10));
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Inspects a pasted or typed equation and auto-detects the most appropriate
 * mathematical operation when the input clearly specifies one (e.g. implicit (x,y),
 * polar r(θ), piecewise, integral, limit, summation).
 */
export function detectSmartOperation(
  rawInput: string,
  currentOp: OperationType
): Partial<OperationParams> | null {
  const s = normalizeUnicodePreview(rawInput.trim());
  if (!s) return null;

  if (s.includes("\\begin{cases}") || (s.includes(";") && /\b(if|for)\b/i.test(s))) {
    if (currentOp !== "piecewise") return { operation: "piecewise" };
    return null;
  }

  if (/^r\s*(\([^)]*\))?\s*=/.test(s) || (/(\\theta|θ)/.test(s) && !/[xy]/i.test(s.replace(/\\theta|\\text\{[^}]*\}/g, "")))) {
    if (currentOp !== "polar") return { operation: "polar", variable: "theta", paramMin: 0, paramMax: 6.28318 };
    return null;
  }

  // Detect implicit (x, y) equations like (x^2+y^2-1)^3 = x^2y^3 or x^2+y^2=9
  const cleanedForVarCheck = s
    .replace(/\\(text|mathrm|operatorname)\{[^}]*\}/g, "")
    .replace(/\\[a-zA-Z]+/g, " ");
  const hasY = /\by\b|y\^|\^.*y|y[0-9]|x.*y|y.*x/.test(cleanedForVarCheck) || cleanedForVarCheck.includes("y");
  const isExplicitY = /^y\s*=/.test(s) && !s.slice(s.indexOf("=") + 1).includes("y");
  if (hasY && !isExplicitY && currentOp !== "parametric" && currentOp !== "piecewise") {
    if (currentOp !== "implicit") {
      return { operation: "implicit", variable: "x" };
    }
    return null;
  }

  if (s.startsWith("\\int") || s.startsWith("∫")) {
    const stripped = s.replace(/^(\\int|∫)\s*/, "").replace(/\s*d[a-zA-Z]\s*$/, "");
    return { operation: "integral", latex: stripped };
  }

  if (s.startsWith("\\sum") || s.startsWith("∑")) {
    const stripped = s.replace(/^(\\sum|∑)\s*/, "");
    return { operation: "summation", variable: "n", latex: stripped };
  }

  if (s.startsWith("\\prod") || s.startsWith("∏")) {
    const stripped = s.replace(/^(\\prod|∏)\s*/, "");
    return { operation: "product", variable: "n", latex: stripped };
  }

  if (s.startsWith("\\lim") || /^lim\s*\(/i.test(s)) {
    return { operation: "limit" };
  }

  return null;
}

export function formatNumber(n: number, precision: number = 5): string {
  if (!Number.isFinite(n)) {
    if (Number.isNaN(n)) return "NaN";
    return n > 0 ? "+∞" : "−∞";
  }
  if (Math.abs(n) < 1e-10) return "0";
  if (Math.abs(n) >= 1e6 || (Math.abs(n) < 1e-4 && n !== 0)) {
    return n.toExponential(3);
  }
  const fixed = Number(n.toPrecision(precision));
  return String(fixed);
}

function compileConditionRust(cond: string): ((x: number) => boolean) | null {
  const trimmed = cond.trim();
  if (trimmed === "true" || trimmed === "otherwise" || trimmed === "else") {
    return () => true;
  }

  // Handle chained inequalities like `-2 <= x < 2`
  const chained = trimmed.match(
    /^(.+?)\s*(<=|<|>=|>|\\le|\\ge)\s*x\s*(<=|<|>=|>|\\le|\\ge)\s*(.+)$/
  );
  if (chained) {
    const leftComp = rustCompileExpr(chained[1], "x", false);
    const rightComp = rustCompileExpr(chained[4], "x", false);
    if (leftComp.slot < 0 || rightComp.slot < 0) return null;
    const evalL = rustMakeEvaluator(leftComp.slot);
    const evalR = rustMakeEvaluator(rightComp.slot);
    const op1 = chained[2].replace("\\le", "<=").replace("\\ge", ">=");
    const op2 = chained[3].replace("\\le", "<=").replace("\\ge", ">=");
    return (x: number) => {
      const l = evalL(x);
      const r = evalR(x);
      const ok1 =
        op1 === "<=" ? l <= x : op1 === "<" ? l < x : op1 === ">=" ? l >= x : l > x;
      const ok2 =
        op2 === "<=" ? x <= r : op2 === "<" ? x < r : op2 === ">=" ? x >= r : x > r;
      return ok1 && ok2;
    };
  }

  const single = trimmed.match(/^(.+?)\s*(<=|<|>=|>|\\le|\\ge)\s*(.+)$/);
  if (single) {
    const lhs = rustCompileExpr(single[1], "x", false);
    const rhs = rustCompileExpr(single[3], "x", false);
    if (lhs.slot < 0 || rhs.slot < 0) return null;
    const evalL = rustMakeEvaluator(lhs.slot);
    const evalR = rustMakeEvaluator(rhs.slot);
    const op = single[2].replace("\\le", "<=").replace("\\ge", ">=");
    return (x: number) => {
      const l = evalL(x);
      const r = evalR(x);
      return op === "<=" ? l <= r : op === "<" ? l < r : op === ">=" ? l >= r : l > r;
    };
  }

  return null;
}

function parsePiecewiseRust(rawLatex: string): PiecewiseBranch[] | null {
  let clean = rawLatex.trim();
  const casesMatch = clean.match(/\\begin\{cases\}([\s\S]*?)\\end\{cases\}/);
  if (casesMatch) {
    clean = casesMatch[1];
    const rows = clean
      .split(/\\\\/)
      .map((r) => r.trim())
      .filter(Boolean);
    const branches: PiecewiseBranch[] = [];
    for (const row of rows) {
      const [exprPart, condPart] = row.split("&").map((p) => p.trim());
      if (!exprPart) continue;
      const compiled = rustCompileExpr(exprPart, "x", false);
      const condCompiled = compileConditionRust(condPart || "true");
      if (compiled.slot >= 0 && condCompiled) {
        branches.push({
          expr: compiled.display,
          condition: condPart || "true",
          evaluate: rustMakeEvaluator(compiled.slot),
          matches: condCompiled,
        });
      }
    }
    return branches.length > 0 ? branches : null;
  }

  const cleanedText = clean
    .replace(/\\text\{([^}]+)\}/g, " $1 ")
    .replace(/\\mathrm\{([^}]+)\}/g, " $1 ")
    .replace(/\\ge/g, ">=")
    .replace(/\\le/g, "<=");

  if (cleanedText.includes(";") || /\bif\b/i.test(cleanedText)) {
    const parts = cleanedText
      .split(";")
      .map((p) => p.trim())
      .filter(Boolean);
    const branches: PiecewiseBranch[] = [];
    for (const part of parts) {
      const m = part.match(/^(.+?)\s+(?:if|for)\s+(.+)$/i);
      const exprPart = m ? m[1].trim() : part;
      const condPart = m ? m[2].trim() : "true";
      const compiled = rustCompileExpr(exprPart, "x", false);
      const condCompiled = compileConditionRust(condPart);
      if (compiled.slot >= 0 && condCompiled) {
        branches.push({
          expr: compiled.display,
          condition: condPart,
          evaluate: rustMakeEvaluator(compiled.slot),
          matches: condCompiled,
        });
      }
    }
    return branches.length > 0 ? branches : null;
  }

  return null;
}

export function computeMathOperation(
  params: OperationParams
): MathComputationResult {
  const { operation, latex, secondaryLatex, variable } = params;

  if (!latex.trim()) {
    return {
      ok: false,
      error: "Enter a mathematical expression to visualize.",
      operation,
      normalizedExpr: "",
      originalDisplay: "",
      resultDisplay: "",
      accuracy: "UNDEFINED",
    };
  }

  if (!getRustWasmSync()) {
    return {
      ok: false,
      error: "Loading Rust mathematical engine...",
      operation,
      normalizedExpr: latex,
      originalDisplay: latex,
      resultDisplay: "Initializing...",
      accuracy: "UNDEFINED",
    };
  }

  rustResetSlots();

  // 1. PIECEWISE
  if (operation === "piecewise") {
    const branches = parsePiecewiseRust(latex);
    if (!branches) {
      return {
        ok: false,
        error: "Use syntax like: x^2 if x >= 0; -x if x < 0",
        operation,
        normalizedExpr: latex,
        originalDisplay: latex,
        resultDisplay: "Invalid piecewise syntax",
        accuracy: "UNDEFINED",
      };
    }
    const evalPiecewise = (x: number) => {
      for (const b of branches) {
        if (b.matches(x)) return b.evaluate(x);
      }
      return NaN;
    };
    return {
      ok: true,
      operation,
      normalizedExpr: latex,
      originalDisplay: `f(x) = { ${branches.map((b) => `${b.expr} (${b.condition})`).join(" ; ")} }`,
      resultDisplay: `${branches.length} active branches (Rust WASM)`,
      accuracy: "EXACT SYMBOLIC",
      evaluatePrimary: evalPiecewise,
      piecewiseBranches: branches,
    };
  }

  // 2. IMPLICIT
  if (operation === "implicit") {
    const compiled = rustCompileExpr(latex, "x", true);
    if (compiled.slot < 0) {
      return {
        ok: false,
        error: compiled.error || "Unable to parse implicit equation F(x, y) = 0.",
        operation,
        normalizedExpr: latex,
        originalDisplay: latex,
        resultDisplay: "Parse Error",
        accuracy: "UNDEFINED",
      };
    }
    return {
      ok: true,
      operation: "implicit",
      normalizedExpr: compiled.display,
      originalDisplay: compiled.display,
      resultDisplay: `F(x, y) = 0`,
      accuracy: "NUMERICAL APPROXIMATION",
      note: "Evaluated by Rust WASM marching-squares + bisection contour solver.",
      evaluateImplicit: rustMakeImplicitEvaluator(compiled.slot),
      evaluateImplicitSegments: rustMakeImplicitSegmentSolver(compiled.slot),
    };
  }

  // 3. PARAMETRIC
  if (operation === "parametric") {
    const xComp = rustCompileExpr(latex, "t", false);
    const yComp = rustCompileExpr(secondaryLatex || "sin(t)", "t", false);
    if (xComp.slot < 0 || yComp.slot < 0) {
      return {
        ok: false,
        error: xComp.error || yComp.error || "Invalid parametric expressions.",
        operation,
        normalizedExpr: latex,
        originalDisplay: latex,
        resultDisplay: "Parse Error",
        accuracy: "UNDEFINED",
      };
    }
    return {
      ok: true,
      operation,
      normalizedExpr: xComp.display,
      secondaryNormalizedExpr: yComp.display,
      originalDisplay: `x(t) = ${xComp.display},  y(t) = ${yComp.display}`,
      resultDisplay: `t ∈ [${formatNumber(params.paramMin)}, ${formatNumber(params.paramMax)}]`,
      accuracy: "EXACT SYMBOLIC",
      evaluatePrimary: rustMakeEvaluator(xComp.slot),
      evaluateSecondary: rustMakeEvaluator(yComp.slot),
    };
  }

  // 4. POLAR
  if (operation === "polar") {
    const rComp = rustCompileExpr(latex, "theta", false);
    if (rComp.slot < 0) {
      return {
        ok: false,
        error: rComp.error || "Invalid polar expression r(θ).",
        operation,
        normalizedExpr: latex,
        originalDisplay: latex,
        resultDisplay: "Parse Error",
        accuracy: "UNDEFINED",
      };
    }
    return {
      ok: true,
      operation,
      normalizedExpr: rComp.display,
      originalDisplay: `r(θ) = ${rComp.display}`,
      resultDisplay: `θ ∈ [${formatNumber(params.paramMin)}, ${formatNumber(params.paramMax)}]`,
      accuracy: "EXACT SYMBOLIC",
      evaluatePrimary: rustMakeEvaluator(rComp.slot),
    };
  }

  // 5. SUMMATION & PRODUCT
  if (operation === "summation" || operation === "product") {
    const idxVar = variable || "n";
    const compiled = rustCompileExpr(latex, idxVar, false);
    if (compiled.slot < 0) {
      return {
        ok: false,
        error: compiled.error || `Unable to parse term in '${idxVar}'.`,
        operation,
        normalizedExpr: latex,
        originalDisplay: latex,
        resultDisplay: "Parse Error",
        accuracy: "UNDEFINED",
      };
    }
    const evalTerm = rustMakeEvaluator(compiled.slot);
    const start = Math.round(params.lowerBound);
    const end = Math.min(start + 200, Math.round(params.upperBound));
    const terms: DiscreteTerm[] = [];
    let acc = operation === "summation" ? 0 : 1;

    for (let k = start; k <= end; k++) {
      const val = evalTerm(k);
      if (!Number.isFinite(val)) {
        return {
          ok: false,
          error: `Term undefined at ${idxVar} = ${k}.`,
          operation,
          normalizedExpr: compiled.display,
          originalDisplay: compiled.display,
          resultDisplay: "Undefined term",
          accuracy: "UNDEFINED",
        };
      }
      acc = operation === "summation" ? acc + val : acc * val;
      terms.push({ index: k, value: val, cumulative: acc });
    }

    const sym = operation === "summation" ? "∑" : "∏";
    return {
      ok: true,
      operation,
      normalizedExpr: compiled.display,
      originalDisplay: `${sym}(${compiled.display}), ${idxVar} = ${start} → ${end}`,
      resultDisplay: formatNumber(acc, 7),
      numericValue: acc,
      accuracy: "EXACT SYMBOLIC",
      discreteTerms: terms,
      evaluatePrimary: evalTerm,
    };
  }

  // Standard single-variable expression (or auto-detected implicit equation)
  const v = variable || "x";
  const compiled = rustCompileExpr(latex, v, false);
  if (compiled.slot < 0) {
    return {
      ok: false,
      error: compiled.error || "Syntax error in mathematical expression.",
      operation,
      normalizedExpr: latex,
      originalDisplay: latex,
      resultDisplay: "Syntax Error",
      accuracy: "UNDEFINED",
    };
  }

  // Auto-switch to implicit visualization if user entered an equation with `y` like `x^2 + y^2 = 9` in Plot mode
  if (operation === "plot" && compiled.isImplicit) {
    return {
      ok: true,
      operation: "implicit",
      normalizedExpr: compiled.display,
      originalDisplay: compiled.display,
      resultDisplay: `Implicit contour: ${compiled.display}`,
      accuracy: "NUMERICAL APPROXIMATION",
      note: "Auto-detected implicit equation in (x, y) via Rust WASM.",
      evaluateImplicit: rustMakeImplicitEvaluator(compiled.slot),
      evaluateImplicitSegments: rustMakeImplicitSegmentSolver(compiled.slot),
    };
  }

  const evalPrimary = rustMakeEvaluator(compiled.slot);

  // 6. PLOT
  if (operation === "plot") {
    return {
      ok: true,
      operation,
      normalizedExpr: compiled.display,
      originalDisplay: `f(${v}) = ${compiled.display}`,
      resultDisplay: `f(${v}) = ${compiled.display}`,
      accuracy: "EXACT SYMBOLIC",
      evaluatePrimary: evalPrimary,
    };
  }

  // 7. DIFFERENTIATION
  if (operation === "derivative") {
    const order = Math.max(1, Math.min(5, params.derivativeOrder || 1));
    const primeLabel = order === 1 ? "'" : order === 2 ? "''" : `^(${order})`;
    const diff = rustDiffSlot(compiled.slot, order);

    if (diff) {
      const evalDeriv = rustMakeEvaluator(diff.slot);
      const slopeAtX0 = evalDeriv(params.tangentX);
      return {
        ok: true,
        operation,
        normalizedExpr: compiled.display,
        originalDisplay: `f(${v}) = ${compiled.display}`,
        resultDisplay: `f${primeLabel}(${v}) = ${diff.display}`,
        accuracy: "EXACT SYMBOLIC",
        numericValue: slopeAtX0,
        evaluatePrimary: evalPrimary,
        evaluateDerivative: evalDeriv,
      };
    }

    return {
      ok: false,
      error: "Symbolic differentiation failed.",
      operation,
      normalizedExpr: compiled.display,
      originalDisplay: compiled.display,
      resultDisplay: "Error",
      accuracy: "UNDEFINED",
    };
  }

  // 8. INTEGRATION
  if (operation === "integral") {
    const symInt = rustIntegrateSymSlot(compiled.slot);
    const evalAnti = symInt ? rustMakeEvaluator(symInt.slot) : undefined;

    if (params.isDefinite) {
      const a = params.lowerBound;
      const b = params.upperBound;

      if (symInt && evalAnti) {
        const fa = evalAnti(a);
        const fb = evalAnti(b);
        if (Number.isFinite(fa) && Number.isFinite(fb)) {
          const exactVal = fb - fa;
          return {
            ok: true,
            operation,
            normalizedExpr: compiled.display,
            originalDisplay: `∫[${formatNumber(a)}, ${formatNumber(b)}] (${compiled.display}) d${v}`,
            resultDisplay: `${formatNumber(exactVal, 7)}   (F(${v}) = ${symInt.display})`,
            accuracy: "EXACT SYMBOLIC",
            numericValue: exactVal,
            evaluatePrimary: evalPrimary,
            evaluateAntiderivative: evalAnti,
          };
        }
      }

      const numVal = rustIntegrateNum(compiled.slot, a, b);
      return {
        ok: true,
        operation,
        normalizedExpr: compiled.display,
        originalDisplay: `∫[${formatNumber(a)}, ${formatNumber(b)}] (${compiled.display}) d${v}`,
        resultDisplay: `≈ ${formatNumber(numVal, 7)}`,
        accuracy: "NUMERICAL APPROXIMATION",
        note: "Evaluated in Rust WASM via adaptive Simpson quadrature.",
        numericValue: numVal,
        evaluatePrimary: evalPrimary,
      };
    } else {
      if (symInt && evalAnti) {
        return {
          ok: true,
          operation,
          normalizedExpr: compiled.display,
          originalDisplay: `∫ (${compiled.display}) d${v}`,
          resultDisplay: `${symInt.display} + C`,
          accuracy: "EXACT SYMBOLIC",
          evaluatePrimary: evalPrimary,
          evaluateAntiderivative: evalAnti,
        };
      }
      return {
        ok: true,
        operation,
        normalizedExpr: compiled.display,
        originalDisplay: `∫ (${compiled.display}) d${v}`,
        resultDisplay: "No elementary closed-form antiderivative",
        accuracy: "UNDEFINED",
        note: "Switch to Definite Integral for adaptive numerical quadrature.",
        evaluatePrimary: evalPrimary,
      };
    }
  }

  // 9. LIMITS
  if (operation === "limit") {
    const target = params.limitTarget;
    const { left, right, direct } = rustEvalLimit(compiled.slot, target);

    let exists = false;
    let limitVal: number | undefined = undefined;
    let display = "Does Not Exist";
    let accuracy: MathComputationResult["accuracy"] = "NUMERICAL APPROXIMATION";

    if (left !== null && right !== null) {
      if (left === right && !Number.isFinite(left)) {
        exists = true;
        limitVal = left;
        display = left > 0 ? "+∞" : "−∞";
      } else if (
        Number.isFinite(left) &&
        Number.isFinite(right) &&
        Math.abs(left - right) < 1e-3
      ) {
        exists = true;
        limitVal = 0.5 * (left + right);
        if (Math.abs(limitVal) < 1e-7) limitVal = 0;
        display = formatNumber(limitVal, 6);
        if (direct !== null && Math.abs(direct - limitVal) < 1e-6) {
          accuracy = "EXACT SYMBOLIC";
          limitVal = direct;
          display = formatNumber(direct, 6);
        }
      } else {
        display = `DNE (L⁻ = ${formatNumber(left)}, L⁺ = ${formatNumber(right)})`;
      }
    }

    return {
      ok: true,
      operation,
      normalizedExpr: compiled.display,
      originalDisplay: `lim(${v} → ${formatNumber(target)}) ${compiled.display}`,
      resultDisplay: display,
      accuracy,
      numericValue: limitVal,
      evaluatePrimary: evalPrimary,
      limitDetails: {
        target,
        leftLimit: left,
        rightLimit: right,
        exists,
        valueAtTarget: direct,
      },
    };
  }

  return {
    ok: false,
    error: "Unsupported operation.",
    operation,
    normalizedExpr: compiled.display,
    originalDisplay: compiled.display,
    resultDisplay: "",
    accuracy: "UNDEFINED",
  };
}
