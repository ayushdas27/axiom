use std::fmt;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum FnKind {
    Sin,
    Cos,
    Tan,
    Sec,
    Csc,
    Cot,
    Asin,
    Acos,
    Atan,
    Asec,
    Acsc,
    Acot,
    Sinh,
    Cosh,
    Tanh,
    Sech,
    Csch,
    Coth,
    Asinh,
    Acosh,
    Atanh,
    Ln,
    Log10,
    Log2,
    Exp,
    Sqrt,
    Cbrt,
    Abs,
    Floor,
    Ceil,
    Round,
    Trunc,
    Frac,
    Sign,
    Gamma,
    Fact,
    Erf,
    Sinc,
    Heaviside,
}

fn gamma_lanczos(z: f64) -> f64 {
    if !z.is_finite() {
        return f64::NAN;
    }
    if z < 0.5 {
        let s = (std::f64::consts::PI * z).sin();
        if s.abs() < 1e-15 {
            return f64::NAN;
        }
        return std::f64::consts::PI / (s * gamma_lanczos(1.0 - z));
    }
    let z = z - 1.0;
    const P: [f64; 9] = [
        0.99999999999980993,
        676.5203681218851,
        -1259.1392167224028,
        771.32342877765313,
        -176.61502916214059,
        12.507343278686905,
        -0.13857109526572012,
        9.9843695780195716e-6,
        1.5056327351493116e-7,
    ];
    let mut x = P[0];
    for (i, &c) in P.iter().enumerate().skip(1) {
        x += c / (z + i as f64);
    }
    let t = z + 7.5;
    (2.0 * std::f64::consts::PI).sqrt() * t.powf(z + 0.5) * (-t).exp() * x
}

fn erf_approx(x: f64) -> f64 {
    let sign = if x < 0.0 { -1.0 } else { 1.0 };
    let ax = x.abs();
    let t = 1.0 / (1.0 + 0.3275911 * ax);
    let y = 1.0
        - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t
            + 0.254829592)
            * t
            * (-ax * ax).exp();
    sign * y
}

impl FnKind {
    pub fn from_name(name: &str) -> Option<Self> {
        match name {
            "sin" => Some(Self::Sin),
            "cos" => Some(Self::Cos),
            "tan" => Some(Self::Tan),
            "sec" => Some(Self::Sec),
            "csc" => Some(Self::Csc),
            "cot" => Some(Self::Cot),
            "asin" | "arcsin" => Some(Self::Asin),
            "acos" | "arccos" => Some(Self::Acos),
            "atan" | "arctan" => Some(Self::Atan),
            "asec" | "arcsec" => Some(Self::Asec),
            "acsc" | "arccsc" => Some(Self::Acsc),
            "acot" | "arccot" => Some(Self::Acot),
            "sinh" => Some(Self::Sinh),
            "cosh" => Some(Self::Cosh),
            "tanh" => Some(Self::Tanh),
            "sech" => Some(Self::Sech),
            "csch" => Some(Self::Csch),
            "coth" => Some(Self::Coth),
            "asinh" | "arcsinh" => Some(Self::Asinh),
            "acosh" | "arccosh" => Some(Self::Acosh),
            "atanh" | "arctanh" => Some(Self::Atanh),
            "ln" => Some(Self::Ln),
            "log" | "log10" => Some(Self::Log10),
            "log2" => Some(Self::Log2),
            "exp" => Some(Self::Exp),
            "sqrt" => Some(Self::Sqrt),
            "cbrt" => Some(Self::Cbrt),
            "abs" => Some(Self::Abs),
            "floor" => Some(Self::Floor),
            "ceil" => Some(Self::Ceil),
            "round" => Some(Self::Round),
            "trunc" => Some(Self::Trunc),
            "frac" => Some(Self::Frac),
            "sign" | "sgn" => Some(Self::Sign),
            "gamma" => Some(Self::Gamma),
            "fact" | "factorial" => Some(Self::Fact),
            "erf" => Some(Self::Erf),
            "sinc" => Some(Self::Sinc),
            "heaviside" | "step" | "u" => Some(Self::Heaviside),
            _ => None,
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Sin => "sin",
            Self::Cos => "cos",
            Self::Tan => "tan",
            Self::Sec => "sec",
            Self::Csc => "csc",
            Self::Cot => "cot",
            Self::Asin => "asin",
            Self::Acos => "acos",
            Self::Atan => "atan",
            Self::Asec => "asec",
            Self::Acsc => "acsc",
            Self::Acot => "acot",
            Self::Sinh => "sinh",
            Self::Cosh => "cosh",
            Self::Tanh => "tanh",
            Self::Sech => "sech",
            Self::Csch => "csch",
            Self::Coth => "coth",
            Self::Asinh => "asinh",
            Self::Acosh => "acosh",
            Self::Atanh => "atanh",
            Self::Ln => "ln",
            Self::Log10 => "log",
            Self::Log2 => "log2",
            Self::Exp => "exp",
            Self::Sqrt => "sqrt",
            Self::Cbrt => "cbrt",
            Self::Abs => "abs",
            Self::Floor => "floor",
            Self::Ceil => "ceil",
            Self::Round => "round",
            Self::Trunc => "trunc",
            Self::Frac => "frac",
            Self::Sign => "sign",
            Self::Gamma => "gamma",
            Self::Fact => "factorial",
            Self::Erf => "erf",
            Self::Sinc => "sinc",
            Self::Heaviside => "heaviside",
        }
    }

