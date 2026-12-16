mod ast;
mod calculus;
mod parser;

use ast::Expr;
use calculus::{eval_limit_side, numerical_integrate, try_symbolic_integrate};
use parser::parse_equation;
use std::cell::RefCell;

struct CompiledSlot {
    expr: Expr,
    primary_var: String,
    display: String,
    is_implicit: bool,
}

thread_local! {
    static SLOTS: RefCell<Vec<CompiledSlot>> = const { RefCell::new(Vec::new()) };
    static LAST_ERROR: RefCell<String> = const { RefCell::new(String::new()) };
}

fn set_error(msg: String) {
    LAST_ERROR.with(|e| *e.borrow_mut() = msg);
}

fn read_str(ptr: *const u8, len: usize) -> String {
    if ptr.is_null() || len == 0 {
        return String::new();
    }
    let slice = unsafe { std::slice::from_raw_parts(ptr, len) };
    String::from_utf8_lossy(slice).into_owned()
}

fn write_str(s: &str, out_ptr: *mut u8, max_len: usize) -> usize {
    if out_ptr.is_null() || max_len == 0 {
        return 0;
    }
    let bytes = s.as_bytes();
    let n = bytes.len().min(max_len);
    unsafe {
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), out_ptr, n);
    }
    n
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buf = Vec::<u8>::with_capacity(len);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[no_mangle]
pub extern "C" fn dealloc(ptr: *mut u8, len: usize) {
    if !ptr.is_null() && len > 0 {
        unsafe {
            let _ = Vec::from_raw_parts(ptr, 0, len);
        }
    }
}

#[no_mangle]
pub extern "C" fn alloc_f64(count: usize) -> *mut f64 {
    let mut buf = Vec::<f64>::with_capacity(count);
    let ptr = buf.as_mut_ptr();
    std::mem::forget(buf);
    ptr
}

#[no_mangle]
pub extern "C" fn dealloc_f64(ptr: *mut f64, count: usize) {
    if !ptr.is_null() && count > 0 {
        unsafe {
            let _ = Vec::from_raw_parts(ptr, 0, count);
        }
    }
}

#[no_mangle]
pub extern "C" fn reset_slots() {
    SLOTS.with(|s| s.borrow_mut().clear());
}

/// Compiles a raw LaTeX/ASCII equation string.
/// `force_implicit`: 1 for implicit F(x, y) = 0, 0 for auto-detect.
/// Returns slot id >= 0 on success, or -1 on error.
#[no_mangle]
pub extern "C" fn compile_expr(
    expr_ptr: *const u8,
    expr_len: usize,
    var_ptr: *const u8,
    var_len: usize,
    force_implicit: u32,
) -> i32 {
    let raw = read_str(expr_ptr, expr_len);
    let var = read_str(var_ptr, var_len);
    let primary_var = if var.is_empty() {
        "x".to_string()
    } else {
        var
    };

    match parse_equation(&raw, force_implicit != 0) {
        Ok(parsed) => SLOTS.with(|s| {
            let mut vec = s.borrow_mut();
            let id = vec.len() as i32;
            vec.push(CompiledSlot {
                expr: parsed.expr,
                primary_var,
                display: parsed.display,
                is_implicit: parsed.is_implicit,
            });
            id
        }),
        Err(err) => {
            set_error(err);
            -1
        }
    }
}

