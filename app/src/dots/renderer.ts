import type { Layout } from './layouts';

type Rgb = [number, number, number];
/** Opaque colours, 0 to 1: one per tone, and the paper they are printed on. */
export interface Palette {
  tones: Rgb[];
  paper: Rgb;
}
/** Room in the shader: the plain tones, a colour per genre and one for no genre. */
export const MAX_TONES = 16;

export interface Renderer {
  /** False for the fallback, which only draws finished layouts. */
  animates: boolean;
  /** Draws the dots on their way from one layout to the next; t runs from 0 to 1. */
  setLayouts: (from: Pick<Layout, 'xy' | 'tone' | 'dot'>, to: Pick<Layout, 'xy' | 'tone' | 'dot'>) => void;
  setPalette: (p: Palette) => void;
  resize: (w: number, h: number, dpr: number) => void;
  draw: (t: number) => void;
  dispose: () => void;
}

/** Share of the morph spent on the head start that older plays get over newer ones. */
const LAG = 0.45;

/** Progress of play i of n at time t. The vertex shader repeats this. */
export function progress(t: number, i: number, n: number): number {
  const p = Math.min(1, Math.max(0, t * (1 + LAG) - (LAG * i) / n));
  return p * p * (3 - 2 * p);
}

const VERTEX = `#version 300 es
in vec2 a; in vec2 b; in vec2 tone;
uniform vec2 res; uniform float t, n, size, top;
uniform vec3 pal[${MAX_TONES}], paper;
out vec3 color;
void main() {
  float id = float(gl_VertexID);
  float p = clamp(t * ${(1 + LAG).toFixed(2)} - ${LAG.toFixed(2)} * id / n, 0., 1.);
  p = p * p * (3. - 2. * p);
  vec2 at = mix(a, b, p) / res * 2. - 1.;
  bool lit = tone.y > 1.5;
  gl_Position = lit == (top > .5) ? vec4(at.x, -at.y, 0., 1.) : vec4(2., 2., 0., 1.);
  gl_PointSize = size;
  // A little uneven, like ink, so neighbours in a full stack still read as single marks.
  float ink = .62 + .38 * fract(sin(id * 12.9898) * 43758.5453);
  color = mix(paper, mix(pal[int(tone.x)], pal[int(tone.y)], p), ink);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
in vec3 color; out vec4 frag;
uniform float round_;
void main() {
  if (round_ > .5 && distance(gl_PointCoord, vec2(.5)) > .5) discard;
  frag = vec4(color, 1.);
}`;

/**
 * Null means this canvas cannot be used: no WebGL2 when it was asked for, or no canvas at all (tests).
 * A canvas that has handed out one kind of context never gives the other, so a retry needs a fresh one.
 */
export function createRenderer(canvas: HTMLCanvasElement, n: number, useGl: boolean): Renderer | null {
  if (!useGl) return typeof CanvasRenderingContext2D === 'undefined' ? null : flat(canvas);
  if (typeof WebGL2RenderingContext === 'undefined') return null;
  const gl = canvas.getContext('webgl2', { antialias: false });
  return gl && webgl(gl, canvas, n);
}

function webgl(gl: WebGL2RenderingContext, canvas: HTMLCanvasElement, n: number): Renderer | null {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const attribute = (name: string, bytes: number, type: number) => {
    const buffer = gl.createBuffer();
    const at = gl.getAttribLocation(program, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, bytes, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, type, false, 0, 0);
    return (data: Float32Array | Uint8Array) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    };
  };
  const setA = attribute('a', n * 8, gl.FLOAT);
  const setB = attribute('b', n * 8, gl.FLOAT);
  const setTone = attribute('tone', n * 2, gl.UNSIGNED_BYTE);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const uniforms = {
    t: u('t'),
    size: u('size'),
    top: u('top'),
    res: u('res'),
    pal: u('pal'),
    paper: u('paper'),
    round: u('round_'),
  };
  gl.uniform1f(u('n'), n);

  const tones = new Uint8Array(n * 2);
  let dpr = 1;
  let sizes = [1, 1];
  return {
    animates: true,
    setLayouts(from, to) {
      setA(from.xy);
      setB(to.xy);
      for (let i = 0; i < n; i++) {
        tones[i * 2] = from.tone[i];
        tones[i * 2 + 1] = to.tone[i];
      }
      setTone(tones);
      sizes = [from.dot, to.dot];
    },
    setPalette({ tones, paper }) {
      gl.uniform3fv(uniforms.pal, tones.flat());
      gl.uniform3fv(uniforms.paper, paper);
    },
    resize(w, h, ratio) {
      dpr = ratio;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uniforms.res, canvas.width / dpr, canvas.height / dpr);
    },
    draw(t) {
      const size = Math.max(1, (sizes[0] + (sizes[1] - sizes[0]) * t) * dpr);
      gl.uniform1f(uniforms.t, t);
      gl.uniform1f(uniforms.size, size);
      gl.uniform1f(uniforms.round, size >= 3 ? 1 : 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (const top of [0, 1]) {
        gl.uniform1f(uniforms.top, top);
        gl.drawArrays(gl.POINTS, 0, n);
      }
    },
    dispose: () => gl.deleteProgram(program),
  };
}

type Drawn = Pick<Layout, 'xy' | 'tone' | 'dot'>;

/** Prints a finished layout on a plain canvas; the fallback and the share card both use it. */
export function printDots(
  ctx: CanvasRenderingContext2D,
  { xy, tone, dot }: Drawn,
  palette: Palette,
  dpr = 1,
) {
  const size = Math.max(1, dot * dpr);
  const n = tone.length;
  const round = size >= 3;
  for (const [t, [r, g, b]] of palette.tones.entries()) {
    ctx.fillStyle = `rgb(${r * 255} ${g * 255} ${b * 255})`;
    if (round) ctx.beginPath();
    for (let i = 0; i < n; i++) {
      if (tone[i] !== t) continue;
      const x = xy[i * 2] * dpr;
      const y = xy[i * 2 + 1] * dpr;
      if (!round) ctx.fillRect(x - size / 2, y - size / 2, size, size);
      else {
        ctx.moveTo(x + size / 2, y);
        ctx.arc(x, y, size / 2, 0, 7);
      }
    }
    if (round) ctx.fill();
  }
}

/** Fallback: draws only the finished layout, so scenes switch instead of moving. */
function flat(canvas: HTMLCanvasElement): Renderer | null {
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let palette: Palette | null = null;
  let to: Drawn | null = null;
  let dpr = 1;
  return {
    animates: false,
    setLayouts: (_, next) => (to = next),
    setPalette: (p) => (palette = p),
    resize(w, h, ratio) {
      dpr = ratio;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    },
    draw() {
      if (!to || !palette) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      printDots(ctx, to, palette, dpr);
    },
    dispose: () => {},
  };
}
