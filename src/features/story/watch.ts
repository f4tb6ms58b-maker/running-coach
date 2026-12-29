/**
 * The 3D running watch, in plain WebGL (no library): built from a few meshes, lit like a product
 * in a studio (soft boxes reflected in every surface), and pulled apart layer by layer.
 */
import { backFace, boardFace, screenFace } from "./faces";
import { type Mesh, bar, button, ring, strap } from "./geometry";

export interface Pose {
  /** 0: assembled, 1: layers apart. */
  open: number;
  /** The layer in focus: 0 screen, 1 plan, 2 board, 3 back; -1 for the whole watch. */
  focus: number;
  /** Extra turn from the pointer, radians. */
  turnX: number;
  turnY: number;
  /** 0..1 through the story, for a slow turn. */
  along: number;
}

export interface Watch {
  draw(p: Pose): void;
  resize(): void;
}

const VERT = `#version 300 es
layout(location=0) in vec3 pos; layout(location=1) in vec3 nor; layout(location=2) in vec2 uv;
uniform mat4 uModel, uView; out vec3 vPos, vNor; out vec2 vUv; out float vUp;
void main(){ vec4 w = uModel*vec4(pos,1.); vPos=w.xyz; vNor=mat3(uModel)*nor; vUv=uv; vUp=nor.z; gl_Position=uView*w; }`;

const FRAG = `#version 300 es
precision highp float;
in vec3 vPos, vNor; in vec2 vUv; in float vUp; out vec4 outColor;
uniform vec3 uEye, uColor; uniform float uRough, uMetal, uAlpha, uDim; uniform int uKind; uniform sampler2D uTex;

// One soft box: a rectangle of light far away in direction c.
float box(vec3 d, vec3 c, vec3 up, vec2 size, float soft){
  c = normalize(c); vec3 u = normalize(cross(up,c)), v = cross(c,u); float t = dot(d,c);
  if(t<=0.) return 0.;
  vec2 p = abs(vec2(dot(d,u),dot(d,v))/t) - size;
  return (1.-smoothstep(-soft,soft,p.x))*(1.-smoothstep(-soft,soft,p.y));
}
vec3 studio(vec3 d, float rough){
  float s = .06 + rough*.9;
  vec3 c = mix(vec3(.02,.045,.17), vec3(.16,.24,.62), smoothstep(-.6,.9,d.y));
  c += vec3(1.,.99,.96)*2.3*box(d, vec3(.25,1.,.55), vec3(0,0,1), vec2(.75,.32), s);
  c += vec3(.9,.95,1.)*1.7*box(d, vec3(-1.,.15,.5), vec3(0,1,0), vec2(.16,.9), s);
  c += vec3(.75,.84,1.)*1.1*box(d, vec3(1.,.05,-.1), vec3(0,1,0), vec2(.22,1.), s);
  c += vec3(1.,.82,.25)*.35*box(d, vec3(.2,-1.,.3), vec3(0,0,1), vec2(.8,.5), s);
  return c / (1.+rough*.8);
}
void main(){
  vec3 v = normalize(uEye-vPos), n = normalize(vNor); if(dot(n,v)<0.) n=-n;
  vec3 base = uColor; float glow = 0., printed = 1.;
  if(uKind==1 && vUp>.9){ base = texture(uTex, vUv*vec2(.5,-.5)+.5).rgb; base*=base; glow=.55; printed=.25; }
  if(uKind==2 && vUp>-2.){ // the strap is a running track: white lane lines
    float w = fwidth(vUv.x)*1.2, l = 1.;
    for(int i=0;i<4;i++) l = min(l, smoothstep(.016-w,.016+w,abs(vUv.x-(-.6+.4*float(i)))));
    base = mix(vec3(.88), uColor, l);
  }
  float f = pow(1.-max(dot(n,v),0.),5.);
  vec3 spec0 = mix(vec3(.045), base, uMetal);
  vec3 refl = studio(reflect(-v,n), uRough)*(spec0+(1.-spec0)*f*(1.-uRough*.7));
  float key = max(dot(n,normalize(vec3(.25,1.,.75))),0.), fill = max(dot(n,normalize(vec3(-.9,.2,.6))),0.);
  vec3 lit = base*(1.-uMetal)*(.28+.2*n.y + key*.95 + fill*.35);
  vec3 c = lit + refl*printed + base*glow;
  float a = uAlpha;
  if(uKind==3){ // glass: only the lights show in it, and its edge
    float shine = smoothstep(.5,2.2,studio(reflect(-v,n),.02).r)*.07 + f*.5;
    float d = vUv.x+vUv.y*.7; // a window reflected across it
    shine += .13*smoothstep(.1,.12,d)*(1.-smoothstep(.5,.52,d)) + .08*smoothstep(.6,.62,d)*(1.-smoothstep(.7,.72,d));
    c = vec3(.93,.96,1.); a = clamp(.03+shine,0.,.7)*uAlpha; }
  c = c/(1.+c*.18);                            // roll off the brightest reflections
  c = mix(c, vec3(.012,.035,.28), uDim);       // layers out of focus sink into the background
  c = pow(max(c,0.), vec3(1./2.2));
  outColor = vec4(c*a, a);
}`;

