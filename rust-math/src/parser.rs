use crate::ast::{Expr, FnKind};

#[derive(Debug, Clone, PartialEq)]
enum Token {
    Num(f64),
    Ident(String),
    Plus,
    Minus,
    Star,
    Slash,
    Percent,
    Caret,
    Bang,
    LParen,
    RParen,
    Comma,
    Bar,
}

#[derive(Debug, Clone)]
pub struct ParsedEquation {
    pub expr: Expr,
    pub display: String,
    pub is_implicit: bool,
}

/// Maps Unicode Mathematical Alphanumeric Symbols (e.g. 𝑥, 𝑦, 𝒂, 𝐁, 𝟎) and
/// common math symbols to clean ASCII equivalents.
fn normalize_unicode_math(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        let code = ch as u32;
        // Mathematical Bold / Italic / Bold-Italic / Script / Fraktur / Sans / Mono A-Z, a-z
        if (0x1D400..=0x1D6A3).contains(&code) {
            let offset = code - 0x1D400;
            let in_block = offset % 52;
            if in_block < 26 {
                out.push((b'A' + in_block as u8) as char);
            } else {
                out.push((b'a' + (in_block - 26) as u8) as char);
            }
            continue;
        }
        // Mathematical Digits (Bold, Double-struck, Sans, Sans-Bold, Monospace)
        if (0x1D7CE..=0x1D7FF).contains(&code) {
            let digit = (code - 0x1D7CE) % 10;
            out.push((b'0' + digit as u8) as char);
            continue;
        }
        // Letterlike symbols
        match ch {
            '\u{210E}' => out.push('h'), // Planck constant ℎ
            '\u{2107}' | '\u{212F}' => out.push('e'), // ℯ
            '\u{2113}' => out.push('l'), // ℓ
            '\u{211D}' => out.push('R'),
            '−' | '–' | '—' => out.push('-'),
            '·' | '•' | '×' | '∗' => out.push('*'),
            '÷' | '⁄' => out.push('/'),
            '²' => out.push_str("^2"),
            '³' => out.push_str("^3"),
            '⁴' => out.push_str("^4"),
            '⁵' => out.push_str("^5"),
            '⁶' => out.push_str("^6"),
            '⁷' => out.push_str("^7"),
            '⁸' => out.push_str("^8"),
            '⁹' => out.push_str("^9"),
            '⁰' => out.push_str("^0"),
            '¹' => out.push_str("^1"),
            'π' | '𝜋' => out.push_str(" pi "),
            'θ' | '𝜃' => out.push_str(" theta "),
            'τ' | '𝜏' => out.push_str(" tau "),
            'φ' | 'ϕ' | '𝜑' => out.push_str(" phi "),
            'α' | '𝛼' => out.push_str(" alpha "),
            'β' | '𝛽' => out.push_str(" beta "),
            'γ' | '𝛾' => out.push_str(" gamma "),
            'δ' | '𝛿' => out.push_str(" delta "),
            'λ' | '𝜆' => out.push_str(" lambda "),
            'μ' | '𝜇' => out.push_str(" mu "),
            'ω' | '𝜔' => out.push_str(" omega "),
            'σ' | '𝜎' => out.push_str(" sigma "),
            'ψ' | '𝜓' => out.push_str(" psi "),
            '∞' => out.push_str(" Infinity "),
            '√' => out.push_str(" sqrt "),
            '∛' => out.push_str(" cbrt "),
            _ => out.push(ch),
        }
    }
    out
}

