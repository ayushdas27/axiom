export interface CurriculumConcept {
  id: string;
  name: string;
  gradeRange: string;
  family: string;
  keywords: string[];
  prerequisites: string[];
  verificationMethod: string;
}

/**
 * Structured Skill Graph derived from the Class 1–12 Indian (NCERT/CBSE)
 * Mathematics Curriculum Map + Cross-Grade Concept Index + Olympiad/University extensions.
 */
export const CURRICULUM_CONCEPTS: CurriculumConcept[] = [
  {
    id: "num-arithmetic",
    name: "Number Systems & Basic Operations",
    gradeRange: "Class 1–6",
    family: "A. Number and Arithmetic",
    keywords: ["add", "subtract", "multiply", "divide", "bodmas", "pemdas", "evaluate", "simplify", "roman", "place value"],
    prerequisites: ["Counting", "Place Value", "Order of Operations"],
    verificationMethod: "Inverse-operation check & exact rational/decimal evaluation",
  },
  {
    id: "num-theory-hcf-lcm",
    name: "Factors, Primes, HCF & LCM",
    gradeRange: "Class 5–10",
    family: "A. Number & Elementary Number Theory",
    keywords: ["hcf", "gcd", "lcm", "prime", "factor", "divisible", "euclid", "mod", "modulo", "congruence"],
    prerequisites: ["Division", "Prime Factorization", "Euclidean Algorithm"],
    verificationMethod: "Verify HCF(a,b) × LCM(a,b) = a × b and check remainder = 0",
  },
  {
    id: "commercial-math",
    name: "Percentages, Profit/Loss & Interest",
    gradeRange: "Class 5–8",
    family: "B. Arithmetic & Commercial Mathematics",
    keywords: ["percent", "%", "profit", "loss", "discount", "simple interest", "compound interest", "si", "ci", "ratio", "proportion", "speed", "distance", "time"],
    prerequisites: ["Fractions", "Decimals", "Ratio & Proportion"],
    verificationMethod: "Reverse-compute principal/base from the derived percentage or interest",
  },
  {
    id: "algebra-linear-1var",
    name: "Linear Equations in One Variable",
    gradeRange: "Class 6–8",
    family: "C. Algebra",
    keywords: ["solve", "linear", "equation", "x =", "="],
    prerequisites: ["Variables & Constants", "Balancing Equations"],
    verificationMethod: "Substitute the solved value back into LHS and verify LHS = RHS",
  },
  {
    id: "algebra-linear-system",
    name: "Pair / System of Linear Equations",
    gradeRange: "Class 9–10",
    family: "C. Algebra",
    keywords: ["system", "simultaneous", "equations", "and", ";"],
    prerequisites: ["Linear Equations in Two Variables", "Elimination / Substitution"],
    verificationMethod: "Substitute (x, y, ...) into all original equations and verify intersection on graph",
  },
  {
    id: "algebra-quadratic",
    name: "Quadratic Equations & Discriminant",
    gradeRange: "Class 10–11",
    family: "C. Algebra",
    keywords: ["x^2", "quadratic", "roots", "discriminant", "factorise", "factorize"],
    prerequisites: ["Polynomials", "Factorisation", "Square Roots"],
    verificationMethod: "Verify Vieta's formulas: α + β = -b/a and αβ = c/a, and plot y = ax² + bx + c",
  },
  {
    id: "algebra-polynomials",
    name: "Polynomials, Identities & Factorisation",
    gradeRange: "Class 8–10",
    family: "C. Algebra",
    keywords: ["expand", "factor", "polynomial", "zeros", "remainder"],
    prerequisites: ["Algebraic Expressions", "Standard Identities"],
    verificationMethod: "Evaluate expanded and original forms at test points to confirm equivalence",
  },
  {
    id: "seq-series",
    name: "Sequences & Series (AP / GP / Σ / Π)",
    gradeRange: "Class 10–11",
    family: "C. Algebra",
    keywords: ["ap", "gp", "arithmetic progression", "geometric progression", "sum", "series", "sequence", "nth term"],
    prerequisites: ["Number Patterns", "Exponents", "Summation Notation"],
    verificationMethod: "Check term-by-term differences/ratios and direct partial sum",
  },
  {
    id: "combinatorics-binomial",
    name: "Permutations, Combinations & Binomial",
    gradeRange: "Class 11",
    family: "C. Algebra & Discrete Mathematics",
    keywords: ["ncr", "npr", "permutation", "combination", "choose", "factorial", "!", "binomial"],
    prerequisites: ["Fundamental Principle of Counting", "Factorials"],
    verificationMethod: "Verify Pascal's identity & exact integer arithmetic",
  },
  {
    id: "complex-numbers",
    name: "Complex Numbers & Argand Plane",
    gradeRange: "Class 11",
    family: "C. Algebra",
    keywords: ["i", "complex", "modulus", "conjugate", "argand"],
    prerequisites: ["Quadratic Equations", "Square Roots"],
    verificationMethod: "Verify |z|² = z · z̄ and real/imaginary component algebra",
  },
  {
    id: "coord-geometry",
    name: "Coordinate Geometry & Conic Sections",
    gradeRange: "Class 9–11",
    family: "D. Geometry & Measurement",
    keywords: ["distance", "midpoint", "slope", "line", "circle", "parabola", "ellipse", "hyperbola", "collinear"],
    prerequisites: ["Cartesian Plane", "Pythagoras Theorem"],
    verificationMethod: "Verify geometric invariants and plot the curve/points on the Cartesian plane",
  },
  {
    id: "mensuration-geometry",
    name: "Geometry, Triangles & Mensuration (2D/3D)",
    gradeRange: "Class 4–10",
    family: "D. Geometry & Measurement",
    keywords: ["area", "perimeter", "volume", "surface area", "heron", "triangle", "circle", "cylinder", "cone", "sphere", "cube", "cuboid", "pythagoras", "hypotenuse"],
    prerequisites: ["2D/3D Shapes", "Unit Measurement", "Square & Cube Roots"],
    verificationMethod: "Dimensional consistency check & alternative formula cross-check",
  },
  {
    id: "trigonometry",
    name: "Trigonometry & Inverse Trig",
    gradeRange: "Class 10–12",
    family: "E. Trigonometry",
    keywords: ["sin", "cos", "tan", "sec", "csc", "cot", "asin", "acos", "atan", "radian", "degree", "height", "elevation"],
    prerequisites: ["Right Triangles", "Unit Circle", "Pythagoras Theorem"],
    verificationMethod: "Pythagorean identity sin²θ + cos²θ = 1 & unit-circle quadrant check",
  },
  {
    id: "matrices-determinants",
    name: "Matrices, Determinants & Linear Algebra",
    gradeRange: "Class 12 & University",
    family: "C. Algebra & Linear Algebra",
    keywords: ["matrix", "det", "determinant", "inverse", "transpose", "eigen", "[[", "trace"],
    prerequisites: ["Systems of Linear Equations", "Arithmetic"],
    verificationMethod: "Verify A · A⁻¹ = I and Laplace cofactor expansion",
  },
  {
    id: "vectors-3d",
    name: "Vector Algebra & 3D Geometry",
    gradeRange: "Class 12",
    family: "D. Geometry & Vectors",
    keywords: ["dot", "cross", "vector", "magnitude", "angle between"],
    prerequisites: ["Coordinate Geometry", "Trigonometry"],
    verificationMethod: "Verify |a × b|² + (a · b)² = |a|²|b|² (Lagrange's identity)",
  },
  {
    id: "calculus-diff",
    name: "Limits, Continuity & Differentiation",
    gradeRange: "Class 11–12",
    family: "F. Calculus",
    keywords: ["differentiate", "derivative", "d/dx", "limit", "lim", "tangent", "slope", "maxima", "minima"],
    prerequisites: ["Functions", "Algebraic Simplification", "Limits"],
    verificationMethod: "Cross-check symbolic derivative against central-difference numerical slope",
  },
  {
    id: "calculus-int-ode",
    name: "Integrals & Differential Equations",
    gradeRange: "Class 12 & University",
    family: "F. Calculus",
    keywords: ["integrate", "integral", "antiderivative", "area under", "differential equation", "dy/dx"],
    prerequisites: ["Differentiation", "Algebraic Substitution"],
    verificationMethod: "Verify d/dx[F(x)] = f(x) or adaptive Simpson quadrature",
  },
  {
    id: "stats-prob",
    name: "Statistics & Probability",
    gradeRange: "Class 7–12",
    family: "G. Data, Statistics & Probability",
    keywords: ["mean", "median", "mode", "variance", "standard deviation", "std", "probability", "bayes", "binomial", "expected"],
    prerequisites: ["Data Handling", "Percentages", "Combinatorics"],
    verificationMethod: "Verify Σ(x - μ) = 0, Var(X) = E[X²] - (E[X])², and 0 ≤ P(E) ≤ 1",
  },
];

export function matchConceptById(id: string): CurriculumConcept {
  return (
    CURRICULUM_CONCEPTS.find((c) => c.id === id) || CURRICULUM_CONCEPTS[0]
  );
}
