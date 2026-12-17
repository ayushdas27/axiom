"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { MathComputationResult, OperationParams } from "@/lib/math-types";
import { formatNumber } from "@/lib/math-engine";

export interface Viewport {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

interface MathGraphProps {
  result: MathComputationResult | null;
  params: OperationParams;
  viewport: Viewport;
  onViewportChange: (vp: Viewport) => void;
  isPlaying: boolean;
  animSpeed: number;
  animTrigger: number;
  showPrimary: boolean;
  showSecondary: boolean;
  onHoverCoords: (coords: { x: number; y: number; fx?: number } | null) => void;
  onTangentXChange?: (x: number) => void;
}

function niceStep(range: number, targetTicks: number = 8): number {
  const rough = range / Math.max(targetTicks, 1);
  const pow10 = Math.pow(10, Math.floor(Math.log10(rough)));
  const frac = rough / pow10;
  let nice = 1;
  if (frac < 1.5) nice = 1;
  else if (frac < 3.5) nice = 2;
  else if (frac < 7.5) nice = 5;
  else nice = 10;
  return nice * pow10;
}

export const MathGraph: React.FC<MathGraphProps> = ({
  result,
  params,
  viewport,
  onViewportChange,
  isPlaying,
  animSpeed,
  animTrigger,
  showPrimary,
  showSecondary,
  onHoverCoords,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const progressRef = useRef<number>(0);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{
    clientX: number;
    clientY: number;
    vp: Viewport;
  } | null>(null);
  const pointerPxRef = useRef<{ x: number; y: number } | null>(null);
  const viewportRef = useRef<Viewport>(viewport);
  viewportRef.current = viewport;
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const lastPinchDistRef = useRef<number | null>(null);
  const [size, setSize] = useState({ width: 1200, height: 800 });

  // Reset animation progress when expression/operation/trigger changes
  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    progressRef.current = prefersReducedMotion ? 1 : 0;
  }, [result, animTrigger]);

  // Observe container size
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const toScreenX = useCallback(
    (x: number, w: number, vp: Viewport) =>
      ((x - vp.xMin) / (vp.xMax - vp.xMin)) * w,
    []
  );

  const toScreenY = useCallback(
    (y: number, h: number, vp: Viewport) =>
      h - ((y - vp.yMin) / (vp.yMax - vp.yMin)) * h,
    []
  );

  const toWorldX = useCallback(
    (px: number, w: number, vp: Viewport) =>
      vp.xMin + (px / w) * (vp.xMax - vp.xMin),
    []
  );

  const toWorldY = useCallback(
    (py: number, h: number, vp: Viewport) =>
      vp.yMax - (py / h) * (vp.yMax - vp.yMin),
    []
  );