fn replace_braced_cmd(
    input: &str,
    cmd: &str,
    arg_count: usize,
    format_fn: fn(&[String]) -> String,
) -> String {
    let mut out = input.to_string();
    let token = format!("\\{}", cmd);
    let mut guard = 0;

    while let Some(idx) = out.find(&token) {
        if guard > 64 {
            break;
        }
        guard += 1;
        let after = idx + token.len();
        if let Some(next_ch) = out[after..].chars().next() {
            if next_ch.is_ascii_alphabetic() {
                break;
            }
        }

        let bytes = out.as_bytes();
        let mut cursor = after;
        let mut args: Vec<String> = Vec::with_capacity(arg_count);
        let mut valid = true;

        for _ in 0..arg_count {
            while cursor < bytes.len() && bytes[cursor] == b' ' {
                cursor += 1;
            }
            if cursor < bytes.len() && bytes[cursor] == b'{' {
                let mut depth = 0usize;
                let start = cursor + 1;
                while cursor < bytes.len() {
                    if bytes[cursor] == b'{' {
                        depth += 1;
                    } else if bytes[cursor] == b'}' {
                        depth -= 1;
                        if depth == 0 {
                            args.push(out[start..cursor].to_string());
                            cursor += 1;
                            break;
                        }
                    }
                    cursor += 1;
                }
                if depth != 0 {
                    valid = false;
                    break;
                }
            } else if cursor < bytes.len() {
                let ch_len = out[cursor..].chars().next().map(|c| c.len_utf8()).unwrap_or(1);
                args.push(out[cursor..cursor + ch_len].to_string());
                cursor += ch_len;
            } else {
                valid = false;
                break;
            }
        }

        if !valid {
            break;
        }
        let replacement = format_fn(&args);
        out = format!("{}{}{}", &out[..idx], replacement, &out[cursor..]);
    }
    out
}

