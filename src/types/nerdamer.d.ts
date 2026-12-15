declare module "nerdamer" {
  interface NerdamerExpression {
    toString(): string;
    toTeX(): string;
    evaluate(values?: Record<string, number | string>): NerdamerExpression;
    text(option?: string): string;
    symbol: unknown;
  }

  interface NerdamerStatic {
    (expression: string, subs?: Record<string, unknown>, option?: string): NerdamerExpression;
    diff(expr: string, variable?: string, order?: number): NerdamerExpression;
    integrate(expr: string, variable?: string): NerdamerExpression;
    defint(expr: string, lower: number | string, upper: number | string, variable?: string): NerdamerExpression;
    limit(expr: string, variable: string, value: number | string): NerdamerExpression;
    simplify(expr: string): NerdamerExpression;
    solve(expr: string, variable?: string): NerdamerExpression;
  }

  const nerdamer: NerdamerStatic;
  export default nerdamer;
}

declare module "nerdamer/Calculus" {
  const calculus: unknown;
  export default calculus;
}

declare module "nerdamer/Algebra" {
  const algebra: unknown;
  export default algebra;
}

declare module "nerdamer/Solve" {
  const solve: unknown;
  export default solve;
}
