import { compile, derivative as mathjsDerivative, parse } from "mathjs";
import nerdamer from "nerdamer";
import {
  DiscreteTerm,
  MathComputationResult,
  OperationParams,
  PiecewiseBranch,
} from "./math-types";
import {
  equationToImplicit,
  latexToAscii,
  stripFunctionPrefix,
} from "./latex-to-math";

/**
 * Compiles a clean ASCII math expression into a fast numerical evaluator.
 */
export function buildEvaluator(
  expr: string,
  variable: string = "x"
): ((val: number) => number) | null {
  try {
    const compiled = compile(expr);
    return (val: number) => {
      try {
        const res = compiled.evaluate({ [variable]: val, e: Math.E, pi: Math.PI });
        if (typeof res === "number") return res;
        if (res && typeof res === "object" && "re" in res && "im" in res) {
          // Complex number: only return real if imaginary part is negligible
          const c = res as { re: number; im: number };
          return Math.abs(c.im) < 1e-9 ? c.re : NaN;
        }
        return Number(res);
      } catch {
        return NaN;
      }
    };
  } catch {
    return null;
  }
}

export function buildImplicitEvaluator(
  expr: string
): ((x: number, y: number) => number) | null {
  try {
    const compiled = compile(expr);
    return (x: number, y: number) => {
      try {
        const res = compiled.evaluate({ x, y, e: Math.E, pi: Math.PI });
        return typeof res === "number" ? res : NaN;
      } catch {
        return NaN;
      }
    };
  } catch {
    return null;
  }
}

function numericalDerivative(
  fn: (x: number) => number,
  x: number,
  order: number = 1
): number {
  const h = order === 1 ? 1e-5 : 1e-3;
  if (order <= 1) {
    const f1 = fn(x + h);
    const f2 = fn(x - h);
    if (!Number.isFinite(f1) || !Number.isFinite(f2)) return NaN;
    return (f1 - f2) / (2 * h);
  }
  // Recursive central difference for higher orders
  return (
    (numericalDerivative(fn, x + h, order - 1) -
      numericalDerivative(fn, x - h, order - 1)) /
    (2 * h)
  );
}

function simpson(
  fn: (x: number) => number,
  a: number,
  b: number
): number {
  const mid = 0.5 * (a + b);
  const fa = fn(a);
  const fm = fn(mid);
  const fb = fn(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fm) || !Number.isFinite(fb)) {
    return NaN;
  }
  return ((b - a) / 6) * (fa + 4 * fm + fb);
}

function adaptiveSimpson(
  fn: (x: number) => number,
  a: number,
  b: number,
  eps: number,
  whole: number,
  depth: number
): number {
  const mid = 0.5 * (a + b);
  const left = simpson(fn, a, mid);
  const right = simpson(fn, mid, b);
  if (!Number.isFinite(left) || !Number.isFinite(right)) {
    // Subdivide to isolate potential endpoint singularity
    if (depth <= 0) return 0;
    const l = adaptiveSimpson(fn, a, mid, eps / 2, 0, depth - 1);
    const r = adaptiveSimpson(fn, mid, b, eps / 2, 0, depth - 1);
    return l + r;
  }
  const delta = left + right - whole;
  if (depth <= 0 || Math.abs(delta) <= 15 * eps) {
    return left + right + delta / 15;
  }
  return (
    adaptiveSimpson(fn, a, mid, eps / 2, left, depth - 1) +
    adaptiveSimpson(fn, mid, b, eps / 2, right, depth - 1)
  );
}

export function numericalIntegrate(
  fn: (x: number) => number,
  a: number,
  b: number
): number {
  if (a === b) return 0;
  const sign = a < b ? 1 : -1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);

  // Composite initial panels to avoid missing narrow spikes
  const panels = 16;
  const step = (hi - lo) / panels;
  let total = 0;
  for (let i = 0; i < panels; i++) {
    const p0 = lo + i * step;
    const p1 = lo + (i + 1) * step;
    const w = simpson(fn, p0, p1);
    total += adaptiveSimpson(fn, p0, p1, 1e-7 / panels, Number.isFinite(w) ? w : 0, 10);
  }
  return sign * total;
}