pub fn normalize_latex(raw: &str) -> String {
    let mut s = normalize_unicode_math(raw.trim());

    for pat in [
        "\\placeholder{}",
        "\\left",
        "\\right",
        "\\,",
        "\\:",
        "\\;",
        "\\!",
        "\\quad",
        "\\qquad",
    ] {
        s = s.replace(pat, " ");
    }

    s = replace_braced_cmd(&s, "operatorname", 1, |a| format!(" {} ", a[0]));
    s = replace_braced_cmd(&s, "mathrm", 1, |a| format!(" {} ", a[0]));
    s = replace_braced_cmd(&s, "text", 1, |a| format!(" {} ", a[0]));

    s = replace_braced_cmd(&s, "dfrac", 2, |a| format!("(({})/({}))", a[0], a[1]));
    s = replace_braced_cmd(&s, "tfrac", 2, |a| format!("(({})/({}))", a[0], a[1]));
    s = replace_braced_cmd(&s, "frac", 2, |a| format!("(({})/({}))", a[0], a[1]));

    while let Some(idx) = s.find("\\sqrt[") {
        if let Some(close_br) = s[idx + 6..].find(']') {
            let n_str = &s[idx + 6..idx + 6 + close_br];
            let rest = &s[idx + 6 + close_br + 1..].trim_start();
            if rest.starts_with('{') {
                let mut depth = 0usize;
                let mut end = 0usize;
                for (i, ch) in rest.char_indices() {
                    if ch == '{' {
                        depth += 1;
                    } else if ch == '}' {
                        depth -= 1;
                        if depth == 0 {
                            end = i;
                            break;
                        }
                    }
                }
                if depth == 0 && end > 0 {
                    let inner = &rest[1..end];
                    let total_consumed = s.len() - rest.len() + end + 1 - idx;
                    let rep = format!("(({})^(1/({})))", inner, n_str);
                    s = format!("{}{}{}", &s[..idx], rep, &s[idx + total_consumed..]);
                    continue;
                }
            }
        }
        break;
    }
    s = replace_braced_cmd(&s, "sqrt", 1, |a| format!("sqrt({})", a[0]));

    while let Some(idx) = s.find("\\log_") {
        let after = &s[idx + 5..];
        let (base, rem) = if after.starts_with('{') {
            if let Some(end) = after.find('}') {
                (after[1..end].to_string(), &after[end + 1..])
            } else {
                break;
            }
        } else if let Some(ch) = after.chars().next() {
            (ch.to_string(), &after[ch.len_utf8()..])
        } else {
            break;
        };
        let rem_trim = rem.trim_start();
        if rem_trim.starts_with('(') {
            let mut depth = 0usize;
            let mut end = 0usize;
            for (i, ch) in rem_trim.char_indices() {
                if ch == '(' {
                    depth += 1;
                } else if ch == ')' {
                    depth -= 1;
                    if depth == 0 {
                        end = i;
                        break;
                    }
                }
            }
            if depth == 0 && end > 0 {
                let arg = &rem_trim[1..end];
                let consumed = s.len() - rem_trim.len() + end + 1 - idx;
                let rep = format!("log({}, {})", arg, base);
                s = format!("{}{}{}", &s[..idx], rep, &s[idx + consumed..]);
                continue;
            }
        }
        break;
    }

    let replacements: &[(&str, &str)] = &[
        ("\\cdot", "*"),
        ("\\times", "*"),
        ("\\div", "/"),
        ("\\pi", " pi "),
        ("\\theta", " theta "),
        ("\\alpha", " alpha "),
        ("\\beta", " beta "),
        ("\\gamma", " gamma "),
        ("\\delta", " delta "),
        ("\\lambda", " lambda "),
        ("\\mu", " mu "),
        ("\\omega", " omega "),
        ("\\sigma", " sigma "),
        ("\\phi", " phi "),
        ("\\psi", " psi "),
        ("\\tau", " tau "),
        ("\\infty", " Infinity "),
        ("\\arcsinh", " asinh "),
        ("\\arccosh", " acosh "),
        ("\\arctanh", " atanh "),
        ("\\arcsin", " asin "),
        ("\\arccos", " acos "),
        ("\\arctan", " atan "),
        ("\\arcsec", " asec "),
        ("\\arccsc", " acsc "),
        ("\\arccot", " acot "),
        ("\\sinh", " sinh "),
        ("\\cosh", " cosh "),
        ("\\tanh", " tanh "),
        ("\\sech", " sech "),
        ("\\csch", " csch "),
        ("\\coth", " coth "),
        ("\\sin", " sin "),
        ("\\cos", " cos "),
        ("\\tan", " tan "),
        ("\\sec", " sec "),
        ("\\csc", " csc "),
        ("\\cot", " cot "),
        ("\\ln", " ln "),
        ("\\log", " log "),
        ("\\exp", " exp "),
        ("\\abs", " abs "),
        ("\\cbrt", " cbrt "),
        ("\\floor", " floor "),
        ("\\ceil", " ceil "),
        ("\\round", " round "),
        ("\\sign", " sign "),
        ("\\erf", " erf "),
        ("\\sinc", " sinc "),
        ("\\Gamma", " gamma "),
    ];

    for (from, to) in replacements {
        s = s.replace(from, to);
    }

    s = s.replace('{', "(").replace('}', ")");
    s
}

fn is_two_arg_fn(name: &str) -> bool {
    matches!(name, "min" | "max" | "hypot" | "atan2" | "log" | "mod")
}

fn is_known_ident(name: &str) -> bool {
    FnKind::from_name(name).is_some()
        || is_two_arg_fn(name)
        || matches!(
            name,
            "pi" | "theta"
                | "alpha"
                | "beta"
                | "gamma"
                | "delta"
                | "lambda"
                | "mu"
                | "omega"
                | "sigma"
                | "phi"
                | "psi"
                | "tau"
                | "Infinity"
        )
}

