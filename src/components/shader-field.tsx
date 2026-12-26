"use client";

import { useEffect, useRef } from "react";

/**
 * Full-bleed WebGL backdrop for the homepage hero: a slow, domain-warped field of
 * warm sand clouds with gold veins that bend toward the pointer.
 *
 * Raw WebGL (one quad, one fragment shader) so it costs a few KB, not a scene
 * graph. Renders at reduced resolution, pauses off-screen and in hidden tabs,
 * and draws a single still frame under prefers-reduced-motion. If WebGL is
 * unavailable the CSS gradient on the wrapper remains as the fallback.
 */

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform float uScroll;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p * 2.02; a *= 0.5; }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes.xy;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes.xy) / min(uRes.x, uRes.y);
  float t = uTime * 0.045;

  // Pointer lens: space bends gently toward the cursor.
  vec2 m = uPointer * vec2(uRes.x / min(uRes.x, uRes.y), uRes.y / min(uRes.x, uRes.y)) * 0.5;
  vec2 d = p - m;
  p -= d * 0.22 * exp(-dot(d, d) * 3.0);

  p.y += uScroll * 0.6;

  vec2 q = vec2(fbm(p * 1.3 + t), fbm(p * 1.3 - t + 4.7));
  vec2 r = vec2(fbm(p * 1.6 + 2.2 * q + vec2(1.7, 9.2) + t * 1.4),
                fbm(p * 1.6 + 2.2 * q + vec2(8.3, 2.8) - t * 1.1));
  float f = fbm(p * 1.4 + 2.6 * r);

  vec3 paper = vec3(0.984, 0.976, 0.961);
  vec3 sand  = vec3(0.953, 0.918, 0.851);
  vec3 honey = vec3(0.925, 0.835, 0.660);
  vec3 gold  = vec3(0.851, 0.647, 0.298);

  // Soft sand clouds on warm paper.
  vec3 col = mix(paper, sand, smoothstep(0.2, 0.85, f));
  col = mix(col, honey, smoothstep(0.6, 1.0, length(q)) * 0.35);

  // Gold veins where the warp folds over itself.
  float vein = smoothstep(0.04, 0.0, abs(f - 0.56 - 0.05 * sin(t * 6.0))) * smoothstep(0.25, 0.8, r.x);
  col = mix(col, gold, vein * 0.55);
  col = mix(col, honey, pow(smoothstep(0.55, 0.95, f), 2.0) * 0.45);

  // Pointer warmth.
  col = mix(col, honey, 0.35 * exp(-dot(d, d) * 6.0));

  // Fade to paper at the edges and bottom so type stays crisp.
  float edge = smoothstep(0.25, 1.15, length((uv - vec2(0.62, 0.6)) * vec2(1.1, 1.3)));
  col = mix(col, paper, edge);
  col = mix(col, paper, smoothstep(0.4, 0.0, uv.y));

  // Film grain.
  col += (hash(gl_FragCoord.xy + uTime) - 0.5) * 0.015;

  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export function ShaderField({ className = "" }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const uRes = gl.getUniformLocation(prog, "uRes");
    const uTime = gl.getUniformLocation(prog, "uTime");
    const uPointer = gl.getUniformLocation(prog, "uPointer");
    const uScroll = gl.getUniformLocation(prog, "uScroll");

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    // Render below native resolution: the field is soft by nature.
    const scale = coarse ? 0.4 : 0.55;

    function resize() {
      const w = Math.max(1, Math.floor(canvas!.clientWidth * scale));
      const h = Math.max(1, Math.floor(canvas!.clientHeight * scale));
      if (canvas!.width !== w || canvas!.height !== h) {
        canvas!.width = w;
        canvas!.height = h;
        gl!.viewport(0, 0, w, h);
      }
      gl!.uniform2f(uRes, w, h);
    }
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const target = { x: 0.35, y: 0.1 };
    const pointer = { x: 0.35, y: 0.1 };
    function onPointer(e: PointerEvent) {
      const r = canvas!.getBoundingClientRect();
      target.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      target.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    }
    window.addEventListener("pointermove", onPointer, { passive: true });

    let visible = true;
    const io = new IntersectionObserver((en) => {
      visible = en[0]?.isIntersecting ?? true;
    });
    io.observe(canvas);

    const start = performance.now();
    let raf = 0;
    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden) return;
      pointer.x += (target.x - pointer.x) * 0.05;
      pointer.y += (target.y - pointer.y) * 0.05;
      const r = canvas!.getBoundingClientRect();
      const scroll = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)));
      gl!.uniform1f(uTime, (now - start) / 1000 + 20);
      gl!.uniform2f(uPointer, pointer.x, pointer.y);
      gl!.uniform1f(uScroll, scroll);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }

    if (reduce) {
      gl.uniform1f(uTime, 24);
      gl.uniform2f(uPointer, pointer.x, pointer.y);
      gl.uniform1f(uScroll, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      raf = requestAnimationFrame(frame);
    }
    canvas.dataset.ready = "1";

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className={`pointer-events-none absolute inset-0 h-full w-full opacity-0 transition-opacity duration-[1600ms] data-[ready=1]:opacity-100 ${className}`}
    />
  );
}
