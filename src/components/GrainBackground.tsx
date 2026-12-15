"use client";

import React, { useEffect, useRef } from "react";

interface GrainBackgroundProps {
  /** Subtlety multiplier (default 1.0; slightly higher during boot sequence) */
  intensity?: number;
  className?: string;
}

const VERTEX_SHADER = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main() {
    v_uv = a_position * 0.5 + 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER = `
  precision highp float;
  varying vec2 v_uv;

  uniform float u_time;
  uniform vec2 u_resolution;
  uniform vec2 u_mouse;
  uniform float u_mouseVel;
  uniform float u_intensity;

  float hash12(vec2 p) {
    vec3 p3  = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash12(i);
    float b = hash12(i + vec2(1.0, 0.0));
    float c = hash12(i + vec2(0.0, 1.0));
    float d = hash12(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  void main() {
    vec2 uv = v_uv;
    vec2 aspect = vec2(u_resolution.x / max(u_resolution.y, 1.0), 1.0);

    // Subtle cursor-reactive displacement & parallax
    vec2 mouseDelta = (uv - u_mouse) * aspect;
    float dist = length(mouseDelta);
    float radius = 0.28;
    float influence = exp(-dist * dist / (radius * radius));

    // Gentle ripple + directional pull near pointer
    float ripple = sin(dist * 36.0 - u_time * 3.2) * 0.0025 * influence * (0.4 + u_mouseVel);
    vec2 dir = dist > 0.0001 ? mouseDelta / dist : vec2(0.0);
    vec2 displacedUv = uv + dir * (ripple - 0.006 * influence) + (u_mouse - 0.5) * 0.008;

    // Multi-layer organic film grain
    vec2 px = displacedUv * u_resolution;

    // Layer 1: Ultra-fine high-frequency sensor grain (organic temporal jitter)
    float t1 = floor(u_time * 18.0);
    float fineGrain = hash12(px + vec2(t1 * 17.3, t1 * 31.7));

    // Layer 2: Medium-scale drifting grain
    vec2 drift1 = vec2(sin(u_time * 0.23) * 14.0, cos(u_time * 0.19) * 11.0);
    float medGrain = valueNoise(px * 0.35 + drift1);

    // Layer 3: Large atmospheric monochrome clouding
    vec2 drift2 = vec2(cos(u_time * 0.07) * 3.0, sin(u_time * 0.09) * 3.0);
    float macroNoise = valueNoise(displacedUv * 5.0 * aspect + drift2);

    // Subtle cursor halo illumination in pure monochrome
    float cursorGlow = influence * 0.022 * (0.65 + 0.35 * sin(u_time * 1.5));

    float combined =
      (fineGrain - 0.5) * 0.052 +
      (medGrain - 0.5) * 0.032 +
      (macroNoise - 0.5) * 0.026 +
      cursorGlow;

    // Base deep black #030303 -> #080808 with subtle radial vignette
    float vig = 1.0 - smoothstep(0.35, 1.25, length((uv - 0.5) * aspect));
    float baseLum = 0.012 + 0.014 * vig;

    float lum = clamp(baseLum + combined * u_intensity, 0.0, 0.16);
    gl_FragColor = vec4(vec3(lum), 1.0);
  }
`;

export const GrainBackground: React.FC<GrainBackgroundProps> = ({
  intensity = 1.0,
  className = "",
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const intensityRef = useRef(intensity);
  intensityRef.current = intensity;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const mouse = { x: 0.5, y: 0.5, targetX: 0.5, targetY: 0.5, vel: 0 };

    const onPointerMove = (e: PointerEvent) => {
      const nx = e.clientX / Math.max(window.innerWidth, 1);
      const ny = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
      const dx = nx - mouse.targetX;
      const dy = ny - mouse.targetY;
      mouse.vel = Math.min(1.5, Math.hypot(dx, dy) * 28.0);
      mouse.targetX = nx;
      mouse.targetY = ny;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
    });

    if (gl) {
      const compile = (type: number, src: string) => {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          gl.deleteShader(shader);
          return null;
        }
        return shader;
      };

      const vs = compile(gl.VERTEX_SHADER, VERTEX_SHADER);
      const fs = compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER);

      if (vs && fs) {
        const program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);

          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.useProgram(program);

            const buffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
              gl.STATIC_DRAW
            );

            const posLoc = gl.getAttribLocation(program, "a_position");
            gl.enableVertexAttribArray(posLoc);
            gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

            const uTime = gl.getUniformLocation(program, "u_time");
            const uRes = gl.getUniformLocation(program, "u_resolution");
            const uMouse = gl.getUniformLocation(program, "u_mouse");
            const uMouseVel = gl.getUniformLocation(program, "u_mouseVel");
            const uIntensity = gl.getUniformLocation(program, "u_intensity");

            const resize = () => {
              const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
              canvas.width = Math.floor(window.innerWidth * dpr);
              canvas.height = Math.floor(window.innerHeight * dpr);
              gl.viewport(0, 0, canvas.width, canvas.height);
            };
            resize();
            window.addEventListener("resize", resize);

            let rafId = 0;
            const start = performance.now();

            const render = (now: number) => {
              const elapsed = (now - start) * 0.001;
              mouse.x += (mouse.targetX - mouse.x) * 0.08;
              mouse.y += (mouse.targetY - mouse.y) * 0.08;
              mouse.vel *= 0.92;

              gl.uniform1f(uTime, prefersReducedMotion ? 0.0 : elapsed);
              gl.uniform2f(uRes, canvas.width, canvas.height);
              gl.uniform2f(uMouse, mouse.x, mouse.y);
              gl.uniform1f(uMouseVel, prefersReducedMotion ? 0.0 : mouse.vel);
              gl.uniform1f(uIntensity, intensityRef.current);

              gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

              if (!prefersReducedMotion) {
                rafId = requestAnimationFrame(render);
              }
            };

            rafId = requestAnimationFrame(render);

            return () => {
              cancelAnimationFrame(rafId);
              window.removeEventListener("resize", resize);
              window.removeEventListener("pointermove", onPointerMove);
              gl.deleteBuffer(buffer);
              gl.deleteProgram(program);
              gl.deleteShader(vs);
              gl.deleteShader(fs);
            };
          }
        }
      }
    }

    // Static / Canvas 2D fallback
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return () => window.removeEventListener("pointermove", onPointerMove);
    }

    const drawStatic2D = () => {
      const w = (canvas.width = Math.floor(window.innerWidth * 0.5));
      const h = (canvas.height = Math.floor(window.innerHeight * 0.5));
      const img = ctx.createImageData(w, h);
      const data = img.data;
      for (let i = 0; i < data.length; i += 4) {
        const v = Math.floor(Math.random() * 14);
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    };

    drawStatic2D();
    window.addEventListener("resize", drawStatic2D);

    return () => {
      window.removeEventListener("resize", drawStatic2D);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 h-full w-full pointer-events-none z-0 ${className}`}
    />
  );
};