fn tokenize(input: &str) -> Result<Vec<Token>, String> {
    let mut raw_tokens: Vec<Token> = Vec::new();
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;

    while i < chars.len() {
        let ch = chars[i];
        if ch.is_whitespace() {
            i += 1;
            continue;
        }
        if ch.is_ascii_digit() || ch == '.' {
            let start = i;
            let mut seen_dot = ch == '.';
            i += 1;
            while i < chars.len() {
                let c = chars[i];
                if c.is_ascii_digit() {
                    i += 1;
                } else if c == '.' && !seen_dot {
                    seen_dot = true;
                    i += 1;
                } else {
                    break;
                }
            }
            if i < chars.len() && (chars[i] == 'e' || chars[i] == 'E') {
                let next_is_exp = i + 1 < chars.len()
                    && (chars[i + 1].is_ascii_digit()
                        || ((chars[i + 1] == '+' || chars[i + 1] == '-')
                            && i + 2 < chars.len()
                            && chars[i + 2].is_ascii_digit()));
                if next_is_exp {
                    i += 1;
                    if chars[i] == '+' || chars[i] == '-' {
                        i += 1;
                    }
                    while i < chars.len() && chars[i].is_ascii_digit() {
                        i += 1;
                    }
                }
            }
            let num_str: String = chars[start..i].iter().collect();
            let val: f64 = num_str
                .parse()
                .map_err(|_| format!("Invalid number '{}'", num_str))?;
            raw_tokens.push(Token::Num(val));
            continue;
        }

        if ch.is_ascii_alphabetic() || ch == '_' {
            let start = i;
            i += 1;
            while i < chars.len() && (chars[i].is_ascii_alphanumeric() || chars[i] == '_') {
                i += 1;
            }
            let ident: String = chars[start..i].iter().collect();
            if is_known_ident(&ident) || ident.len() == 1 {
                raw_tokens.push(Token::Ident(ident));
            } else {
                for c in ident.chars() {
                    raw_tokens.push(Token::Ident(c.to_string()));
                }
            }
            continue;
        }

        match ch {
            '+' => raw_tokens.push(Token::Plus),
            '-' => raw_tokens.push(Token::Minus),
            '*' => raw_tokens.push(Token::Star),
            '/' => raw_tokens.push(Token::Slash),
            '%' => raw_tokens.push(Token::Percent),
            '^' => raw_tokens.push(Token::Caret),
            '!' => raw_tokens.push(Token::Bang),
            '(' | '[' => raw_tokens.push(Token::LParen),
            ')' | ']' => raw_tokens.push(Token::RParen),
            ',' => raw_tokens.push(Token::Comma),
            '|' => raw_tokens.push(Token::Bar),
            _ => return Err(format!("Unexpected character '{}'", ch)),
        }
        i += 1;
    }

    // Insert implicit multiplication tokens
    let mut out: Vec<Token> = Vec::with_capacity(raw_tokens.len() * 2);
    for tok in raw_tokens {
        if let Some(prev) = out.last() {
            let prev_is_value = match prev {
                Token::Num(_) | Token::RParen | Token::Bang => true,
                Token::Ident(name) => FnKind::from_name(name).is_none() && !is_two_arg_fn(name),
                _ => false,
            };
            let curr_starts_value = matches!(
                tok,
                Token::Num(_) | Token::Ident(_) | Token::LParen
            );
            if prev_is_value && curr_starts_value {
                out.push(Token::Star);
            }
        }
        out.push(tok);
    }

    Ok(out)
}

struct Parser {
    tokens: Vec<Token>,
    pos: usize,
}

impl Parser {
    fn peek(&self) -> Option<&Token> {
        self.tokens.get(self.pos)
    }

    fn next(&mut self) -> Option<Token> {
        if self.pos < self.tokens.len() {
            let t = self.tokens[self.pos].clone();
            self.pos += 1;
            Some(t)
        } else {
            None
        }
    }

    fn parse_expr(&mut self) -> Result<Expr, String> {
        self.parse_add_sub()
    }

