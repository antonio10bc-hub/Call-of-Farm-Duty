import * as THREE from 'three';
import { PAL } from '../content/palette.js';

// Sombras de contacto (art bible §4.3): una elipse en el suelo bajo cada cosa que lo pisa, del color de
// sombra de la paleta (umber de día, night-deep de noche) y con el borde en trama Bayer, como el resto
// del juego (nada de transparencias suaves). Todas en una sola malla instanciada: una llamada de dibujo.
//   track(obj, r, ground): un objeto que se mueve (r: radio a escala 1; ground(x, z): la altura del suelo)
//   trackInstances(mesh, k, ground): las piezas de una malla instanciada que no se mueve (troncos):
//     cada una con radio k × su ancho; se releen de vez en cuando (al aparecer caen y botan)
const VERT = /* glsl */ `
varying vec2 vQ;
void main() {
    vQ = position.xy * 2.0;
    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uAmount;
varying vec2 vQ;
float bayer(vec2 p) {
    ivec2 q = ivec2(mod(p, 4.0));
    float m[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
    return (m[q.x + q.y * 4] + 0.5) / 16.0;
}
void main() {
    // (más densa en el centro; fuera de la elipse, nada)
    float r = dot(vQ, vQ);
    if (r > 1.0 || bayer(gl_FragCoord.xy) > uAmount * (1.0 - r * r * 0.6)) discard;
    gl_FragColor = vec4(uColor, 1.0);
}`;

// Un disco suelto con la misma trama (la sombra del ovni que avisa de un alienígena): tumbado en el
// suelo, de radio 1 (se escala); uniforms.uAmount, lo denso que es
export function ditherDisc(color) {
    const uniforms = { uColor: { value: new THREE.Color(color) }, uAmount: { value: 0.5 } };
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
        uniforms, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        vertexShader: VERT.replace(' * instanceMatrix', '').replace('position.xy * 2.0', 'position.xy'), fragmentShader: FRAG,
    }));
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 1;
    return m;
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _d = new THREE.Object3D(), _e = new THREE.Euler();
const _day = new THREE.Color(PAL.umber), _night = new THREE.Color(PAL.nightDeep);

export class ContactShadows {
    constructor(parent, max = 512) {
        this.uniforms = { uColor: { value: new THREE.Color(PAL.umber) }, uAmount: { value: 0.45 } };
        this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
            uniforms: this.uniforms, vertexShader: VERT, fragmentShader: FRAG,
            depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
        }), max);
        this.mesh.frustumCulled = false;
        this.mesh.count = 0;
        this.mesh.renderOrder = 1;
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        parent.add(this.mesh);
        this.max = max;
        this.objs = [];
        this.inst = [];
        this.tick = 0;
        this.enabled = true;
    }

    track(obj, r, ground) {
        this.objs.push({ obj, r, ground });
    }

    trackInstances(mesh, k, ground) {
        this.inst.push({ mesh, k, ground, list: [] });
    }

    // night: lo de noche que es (0..1)
    update(night = 0) {
        this.mesh.visible = this.enabled;
        if (!this.enabled) return;
        this.uniforms.uColor.value.copy(_day).lerp(_night, night);
        this.uniforms.uAmount.value = 0.45 - night * 0.1;
        let n = 0;
        const put = (x, y, z, rx, rz, ry) => {
            if (n >= this.max || rx < 0.02) return;
            _d.position.set(x, y, z);
            _d.rotation.set(-Math.PI / 2, 0, ry, 'YXZ');
            _d.scale.set(rx * 2, rz * 2, 1);
            _d.updateMatrix();
            this.mesh.setMatrixAt(n++, _d.matrix);
        };
        // Las piezas quietas: se releen cada medio segundo o así
        const reread = this.tick++ % 30 === 0;
        for (const I of this.inst) {
            if (reread) {
                I.list.length = 0;
                for (let i = 0; i < I.mesh.count; i++) {
                    I.mesh.getMatrixAt(i, _m);
                    _m.decompose(_p, _q, _s);
                    if (_s.x < 0.01 || _s.y < 0.01) continue;
                    I.list.push(_p.x, _p.z, I.ground(_p.x, _p.z), _s.x * I.k);
                }
            }
            for (let i = 0; i < I.list.length; i += 4) put(I.list[i], I.list[i + 2], I.list[i + 1], I.list[i + 3], I.list[i + 3], 0);
        }
        // Lo que se mueve: más pequeña y más clara cuanto más alto (al saltar)
        for (const o of this.objs) {
            const g = o.obj;
            if (!g.parent || !g.visible) continue;
            g.getWorldPosition(_p);
            const s = g.scale.x, gy = o.ground(_p.x, _p.z), up = Math.max(0, _p.y - gy), k = 1 / (1 + up * 0.8);
            _e.setFromQuaternion(g.getWorldQuaternion(_q), 'YXZ');
            put(_p.x, gy, _p.z, o.r * s * k * (o.long || 1), o.r * s * k, _e.y);
        }
        this.mesh.count = n;
        this.mesh.instanceMatrix.needsUpdate = true;
    }
}
