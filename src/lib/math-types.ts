export type OperationType =
  | "solve"
  | "plot"
  | "derivative"
  | "integral"
  | "limit"
  | "summation"
  | "product"
  | "parametric"
  | "polar"
  | "implicit"
  | "piecewise";

export type ResultAccuracy = "EXACT SYMBOLIC" | "NUMERICAL APPROXIMATION" | "UNDEFINED";

export interface OperationParams {
  operation: OperationType;
  /** Primary LaTeX / expression */
  latex: string;
  /** Secondary LaTeX for parametric y(t) */
  secondaryLatex?: string;
  /** Variable (x, t, theta, n, etc.) */
  variable: string;
  /** Derivative order (1, 2, 3...) */
  derivativeOrder: number;
  /** Interactive tangent / inspection x0 */
  tangentX: number;
  /** Definite integral / summation lower bound */
  lowerBound: number;
  /** Definite integral / summation upper bound */
  upperBound: number;
  /** Whether integral is definite */
  isDefinite: boolean;
  /** Limit approach target */
  limitTarget: number;
  /** Parametric / polar min parameter */
  paramMin: number;
  /** Parametric / polar max parameter */
  paramMax: number;
}

export interface DiscreteTerm {
  index: number;
  value: number;
  cumulative: number;
}

export interface PiecewiseBranch {
  expr: string;
  condition: string;
  evaluate: (x: number) => number;
  matches: (x: number) => boolean;
}

export interface MathComputationResult {
  ok: boolean;
  error?: string;
  operation: OperationType;
  /** Cleaned ASCII expression */
  normalizedExpr: string;
  secondaryNormalizedExpr?: string;
  /** Display LaTeX / symbolic expression */
  originalDisplay: string;
  /** Resulting expression (e.g. f'(x), F(x), limit value, sum value) */
  resultDisplay: string;
  resultLatex?: string;
  accuracy: ResultAccuracy;
  note?: string;
  /** Numerical scalar result (definite integral, limit, sum, product, slope) */
  numericValue?: number;
  /** Primary evaluator f(x) or r(theta) or x(t) */
  evaluatePrimary?: (v: number) => number;
  /** Derivative evaluator f'(x) */
  evaluateDerivative?: (x: number) => number;
  /** Antiderivative evaluator F(x) */
  evaluateAntiderivative?: (x: number) => number;
  /** Secondary evaluator y(t) for parametric */
  evaluateSecondary?: (t: number) => number;
  /** Implicit evaluator F(x, y) */
  evaluateImplicit?: (x: number, y: number) => number;
  /** Native Rust WASM marching-squares segment solver */
  evaluateImplicitSegments?: (
    xMin: number,
    xMax: number,
    yMin: number,
    yMax: number,
    cols: number,
    rows: number
  ) => Float64Array;
  /** Piecewise branches */
  piecewiseBranches?: PiecewiseBranch[];
  /** Discrete summation/product terms */
  discreteTerms?: DiscreteTerm[];
  /** Limit details */
  limitDetails?: {
    target: number;
    leftLimit: number | null;
    rightLimit: number | null;
    exists: boolean;
    valueAtTarget: number | null;
  };
}
