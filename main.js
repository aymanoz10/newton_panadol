// --- إعداد المشهد الأساسي ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111111);
scene.fog = new THREE.FogExp2(0x111111, 0.02);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 12, 35);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.getElementById('canvas-container').appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.4));
const light = new THREE.PointLight(0xffffff, 1);
light.position.set(10, 20, 10);
light.castShadow = true;
scene.add(light);

// --- المتغيرات الفيزيائية ---
let g = 9.81;
let stringLength = 12;
let mass = 1.0;
let damping = 0.9995;
let timeScale = 1.0;
const numBalls = 5;
const radius = 1.5;
const restitution = 0.99;

// --- ربط عناصر الواجهة وتحديث القيم لحظياً ---
const setupSlider = (id, uiId, callback) => {
    const slider = document.getElementById(id);
    const display = document.getElementById(uiId);
    slider.oninput = (e) => {
        const val = parseFloat(e.target.value);
        display.innerText = val;
        callback(val);
    };
};

setupSlider('slider-g', 'ui-val-g', (v) => { g = v; document.getElementById('val-g-stat').innerText = v; });
setupSlider('slider-l', 'ui-val-l', (v) => { stringLength = v; });
setupSlider('slider-m', 'ui-val-m', (v) => { mass = v; });
setupSlider('slider-d', 'ui-val-d', (v) => { damping = v; });
setupSlider('slider-ts', 'ui-val-ts', (v) => { timeScale = v; });

// منع تداخل حركة الكاميرا مع السلايدرز
const uiLayer = document.getElementById('ui-layer');
['mousedown', 'mousemove', 'mouseup'].forEach(evt => {
    uiLayer.addEventListener(evt, (e) => e.stopPropagation());
});

// --- بناء الأجسام ---
const metalMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 0.9, roughness: 0.1 });
const frameMat = new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.5, roughness: 0.5 });
const stringMat = new THREE.LineBasicMaterial({ color: 0x888888 });

const base = new THREE.Mesh(new THREE.BoxGeometry(22, 1, 10), frameMat);
base.position.y = -7; base.receiveShadow = true;
scene.add(base);

const createBar = (y, z) => {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 22), frameMat);
    bar.rotation.z = Math.PI / 2; bar.position.set(0, y, z);
    scene.add(bar);
};
createBar(12, 3); createBar(12, -3);

let pendulums = [];
function init() {
    pendulums.forEach(p => { scene.remove(p.mesh); scene.remove(p.s1); scene.remove(p.s2); });
    pendulums = [];
    const startX = -((numBalls - 1) * radius);
    for (let i = 0; i < numBalls; i++) {
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 32), metalMat);
        sphere.castShadow = true; scene.add(sphere);
        const s1 = new THREE.Line(new THREE.BufferGeometry(), stringMat);
        const s2 = new THREE.Line(new THREE.BufferGeometry(), stringMat);
        scene.add(s1); scene.add(s2);
        pendulums.push({
            mesh: sphere, s1: s1, s2: s2,
            originX: startX + (i * radius * 2),
            angle: (i === 0) ? -Math.PI / 3 : 0, aVel: 0
        });
    }
}
init();
document.getElementById('reset-btn').onclick = init;

// تحكم الكاميرا
let isDown = false, prev = { x: 0, y: 0 }, rot = { x: 0, y: 0.3 };
window.onmousedown = () => isDown = true;
window.onmouseup = () => isDown = false;
window.onmousemove = (e) => {
    if (isDown) { rot.x -= (e.clientX - prev.x) * 0.01; rot.y += (e.clientY - prev.y) * 0.01; }
    prev = { x: e.clientX, y: e.clientY };
};

// --- حلقة المحاكاة ---
function animate() {
    requestAnimationFrame(animate);
    
    camera.position.set(35 * Math.sin(rot.x) * Math.cos(rot.y), 35 * Math.sin(rot.y) + 10, 35 * Math.cos(rot.x) * Math.cos(rot.y));
    camera.lookAt(0, 5, 0);

    const dt = 0.016 * timeScale;
    let totalPE = 0, totalKE = 0, totalMom = 0;

    for (let p of pendulums) {
        let acc = -(g / stringLength) * Math.sin(p.angle);
        p.aVel = (p.aVel + acc * dt) * damping;
        p.angle += p.aVel * dt;

        let x = p.originX + stringLength * Math.sin(p.angle);
        let y = 12 - stringLength * Math.cos(p.angle);
        p.mesh.position.set(x, y, 0);

        p.s1.geometry.setFromPoints([new THREE.Vector3(p.originX, 12, 3), new THREE.Vector3(x, y, 0)]);
        p.s2.geometry.setFromPoints([new THREE.Vector3(p.originX, 12, -3), new THREE.Vector3(x, y, 0)]);

        let h = stringLength * (1 - Math.cos(p.angle));
        let v = p.aVel * stringLength;
        totalPE += mass * g * h;
        totalKE += 0.5 * mass * v * v;
        totalMom += Math.abs(mass * v);
    }

    for (let i = 0; i < numBalls - 1; i++) {
        let p1 = pendulums[i], p2 = pendulums[i+1];
        let d = p2.mesh.position.x - p1.mesh.position.x;
        if (d < radius * 2) {
            let v1 = p1.aVel, v2 = p2.aVel;
            p1.aVel = v2 * restitution;
            p2.aVel = v1 * restitution;
            let corr = (radius * 2 - d) / 2 / stringLength;
            p1.angle -= corr; p2.angle += corr;
        }
    }

    // تحديث لوحة الإحصائيات لحظياً
    document.getElementById('val-pe').innerText = totalPE.toFixed(2);
    document.getElementById('val-ke').innerText = totalKE.toFixed(2);
    document.getElementById('val-te').innerText = (totalPE + totalKE).toFixed(2);
    document.getElementById('val-mom').innerText = totalMom.toFixed(2);

    renderer.render(scene, camera);
}
animate();