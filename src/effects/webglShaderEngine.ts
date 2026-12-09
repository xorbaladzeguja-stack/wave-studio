import { hexToRgbTuple } from './colorUtils';

export type WebGLShaderId = 'tunnel3D' | 'metaballBlobs' | 'auroraWave';

export interface ShaderUniformParams {
  t: number;
  bass: number;
  mid: number;
  treble: number;
  beat: number;
  speed: number;
  intensity: number;
  primaryHex: string;
  secondaryHex: string;
  tertiaryHex?: string;
}

interface CompiledProgram {
  program: WebGLProgram;
  uRes: WebGLUniformLocation | null;
  uTime: WebGLUniformLocation | null;
  uBands: WebGLUniformLocation | null;
  uSpeedInt: WebGLUniformLocation | null;
  uColorA: WebGLUniformLocation | null;
  uColorB: WebGLUniformLocation | null;
  uColorC: WebGLUniformLocation | null;
}

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SHADERS: Record<WebGLShaderId, string> = {
  tunnel3D: `
precision mediump float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform vec4 uBands; // bass, mid, treble, beat
uniform vec2 uSpeedInt; // speed, intensity
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

void main() {
  vec2 uv = (vUv - 0.5) * vec2(uRes.x / max(1.0, uRes.y), 1.0);
  float bass = uBands.x;
  float mid = uBands.y;
  float treble = uBands.z;
  float beat = uBands.w;

  // Dynamic camera sway from mid + kick zoom impulse
  uv += vec2(sin(uTime * 0.9), cos(uTime * 0.7)) * (0.04 + mid * 0.08);
  float r = length(uv);
  float angle = atan(uv.y, uv.x);

  float depth = (0.38 + bass * 0.28 + beat * 0.18) / max(0.06, r);
  float zFlow = uTime * (1.4 + uSpeedInt.x * 2.4) + depth;
  float twist = angle + depth * (0.28 + mid * 0.55) + sin(uTime * 0.5) * 0.4;

  // Polygonal / hexagonal ring walls + longitudinal neon rails
  float rings = abs(sin(zFlow * 2.8));
  float ringEdge = smoothstep(0.92 - bass * 0.14, 0.995, rings);

  float spokeCount = 8.0;
  float spokes = abs(cos(twist * spokeCount * 0.5));
  float railEdge = smoothstep(0.93 - treble * 0.12, 0.996, spokes);

  float gridGlow = ringEdge * (1.2 + beat * 0.9) + railEdge * (0.65 + treble * 1.15);
  float waveBand = 0.5 + 0.5 * sin(zFlow * 1.15 - twist * 2.0);

  vec3 col = mix(uColorA, uColorB, waveBand);
  col = mix(col, uColorC, railEdge * 0.65);

  float vignetteDepth = smoothstep(0.02, 0.42, r) * exp(-r * (1.25 - bass * 0.25));
  float coreLight = exp(-r * (6.0 - beat * 2.2)) * (0.65 + bass * 0.8 + beat * 0.6);

  vec3 finalRgb = col * gridGlow * vignetteDepth * (0.75 + uSpeedInt.y * 0.55) + mix(uColorB, vec3(1.0), 0.55) * coreLight;
  float alpha = clamp(length(finalRgb) * 0.95, 0.0, 1.0);
  gl_FragColor = vec4(finalRgb, alpha);
}
`,

  metaballBlobs: `
precision mediump float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform vec4 uBands; // bass, mid, treble, beat
uniform vec2 uSpeedInt;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uRes.x / max(1.0, uRes.y), 1.0) * 2.1;
  float bass = uBands.x;
  float mid = uBands.y;
  float treble = uBands.z;
  float beat = uBands.w;
  float t = uTime * (0.55 + uSpeedInt.x * 1.15);

  float k = 0.34 + mid * 0.22;
  float d = 10.0;

  // Central bass-reactive liquid core
  float coreR = 0.26 + bass * 0.19 + beat * 0.1;
  d = length(p) - coreR;

  // 6 orbiting metaballs driven by mid & treble harmonics
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float ang = t * (0.7 + fi * 0.14) + fi * 1.0472;
    float orbit = 0.28 + 0.36 * sin(t * 0.6 + fi * 1.7) + mid * 0.22 + bass * 0.1;
    vec2 center = vec2(cos(ang), sin(ang * 1.15 + mid * 0.6)) * orbit;
    float br = 0.14 + 0.05 * sin(t * 1.8 + fi) + (i < 2 ? bass * 0.09 : treble * 0.08);
    d = smin(d, length(p - center) - br, k);
  }

  float body = smoothstep(0.03, -0.025, d);
  float rim = smoothstep(0.09, 0.0, abs(d)) * (0.65 + treble * 1.1 + beat * 0.5);
  float halo = exp(-max(0.0, d) * (5.5 - bass * 2.0)) * (0.42 + bass * 0.45);

  // Specular & internal liquid gradient
  float grad = clamp(0.5 + 0.5 * sin(p.x * 2.4 - p.y * 1.9 + t * 1.3), 0.0, 1.0);
  vec3 liquidCol = mix(uColorA, uColorB, grad);
  vec3 sheen = mix(uColorC, vec3(1.0), 0.55) * smoothstep(-0.08, -0.24, d) * (0.4 + treble * 0.6);

  vec3 rgb = liquidCol * (body * (0.85 + uSpeedInt.y * 0.3) + halo) + sheen + mix(uColorB, vec3(1.0), 0.4) * rim;
  float alpha = clamp(body * 0.92 + rim * 0.8 + halo * 0.75, 0.0, 1.0);
  gl_FragColor = vec4(rgb, alpha);
}
`,

  auroraWave: `
precision mediump float;
varying vec2 vUv;
uniform vec2 uRes;
uniform float uTime;
uniform vec4 uBands; // bass, mid, treble, beat
uniform vec2 uSpeedInt;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

void main() {
  vec2 uv = vUv;
  float bass = uBands.x;
  float mid = uBands.y;
  float treble = uBands.z;
  float beat = uBands.w;
  float t = uTime * (0.35 + uSpeedInt.x * 0.85);

  vec3 sky = vec3(0.0);
  float totalAlpha = 0.0;

  // 3 volumetric undulating aurora ribbons
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float bandOffset = 0.24 + fi * 0.17;
    float wave = sin(uv.x * (3.2 + fi * 1.4) + t * (0.9 + fi * 0.25) + mid * 2.2) * (0.09 + bass * 0.08);
    float n = noise(vec2(uv.x * (5.0 + fi * 2.5) - t * 0.5, fi * 3.1 + t * 0.2));
    float yCenter = bandOffset + wave + (n - 0.5) * (0.14 + mid * 0.1);

    float distBelow = uv.y - yCenter;
    // Curtain streaks extend upward from the ribbon spine
    float curtain = exp(-abs(distBelow) * (distBelow > 0.0 ? (5.2 - bass * 2.1) : 18.0));
    float rays = 0.55 + 0.45 * sin(uv.x * (28.0 + fi * 9.0) + n * 6.0 - t * 1.6);
    float ribbonPower = curtain * rays * (0.65 + uSpeedInt.y * 0.45 + beat * 0.35);

    vec3 rCol = i == 0 ? uColorA : (i == 1 ? uColorB : uColorC);
    rCol = mix(rCol, vec3(0.95, 1.0, 0.98), smoothstep(0.75, 1.2, ribbonPower) * (0.3 + treble * 0.4));
    sky += rCol * ribbonPower * 0.68;
    totalAlpha += ribbonPower * 0.55;
  }

  // Treble-driven subtle starfield shimmer in upper sky
  vec2 starGrid = floor(uv * vec2(uRes.x / max(1.0, uRes.y) * 52.0, 52.0));
  float starRand = hash(starGrid);
  if (starRand > 0.985 && uv.y > 0.22) {
    float twinkle = 0.35 + 0.65 * sin(uTime * (2.5 + starRand * 4.0) + starRand * 20.0);
    float starBright = twinkle * (0.35 + treble * 1.25);
    sky += mix(uColorA, vec3(1.0), 0.7) * starBright * 0.55;
    totalAlpha += starBright * 0.3;
  }

  float edgeFade = smoothstep(0.0, 0.16, uv.y) * smoothstep(1.0, 0.88, uv.y);
  gl_FragColor = vec4(sky * edgeFade, clamp(totalAlpha * edgeFade, 0.0, 1.0));
}
`,
};

