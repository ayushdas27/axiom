/**
 * Converts MathLive LaTeX or plain mathematical notation into
 * clean ASCII expressions compatible with mathjs and nerdamer.
 */

function replaceBracedCommand(
  input: string,
  cmd: string,
  replacer: (args: string[]) => string,
  argCount: number
): string {
  let out = input;
  const token = `\\${cmd}`;
  let guard = 0;

  while (out.includes(token) && guard++ < 64) {
    const idx = out.indexOf(token);
    let cursor = idx + token.length;
    const args: string[] = [];
    let valid = true;

    for (let a = 0; a < argCount; a++) {
      while (cursor < out.length && out[cursor] === " ") cursor++;
      if (out[cursor] === "{") {
        let depth = 0;
        const start = cursor + 1;
        while (cursor < out.length) {
          if (out[cursor] === "{") depth++;
          else if (out[cursor] === "}") {
            depth--;
            if (depth === 0) {
              args.push(out.slice(start, cursor));
              cursor++;
              break;
            }
          }
          cursor++;
        }
        if (depth !== 0) {
          valid = false;
          break;
        }
      } else {
        // Single-character argument like \frac12
        if (cursor < out.length) {
          args.push(out[cursor]);
          cursor++;
        } else {
          valid = false;
          break;
        }
      }
    }

    if (!valid) break;
    out = out.slice(0, idx) + replacer(args) + out.slice(cursor);
  }

  return out;
}

export function latexToAscii(rawInput: string): string {
  if (!rawInput) return "";
  let s = rawInput.trim();

  // Remove MathLive placeholder / spacing commands
  s = s
    .replace(/\\placeholder\{\}/g, "")
    .replace(/\\left\s*/g, "")
    .replace(/\\right\s*/g, "")
    .replace(/\\,|\\:|\\;|\\!|\\quad|\\qquad/g, " ")
    .replace(/\\operatorname\{([^}]+)\}/g, "$1")
    .replace(/\\mathrm\{([^}]+)\}/g, "$1")
    .replace(/\\text\{([^}]+)\}/g, "$1");

  // Handle \frac{a}{b} and \dfrac{a}{b}
  s = replaceBracedCommand(s, "dfrac", ([a, b]) => `((${a})/(${b}))`, 2);
  s = replaceBracedCommand(s, "tfrac", ([a, b]) => `((${a})/(${b}))`, 2);
  s = replaceBracedCommand(s, "frac", ([a, b]) => `((${a})/(${b}))`, 2);

  // Handle \sqrt[n]{x} and \sqrt{x}
  s = s.replace(/\\sqrt\[([^\]]+)\]\{([^}]+)\}/g, "(($2)^(1/($1)))");
  s = replaceBracedCommand(s, "sqrt", ([a]) => `sqrt(${a})`, 1);

  // Handle \log_{base}(x) -> log(x, base) or \log_10
  s = s.replace(/\\log_\{([^}]+)\}\s*\(([^)]+)\)/g, "log($2, $1)");
  s = s.replace(/\\log_(\d+)\s*\(([^)]+)\)/g, "log($2, $1)");

  // Handle absolute value bars |...|
  s = s.replace(/\|([^|]+)\|/g, "abs($1)");

  // Replace LaTeX functions & operators
  const replacements: [RegExp, string][] = [
    [/\\cdot|\\times/g, "*"],
    [/\\div/g, "/"],
    [/\\pi\b/g, "pi"],
    [/\\theta\b/g, "theta"],
    [/\\alpha\b/g, "alpha"],
    [/\\beta\b/g, "beta"],
    [/\\gamma\b/g, "gamma"],
    [/\\delta\b/g, "delta"],
    [/\\lambda\b/g, "lambda"],
    [/\\mu\b/g, "mu"],
    [/\\omega\b/g, "omega"],
    [/\\sigma\b/g, "sigma"],
    [/\\phi\b/g, "phi"],
    [/\\psi\b/g, "psi"],
    [/\\infty\b/g, "Infinity"],
    [/\\ln\b/g, "log"],
    [/\\log\b/g, "log10"],
    [/\\arcsin\b/g, "asin"],
    [/\\arccos\b/g, "acos"],
    [/\\arctan\b/g, "atan"],
    [/\\sin\b/g, "sin"],
    [/\\cos\b/g, "cos"],
    [/\\tan\b/g, "tan"],
    [/\\sec\b/g, "sec"],
    [/\\csc\b/g, "csc"],
    [/\\cot\b/g, "cot"],
    [/\\sinh\b/g, "sinh"],
    [/\\cosh\b/g, "cosh"],
    [/\\tanh\b/g, "tanh"],
    [/\\exp\b/g, "exp"],
    [/\\abs\b/g, "abs"],
    [/\\le\b/g, "<="],
    [/\\ge\b/g, ">="],
    [/\\neq\b/g, "!="],
    [/π/g, "pi"],
    [/θ/g, "theta"],
    [/√\(([^)]+)\)/g, "sqrt($1)"],
    [/√([a-zA-Z0-9]+)/g, "sqrt($1)"],
    [/·|×/g, "*"],
    [/÷/g, "/"],
    [/−|–/g, "-"],
    [/²/g, "^2"],
    [/³/g, "^3"],
  ];

  for (const [pattern, target] of replacements) {
    s = s.replace(pattern, target);
  }

  // Convert ^{...} to ^(...)
  s = s.replace(/\^\{([^}]+)\}/g, "^($1)");
  // Remove remaining braces
  s = s.replace(/\{/g, "(").replace(/\}/g, ")");

  // Clean whitespace
  s = s.replace(/\s+/g, " ").trim();

  return s;
}

/**
 * Strips leading `y = `, `f(x) = `, `r = `, etc. for explicit functions.
 */
export function stripFunctionPrefix(expr: string): string {
  const match = expr.match(
    /^(?:[a-zA-Z]\s*\(\s*[a-zA-Z]+\s*\)|y|r|z)\s*=\s*(.+)$/
  );
  return match ? match[1].trim() : expr.trim();
}

/**
 * Converts an equation `LHS = RHS` into `LHS - (RHS)` for implicit F(x, y) = 0.
 */
export function equationToImplicit(expr: string): string {
  const parts = expr.split("=");
  if (parts.length === 2) {
    return `(${parts[0].trim()}) - (${parts[1].trim()})`;
  }
  return expr.trim();
}