    fn parse_add_sub(&mut self) -> Result<Expr, String> {
        let mut left = self.parse_mul_div()?;
        while let Some(tok) = self.peek() {
            match tok {
                Token::Plus => {
                    self.next();
                    let right = self.parse_mul_div()?;
                    left = Expr::add(left, right);
                }
                Token::Minus => {
                    self.next();
                    let right = self.parse_mul_div()?;
                    left = Expr::sub(left, right);
                }
                _ => break,
            }
        }
        Ok(left)
    }

    fn parse_mul_div(&mut self) -> Result<Expr, String> {
        let mut left = self.parse_unary()?;
        while let Some(tok) = self.peek() {
            match tok {
                Token::Star => {
                    self.next();
                    let right = self.parse_unary()?;
                    left = Expr::mul(left, right);
                }
                Token::Slash => {
                    self.next();
                    let right = self.parse_unary()?;
                    left = Expr::div(left, right);
                }
                Token::Percent => {
                    self.next();
                    let right = self.parse_unary()?;
                    left = Expr::rem(left, right);
                }
                _ => break,
            }
        }
        Ok(left)
    }

    fn parse_unary(&mut self) -> Result<Expr, String> {
        match self.peek() {
            Some(Token::Plus) => {
                self.next();
                self.parse_unary()
            }
            Some(Token::Minus) => {
                self.next();
                let inner = self.parse_unary()?;
                Ok(Expr::neg(inner))
            }
            _ => self.parse_power(),
        }
    }

    fn parse_power(&mut self) -> Result<Expr, String> {
        let base = self.parse_postfix()?;
        if let Some(Token::Caret) = self.peek() {
            self.next();
            let exp = self.parse_unary()?;
            Ok(Expr::pow(base, exp))
        } else {
            Ok(base)
        }
    }

    fn parse_postfix(&mut self) -> Result<Expr, String> {
        let mut expr = self.parse_primary()?;
        while let Some(Token::Bang) = self.peek() {
            self.next();
            expr = Expr::call(FnKind::Fact, expr);
        }
        Ok(expr)
    }

    fn parse_primary(&mut self) -> Result<Expr, String> {
        match self.next() {
            Some(Token::Num(v)) => Ok(Expr::Num(v)),
            Some(Token::LParen) => {
                let inner = self.parse_expr()?;
                match self.next() {
                    Some(Token::RParen) => Ok(inner),
                    _ => Err("Missing closing parenthesis ')'".to_string()),
                }
            }
            Some(Token::Bar) => {
                let inner = self.parse_expr()?;
                match self.next() {
                    Some(Token::Bar) => Ok(Expr::call(FnKind::Abs, inner)),
                    _ => Err("Missing closing '|'".to_string()),
                }
            }
            Some(Token::Ident(name)) => {
                if name == "Infinity" {
                    return Ok(Expr::Num(f64::INFINITY));
                }

                if is_two_arg_fn(&name) {
                    if let Some(Token::LParen) = self.peek() {
                        self.next();
                        let first = self.parse_expr()?;
                        if let Some(Token::Comma) = self.peek() {
                            self.next();
                            let second = self.parse_expr()?;
                            match self.next() {
                                Some(Token::RParen) => {
                                    return match name.as_str() {
                                        "min" => Ok(Expr::Min(Box::new(first), Box::new(second))),
                                        "max" => Ok(Expr::Max(Box::new(first), Box::new(second))),
                                        "hypot" => Ok(Expr::Hypot(Box::new(first), Box::new(second))),
                                        "atan2" => Ok(Expr::Atan2(Box::new(first), Box::new(second))),
                                        "mod" => Ok(Expr::Mod(Box::new(first), Box::new(second))),
                                        _ => Ok(Expr::LogBase(Box::new(first), Box::new(second))),
                                    };
                                }
                                _ => return Err("Missing closing ')'".to_string()),
                            }
                        } else if name == "log" {
                            match self.next() {
                                Some(Token::RParen) => {
                                    return Ok(Expr::call(FnKind::Log10, first));
                                }
                                _ => return Err("Missing closing ')'".to_string()),
                            }
                        } else {
                            return Err(format!("Function '{}' expects 2 arguments", name));
                        }
                    }
                }

                if let Some(fn_kind) = FnKind::from_name(&name) {
                    let mut fn_power: Option<Expr> = None;
                    if let Some(Token::Caret) = self.peek() {
                        self.next();
                        fn_power = Some(self.parse_unary()?);
                        if matches!(self.peek(), Some(Token::Star))
                            && matches!(self.tokens.get(self.pos + 1), Some(Token::LParen))
                        {
                            self.next();
                        }
                    }

                    let arg_expr = if let Some(Token::LParen) = self.peek() {
                        self.next();
                        let first = self.parse_expr()?;
                        match self.next() {
                            Some(Token::RParen) => first,
                            _ => return Err("Missing closing ')'".to_string()),
                        }
                    } else {
                        self.parse_power()?
                    };

                    let call = Expr::call(fn_kind, arg_expr);
                    Ok(if let Some(p) = fn_power {
                        Expr::pow(call, p)
                    } else {
                        call
                    })
                } else {
                    Ok(Expr::Var(name))
                }
            }
            Some(other) => Err(format!("Unexpected token {:?}", other)),
            None => Err("Unexpected end of expression".to_string()),
        }
    }
}