type M4 = Float32Array;
const mul = (a: M4, b: M4): M4 => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const move = (x: number, y: number, z: number) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const rotX = (t: number) => new Float32Array([1, 0, 0, 0, 0, Math.cos(t), Math.sin(t), 0, 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 0, 1]);
const rotY = (t: number) => new Float32Array([Math.cos(t), 0, -Math.sin(t), 0, 0, 1, 0, 0, Math.sin(t), 0, Math.cos(t), 0, 0, 0, 0, 1]);
const rotZ = (t: number) => new Float32Array([Math.cos(t), Math.sin(t), 0, 0, -Math.sin(t), Math.cos(t), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

const linear = (hex: string): [number, number, number] => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number];
const BLUE = linear("#1a3acb"), DEEP = linear("#132c9e"), WHITE = linear("#eef1fb"), STEEL = linear("#c7d0ee"), BIB = linear("#ffd23f");

interface Part {
  vao: WebGLVertexArrayObject;
  count: number;
  color: [number, number, number];
  rough: number;
  metal: number;
  kind: 0 | 1 | 2 | 3;
  tex?: WebGLTexture;
  /** How far along the axis it travels when the watch opens. */
  lift: number;
  layer: number;
  /** Flat inside the closed watch, standing up as it opens. */
  grows?: boolean;
  /** Straps slide outwards and fade instead. */
  side?: 1 | -1;
}

/** Heights of the plan's weeks around the ring: building, an easier week every fourth, a taper. */
const WEEKS = [0.42, 0.5, 0.58, 0.4, 0.6, 0.7, 0.8, 0.54, 0.82, 0.92, 1, 0.66, 0.9, 0.62, 0.38, 0.24];

/** Null when the browser has no WebGL 2. */
export function createWatch(canvas: HTMLCanvasElement, centred = false): Watch | null {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;

  const program = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn("watch shader:", gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  const u = (name: string) => gl.getUniformLocation(program, name);
  const at = { model: u("uModel"), view: u("uView"), eye: u("uEye"), color: u("uColor"), rough: u("uRough"), metal: u("uMetal"), alpha: u("uAlpha"), dim: u("uDim"), kind: u("uKind") };

  const upload = (m: Mesh) => {
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([loc, n, off]) => {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 32, off);
    });
    return { vao, count: m.length / 8 };
  };
  const texture = (el: HTMLCanvasElement) => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    return t;
  };
  const part = (m: Mesh, p: Omit<Part, "vao" | "count">): Part => ({ ...upload(m), ...p });

  const weeks = WEEKS.map((h, i) => bar(Math.PI / 2 - (i / WEEKS.length) * Math.PI * 2, 0.66, 0.15, 0.24, 0.03, 0.05 + h * 0.3));
  const parts: Part[] = [
    part(ring(0, 0.93, -0.27, -0.2, 0.03), { color: STEEL, rough: 0.35, metal: 0.2, kind: 1, tex: texture(backFace()), lift: -1.75, layer: 3 }),
    part(ring(0.86, 1, -0.24, 0.1, 0.05), { color: WHITE, rough: 0.28, metal: 0.8, kind: 0, lift: -1.05, layer: 3 }),
    part([...button(0), ...button(0.5), ...button(-0.5)], { color: BIB, rough: 0.3, metal: 0.35, kind: 0, lift: -1.05, layer: 3 }),
    part(ring(0, 0.84, -0.18, -0.13, 0.02), { color: BLUE, rough: 0.5, metal: 0, kind: 1, tex: texture(boardFace()), lift: -0.35, layer: 2 }),
    part([...bar(0.6, 0.6, 0.2, 0.2, -0.13, 0.05), ...bar(2.4, 0.62, 0.16, 0.24, -0.13, 0.04), ...bar(4.4, 0.55, 0.26, 0.2, -0.13, 0.05)], { color: STEEL, rough: 0.25, metal: 0.8, kind: 0, lift: -0.35, layer: 2 }),
    part(ring(0.44, 0.85, -0.02, 0.03, 0.02), { color: DEEP, rough: 0.35, metal: 0, kind: 0, lift: 0.3, layer: 1 }),
    part(weeks.filter((_, i) => i !== 10).flat(), { color: WHITE, rough: 0.4, metal: 0, kind: 0, lift: 0.3, layer: 1, grows: true }),
    part(weeks[10], { color: BIB, rough: 0.35, metal: 0, kind: 0, lift: 0.3, layer: 1, grows: true }),
    part(ring(0, 0.87, 0.06, 0.1, 0.015), { color: DEEP, rough: 0.3, metal: 0, kind: 1, tex: texture(screenFace()), lift: 1.15, layer: 0 }),
    part(ring(0.85, 1.01, 0.09, 0.17, 0.035), { color: DEEP, rough: 0.2, metal: 0.55, kind: 0, lift: 0.78, layer: 0 }),
    part(strap(1), { color: BLUE, rough: 0.55, metal: 0, kind: 2, lift: -1.05, layer: -1, side: 1 }),
    part(strap(-1), { color: BLUE, rough: 0.55, metal: 0, kind: 2, lift: -1.05, layer: -1, side: -1 }),
    part(ring(0, 0.88, 0.14, 0.18, 0.02), { color: WHITE, rough: 0.02, metal: 0, kind: 3, lift: 1.55, layer: 0 }),
  ];
  /** Where each layer sits when open: what the camera looks at. */
  const CENTER = [1.05, 0.4, -0.35, -1.05];

  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();

  const draw = ({ open, focus, turnX, turnY, along }: Pose) => {
    const aspect = canvas.width / canvas.height;
    const wide = aspect > 1;
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    // Focus may be between two layers while scrolling from one to the next.
    const f = Math.max(0, Math.min(3, focus)), lo = Math.floor(f), hi = Math.min(3, lo + 1);
    const near = focus < 0 ? 0 : 1;
    const look = mix(CENTER[lo], CENTER[hi], f - lo) * near * open;

    // Lying back as it opens, so the layers read as a stack.
    const tilt = mix(-0.34, -1.02, open) + turnX;
    const spin = mix(0.42, -0.55, along) + turnY;
    const turned = mul(rotX(tilt), rotZ(spin * open));
    const model = mul(rotY(spin * (1 - open)), turned);

    // The frame: the watch sits above the text on phones, beside it on wide screens.
    const half = centred ? Math.max(1.55, 1.3 / aspect) : wide ? 1.75 : 1.32 / aspect;
    const size = mix(half, half * (wide ? 0.98 : 1.02), open);
    const dist = 7.5;
    const n = 1, fr = 20, sy = dist / size, sx = sy / aspect;
    const proj = new Float32Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, (2 * fr * n) / (n - fr), 0]);
    // Shift the picture (not the camera), so the perspective stays centred on the watch.
    proj[8] = wide && !centred ? 0.44 : 0;
    proj[9] = wide || centred ? 0 : -0.34;
    const up = -Math.sin(tilt); // how much the watch's axis points up the screen
    const view = mul(proj, move(0, -look * up, -dist + near * open * 0.9));

    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(at.view, false, view);
    gl.uniform3f(at.eye, 0, look * up, dist - near * open * 0.9);
    for (const p of parts) {
      const alpha = p.side ? Math.max(0, 1 - open * 1.8) : 1;
      if (alpha === 0) continue;
      const m = mul(model, move(0, p.side ? p.side * open * 1.3 : 0, p.side ? 0 : p.lift * open));
      if (p.grows) for (let i = 8; i < 11; i++) m[i] *= 0.05 + 0.95 * open;
      const off = p.layer < 0 ? 0 : Math.min(1, Math.abs(p.layer - f)) * near * open * 0.72;
      gl.uniformMatrix4fv(at.model, false, m);
      gl.uniform3fv(at.color, p.color);
      gl.uniform1f(at.rough, p.rough);
      gl.uniform1f(at.metal, p.metal);
      gl.uniform1f(at.alpha, alpha);
      gl.uniform1f(at.dim, off);
      gl.uniform1i(at.kind, p.kind);
      if (p.tex) gl.bindTexture(gl.TEXTURE_2D, p.tex);
      gl.depthMask(p.kind !== 3);
      gl.bindVertexArray(p.vao);
      gl.drawArrays(gl.TRIANGLES, 0, p.count);
    }
    gl.depthMask(true);
  };

  return { draw, resize };
}
