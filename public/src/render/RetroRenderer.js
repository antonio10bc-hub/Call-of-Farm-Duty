import * as THREE from 'three';
import { GLOW_LAYER, SCREEN } from './materials.js';

// Trabajamos con los colores "tal cual" (como en una consola): sin gestión de color.
THREE.ColorManagement.enabled = false;

const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export const MAX_CLOUDS = 24;

// El "look" DS, en este orden (todo antes de la trama y los niveles, para que el dither siga):
// sombras de las nubes en el suelo → niebla de distancia (perspectiva aérea) → saturación →
// grading por hora (tinte de sombras y de luces) → tinte de pantalla → viñeta → halo de lo que
// brilla → trama Bayer 4x4 → cuantización a pocos niveles.
const POST_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform float uLevels;
uniform float uDither;
uniform float uSat;
uniform vec3 uTint;
uniform float uTintAmt;
uniform mat4 uProjInv;
uniform mat4 uViewInv;
uniform float uFogOn;
uniform vec3 uFogColor;
uniform vec3 uFog; // (desde, hasta, cuánto como mucho)
uniform float uCloudOn;
uniform vec4 uClouds[${MAX_CLOUDS}]; // (x, z, radio en x, altura); radio en z fijo
uniform vec2 uSunSlope;
uniform vec3 uCloudTint;
uniform vec3 uShMul;
uniform vec3 uHiMul;
uniform float uBloomAmt;
uniform float uValues;
uniform float uThermal;
uniform vec3 uThermalRamp[5];
varying vec2 vUv;
float bayer(vec2 p) {
    ivec2 q = ivec2(mod(p, 4.0));
    float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
    return m[q.x + q.y * 4] / 16.0;
}
void main() {
    vec3 c = texture2D(tDiffuse, vUv).rgb;
    float b = bayer(gl_FragCoord.xy);
    float depth = texture2D(tDepth, vUv).r;
    if (depth < 0.99999 && (uFogOn > 0.0 || uCloudOn > 0.0)) {
        vec4 v = uProjInv * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        v /= v.w;
        vec3 w = (uViewInv * v).xyz;
        if (uCloudOn > 0.0) {
            // (la sombra de cada nube, empujada por el sol según lo alto que está; borde con trama)
            float sh = 0.0;
            for (int i = 0; i < ${MAX_CLOUDS}; i++) {
                vec4 cl = uClouds[i];
                if (cl.z <= 0.0 || w.y > cl.w - 1.0) continue;
                vec2 d = (w.xz + uSunSlope * (cl.w - w.y) - cl.xy) / vec2(cl.z, 1.3);
                sh = max(sh, 1.0 - smoothstep(0.6, 1.0, dot(d, d)));
            }
            if (sh > b) c *= mix(vec3(1.0), uCloudTint, uCloudOn);
        }
        if (uFogOn > 0.0) c = mix(c, uFogColor, uFog.z * smoothstep(uFog.x, uFog.y, length(v.xyz)) * uFogOn);
    }
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = mix(vec3(l), c, uSat);
    // (las sombras y las luces, cada una hacia su tono)
    c *= mix(vec3(1.0), uShMul, 1.0 - smoothstep(0.05, 0.55, l)) * mix(vec3(1.0), uHiMul, smoothstep(0.45, 1.0, l));
    // Vista térmica (el Predator): la luz de cada píxel, a una rampa de 5 colores de la paleta
    if (uThermal > 0.0) {
        float t = clamp(dot(c, vec3(0.299, 0.587, 0.114)) * 0.9, 0.0, 1.0) * 4.0;
        int i = int(min(3.0, floor(t)));
        vec3 th = mix(uThermalRamp[i], uThermalRamp[i + 1], t - float(i));
        c = mix(c, th, uThermal);
    }
    c = mix(c, uTint, uTintAmt);
    vec2 d = vUv - 0.5;
    c *= 1.0 - dot(d, d) * 0.5;
    if (uBloomAmt > 0.0) c += texture2D(tBloom, vUv).rgb * uBloomAmt;
    if (uValues > 0.0) c = vec3(dot(c, vec3(0.299, 0.587, 0.114)));
    c += (b - 0.47) * uDither / uLevels;
    c = floor(clamp(c, 0.0, 1.0) * uLevels + 0.5) / uLevels;
    gl_FragColor = vec4(c, 1.0);
}`;

// El halo: lo que brilla (sin lo que tiene delante: se compara su profundidad con la de la escena)
// se emborrona a media resolución en dos pasadas; así el halo también es de píxeles gordos
const BLUR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform sampler2D tSrcDepth;
uniform sampler2D tSceneDepth;
uniform vec2 uStep;
uniform float uFirst;
varying vec2 vUv;
vec3 tap(vec2 uv) {
    vec3 c = texture2D(tSrc, uv).rgb;
    if (uFirst > 0.0 && texture2D(tSrcDepth, uv).r > texture2D(tSceneDepth, uv).r + 0.00002) c = vec3(0.0);
    return c;
}
void main() {
    vec3 c = tap(vUv) * 0.227;
    c += (tap(vUv + uStep) + tap(vUv - uStep)) * 0.194;
    c += (tap(vUv + uStep * 2.0) + tap(vUv - uStep * 2.0)) * 0.121;
    c += (tap(vUv + uStep * 3.0) + tap(vUv - uStep * 3.0)) * 0.054;
    c += (tap(vUv + uStep * 4.0) + tap(vUv - uStep * 4.0)) * 0.016;
    gl_FragColor = vec4(c, 1.0);
}`;

