"use client";

interface AxiomWasmExports {
  memory: WebAssembly.Memory;
  alloc(len: number): number;
  dealloc(ptr: number, len: number): void;
  alloc_f64(count: number): number;
  dealloc_f64(ptr: number, count: number): void;
  reset_slots(): void;
  compile_expr(
    exprPtr: number,
    exprLen: number,
    varPtr: number,
    varLen: number,
    forceImplicit: number
  ): number;
  slot_is_implicit(slot: number): number;
  eval_slot(slot: number, x: number, y: number): number;
  eval_batch(slot: number, xsPtr: number, outPtr: number, count: number): void;
  diff_slot(slot: number, order: number): number;
  integrate_sym_slot(slot: number): number;
  integrate_num(slot: number, a: number, b: number): number;
  eval_limit(slot: number, target: number, outPtr: number): void;
  eval_implicit_segments(
    slot: number,
    xMin: number,
    xMax: number,
    yMin: number,
    yMax: number,
    cols: number,
    rows: number,
    outPtr: number,
    maxSegments: number
  ): number;
  get_slot_text(slot: number, outPtr: number, maxLen: number): number;
  get_last_error(outPtr: number, maxLen: number): number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let wasmInstance: AxiomWasmExports | null = null;
let initPromise: Promise<AxiomWasmExports | null> | null = null;

export async function initRustWasm(): Promise<AxiomWasmExports | null> {
  if (typeof window === "undefined") return null;
  if (wasmInstance) return wasmInstance;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const res = await fetch("/axiom_math.wasm");
      if (!res.ok) throw new Error(`Failed to load axiom_math.wasm (${res.status})`);
      const bytes = await res.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      wasmInstance = instance.exports as unknown as AxiomWasmExports;
      return wasmInstance;
    } catch (err) {
      console.error("AXIOM Rust WASM init error:", err);
      return null;
    }
  })();

  return initPromise;
}

export function getRustWasmSync(): AxiomWasmExports | null {
  return wasmInstance;
}

function writeUtf8(wasm: AxiomWasmExports, text: string): { ptr: number; len: number } {
  const bytes = encoder.encode(text);
  const len = Math.max(bytes.length, 1);
  const ptr = wasm.alloc(len);
  const view = new Uint8Array(wasm.memory.buffer, ptr, bytes.length);
  view.set(bytes);
  return { ptr, len: bytes.length, allocLen: len } as { ptr: number; len: number };
}

function readUtf8FromFn(
  wasm: AxiomWasmExports,
  fn: (outPtr: number, maxLen: number) => number,
  maxLen: number = 1024
): string {
  const ptr = wasm.alloc(maxLen);
  const written = fn(ptr, maxLen);
  const slice = new Uint8Array(wasm.memory.buffer, ptr, written);
  const text = decoder.decode(slice);
  wasm.dealloc(ptr, maxLen);
  return text;
}

export function rustResetSlots(): void {
  wasmInstance?.reset_slots();
}

export function rustCompileExpr(
  expr: string,
  variable: string,
  forceImplicit: boolean
): { slot: number; display: string; isImplicit: boolean; error?: string } {
  const wasm = wasmInstance;
  if (!wasm) {
    return {
      slot: -1,
      display: "",
      isImplicit: false,
      error: "Rust WASM engine is still initializing...",
    };
  }

  const exprBytes = encoder.encode(expr);
  const varBytes = encoder.encode(variable);
  const exprAlloc = Math.max(exprBytes.length, 1);
  const varAlloc = Math.max(varBytes.length, 1);
  const exprPtr = wasm.alloc(exprAlloc);
  const varPtr = wasm.alloc(varAlloc);

  new Uint8Array(wasm.memory.buffer, exprPtr, exprBytes.length).set(exprBytes);
  new Uint8Array(wasm.memory.buffer, varPtr, varBytes.length).set(varBytes);

  const slot = wasm.compile_expr(
    exprPtr,
    exprBytes.length,
    varPtr,
    varBytes.length,
    forceImplicit ? 1 : 0
  );

  wasm.dealloc(exprPtr, exprAlloc);
  wasm.dealloc(varPtr, varAlloc);

  if (slot < 0) {
    const error = readUtf8FromFn(wasm, (p, m) => wasm.get_last_error(p, m));
    return { slot: -1, display: "", isImplicit: false, error };
  }

  const display = readUtf8FromFn(wasm, (p, m) => wasm.get_slot_text(slot, p, m));
  const isImplicit = wasm.slot_is_implicit(slot) === 1;
  return { slot, display, isImplicit };
}