function toNerdamerCompatible(expr: string): string {
  // Nerdamer uses log() for natural log; convert log10(x) -> (log(x)/log(10))
  return expr.replace(/log10\(/g, "(1/log(10))*log(");
}

function trySymbolicDerivative(
  expr: string,
  variable: string,
  order: number
): { ascii: string; latex: string } | null {
  try {
    let node = parse(expr);
    for (let i = 0; i < order; i++) {
      node = mathjsDerivative(node, variable);
    }
    const ascii = node.toString();
    const latex = node.toTex();
    return { ascii, latex };
  } catch {
    try {
      const nExpr = nerdamer.diff(toNerdamerCompatible(expr), variable, order);
      const ascii = nExpr.toString();
      if (!ascii || ascii.includes("diff(")) return null;
      return { ascii, latex: nExpr.toTeX() };
    } catch {
      return null;
    }
  }
}

function trySymbolicIntegral(
  expr: string,
  variable: string
): { ascii: string; latex: string } | null {
  try {
    const nExpr = nerdamer.integrate(toNerdamerCompatible(expr), variable);
    const ascii = nExpr.toString();
    // Nerdamer returns `integrate(...)` when no closed-form antiderivative exists
    if (!ascii || ascii.includes("integrate(")) {
      return null;
    }
    return { ascii, latex: nExpr.toTeX() };
  } catch {
    return null;
  }
}

function evaluateLimitSide(
  fn: (x: number) => number,
  target: number,
  dir: -1 | 1
): number | null {
  const offsets = [1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7];
  const samples = offsets.map((h) => fn(target + dir * h));
  const last = samples[samples.length - 1];
  const prev = samples[samples.length - 2];

  if (!Number.isFinite(last) || !Number.isFinite(prev)) {
    // Check for divergence to +/- Infinity
    if (samples.every((v) => Number.isFinite(v) && Math.abs(v) > 1e4)) {
      return last > 0 ? Infinity : -Infinity;
    }
    return null;
  }

  // Check monotonic blow-up
  if (Math.abs(last) > 1e6 && Math.abs(last) > Math.abs(prev) * 5) {
    return last > 0 ? Infinity : -Infinity;
  }

  // Check convergence
  if (Math.abs(last - prev) < 1e-3) {
    return Math.abs(last) < 1e-9 ? 0 : last;
  }

  return null;
}

function parsePiecewise(rawLatex: string): PiecewiseBranch[] | null {
  let clean = rawLatex.trim();
  // Support LaTeX \begin{cases} a & x < 0 \\ b & x \ge 0 \end{cases}
  const casesMatch = clean.match(/\\begin\{cases\}([\s\S]*?)\\end\{cases\}/);
  if (casesMatch) {
    clean = casesMatch[1];
    const rows = clean.split(/\\\\/).map((r) => r.trim()).filter(Boolean);
    const branches: PiecewiseBranch[] = [];
    for (const row of rows) {
      const [exprPart, condPart] = row.split("&").map((p) => p.trim());
      if (!exprPart) continue;
      const exprAscii = latexToAscii(exprPart);
      const condAscii = condPart
        ? latexToAscii(condPart).replace(/^(?:if|for)\s+/i, "")
        : "true";
      const fn = buildEvaluator(exprAscii, "x");
      const condCompiled = compileCondition(condAscii);
      if (fn && condCompiled) {
        branches.push({
          expr: exprAscii,
          condition: condAscii,
          evaluate: fn,
          matches: condCompiled,
        });
      }
    }
    return branches.length > 0 ? branches : null;
  }

  // Support semicolon-separated: `x^2 if x >= 0; -x if x < 0`
  const ascii = stripFunctionPrefix(latexToAscii(clean));
  if (ascii.includes(";") || /\bif\b/i.test(ascii)) {
    const parts = ascii.split(";").map((p) => p.trim()).filter(Boolean);
    const branches: PiecewiseBranch[] = [];
    for (const part of parts) {
      const m = part.match(/^(.+?)\s+(?:if|for)\s+(.+)$/i);
      const exprAscii = m ? m[1].trim() : part;
      const condAscii = m ? m[2].trim() : "true";
      const fn = buildEvaluator(exprAscii, "x");
      const condCompiled = compileCondition(condAscii);
      if (fn && condCompiled) {
        branches.push({
          expr: exprAscii,
          condition: condAscii,
          evaluate: fn,
          matches: condCompiled,
        });
      }
    }
    return branches.length > 0 ? branches : null;
  }

  // Support ternary `cond ? a : b`
  const ternary = ascii.match(/^(.+?)\?(.+?):(.+)$/);
  if (ternary) {
    const cond = compileCondition(ternary[1].trim());
    const fnA = buildEvaluator(ternary[2].trim(), "x");
    const fnB = buildEvaluator(ternary[3].trim(), "x");
    if (cond && fnA && fnB) {
      return [
        {
          expr: ternary[2].trim(),
          condition: ternary[1].trim(),
          evaluate: fnA,
          matches: cond,
        },
        {
          expr: ternary[3].trim(),
          condition: `!(${ternary[1].trim()})`,
          evaluate: fnB,
          matches: (x: number) => !cond(x),
        },
      ];
    }
  }

  return null;
}

function compileCondition(cond: string): ((x: number) => boolean) | null {
  if (cond === "true" || cond === "otherwise" || cond === "else") {
    return () => true;
  }
  try {
    // Handle chained inequalities like `-2 <= x < 2`
    const chained = cond.match(
      /^(.+?)\s*(<=|<|>=|>)\s*x\s*(<=|<|>=|>)\s*(.+)$/
    );
    if (chained) {
      const leftExpr = compile(`${chained[1]} ${chained[2]} x`);
      const rightExpr = compile(`x ${chained[3]} ${chained[4]}`);
      return (x: number) =>
        Boolean(leftExpr.evaluate({ x, pi: Math.PI, e: Math.E })) &&
        Boolean(rightExpr.evaluate({ x, pi: Math.PI, e: Math.E }));
    }
    const compiled = compile(cond);
    return (x: number) =>
      Boolean(compiled.evaluate({ x, pi: Math.PI, e: Math.E }));
  } catch {
    return null;
  }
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

  const rawAscii = latexToAscii(latex);

  // 1. PIECEWISE
  if (operation === "piecewise") {
    const branches = parsePiecewise(latex);
    if (!branches) {
      return {
        ok: false,
        error:
          "Use syntax like: x^2 if x >= 0; -x if x < 0  or  x > 0 ? sin(x) : x^2",
        operation,
        normalizedExpr: rawAscii,
        originalDisplay: rawAscii,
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
      normalizedExpr: rawAscii,
      originalDisplay: `f(x) = { ${branches.map((b) => `${b.expr} (${b.condition})`).join(" ; ")} }`,
      resultDisplay: `${branches.length} active branches`,
      accuracy: "EXACT SYMBOLIC",
      evaluatePrimary: evalPiecewise,
      piecewiseBranches: branches,
    };
  }

  // 2. IMPLICIT
  if (operation === "implicit") {
    const implicitExpr = equationToImplicit(rawAscii);
    const fn = buildImplicitEvaluator(implicitExpr);
    if (!fn || !Number.isFinite(fn(0.5, 0.5)) && Number.isNaN(fn(1, 1))) {
      // Test a few points to ensure valid syntax
      const test = fn ? fn(1, 1) : NaN;
      if (!fn || (Number.isNaN(test) && Number.isNaN(fn(0.1, 0.1)))) {
        return {
          ok: false,
          error: "Unable to parse implicit equation F(x, y) = 0.",
          operation,
          normalizedExpr: implicitExpr,
          originalDisplay: rawAscii,
          resultDisplay: "Parse Error",
          accuracy: "UNDEFINED",
        };
      }
    }
    return {
      ok: true,
      operation,
      normalizedExpr: implicitExpr,
      originalDisplay: rawAscii.includes("=") ? rawAscii : `${rawAscii} = 0`,
      resultDisplay: `F(x, y) = ${implicitExpr} = 0`,
      accuracy: "NUMERICAL APPROXIMATION",
      note: "Contour extracted via adaptive marching-squares grid.",
      evaluateImplicit: fn!,
    };
  }

  // 3. PARAMETRIC
  if (operation === "parametric") {
    const xExpr = stripFunctionPrefix(rawAscii);
    const yExpr = stripFunctionPrefix(latexToAscii(secondaryLatex || "sin(t)"));
    const evalX = buildEvaluator(xExpr, "t");
    const evalY = buildEvaluator(yExpr, "t");
    if (!evalX || !evalY) {
      return {
        ok: false,
        error: "Invalid parametric expressions x(t) or y(t).",
        operation,
        normalizedExpr: xExpr,
        secondaryNormalizedExpr: yExpr,
        originalDisplay: `(${xExpr}, ${yExpr})`,
        resultDisplay: "Parse Error",
        accuracy: "UNDEFINED",
      };
    }
    return {
      ok: true,
      operation,
      normalizedExpr: xExpr,
      secondaryNormalizedExpr: yExpr,
      originalDisplay: `x(t) = ${xExpr},  y(t) = ${yExpr}`,
      resultDisplay: `t ∈ [${formatNumber(params.paramMin)}, ${formatNumber(params.paramMax)}]`,
      accuracy: "EXACT SYMBOLIC",
      evaluatePrimary: evalX,
      evaluateSecondary: evalY,
    };
  }

  // 4. POLAR
  if (operation === "polar") {
    const rExpr = stripFunctionPrefix(rawAscii);
    const evalR = buildEvaluator(rExpr, "theta") ?? buildEvaluator(rExpr, "t");
    if (!evalR) {
      return {
        ok: false,
        error: "Invalid polar expression r(θ).",
        operation,
        normalizedExpr: rExpr,
        originalDisplay: `r(θ) = ${rExpr}`,
        resultDisplay: "Parse Error",
        accuracy: "UNDEFINED",
      };
    }
    return {
      ok: true,
      operation,
      normalizedExpr: rExpr,
      originalDisplay: `r(θ) = ${rExpr}`,
      resultDisplay: `θ ∈ [${formatNumber(params.paramMin)}, ${formatNumber(params.paramMax)}]`,
      accuracy: "EXACT SYMBOLIC",
      evaluatePrimary: evalR,
    };
  }

  // 5. SUMMATION & PRODUCT
  if (operation === "summation" || operation === "product") {
    const expr = stripFunctionPrefix(rawAscii);
    const idxVar = variable || "n";
    const evalTerm = buildEvaluator(expr, idxVar);
    if (!evalTerm) {
      return {
        ok: false,
        error: `Unable to parse term expression in variable '${idxVar}'.`,
        operation,
        normalizedExpr: expr,
        originalDisplay: expr,
        resultDisplay: "Parse Error",
        accuracy: "UNDEFINED",
      };
    }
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
          normalizedExpr: expr,
          originalDisplay: expr,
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
      normalizedExpr: expr,
      originalDisplay: `${sym}(${expr}), ${idxVar} = ${start} → ${end}`,
      resultDisplay: formatNumber(acc, 7),
      numericValue: acc,
      accuracy: "EXACT SYMBOLIC",
      discreteTerms: terms,
      evaluatePrimary: evalTerm,
    };
  }

  // Standard single-variable expression f(x)
  const cleanExpr = stripFunctionPrefix(rawAscii);
  const v = variable || "x";
  const evalPrimary = buildEvaluator(cleanExpr, v);
  if (!evalPrimary) {
    return {
      ok: false,
      error: "Syntax error in mathematical expression.",
      operation,
      normalizedExpr: cleanExpr,
      originalDisplay: cleanExpr,
      resultDisplay: "Syntax Error",
      accuracy: "UNDEFINED",
    };
  }

  // 6. PLOT
  if (operation === "plot") {
    return {
      ok: true,
      operation,
      normalizedExpr: cleanExpr,
      originalDisplay: `f(${v}) = ${cleanExpr}`,
      resultDisplay: `f(${v}) = ${cleanExpr}`,
      accuracy: "EXACT SYMBOLIC",
      evaluatePrimary: evalPrimary,
    };
  }

  // 7. DIFFERENTIATION
  if (operation === "derivative") {
    const order = Math.max(1, Math.min(5, params.derivativeOrder || 1));
    const symDeriv = trySymbolicDerivative(cleanExpr, v, order);
    const primeLabel = order === 1 ? "'" : order === 2 ? "''" : `^(${order})`;

    if (symDeriv) {
      const evalDeriv =
        buildEvaluator(symDeriv.ascii, v) ??
        ((x: number) => numericalDerivative(evalPrimary, x, order));
      const slopeAtX0 = evalDeriv(params.tangentX);
      return {
        ok: true,
        operation,
        normalizedExpr: cleanExpr,
        originalDisplay: `f(${v}) = ${cleanExpr}`,
        resultDisplay: `f${primeLabel}(${v}) = ${symDeriv.ascii}`,
        resultLatex: symDeriv.latex,
        accuracy: "EXACT SYMBOLIC",
        numericValue: slopeAtX0,
        evaluatePrimary: evalPrimary,
        evaluateDerivative: evalDeriv,
      };
    }

    const evalNumDeriv = (x: number) => numericalDerivative(evalPrimary, x, order);
    return {
      ok: true,
      operation,
      normalizedExpr: cleanExpr,
      originalDisplay: `f(${v}) = ${cleanExpr}`,
      resultDisplay: `f${primeLabel}(${formatNumber(params.tangentX)}) ≈ ${formatNumber(evalNumDeriv(params.tangentX))}`,
      accuracy: "NUMERICAL APPROXIMATION",
      note: "Symbolic derivative unavailable; using central-difference approximation.",
      numericValue: evalNumDeriv(params.tangentX),
      evaluatePrimary: evalPrimary,
      evaluateDerivative: evalNumDeriv,
    };
  }

  // 8. INTEGRATION
  if (operation === "integral") {
    const symInt = trySymbolicIntegral(cleanExpr, v);
    const evalAnti = symInt ? buildEvaluator(symInt.ascii, v) : null;

    if (params.isDefinite) {
      const a = params.lowerBound;
      const b = params.upperBound;

      // Try exact FTC evaluation F(b) - F(a) if symbolic antiderivative is valid & real
      if (evalAnti) {
        const fa = evalAnti(a);
        const fb = evalAnti(b);
        if (Number.isFinite(fa) && Number.isFinite(fb)) {
          const exactVal = fb - fa;
          return {
            ok: true,
            operation,
            normalizedExpr: cleanExpr,
            originalDisplay: `∫[${formatNumber(a)}, ${formatNumber(b)}] (${cleanExpr}) d${v}`,
            resultDisplay: `${formatNumber(exactVal, 7)}   (F(${v}) = ${symInt!.ascii})`,
            resultLatex: symInt!.latex,
            accuracy: "EXACT SYMBOLIC",
            numericValue: exactVal,
            evaluatePrimary: evalPrimary,
            evaluateAntiderivative: evalAnti,
          };
        }
      }

      // Numerical fallback via Adaptive Simpson's
      const numVal = numericalIntegrate(evalPrimary, a, b);
      return {
        ok: true,
        operation,
        normalizedExpr: cleanExpr,
        originalDisplay: `∫[${formatNumber(a)}, ${formatNumber(b)}] (${cleanExpr}) d${v}`,
        resultDisplay: `≈ ${formatNumber(numVal, 7)}`,
        accuracy: "NUMERICAL APPROXIMATION",
        note: symInt
          ? "Boundary singularity or branch cut; evaluated numerically via adaptive Simpson quadrature."
          : "Closed-form elementary antiderivative unavailable; evaluated numerically via adaptive Simpson quadrature.",
        numericValue: numVal,
        evaluatePrimary: evalPrimary,
      };
    } else {
      // Indefinite integral
      if (symInt && evalAnti) {
        return {
          ok: true,
          operation,
          normalizedExpr: cleanExpr,
          originalDisplay: `∫ (${cleanExpr}) d${v}`,
          resultDisplay: `${symInt.ascii} + C`,
          resultLatex: `${symInt.latex} + C`,
          accuracy: "EXACT SYMBOLIC",
          evaluatePrimary: evalPrimary,
          evaluateAntiderivative: evalAnti,
        };
      }
      return {
        ok: true,
        operation,
        normalizedExpr: cleanExpr,
        originalDisplay: `∫ (${cleanExpr}) d${v}`,
        resultDisplay: "No elementary closed-form antiderivative",
        accuracy: "UNDEFINED",
        note: "Switch to Definite Integral to compute a numerical area over [a, b].",
        evaluatePrimary: evalPrimary,
      };
    }
  }

  // 9. LIMITS
  if (operation === "limit") {
    const target = params.limitTarget;
    const left = evaluateLimitSide(evalPrimary, target, -1);
    const right = evaluateLimitSide(evalPrimary, target, 1);
    const direct = evalPrimary(target);
    const valueAtTarget = Number.isFinite(direct) ? direct : null;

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
        if (valueAtTarget !== null && Math.abs(valueAtTarget - limitVal) < 1e-6) {
          accuracy = "EXACT SYMBOLIC";
          limitVal = valueAtTarget;
          display = formatNumber(valueAtTarget, 6);
        }
      } else {
        display = `DNE (L⁻ = ${formatNumber(left)}, L⁺ = ${formatNumber(right)})`;
      }
    }

    return {
      ok: true,
      operation,
      normalizedExpr: cleanExpr,
      originalDisplay: `lim(${v} → ${formatNumber(target)}) ${cleanExpr}`,
      resultDisplay: display,
      accuracy,
      numericValue: limitVal,
      evaluatePrimary: evalPrimary,
      limitDetails: {
        target,
        leftLimit: left,
        rightLimit: right,
        exists,
        valueAtTarget,
      },
    };
  }

  return {
    ok: false,
    error: "Unsupported operation.",
    operation,
    normalizedExpr: cleanExpr,
    originalDisplay: cleanExpr,
    resultDisplay: "",
    accuracy: "UNDEFINED",
  };
}