const target = (depth) => {
    const t = new THREE.WebGLRenderTarget(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: depth });
    if (depth) {
        t.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
        t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.NearestFilter;
    }
    return t;
};
const pass = (uniforms, frag) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, vertexShader: POST_VERT, fragmentShader: frag, depthTest: false, depthWrite: false }));
    m.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(m);
    return scene;
};

export class RetroRenderer {
    constructor(canvas, cfg) {
        this.canvas = canvas;
        this.cfg = cfg;
        this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
        this.gl.setPixelRatio(1);
        this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;

        // La escena (con su profundidad: la niebla y las sombras de las nubes sacan de ella dónde
        // cae cada píxel en el mundo); lo que brilla, aparte; y su halo, a media resolución
        this.target = target(true);
        this.glowTarget = target(true);
        this.blurA = target(false);
        this.blurB = target(false);

        this.uniforms = {
            tDiffuse: { value: this.target.texture },
            tDepth: { value: this.target.depthTexture },
            tBloom: { value: this.blurB.texture },
            uLevels: { value: cfg.colorLevels },
            uDither: { value: cfg.dither },
            uSat: { value: cfg.saturation },
            uTint: { value: new THREE.Color(0xffffff) },
            uTintAmt: { value: 0 },
            uProjInv: { value: new THREE.Matrix4() },
            uViewInv: { value: new THREE.Matrix4() },
            uFogOn: { value: 0 },
            uFogColor: { value: new THREE.Color() },
            uFog: { value: new THREE.Vector3(1, 2, 0) },
            uCloudOn: { value: 0 },
            uClouds: { value: Array.from({ length: MAX_CLOUDS }, () => new THREE.Vector4()) },
            uSunSlope: { value: new THREE.Vector2() },
            uCloudTint: { value: new THREE.Color(1, 1, 1) },
            uShMul: { value: new THREE.Vector3(1, 1, 1) },
            uHiMul: { value: new THREE.Vector3(1, 1, 1) },
            uBloomAmt: { value: 0 },
            uValues: { value: 0 },
            uThermal: { value: 0 },
            uThermalRamp: { value: [] },
        };
        this.postScene = pass(this.uniforms, POST_FRAG);
        this.blurU = {
            tSrc: { value: this.glowTarget.texture },
            tSrcDepth: { value: this.glowTarget.depthTexture },
            tSceneDepth: { value: this.target.depthTexture },
            uStep: { value: new THREE.Vector2() },
            uFirst: { value: 1 },
        };
        this.blurScene = pass(this.blurU, BLUR_FRAG);
        this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.bloom = 0; // (cuánto halo: 0 = no se dibuja lo que brilla aparte, nada que pagar)
        // Lo que cuesta (DEBUG > ARTE > COSTE): llamadas de dibujo del último fotograma y ms de GPU
        // (media, si el navegador deja medirlo)
        this.gl.info.autoReset = false;
        this.calls = 0;
        this.gpuMs = null;
        const ctx = this.gl.getContext();
        this.timer = ctx.getExtension && ctx.getExtension('EXT_disjoint_timer_query_webgl2');
        this.queries = [];

        this.onResize = null;
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        const sw = window.innerWidth, sh = window.innerHeight;
        if (sw === this.lastW && sh === this.lastH && this.width) return;
        this.lastW = sw;
        this.lastH = sh;
        const w = Math.max(1, sw);
        const h = Math.max(1, sh);
        const scale = (this.scale = this.scaleFor(w, h));
        const lw = Math.ceil(w / scale);
        const lh = Math.ceil(h / scale);
        this.gl.setSize(lw, lh, false);
        this.canvas.style.width = `${lw * scale}px`;
        this.canvas.style.height = `${lh * scale}px`;
        this.target.setSize(lw, lh);
        this.glowTarget.setSize(lw, lh);
        this.blurA.setSize(Math.ceil(lw / 2), Math.ceil(lh / 2));
        this.blurB.setSize(Math.ceil(lw / 2), Math.ceil(lh / 2));
        this.width = lw;
        this.height = lh;
        SCREEN.value.set(lw, lh);
        if (this.onResize) this.onResize(lw, lh);
    }