#[no_mangle]
pub extern "C" fn slot_is_implicit(slot: i32) -> i32 {
    if slot < 0 {
        return 0;
    }
    SLOTS.with(|s| {
        s.borrow()
            .get(slot as usize)
            .map(|c| if c.is_implicit { 1 } else { 0 })
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn eval_slot(slot: i32, x: f64, y: f64) -> f64 {
    if slot < 0 {
        return f64::NAN;
    }
    SLOTS.with(|s| {
        s.borrow()
            .get(slot as usize)
            .map(|c| c.expr.eval(&c.primary_var, x, y))
            .unwrap_or(f64::NAN)
    })
}

#[no_mangle]
pub extern "C" fn eval_batch(
    slot: i32,
    xs_ptr: *const f64,
    out_ptr: *mut f64,
    count: usize,
) {
    if slot < 0 || xs_ptr.is_null() || out_ptr.is_null() || count == 0 {
        return;
    }
    let xs = unsafe { std::slice::from_raw_parts(xs_ptr, count) };
    let out = unsafe { std::slice::from_raw_parts_mut(out_ptr, count) };
    SLOTS.with(|s| {
        if let Some(c) = s.borrow().get(slot as usize) {
            for i in 0..count {
                out[i] = c.expr.eval(&c.primary_var, xs[i], 0.0);
            }
        }
    });
}

#[no_mangle]
pub extern "C" fn diff_slot(slot: i32, order: u32) -> i32 {
    if slot < 0 {
        return -1;
    }
    SLOTS.with(|s| {
        let mut vec = s.borrow_mut();
        let Some(orig) = vec.get(slot as usize) else {
            return -1;
        };
        let mut d = orig.expr.clone();
        let var = orig.primary_var.clone();
        for _ in 0..order.max(1).min(5) {
            d = d.diff(&var).simplify();
        }
        let display = format!("{}", d);
        let id = vec.len() as i32;
        vec.push(CompiledSlot {
            expr: d,
            primary_var: var,
            display,
            is_implicit: false,
        });
        id
    })
}

#[no_mangle]
pub extern "C" fn integrate_sym_slot(slot: i32) -> i32 {
    if slot < 0 {
        return -1;
    }
    SLOTS.with(|s| {
        let mut vec = s.borrow_mut();
        let Some(orig) = vec.get(slot as usize) else {
            return -1;
        };
        let var = orig.primary_var.clone();
        let Some(anti) = try_symbolic_integrate(&orig.expr, &var) else {
            return -1;
        };
        let display = format!("{}", anti);
        let id = vec.len() as i32;
        vec.push(CompiledSlot {
            expr: anti,
            primary_var: var,
            display,
            is_implicit: false,
        });
        id
    })
}

#[no_mangle]
pub extern "C" fn integrate_num(slot: i32, a: f64, b: f64) -> f64 {
    if slot < 0 {
        return f64::NAN;
    }
    SLOTS.with(|s| {
        s.borrow()
            .get(slot as usize)
            .map(|c| numerical_integrate(&c.expr, &c.primary_var, a, b))
            .unwrap_or(f64::NAN)
    })
}

/// Evaluates two-sided limit at `target`. Writes [left, right, direct, flags] into `out_ptr` (len 4).
/// flags bit 0 = left valid, bit 1 = right valid, bit 2 = direct finite.
#[no_mangle]
pub extern "C" fn eval_limit(slot: i32, target: f64, out_ptr: *mut f64) {
    if slot < 0 || out_ptr.is_null() {
        return;
    }
    let out = unsafe { std::slice::from_raw_parts_mut(out_ptr, 4) };
    SLOTS.with(|s| {
        if let Some(c) = s.borrow().get(slot as usize) {
            let left = eval_limit_side(&c.expr, &c.primary_var, target, -1.0);
            let right = eval_limit_side(&c.expr, &c.primary_var, target, 1.0);
            let direct = c.expr.eval(&c.primary_var, target, 0.0);

            let mut flags = 0u32;
            out[0] = match left {
                Some(v) => {
                    flags |= 1;
                    v
                }
                None => f64::NAN,
            };
            out[1] = match right {
                Some(v) => {
                    flags |= 2;
                    v
                }
                None => f64::NAN,
            };
            out[2] = direct;
            if direct.is_finite() {
                flags |= 4;
            }
            out[3] = flags as f64;
        }
    });
}

#[no_mangle]
pub extern "C" fn get_slot_text(slot: i32, out_ptr: *mut u8, max_len: usize) -> usize {
    if slot < 0 {
        return 0;
    }
    SLOTS.with(|s| {
        s.borrow()
            .get(slot as usize)
            .map(|c| write_str(&c.display, out_ptr, max_len))
            .unwrap_or(0)
    })
}

#[no_mangle]
pub extern "C" fn get_last_error(out_ptr: *mut u8, max_len: usize) -> usize {
    LAST_ERROR.with(|e| write_str(&e.borrow(), out_ptr, max_len))
}