class SharedWebGLShaderEngine {
  private canvas: HTMLCanvasElement | null = null;
  private gl: WebGLRenderingContext | null = null;
  private programs = new Map<WebGLShaderId, CompiledProgram>();
  private quadBuf: WebGLBuffer | null = null;
  private failed = false;

  private ensureContext(w: number, h: number): WebGLRenderingContext | null {
    if (this.failed) return null;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = Math.max(8, w);
      this.canvas.height = Math.max(8, h);
      const opts: WebGLContextAttributes = {
        alpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
        powerPreference: 'high-performance',
      };
      this.gl =
        (this.canvas.getContext('webgl2', opts) as WebGLRenderingContext | null) ||
        this.canvas.getContext('webgl', opts) ||
        (this.canvas.getContext('experimental-webgl', opts) as WebGLRenderingContext | null);

      if (!this.gl) {
        this.failed = true;
        return null;
      }

      this.quadBuf = this.gl.createBuffer();
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.quadBuf);
      this.gl.bufferData(
        this.gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        this.gl.STATIC_DRAW
      );

      this.canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        this.programs.clear();
        this.gl = null;
      });
    }

    const gl = this.gl;
    if (!gl || gl.isContextLost()) return null;

    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    return gl;
  }

  private compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
    const sh = gl.createShader(type);
    if (!sh) return null;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  }

  private getProgram(gl: WebGLRenderingContext, id: WebGLShaderId): CompiledProgram | null {
    const existing = this.programs.get(id);
    if (existing) return existing;

    const vs = this.compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = this.compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SHADERS[id]);
    if (!vs || !fs) return null;

    const prog = gl.createProgram();
    if (!prog) return null;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }

    const compiled: CompiledProgram = {
      program: prog,
      uRes: gl.getUniformLocation(prog, 'uRes'),
      uTime: gl.getUniformLocation(prog, 'uTime'),
      uBands: gl.getUniformLocation(prog, 'uBands'),
      uSpeedInt: gl.getUniformLocation(prog, 'uSpeedInt'),
      uColorA: gl.getUniformLocation(prog, 'uColorA'),
      uColorB: gl.getUniformLocation(prog, 'uColorB'),
      uColorC: gl.getUniformLocation(prog, 'uColorC'),
    };
    this.programs.set(id, compiled);
    return compiled;
  }

  renderToContext(
    ctx: CanvasRenderingContext2D,
    shaderId: WebGLShaderId,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
    qualityScale: number,
    params: ShaderUniformParams
  ): boolean {
    if (dw < 4 || dh < 4) return false;
    // Scale internal GPU shader resolution adaptively for smooth 60fps on mobile
    const resScale = Math.max(0.32, Math.min(0.85, 0.42 + qualityScale * 0.43));
    const gw = Math.max(32, Math.min(1280, Math.round(dw * resScale)));
    const gh = Math.max(32, Math.min(1280, Math.round(dh * resScale)));

    const gl = this.ensureContext(gw, gh);
    if (!gl || !this.canvas) return false;

    const prog = this.getProgram(gl, shaderId);
    if (!prog) return false;

    gl.viewport(0, 0, gw, gh);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(prog.program);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    const aPos = gl.getAttribLocation(prog.program, 'aPos');
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    const [r1, g1, b1] = hexToRgbTuple(params.primaryHex);
    const [r2, g2, b2] = hexToRgbTuple(params.secondaryHex);
    const [r3, g3, b3] = hexToRgbTuple(params.tertiaryHex || params.secondaryHex);

    if (prog.uRes) gl.uniform2f(prog.uRes, gw, gh);
    if (prog.uTime) gl.uniform1f(prog.uTime, params.t);
    if (prog.uBands) {
      gl.uniform4f(prog.uBands, params.bass, params.mid, params.treble, params.beat);
    }
    if (prog.uSpeedInt) {
      gl.uniform2f(prog.uSpeedInt, params.speed, params.intensity);
    }
    if (prog.uColorA) gl.uniform3f(prog.uColorA, r1 / 255, g1 / 255, b1 / 255);
    if (prog.uColorB) gl.uniform3f(prog.uColorB, r2 / 255, g2 / 255, b2 / 255);
    if (prog.uColorC) gl.uniform3f(prog.uColorC, r3 / 255, g3 / 255, b3 / 255);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    ctx.drawImage(this.canvas, dx, dy, dw, dh);
    return true;
  }
}

export const sharedWebGLEngine = new SharedWebGLShaderEngine();