    // El tamaño del píxel: el de siempre (entero: lines en el lado corto de la pantalla) o, con
    // detail > 1 (el mapa alejado), algo más fino: en pasos que caen justos en los píxeles de la
    // pantalla (en las de alta densidad, de medio en medio) y nunca más de un tercio más fino
    scaleFor(w, h) {
        const { targetPixels, maxScale } = this.cfg;
        const base = Math.min(maxScale, Math.max(1, Math.round(Math.min(w, h) / targetPixels)));
        const f = this.detail || 1;
        if (f <= 1) return base;
        const dpr = Math.min(3, Math.max(1, Math.round(window.devicePixelRatio || 1)));
        const s = Math.max(1, Math.round((base / f) * dpr) / dpr);
        return s < base / 1.34 ? base : s;
    }

    // Más detalle (1 = el de siempre): solo se rehace si cambia el tamaño del píxel
    setDetail(f) {
        if (f === (this.detail || 1)) return;
        this.detail = f;
        if (this.lastW && this.scaleFor(this.lastW, this.lastH) !== this.scale) {
            this.lastW = 0;
            this.resize();
        }
    }

    // Tinte de pantalla completa que se desvanece (daño, explosiones...).
    flash(color, amount) {
        this.uniforms.uTint.value.setHex(color);
        this.uniforms.uTintAmt.value = Math.max(this.uniforms.uTintAmt.value, amount);
    }

    render(scene, camera, dt) {
        const U = this.uniforms, gl = this.gl, tint = U.uTintAmt;
        this.calls = gl.info.render.calls;
        gl.info.reset();
        const q = this.timeBegin();
        tint.value = Math.max(0, tint.value - dt * 2.5);
        camera.layers.enable(GLOW_LAYER);
        gl.setRenderTarget(this.target);
        gl.render(scene, camera);
        U.uProjInv.value.copy(camera.projectionMatrixInverse);
        U.uViewInv.value.copy(camera.matrixWorld);
        // El halo de lo que brilla: solo esa capa, sobre negro, y emborronada en dos pasadas
        U.uBloomAmt.value = this.bloom;
        if (this.bloom > 0.001) {
            // (sin el fondo; la niebla se queda: quitarla cambiaría los sombreadores de cada material)
            const bg = scene.background, mask = camera.layers.mask;
            scene.background = null;
            camera.layers.set(GLOW_LAYER);
            gl.setRenderTarget(this.glowTarget);
            gl.setClearColor(0x000000, 1);
            gl.clear();
            gl.render(scene, camera);
            camera.layers.mask = mask;
            scene.background = bg;
            const B = this.blurU, w = this.blurA.width, h = this.blurA.height;
            B.tSrc.value = this.glowTarget.texture;
            B.uFirst.value = 1;
            B.uStep.value.set(1 / w, 0);
            gl.setRenderTarget(this.blurA);
            gl.render(this.blurScene, this.postCamera);
            B.tSrc.value = this.blurA.texture;
            B.uFirst.value = 0;
            B.uStep.value.set(0, 1 / h);
            gl.setRenderTarget(this.blurB);
            gl.render(this.blurScene, this.postCamera);
        }
        gl.setRenderTarget(null);
        gl.render(this.postScene, this.postCamera);
        this.timeEnd(q);
    }

    // Medida del tiempo de GPU: una consulta por fotograma; se leen cuando están listas
    timeBegin() {
        const ext = this.timer;
        if (!ext) return null;
        const ctx = this.gl.getContext();
        for (let i = this.queries.length - 1; i >= 0; i--) {
            const qq = this.queries[i];
            if (!ctx.getQueryParameter(qq, ctx.QUERY_RESULT_AVAILABLE)) continue;
            if (!ctx.getParameter(ext.GPU_DISJOINT_EXT)) {
                const ms = ctx.getQueryParameter(qq, ctx.QUERY_RESULT) / 1e6;
                this.gpuMs = this.gpuMs === null ? ms : this.gpuMs * 0.95 + ms * 0.05;
            }
            ctx.deleteQuery(qq);
            this.queries.splice(i, 1);
        }
        if (this.queries.length > 4) return null;
        const q = ctx.createQuery();
        ctx.beginQuery(ext.TIME_ELAPSED_EXT, q);
        return q;
    }

    timeEnd(q) {
        if (!q) return;
        this.gl.getContext().endQuery(this.timer.TIME_ELAPSED_EXT);
        this.queries.push(q);
    }
}