pub fn parse_single_expr(raw: &str) -> Result<Expr, String> {
    let norm = normalize_latex(raw);
    if norm.trim().is_empty() {
        return Err("Empty expression".to_string());
    }
    let tokens = tokenize(&norm)?;
    let mut parser = Parser { tokens, pos: 0 };
    let expr = parser.parse_expr()?;
    if parser.pos < parser.tokens.len() {
        return Err("Unexpected trailing tokens in expression".to_string());
    }
    Ok(expr)
}

pub fn parse_equation(raw: &str, force_implicit: bool) -> Result<ParsedEquation, String> {
    let norm = normalize_latex(raw);
    if norm.trim().is_empty() {
        return Err("Enter a mathematical expression to visualize.".to_string());
    }

    if let Some(eq_idx) = norm.find('=') {
        let lhs_str = norm[..eq_idx].trim();
        let rhs_str = norm[eq_idx + 1..].trim();
        if lhs_str.is_empty() || rhs_str.is_empty() {
            return Err("Incomplete equation around '='.".to_string());
        }

        let is_simple_lhs = !force_implicit
            && (lhs_str == "y"
                || lhs_str == "r"
                || lhs_str == "z"
                || (lhs_str.ends_with(')') && lhs_str.contains('(') && lhs_str.len() <= 16));

        if is_simple_lhs {
            let rhs_expr = parse_single_expr(rhs_str)?;
            if rhs_expr.contains_var("y") && lhs_str == "y" {
                let lhs_expr = parse_single_expr(lhs_str)?;
                let diff = Expr::sub(lhs_expr, rhs_expr);
                return Ok(ParsedEquation {
                    display: format!("{} = {}", lhs_str, rhs_str),
                    expr: diff,
                    is_implicit: true,
                });
            }
            return Ok(ParsedEquation {
                display: format!("{}", rhs_expr),
                expr: rhs_expr,
                is_implicit: false,
            });
        }

        let lhs_expr = parse_single_expr(lhs_str)?;
        let rhs_expr = parse_single_expr(rhs_str)?;
        let combined = Expr::sub(lhs_expr, rhs_expr);
        let has_y = combined.contains_var("y");
        return Ok(ParsedEquation {
            display: format!("{} = {}", lhs_str, rhs_str),
            expr: combined,
            is_implicit: force_implicit || has_y,
        });
    }

    let expr = parse_single_expr(&norm)?;
    let has_y = expr.contains_var("y");
    Ok(ParsedEquation {
        display: format!("{}", expr),
        expr,
        is_implicit: force_implicit || has_y,
    })
}