export function rustDiffSlot(
  slot: number,
  order: number
): { slot: number; display: string } | null {
  const wasm = wasmInstance;
  if (!wasm || slot < 0) return null;
  const dSlot = wasm.diff_slot(slot, order);
  if (dSlot < 0) return null;
  const display = readUtf8FromFn(wasm, (p, m) => wasm.get_slot_text(dSlot, p, m));
  return { slot: dSlot, display };
}

export function rustIntegrateSymSlot(
  slot: number
): { slot: number; display: string } | null {
  const wasm = wasmInstance;
  if (!wasm || slot < 0) return null;
  const iSlot = wasm.integrate_sym_slot(slot);
  if (iSlot < 0) return null;
  const display = readUtf8FromFn(wasm, (p, m) => wasm.get_slot_text(iSlot, p, m));
  return { slot: iSlot, display };
}

export function rustIntegrateNum(slot: number, a: number, b: number): number {
  const wasm = wasmInstance;
  if (!wasm || slot < 0) return NaN;
  return wasm.integrate_num(slot, a, b);
}

export function rustEvalLimit(
  slot: number,
  target: number
): { left: number | null; right: number | null; direct: number | null } {
  const wasm = wasmInstance;
  if (!wasm || slot < 0) return { left: null, right: null, direct: null };
  const ptr = wasm.alloc_f64(4);
  wasm.eval_limit(slot, target, ptr);
  const view = new Float64Array(wasm.memory.buffer, ptr, 4);
  const flags = Math.round(view[3]);
  const left = (flags & 1) !== 0 ? view[0] : null;
  const right = (flags & 2) !== 0 ? view[1] : null;
  const direct = (flags & 4) !== 0 ? view[2] : null;
  wasm.dealloc_f64(ptr, 4);
  return { left, right, direct };
}

export function rustMakeEvaluator(slot: number): (x: number) => number {
  return (x: number) => {
    const wasm = wasmInstance;
    if (!wasm || slot < 0) return NaN;
    return wasm.eval_slot(slot, x, 0);
  };
}

export function rustMakeImplicitEvaluator(
  slot: number
): (x: number, y: number) => number {
  return (x: number, y: number) => {
    const wasm = wasmInstance;
    if (!wasm || slot < 0) return NaN;
    return wasm.eval_slot(slot, x, y);
  };
}

export function rustMakeImplicitSegmentSolver(
  slot: number
): (
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  cols: number,
  rows: number
) => Float64Array {
  return (xMin, xMax, yMin, yMax, cols, rows) => {
    const wasm = wasmInstance;
    if (!wasm || slot < 0) return new Float64Array(0);
    const maxSegments = 20000;
    const ptr = wasm.alloc_f64(maxSegments * 4);
    const count = wasm.eval_implicit_segments(
      slot,
      xMin,
      xMax,
      yMin,
      yMax,
      cols,
      rows,
      ptr,
      maxSegments
    );
    const copy = new Float64Array(
      new Float64Array(wasm.memory.buffer, ptr, count * 4)
    );
    wasm.dealloc_f64(ptr, maxSegments * 4);
    return copy;
  };
}

// Unused helper suppression if needed
void writeUtf8;