    pub fn eval(self, v: f64) -> f64 {
        match self {
            Self::Sin => v.sin(),
            Self::Cos => v.cos(),
            Self::Tan => v.tan(),
            Self::Sec => 1.0 / v.cos(),
            Self::Csc => 1.0 / v.sin(),
            Self::Cot => v.cos() / v.sin(),
            Self::Asin => v.asin(),
            Self::Acos => v.acos(),
            Self::Atan => v.atan(),
            Self::Asec => (1.0 / v).acos(),
            Self::Acsc => (1.0 / v).asin(),
            Self::Acot => (std::f64::consts::FRAC_PI_2) - v.atan(),
            Self::Sinh => v.sinh(),
            Self::Cosh => v.cosh(),
            Self::Tanh => v.tanh(),
            Self::Sech => 1.0 / v.cosh(),
            Self::Csch => 1.0 / v.sinh(),
            Self::Coth => v.cosh() / v.sinh(),
            Self::Asinh => v.asinh(),
            Self::Acosh => v.acosh(),
            Self::Atanh => v.atanh(),
            Self::Ln => v.ln(),
            Self::Log10 => v.log10(),
            Self::Log2 => v.log2(),
            Self::Exp => v.exp(),
            Self::Sqrt => v.sqrt(),
            Self::Cbrt => v.cbrt(),
            Self::Abs => v.abs(),
            Self::Floor => v.floor(),
            Self::Ceil => v.ceil(),
            Self::Round => v.round(),
            Self::Trunc => v.trunc(),
            Self::Frac => v.fract(),
            Self::Sign => {
                if v > 0.0 {
                    1.0
                } else if v < 0.0 {
                    -1.0
                } else if v == 0.0 {
                    0.0
                } else {
                    f64::NAN
                }
            }
            Self::Gamma => gamma_lanczos(v),
            Self::Fact => gamma_lanczos(v + 1.0),
            Self::Erf => erf_approx(v),
            Self::Sinc => {
                if v.abs() < 1e-8 {
                    1.0 - v * v / 6.0
                } else {
                    v.sin() / v
                }
            }
            Self::Heaviside => {
                if v > 0.0 {
                    1.0
                } else if v < 0.0 {
                    0.0
                } else {
                    0.5
                }
            }
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum Expr {
    Num(f64),
    Var(String),
    Neg(Box<Expr>),
    Add(Box<Expr>, Box<Expr>),
    Sub(Box<Expr>, Box<Expr>),
    Mul(Box<Expr>, Box<Expr>),
    Div(Box<Expr>, Box<Expr>),
    Mod(Box<Expr>, Box<Expr>),
    Pow(Box<Expr>, Box<Expr>),
    Call(FnKind, Box<Expr>),
    LogBase(Box<Expr>, Box<Expr>),
    Min(Box<Expr>, Box<Expr>),
    Max(Box<Expr>, Box<Expr>),
    Hypot(Box<Expr>, Box<Expr>),
    Atan2(Box<Expr>, Box<Expr>),
}

impl Expr {
    pub fn num(v: f64) -> Self {
        Self::Num(v)
    }

    pub fn add(a: Expr, b: Expr) -> Self {
        Self::Add(Box::new(a), Box::new(b))
    }

    pub fn sub(a: Expr, b: Expr) -> Self {
        Self::Sub(Box::new(a), Box::new(b))
    }

    pub fn mul(a: Expr, b: Expr) -> Self {
        Self::Mul(Box::new(a), Box::new(b))
    }

    pub fn div(a: Expr, b: Expr) -> Self {
        Self::Div(Box::new(a), Box::new(b))
    }

    pub fn rem(a: Expr, b: Expr) -> Self {
        Self::Mod(Box::new(a), Box::new(b))
    }

    pub fn pow(a: Expr, b: Expr) -> Self {
        Self::Pow(Box::new(a), Box::new(b))
    }

    pub fn neg(a: Expr) -> Self {
        Self::Neg(Box::new(a))
    }

    pub fn call(f: FnKind, a: Expr) -> Self {
        Self::Call(f, Box::new(a))
    }

    pub fn contains_var(&self, target: &str) -> bool {
        match self {
            Self::Num(_) => false,
            Self::Var(v) => v == target,
            Self::Neg(a) | Self::Call(_, a) => a.contains_var(target),
            Self::Add(a, b)
            | Self::Sub(a, b)
            | Self::Mul(a, b)
            | Self::Div(a, b)
            | Self::Mod(a, b)
            | Self::Pow(a, b)
            | Self::LogBase(a, b)
            | Self::Min(a, b)
            | Self::Max(a, b)
            | Self::Hypot(a, b)
            | Self::Atan2(a, b) => a.contains_var(target) || b.contains_var(target),
        }
    }

    pub fn eval(&self, primary_var: &str, x: f64, y: f64) -> f64 {
        match self {
            Self::Num(v) => *v,
            Self::Var(name) => {
                if name == primary_var {
                    x
                } else if name == "y" {
                    y
                } else if name == "x" {
                    x
                } else if name == "t" || name == "theta" || name == "n" {
                    x
                } else if name == "pi" {
                    std::f64::consts::PI
                } else if name == "e" {
                    std::f64::consts::E
                } else if name == "tau" {
                    std::f64::consts::TAU
                } else if name == "phi" {
                    1.618033988749895
                } else {
                    f64::NAN
                }
            }
            Self::Neg(a) => -a.eval(primary_var, x, y),
            Self::Add(a, b) => a.eval(primary_var, x, y) + b.eval(primary_var, x, y),
            Self::Sub(a, b) => a.eval(primary_var, x, y) - b.eval(primary_var, x, y),
            Self::Mul(a, b) => a.eval(primary_var, x, y) * b.eval(primary_var, x, y),
            Self::Div(a, b) => a.eval(primary_var, x, y) / b.eval(primary_var, x, y),
            Self::Mod(a, b) => {
                let av = a.eval(primary_var, x, y);
                let bv = b.eval(primary_var, x, y);
                ((av % bv) + bv) % bv
            }
            Self::Pow(a, b) => {
                let base = a.eval(primary_var, x, y);
                let exp = b.eval(primary_var, x, y);
                if base < 0.0 && exp.fract() != 0.0 {
                    let inv = 1.0 / exp;
                    if inv.fract().abs() < 1e-9 && (inv.round() as i64).abs() % 2 == 1 {
                        return -((-base).powf(exp));
                    }
                }
                base.powf(exp)
            }
            Self::Call(f, a) => f.eval(a.eval(primary_var, x, y)),
            Self::LogBase(a, b) => {
                let av = a.eval(primary_var, x, y);
                let bv = b.eval(primary_var, x, y);
                av.ln() / bv.ln()
            }
            Self::Min(a, b) => a.eval(primary_var, x, y).min(b.eval(primary_var, x, y)),
            Self::Max(a, b) => a.eval(primary_var, x, y).max(b.eval(primary_var, x, y)),
            Self::Hypot(a, b) => a.eval(primary_var, x, y).hypot(b.eval(primary_var, x, y)),
            Self::Atan2(a, b) => a.eval(primary_var, x, y).atan2(b.eval(primary_var, x, y)),
        }
    }

    pub fn diff(&self, var: &str) -> Expr {
        match self {
            Self::Num(_) => Expr::num(0.0),
            Self::Var(name) => {
                if name == var {
                    Expr::num(1.0)
                } else {
                    Expr::num(0.0)
                }
            }
            Self::Neg(a) => Expr::neg(a.diff(var)),
            Self::Add(a, b) => Expr::add(a.diff(var), b.diff(var)),
            Self::Sub(a, b) => Expr::sub(a.diff(var), b.diff(var)),
            Self::Mul(a, b) => Expr::add(
                Expr::mul(a.diff(var), (**b).clone()),
                Expr::mul((**a).clone(), b.diff(var)),
            ),
            Self::Div(a, b) => Expr::div(
                Expr::sub(
                    Expr::mul(a.diff(var), (**b).clone()),
                    Expr::mul((**a).clone(), b.diff(var)),
                ),
                Expr::pow((**b).clone(), Expr::num(2.0)),
            ),
            Self::Mod(a, _) => a.diff(var),
            Self::Pow(u, v) => {
                let u_has = u.contains_var(var);
                let v_has = v.contains_var(var);
                if !u_has && !v_has {
                    Expr::num(0.0)
                } else if u_has && !v_has {
                    Expr::mul(
                        Expr::mul(
                            (**v).clone(),
                            Expr::pow((**u).clone(), Expr::sub((**v).clone(), Expr::num(1.0))),
                        ),
                        u.diff(var),
                    )
                } else if !u_has && v_has {
                    Expr::mul(
                        Expr::mul(
                            Expr::pow((**u).clone(), (**v).clone()),
                            Expr::call(FnKind::Ln, (**u).clone()),
                        ),
                        v.diff(var),
                    )
                } else {
                    Expr::mul(
                        Expr::pow((**u).clone(), (**v).clone()),
                        Expr::add(
                            Expr::mul(v.diff(var), Expr::call(FnKind::Ln, (**u).clone())),
                            Expr::div(
                                Expr::mul((**v).clone(), u.diff(var)),
                                (**u).clone(),
                            ),
                        ),
                    )
                }
            }
            Self::Call(f, u) => {
                let du = u.diff(var);
                let u_expr = (**u).clone();
                let outer = match f {
                    FnKind::Sin => Expr::call(FnKind::Cos, u_expr),
                    FnKind::Cos => Expr::neg(Expr::call(FnKind::Sin, u_expr)),
                    FnKind::Tan => Expr::pow(Expr::call(FnKind::Sec, u_expr), Expr::num(2.0)),
                    FnKind::Sec => Expr::mul(
                        Expr::call(FnKind::Sec, u_expr.clone()),
                        Expr::call(FnKind::Tan, u_expr),
                    ),
                    FnKind::Csc => Expr::neg(Expr::mul(
                        Expr::call(FnKind::Csc, u_expr.clone()),
                        Expr::call(FnKind::Cot, u_expr),
                    )),
                    FnKind::Cot => {
                        Expr::neg(Expr::pow(Expr::call(FnKind::Csc, u_expr), Expr::num(2.0)))
                    }
                    FnKind::Asin => Expr::div(
                        Expr::num(1.0),
                        Expr::call(
                            FnKind::Sqrt,
                            Expr::sub(Expr::num(1.0), Expr::pow(u_expr, Expr::num(2.0))),
                        ),
                    ),
                    FnKind::Acos => Expr::neg(Expr::div(
                        Expr::num(1.0),
                        Expr::call(
                            FnKind::Sqrt,
                            Expr::sub(Expr::num(1.0), Expr::pow(u_expr, Expr::num(2.0))),
                        ),
                    )),
                    FnKind::Atan => Expr::div(
                        Expr::num(1.0),
                        Expr::add(Expr::num(1.0), Expr::pow(u_expr, Expr::num(2.0))),
                    ),
                    FnKind::Sinh => Expr::call(FnKind::Cosh, u_expr),
                    FnKind::Cosh => Expr::call(FnKind::Sinh, u_expr),
                    FnKind::Tanh => Expr::sub(
                        Expr::num(1.0),
                        Expr::pow(Expr::call(FnKind::Tanh, u_expr), Expr::num(2.0)),
                    ),
                    FnKind::Asinh => Expr::div(
                        Expr::num(1.0),
                        Expr::call(
                            FnKind::Sqrt,
                            Expr::add(Expr::pow(u_expr, Expr::num(2.0)), Expr::num(1.0)),
                        ),
                    ),
                    FnKind::Acosh => Expr::div(
                        Expr::num(1.0),
                        Expr::call(
                            FnKind::Sqrt,
                            Expr::sub(Expr::pow(u_expr, Expr::num(2.0)), Expr::num(1.0)),
                        ),
                    ),
                    FnKind::Atanh => Expr::div(
                        Expr::num(1.0),
                        Expr::sub(Expr::num(1.0), Expr::pow(u_expr, Expr::num(2.0))),
                    ),
                    FnKind::Ln => Expr::div(Expr::num(1.0), u_expr),
                    FnKind::Log10 => Expr::div(
                        Expr::num(1.0),
                        Expr::mul(u_expr, Expr::num(std::f64::consts::LN_10)),
                    ),
                    FnKind::Log2 => Expr::div(
                        Expr::num(1.0),
                        Expr::mul(u_expr, Expr::num(std::f64::consts::LN_2)),
                    ),
                    FnKind::Exp => Expr::call(FnKind::Exp, u_expr),
                    FnKind::Sqrt => Expr::div(
                        Expr::num(1.0),
                        Expr::mul(Expr::num(2.0), Expr::call(FnKind::Sqrt, u_expr)),
                    ),
                    FnKind::Cbrt => Expr::div(
                        Expr::num(1.0),
                        Expr::mul(
                            Expr::num(3.0),
                            Expr::pow(u_expr, Expr::num(2.0 / 3.0)),
                        ),
                    ),
                    FnKind::Abs => Expr::div(u_expr.clone(), Expr::call(FnKind::Abs, u_expr)),
                    FnKind::Erf => Expr::mul(
                        Expr::num(2.0 / std::f64::consts::PI.sqrt()),
                        Expr::call(FnKind::Exp, Expr::neg(Expr::pow(u_expr, Expr::num(2.0)))),
                    ),
                    _ => Expr::num(0.0),
                };
                Expr::mul(outer, du)
            }
            Self::LogBase(u, base) => {
                if !base.contains_var(var) {
                    Expr::div(
                        u.diff(var),
                        Expr::mul((**u).clone(), Expr::call(FnKind::Ln, (**base).clone())),
                    )
                } else {
                    Expr::div(
                        Expr::call(FnKind::Ln, (**u).clone()),
                        Expr::call(FnKind::Ln, (**base).clone()),
                    )
                    .diff(var)
                }
            }
            _ => Expr::num(0.0),
        }
    }

    pub fn simplify(&self) -> Expr {
        match self {
            Self::Num(v) => Self::Num(*v),
            Self::Var(s) => Self::Var(s.clone()),
            Self::Neg(a) => {
                let sa = a.simplify();
                match sa {
                    Self::Num(v) => Self::Num(if v == 0.0 { 0.0 } else { -v }),
                    Self::Neg(inner) => *inner,
                    other => Self::Neg(Box::new(other)),
                }
            }
            Self::Add(a, b) => {
                let sa = a.simplify();
                let sb = b.simplify();
                match (sa, sb) {
                    (Self::Num(x), Self::Num(y)) => Self::Num(x + y),
                    (Self::Num(0.0), r) => r,
                    (l, Self::Num(0.0)) => l,
                    (l, Self::Neg(r)) => Self::sub(l, *r).simplify(),
                    (l, r) => Self::add(l, r),
                }
            }
            Self::Sub(a, b) => {
                let sa = a.simplify();
                let sb = b.simplify();
                match (sa, sb) {
                    (Self::Num(x), Self::Num(y)) => Self::Num(x - y),
                    (l, Self::Num(0.0)) => l,
                    (Self::Num(0.0), r) => Self::neg(r).simplify(),
                    (l, Self::Neg(r)) => Self::add(l, *r).simplify(),
                    (l, r) if l == r => Self::Num(0.0),
                    (l, r) => Self::sub(l, r),
                }
            }
            Self::Mul(a, b) => {
                let sa = a.simplify();
                let sb = b.simplify();
                match (sa, sb) {
                    (Self::Num(x), Self::Num(y)) => Self::Num(x * y),
                    (Self::Num(0.0), _) | (_, Self::Num(0.0)) => Self::Num(0.0),
                    (Self::Num(1.0), r) => r,
                    (l, Self::Num(1.0)) => l,
                    (Self::Num(-1.0), r) => Self::neg(r).simplify(),
                    (l, Self::Num(-1.0)) => Self::neg(l).simplify(),
                    (Self::Num(c1), Self::Mul(l2, r2)) => {
                        if let Self::Num(c2) = *l2 {
                            Self::mul(Self::Num(c1 * c2), *r2).simplify()
                        } else {
                            Self::mul(Self::Num(c1), Self::Mul(l2, r2))
                        }
                    }
                    (l, Self::Num(c)) => Self::mul(Self::Num(c), l).simplify(),
                    (l, r) => Self::mul(l, r),
                }
            }
            Self::Div(a, b) => {
                let sa = a.simplify();
                let sb = b.simplify();
                match (sa, sb) {
                    (Self::Num(0.0), _) => Self::Num(0.0),
                    (l, Self::Num(1.0)) => l,
                    (l, Self::Num(-1.0)) => Self::neg(l).simplify(),
                    (Self::Num(x), Self::Num(y)) if y != 0.0 => Self::Num(x / y),
                    (l, r) => Self::div(l, r),
                }
            }
            Self::Mod(a, b) => Self::rem(a.simplify(), b.simplify()),
            Self::Pow(a, b) => {
                let sa = a.simplify();
                let sb = b.simplify();
                match (sa, sb) {
                    (_, Self::Num(0.0)) => Self::Num(1.0),
                    (l, Self::Num(1.0)) => l,
                    (Self::Num(0.0), _) => Self::Num(0.0),
                    (Self::Num(1.0), _) => Self::Num(1.0),
                    (Self::Num(x), Self::Num(y)) => Self::Num(x.powf(y)),
                    (l, r) => Self::pow(l, r),
                }
            }
            Self::Call(f, a) => Self::call(*f, a.simplify()),
            Self::LogBase(a, b) => Self::LogBase(Box::new(a.simplify()), Box::new(b.simplify())),
            Self::Min(a, b) => Self::Min(Box::new(a.simplify()), Box::new(b.simplify())),
            Self::Max(a, b) => Self::Max(Box::new(a.simplify()), Box::new(b.simplify())),
            Self::Hypot(a, b) => Self::Hypot(Box::new(a.simplify()), Box::new(b.simplify())),
            Self::Atan2(a, b) => Self::Atan2(Box::new(a.simplify()), Box::new(b.simplify())),
        }
    }

    fn precedence(&self) -> u8 {
        match self {
            Self::Add(_, _) | Self::Sub(_, _) => 1,
            Self::Mul(_, _) | Self::Div(_, _) | Self::Mod(_, _) => 2,
            Self::Neg(_) => 3,
            Self::Pow(_, _) => 4,
            _ => 5,
        }
    }
}

fn fmt_num(v: f64) -> String {
    if (v - v.round()).abs() < 1e-11 && v.abs() < 1e12 {
        format!("{}", v.round() as i64)
    } else {
        let s = format!("{:.6}", v);
        s.trim_end_matches('0').trim_end_matches('.').to_string()
    }
}

impl fmt::Display for Expr {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Num(v) => write!(f, "{}", fmt_num(*v)),
            Self::Var(name) => write!(f, "{}", name),
            Self::Neg(a) => {
                if a.precedence() < 3 {
                    write!(f, "-({})", a)
                } else {
                    write!(f, "-{}", a)
                }
            }
            Self::Add(a, b) => write!(f, "{} + {}", a, b),
            Self::Sub(a, b) => {
                if b.precedence() <= 1 {
                    write!(f, "{} - ({})", a, b)
                } else {
                    write!(f, "{} - {}", a, b)
                }
            }
            Self::Mul(a, b) => {
                let left = if a.precedence() < 2 {
                    format!("({})", a)
                } else {
                    format!("{}", a)
                };
                let right = if b.precedence() < 2 {
                    format!("({})", b)
                } else {
                    format!("{}", b)
                };
                write!(f, "{} * {}", left, right)
            }
            Self::Div(a, b) => {
                let left = if a.precedence() < 2 {
                    format!("({})", a)
                } else {
                    format!("{}", a)
                };
                let right = if b.precedence() <= 2 {
                    format!("({})", b)
                } else {
                    format!("{}", b)
                };
                write!(f, "{} / {}", left, right)
            }
            Self::Mod(a, b) => write!(f, "({} mod {})", a, b),
            Self::Pow(a, b) => {
                let left = if a.precedence() <= 4 {
                    format!("({})", a)
                } else {
                    format!("{}", a)
                };
                let right = if b.precedence() < 4 {
                    format!("({})", b)
                } else {
                    format!("{}", b)
                };
                write!(f, "{}^{}", left, right)
            }
            Self::Call(func, a) => write!(f, "{}({})", func.name(), a),
            Self::LogBase(a, b) => write!(f, "log({}, {})", a, b),
            Self::Min(a, b) => write!(f, "min({}, {})", a, b),
            Self::Max(a, b) => write!(f, "max({}, {})", a, b),
            Self::Hypot(a, b) => write!(f, "hypot({}, {})", a, b),
            Self::Atan2(a, b) => write!(f, "atan2({}, {})", a, b),
        }
    }
}
