use crate::ast::{Expr, FnKind};

pub fn simpson(expr: &Expr, var: &str, a: f64, b: f64) -> f64 {
    let mid = 0.5 * (a + b);
    let fa = expr.eval(var, a, 0.0);
    let fm = expr.eval(var, mid, 0.0);
    let fb = expr.eval(var, b, 0.0);
    if !fa.is_finite() || !fm.is_finite() || !fb.is_finite() {
        return f64::NAN;
    }
    ((b - a) / 6.0) * (fa + 4.0 * fm + fb)
}

fn adaptive_simpson(
    expr: &Expr,
    var: &str,
    a: f64,
    b: f64,
    eps: f64,
    whole: f64,
    depth: u8,
) -> f64 {
    let mid = 0.5 * (a + b);
    let left = simpson(expr, var, a, mid);
    let right = simpson(expr, var, mid, b);
    if !left.is_finite() || !right.is_finite() {
        if depth == 0 {
            return 0.0;
        }
        let l = adaptive_simpson(expr, var, a, mid, eps * 0.5, 0.0, depth - 1);
        let r = adaptive_simpson(expr, var, mid, b, eps * 0.5, 0.0, depth - 1);
        return l + r;
    }
    let delta = left + right - whole;
    if depth == 0 || delta.abs() <= 15.0 * eps {
        left + right + delta / 15.0
    } else {
        adaptive_simpson(expr, var, a, mid, eps * 0.5, left, depth - 1)
            + adaptive_simpson(expr, var, mid, b, eps * 0.5, right, depth - 1)
    }
}

pub fn numerical_integrate(expr: &Expr, var: &str, a: f64, b: f64) -> f64 {
    if (a - b).abs() < 1e-15 {
        return 0.0;
    }
    let sign = if a < b { 1.0 } else { -1.0 };
    let lo = a.min(b);
    let hi = a.max(b);
    let panels = 24usize;
    let step = (hi - lo) / (panels as f64);
    let mut total = 0.0;
    for i in 0..panels {
        let p0 = lo + (i as f64) * step;
        let p1 = lo + ((i + 1) as f64) * step;
        let w = simpson(expr, var, p0, p1);
        total += adaptive_simpson(
            expr,
            var,
            p0,
            p1,
            1e-8 / (panels as f64),
            if w.is_finite() { w } else { 0.0 },
            10,
        );
    }
    sign * total
}

/// Symbolic antiderivative for common elementary forms (polynomials, sums,
/// scalar multiples, trig, exp, 1/x, sqrt(x)). Returns None when closed-form
/// isn't directly available so the caller cleanly falls back to numerical quadrature.
pub fn try_symbolic_integrate(expr: &Expr, var: &str) -> Option<Expr> {
    if !expr.contains_var(var) {
        return Some(Expr::mul(expr.clone(), Expr::Var(var.to_string())).simplify());
    }

    match expr {
        Expr::Var(v) if v == var => Some(
            Expr::div(
                Expr::pow(Expr::Var(var.to_string()), Expr::num(2.0)),
                Expr::num(2.0),
            )
            .simplify(),
        ),
        Expr::Neg(a) => try_symbolic_integrate(a, var).map(|ia| Expr::neg(ia).simplify()),
        Expr::Add(a, b) => {
            let ia = try_symbolic_integrate(a, var)?;
            let ib = try_symbolic_integrate(b, var)?;
            Some(Expr::add(ia, ib).simplify())
        }
        Expr::Sub(a, b) => {
            let ia = try_symbolic_integrate(a, var)?;
            let ib = try_symbolic_integrate(b, var)?;
            Some(Expr::sub(ia, ib).simplify())
        }
        Expr::Mul(a, b) => {
            if !a.contains_var(var) {
                let ib = try_symbolic_integrate(b, var)?;
                return Some(Expr::mul((**a).clone(), ib).simplify());
            }
            if !b.contains_var(var) {
                let ia = try_symbolic_integrate(a, var)?;
                return Some(Expr::mul((**b).clone(), ia).simplify());
            }
            None
        }
        Expr::Div(a, b) => {
            if !b.contains_var(var) {
                let ia = try_symbolic_integrate(a, var)?;
                return Some(Expr::div(ia, (**b).clone()).simplify());
            }
            // c / x -> c * ln(abs(x))
            if !a.contains_var(var) {
                if let Expr::Var(v) = &**b {
                    if v == var {
                        return Some(
                            Expr::mul(
                                (**a).clone(),
                                Expr::call(
                                    FnKind::Ln,
                                    Expr::call(FnKind::Abs, Expr::Var(var.to_string())),
                                ),
                            )
                            .simplify(),
                        );
                    }
                }
            }
            None
        }
        Expr::Pow(base, exp) => {
            if let Expr::Var(v) = &**base {
                if v == var && !exp.contains_var(var) {
                    if let Expr::Num(n) = **exp {
                        if (n + 1.0).abs() < 1e-12 {
                            return Some(Expr::call(
                                FnKind::Ln,
                                Expr::call(FnKind::Abs, Expr::Var(var.to_string())),
                            ));
                        }
                        let new_n = n + 1.0;
                        return Some(
                            Expr::div(
                                Expr::pow(Expr::Var(var.to_string()), Expr::num(new_n)),
                                Expr::num(new_n),
                            )
                            .simplify(),
                        );
                    }
                }
            }
            // e^x -> e^x
            if let Expr::Var(bname) = &**base {
                if bname == "e" {
                    if let Expr::Var(ename) = &**exp {
                        if ename == var {
                            return Some(expr.clone());
                        }
                    }
                }
            }
            None
        }
        Expr::Call(f, arg) => {
            if let Expr::Var(v) = &**arg {
                if v == var {
                    return match f {
                        FnKind::Sin => Some(Expr::neg(Expr::call(
                            FnKind::Cos,
                            Expr::Var(var.to_string()),
                        ))),
                        FnKind::Cos => Some(Expr::call(FnKind::Sin, Expr::Var(var.to_string()))),
                        FnKind::Exp => Some(Expr::call(FnKind::Exp, Expr::Var(var.to_string()))),
                        FnKind::Sqrt => Some(
                            Expr::mul(
                                Expr::num(2.0 / 3.0),
                                Expr::pow(Expr::Var(var.to_string()), Expr::num(1.5)),
                            )
                            .simplify(),
                        ),
                        _ => None,
                    };
                }
            }
            None
        }
        _ => None,
    }
}

pub fn eval_limit_side(expr: &Expr, var: &str, target: f64, dir: f64) -> Option<f64> {
    let offsets = [1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7];
    let samples: Vec<f64> = offsets
        .iter()
        .map(|h| expr.eval(var, target + dir * h, 0.0))
        .collect();
    let last = *samples.last()?;
    let prev = samples[samples.len() - 2];

    if !last.is_finite() || !prev.is_finite() {
        if samples.iter().all(|v| v.is_finite() && v.abs() > 1e4) {
            return Some(if last > 0.0 {
                f64::INFINITY
            } else {
                f64::NEG_INFINITY
            });
        }
        return None;
    }

    if last.abs() > 1e6 && last.abs() > prev.abs() * 5.0 {
        return Some(if last > 0.0 {
            f64::INFINITY
        } else {
            f64::NEG_INFINITY
        });
    }

    if (last - prev).abs() < 1e-3 {
        return Some(if last.abs() < 1e-9 { 0.0 } else { last });
    }
    None
}