  // Main render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = size.width;
    const h = size.height;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);

    let rafId = 0;
    let lastTime = performance.now();

    const drawCartesianCurve = (
      fn: (x: number) => number,
      vp: Viewport,
      progress: number,
      color: string,
      lineWidth: number,
      dashed: boolean = false
    ) => {
      const samples = Math.min(900, Math.max(320, Math.floor(w * 0.85)));
      const maxIndex = Math.floor(samples * progress);
      if (maxIndex < 2) return;

      const ySpan = vp.yMax - vp.yMin;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      if (dashed) ctx.setLineDash([5, 5]);

      ctx.beginPath();
      let penDown = false;
      let prevY = NaN;

      for (let i = 0; i <= maxIndex; i++) {
        const t = i / samples;
        const x = vp.xMin + t * (vp.xMax - vp.xMin);
        const y = fn(x);

        if (!Number.isFinite(y)) {
          penDown = false;
          prevY = NaN;
          continue;
        }

        // Discontinuity / asymptote guard
        if (
          penDown &&
          Number.isFinite(prevY) &&
          Math.abs(y - prevY) > ySpan * 1.15
        ) {
          penDown = false;
        }

        const sx = toScreenX(x, w, vp);
        const sy = toScreenY(y, h, vp);

        // Clamp extreme off-screen coordinates to prevent canvas rendering artifacts
        const clampedSy = Math.max(-h * 2, Math.min(h * 3, sy));

        if (!penDown) {
          ctx.moveTo(sx, clampedSy);
          penDown = true;
        } else {
          ctx.lineTo(sx, clampedSy);
        }
        prevY = y;
      }

      ctx.stroke();
      ctx.restore();
    };

    const drawGrid = (vp: Viewport) => {
      const xRange = vp.xMax - vp.xMin;
      const yRange = vp.yMax - vp.yMin;
      const xStep = niceStep(xRange, Math.max(5, Math.floor(w / 110)));
      const yStep = niceStep(yRange, Math.max(4, Math.floor(h / 95)));

      // Minor grid
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.035)";
      ctx.beginPath();
      const xMinor = xStep / 4;
      const yMinor = yStep / 4;
      for (
        let x = Math.ceil(vp.xMin / xMinor) * xMinor;
        x <= vp.xMax;
        x += xMinor
      ) {
        const sx = Math.round(toScreenX(x, w, vp)) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, h);
      }
      for (
        let y = Math.ceil(vp.yMin / yMinor) * yMinor;
        y <= vp.yMax;
        y += yMinor
      ) {
        const sy = Math.round(toScreenY(y, h, vp)) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(w, sy);
      }
      ctx.stroke();

      // Major grid
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.beginPath();
      for (
        let x = Math.ceil(vp.xMin / xStep) * xStep;
        x <= vp.xMax;
        x += xStep
      ) {
        const sx = Math.round(toScreenX(x, w, vp)) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, h);
      }
      for (
        let y = Math.ceil(vp.yMin / yStep) * yStep;
        y <= vp.yMax;
        y += yStep
      ) {
        const sy = Math.round(toScreenY(y, h, vp)) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(w, sy);
      }
      ctx.stroke();

      // Polar rings if polar mode
      if (params.operation === "polar") {
        const ox = toScreenX(0, w, vp);
        const oy = toScreenY(0, h, vp);
        const pxPerUnit = w / xRange;
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.09)";
        ctx.setLineDash([2, 4]);
        for (let r = xStep; r <= Math.max(Math.abs(vp.xMax), Math.abs(vp.xMin)) * 1.5; r += xStep) {
          ctx.beginPath();
          ctx.arc(ox, oy, r * pxPerUnit, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Primary Axes
      const axisX = toScreenY(0, h, vp);
      const axisY = toScreenX(0, w, vp);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (axisX >= 0 && axisX <= h) {
        const y0 = Math.round(axisX) + 0.5;
        ctx.moveTo(0, y0);
        ctx.lineTo(w, y0);
      }
      if (axisY >= 0 && axisY <= w) {
        const x0 = Math.round(axisY) + 0.5;
        ctx.moveTo(x0, 0);
        ctx.lineTo(x0, h);
      }
      ctx.stroke();

      // Tick Labels
      ctx.fillStyle = "#777777";
      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.textBaseline = "top";
      ctx.textAlign = "center";

      const labelY = Math.max(8, Math.min(h - 20, axisX + 6));
      for (
        let x = Math.ceil(vp.xMin / xStep) * xStep;
        x <= vp.xMax;
        x += xStep
      ) {
        if (Math.abs(x) < xStep * 0.01) continue;
        const sx = toScreenX(x, w, vp);
        if (sx < 24 || sx > w - 24) continue;
        ctx.fillText(formatNumber(x, 4), sx, labelY);
      }

      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const labelX = Math.max(36, Math.min(w - 8, axisY - 8));
      for (
        let y = Math.ceil(vp.yMin / yStep) * yStep;
        y <= vp.yMax;
        y += yStep
      ) {
        if (Math.abs(y) < yStep * 0.01) continue;
        const sy = toScreenY(y, h, vp);
        if (sy < 16 || sy > h - 16) continue;
        ctx.fillText(formatNumber(y, 4), labelX, sy);
      }
    };

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) * 0.001);
      lastTime = now;

      if (isPlaying && progressRef.current < 1) {
        progressRef.current = Math.min(
          1,
          progressRef.current + dt * 0.65 * animSpeed
        );
      }

      const progress = progressRef.current;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      drawGrid(viewport);

      if (result && result.ok) {
        // 1. PLOT / PIECEWISE
        if (
          (result.operation === "plot" || result.operation === "piecewise") &&
          result.evaluatePrimary &&
          showPrimary
        ) {
          drawCartesianCurve(result.evaluatePrimary, viewport, progress, "#FFFFFF", 1.8);
        }

        // 2. DERIVATIVE
        if (result.operation === "derivative") {
          if (result.evaluatePrimary && showPrimary) {
            drawCartesianCurve(result.evaluatePrimary, viewport, progress, "#FFFFFF", 1.8);
          }
          if (result.evaluateDerivative && showSecondary) {
            drawCartesianCurve(
              result.evaluateDerivative,
              viewport,
              progress,
              "#BDBDBD",
              1.35,
              true
            );
          }
          // Interactive Tangent Line at params.tangentX
          if (result.evaluatePrimary && result.evaluateDerivative && progress > 0.25) {
            const x0 = params.tangentX;
            const y0 = result.evaluatePrimary(x0);
            const slope = result.evaluateDerivative(x0);
            if (Number.isFinite(y0) && Number.isFinite(slope)) {
              const span = (viewport.xMax - viewport.xMin) * 0.22;
              const x1 = x0 - span;
              const y1 = y0 + slope * (x1 - x0);
              const x2 = x0 + span;
              const y2 = y0 + slope * (x2 - x0);

              ctx.save();
              ctx.strokeStyle = "#EAEAEA";
              ctx.lineWidth = 1.25;
              ctx.beginPath();
              ctx.moveTo(toScreenX(x1, w, viewport), toScreenY(y1, h, viewport));
              ctx.lineTo(toScreenX(x2, w, viewport), toScreenY(y2, h, viewport));
              ctx.stroke();

              // Contact Point
              const px = toScreenX(x0, w, viewport);
              const py = toScreenY(y0, h, viewport);
              ctx.fillStyle = "#000000";
              ctx.strokeStyle = "#FFFFFF";
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.arc(px, py, 4.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.restore();
            }
          }
        }

        // 3. INTEGRAL
        if (result.operation === "integral") {
          if (params.isDefinite && result.evaluatePrimary && showSecondary) {
            const a = Math.min(params.lowerBound, params.upperBound);
            const b = Math.max(params.lowerBound, params.upperBound);
            const currentEnd = a + (b - a) * progress;
            const steps = 180;
            const axisY = toScreenY(0, h, viewport);

            if (currentEnd > a) {
              ctx.save();
              ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
              ctx.beginPath();
              ctx.moveTo(toScreenX(a, w, viewport), axisY);
              for (let i = 0; i <= steps; i++) {
                const x = a + (i / steps) * (currentEnd - a);
                const y = result.evaluatePrimary(x);
                const sy = Number.isFinite(y)
                  ? Math.max(-h, Math.min(h * 2, toScreenY(y, h, viewport)))
                  : axisY;
                ctx.lineTo(toScreenX(x, w, viewport), sy);
              }
              ctx.lineTo(toScreenX(currentEnd, w, viewport), axisY);
              ctx.closePath();
              ctx.fill();

              // Boundary hairlines
              ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
              ctx.lineWidth = 1;
              ctx.setLineDash([3, 3]);
              for (const bound of [a, b]) {
                const bx = toScreenX(bound, w, viewport);
                const by = toScreenY(result.evaluatePrimary(bound), h, viewport);
                if (Number.isFinite(by)) {
                  ctx.beginPath();
                  ctx.moveTo(bx, axisY);
                  ctx.lineTo(bx, by);
                  ctx.stroke();
                }
              }
              ctx.restore();
            }
          } else if (!params.isDefinite && result.evaluateAntiderivative && showSecondary) {
            drawCartesianCurve(
              result.evaluateAntiderivative,
              viewport,
              progress,
              "#BDBDBD",
              1.35,
              true
            );
          }

          if (result.evaluatePrimary && showPrimary) {
            drawCartesianCurve(result.evaluatePrimary, viewport, progress, "#FFFFFF", 1.8);
          }
        }

        // 4. SUMMATION & PRODUCT
        if (
          (result.operation === "summation" || result.operation === "product") &&
          result.discreteTerms
        ) {
          const terms = result.discreteTerms;
          const visibleCount = Math.max(1, Math.floor(terms.length * progress));
          const axisY = toScreenY(0, h, viewport);

          ctx.save();
          // Running cumulative curve
          if (showSecondary && visibleCount > 1) {
            ctx.strokeStyle = "#777777";
            ctx.lineWidth = 1.1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            for (let i = 0; i < visibleCount; i++) {
              const sx = toScreenX(terms[i].index, w, viewport);
              const sy = toScreenY(terms[i].cumulative, h, viewport);
              if (i === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Individual term stems & points
          if (showPrimary) {
            const barWidth = Math.max(
              2,
              Math.min(18, (w / Math.max(1, viewport.xMax - viewport.xMin)) * 0.35)
            );
            for (let i = 0; i < visibleCount; i++) {
              const term = terms[i];
              const sx = toScreenX(term.index, w, viewport);
              const sy = toScreenY(term.value, h, viewport);
              ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
              ctx.strokeStyle = "#EAEAEA";
              ctx.lineWidth = 1;
              const top = Math.min(sy, axisY);
              const height = Math.abs(sy - axisY);
              ctx.fillRect(sx - barWidth / 2, top, barWidth, height);
              ctx.strokeRect(sx - barWidth / 2, top, barWidth, height);

              ctx.fillStyle = "#FFFFFF";
              ctx.beginPath();
              ctx.arc(sx, sy, 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }

        // 5. LIMIT
        if (result.operation === "limit" && result.evaluatePrimary) {
          if (showPrimary) {
            drawCartesianCurve(result.evaluatePrimary, viewport, 1, "#FFFFFF", 1.75);
          }
          if (result.limitDetails) {
            const { target, exists } = result.limitDetails;
            const limitY = result.numericValue;
            // Animated approach from left and right
            const delta = (1 - progress * 0.96) * 2.2 + 0.02;
            const lx = target - delta;
            const rx = target + delta;
            const ly = result.evaluatePrimary(lx);
            const ry = result.evaluatePrimary(rx);

            ctx.save();
            // Target vertical guide
            const tx = toScreenX(target, w, viewport);
            ctx.strokeStyle = "rgba(255,255,255,0.22)";
            ctx.setLineDash([3, 4]);
            ctx.beginPath();
            ctx.moveTo(tx, 0);
            ctx.lineTo(tx, h);
            ctx.stroke();
            ctx.setLineDash([]);

            // Left & right approaching dots
            for (const [ax, ay] of [
              [lx, ly],
              [rx, ry],
            ]) {
              if (Number.isFinite(ay)) {
                ctx.fillStyle = "#FFFFFF";
                ctx.beginPath();
                ctx.arc(
                  toScreenX(ax, w, viewport),
                  toScreenY(ay, h, viewport),
                  4,
                  0,
                  Math.PI * 2
                );
                ctx.fill();
              }
            }

            // Target point ring
            if (exists && limitY !== undefined && Number.isFinite(limitY)) {
              const ty = toScreenY(limitY, h, viewport);
              ctx.fillStyle = "#000000";
              ctx.strokeStyle = "#FFFFFF";
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
            ctx.restore();
          }
        }

        // 6. PARAMETRIC
        if (
          result.operation === "parametric" &&
          result.evaluatePrimary &&
          result.evaluateSecondary &&
          showPrimary
        ) {
          const steps = 600;
          const maxStep = Math.floor(steps * progress);
          const tMin = params.paramMin;
          const tMax = params.paramMax;
          ctx.save();
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          let penDown = false;
          let tipX = NaN;
          let tipY = NaN;

          for (let i = 0; i <= maxStep; i++) {
            const t = tMin + (i / steps) * (tMax - tMin);
            const x = result.evaluatePrimary(t);
            const y = result.evaluateSecondary(t);
            if (!Number.isFinite(x) || !Number.isFinite(y)) {
              penDown = false;
              continue;
            }
            const sx = toScreenX(x, w, viewport);
            const sy = toScreenY(y, h, viewport);
            tipX = sx;
            tipY = sy;
            if (!penDown) {
              ctx.moveTo(sx, sy);
              penDown = true;
            } else {
              ctx.lineTo(sx, sy);
            }
          }
          ctx.stroke();

          if (progress < 1 && Number.isFinite(tipX) && Number.isFinite(tipY)) {
            ctx.fillStyle = "#FFFFFF";
            ctx.beginPath();
            ctx.arc(tipX, tipY, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // 7. POLAR
        if (result.operation === "polar" && result.evaluatePrimary && showPrimary) {
          const steps = 650;
          const maxStep = Math.floor(steps * progress);
          const tMin = params.paramMin;
          const tMax = params.paramMax;
          ctx.save();
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          let penDown = false;
          let tipX = NaN;
          let tipY = NaN;

          for (let i = 0; i <= maxStep; i++) {
            const theta = tMin + (i / steps) * (tMax - tMin);
            const r = result.evaluatePrimary(theta);
            if (!Number.isFinite(r)) {
              penDown = false;
              continue;
            }
            const x = r * Math.cos(theta);
            const y = r * Math.sin(theta);
            const sx = toScreenX(x, w, viewport);
            const sy = toScreenY(y, h, viewport);
            tipX = sx;
            tipY = sy;
            if (!penDown) {
              ctx.moveTo(sx, sy);
              penDown = true;
            } else {
              ctx.lineTo(sx, sy);
            }
          }
          ctx.stroke();

          if (progress < 1 && Number.isFinite(tipX) && Number.isFinite(tipY)) {
            ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(toScreenX(0, w, viewport), toScreenY(0, h, viewport));
            ctx.lineTo(tipX, tipY);
            ctx.stroke();

            ctx.fillStyle = "#FFFFFF";
            ctx.beginPath();
            ctx.arc(tipX, tipY, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // 8. IMPLICIT (Native Rust WASM Marching Squares + Bisection)
        if (result.operation === "implicit" && showPrimary) {
          if (result.evaluateImplicitSegments) {
            const segs = result.evaluateImplicitSegments(
              viewport.xMin,
              viewport.xMax,
              viewport.yMin,
              viewport.yMax,
              240,
              180
            );
            const totalSegs = segs.length / 4;
            const visibleSegs = Math.floor(totalSegs * progress);
            ctx.save();
            ctx.strokeStyle = "#FFFFFF";
            ctx.lineWidth = 1.75;
            ctx.lineCap = "round";
            ctx.beginPath();
            for (let s = 0; s < visibleSegs; s++) {
              const base = s * 4;
              ctx.moveTo(
                toScreenX(segs[base], w, viewport),
                toScreenY(segs[base + 1], h, viewport)
              );
              ctx.lineTo(
                toScreenX(segs[base + 2], w, viewport),
                toScreenY(segs[base + 3], h, viewport)
              );
            }
            ctx.stroke();
            ctx.restore();
          } else if (result.evaluateImplicit) {
          const cols = Math.min(140, Math.floor(w / 7));
          const rows = Math.min(100, Math.floor(h / 7));
          const maxCols = Math.max(1, Math.floor(cols * progress));
          const dx = (viewport.xMax - viewport.xMin) / cols;
          const dy = (viewport.yMax - viewport.yMin) / rows;
          const fn = result.evaluateImplicit;

          ctx.save();
          ctx.strokeStyle = "#FFFFFF";
          ctx.lineWidth = 1.65;
          ctx.beginPath();

          for (let i = 0; i < maxCols; i++) {
            const x0 = viewport.xMin + i * dx;
            const x1 = x0 + dx;
            for (let j = 0; j < rows; j++) {
              const y0 = viewport.yMin + j * dy;
              const y1 = y0 + dy;
              const v00 = fn(x0, y0);
              const v10 = fn(x1, y0);
              const v11 = fn(x1, y1);
              const v01 = fn(x0, y1);
              if (
                !Number.isFinite(v00) ||
                !Number.isFinite(v10) ||
                !Number.isFinite(v11) ||
                !Number.isFinite(v01)
              ) {
                continue;
              }
              const pts: [number, number][] = [];
              const interp = (a: number, b: number, va: number, vb: number) =>
                a + ((0 - va) / (vb - va)) * (b - a);

              if ((v00 > 0) !== (v10 > 0)) pts.push([interp(x0, x1, v00, v10), y0]);
              if ((v10 > 0) !== (v11 > 0)) pts.push([x1, interp(y0, y1, v10, v11)]);
              if ((v11 > 0) !== (v01 > 0)) pts.push([interp(x1, x0, v11, v01), y1]);
              if ((v01 > 0) !== (v00 > 0)) pts.push([x0, interp(y1, y0, v01, v00)]);

              if (pts.length >= 2) {
                ctx.moveTo(toScreenX(pts[0][0], w, viewport), toScreenY(pts[0][1], h, viewport));
                ctx.lineTo(toScreenX(pts[1][0], w, viewport), toScreenY(pts[1][1], h, viewport));
              }
              if (pts.length === 4) {
                ctx.moveTo(toScreenX(pts[2][0], w, viewport), toScreenY(pts[2][1], h, viewport));
                ctx.lineTo(toScreenX(pts[3][0], w, viewport), toScreenY(pts[3][1], h, viewport));
              }
            }
          }
          ctx.stroke();
          ctx.restore();
          }
        }
      }

      // Dynamic Crosshair
      if (pointerPxRef.current && !isDraggingRef.current) {
        const { x: px, y: py } = pointerPxRef.current;
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();
        ctx.restore();
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [
    size,
    viewport,
    result,
    params,
    isPlaying,
    animSpeed,
    showPrimary,
    showSecondary,
    toScreenX,
    toScreenY,
  ]);

  // Non-passive native wheel listener so mouse-wheel & trackpad pinch zoom only the graph (never the browser UI)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const vp = viewportRef.current;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const wx = toWorldX(px, rect.width, vp);
      const wy = toWorldY(py, rect.height, vp);

      // Trackpad pinch (ctrlKey) uses finer deltaY; mouse wheel uses larger steps
      const intensity = e.ctrlKey ? 0.012 : 0.0018;
      const factor = Math.exp(Math.max(-0.35, Math.min(0.35, e.deltaY * intensity)));

      const newXMin = wx - (wx - vp.xMin) * factor;
      const newXMax = wx + (vp.xMax - wx) * factor;
      const newYMin = wy - (wy - vp.yMin) * factor;
      const newYMax = wy + (vp.yMax - wy) * factor;

      if (newXMax - newXMin < 1e-4 || newXMax - newXMin > 1e5) return;

      onViewportChange({
        xMin: newXMin,
        xMax: newXMax,
        yMin: newYMin,
        yMax: newYMax,
      });
    };

    canvas.addEventListener("wheel", onNativeWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onNativeWheel);
  }, [onViewportChange, toWorldX, toWorldY]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      isDraggingRef.current = false;
      dragStartRef.current = null;
      const pts = Array.from(activePointersRef.current.values());
      lastPinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      return;
    }

    isDraggingRef.current = true;
    dragStartRef.current = {
      clientX: e.clientX,
      clientY: e.clientY,
      vp: viewport,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    pointerPxRef.current = { x: px, y: py };

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Two-finger touch pinch zoom on graph only
    if (activePointersRef.current.size === 2 && lastPinchDistRef.current !== null) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (dist > 0 && lastPinchDistRef.current > 0) {
        const factor = lastPinchDistRef.current / dist;
        lastPinchDistRef.current = dist;

        const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
        const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
        const wx = toWorldX(midX, rect.width, viewport);
        const wy = toWorldY(midY, rect.height, viewport);

        const newXMin = wx - (wx - viewport.xMin) * factor;
        const newXMax = wx + (viewport.xMax - wx) * factor;
        const newYMin = wy - (wy - viewport.yMin) * factor;
        const newYMax = wy + (viewport.yMax - wy) * factor;

        if (newXMax - newXMin >= 1e-4 && newXMax - newXMin <= 1e5) {
          onViewportChange({
            xMin: newXMin,
            xMax: newXMax,
            yMin: newYMin,
            yMax: newYMax,
          });
        }
      }
      return;
    }

    if (isDraggingRef.current && dragStartRef.current) {
      const { clientX, clientY, vp } = dragStartRef.current;
      const dxPx = e.clientX - clientX;
      const dyPx = e.clientY - clientY;
      const dxWorld = (dxPx / rect.width) * (vp.xMax - vp.xMin);
      const dyWorld = (dyPx / rect.height) * (vp.yMax - vp.yMin);

      onViewportChange({
        xMin: vp.xMin - dxWorld,
        xMax: vp.xMax - dxWorld,
        yMin: vp.yMin + dyWorld,
        yMax: vp.yMax + dyWorld,
      });
      return;
    }

    const wx = toWorldX(px, rect.width, viewport);
    const wy = toWorldY(py, rect.height, viewport);
    let fx: number | undefined = undefined;
    if (
      result?.ok &&
      result.evaluatePrimary &&
      result.operation !== "parametric" &&
      result.operation !== "polar"
    ) {
      const val = result.evaluatePrimary(wx);
      if (Number.isFinite(val)) fx = val;
    }
    onHoverCoords({ x: wx, y: wy, fx });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      lastPinchDistRef.current = null;
    }
    if (isDraggingRef.current) {
      isDraggingRef.current = false;
      dragStartRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handlePointerLeave = () => {
    pointerPxRef.current = null;
    onHoverCoords(null);
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full cursor-crosshair overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className="block h-full w-full touch-none"
      />
    </div>
  );
};
