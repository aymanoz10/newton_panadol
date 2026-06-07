// --- إعداد المشهد الأساسي ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111111);
scene.fog = new THREE.FogExp2(0x111111, 0.02);

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 12, 35);
camera.lookAt(0, 5, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
document.getElementById('canvas-container').appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.4));
const light = new THREE.PointLight(0xffffff, 1);
light.position.set(10, 20, 10);
light.castShadow = true;
scene.add(light);

// --- المتغيرات الفيزيائية (تم ضبطها للحصول على حركة سريعة) ---
let g = 9.81;
let stringLength = 12;
let mass = 1.0;
let timeScale = 1.0;
const numBalls = 5;
const radius = 1.5;
// restitution = 0.999 يجعل التصادم يكاد يكون تام المرونة (مهم جداً لارتفاع الكرة)
const restitution = 0.999; 

// --- ثوابت مقاومة الهواء (تم تخفيفها لمنع البطء) ---
const rho = 1.225;
const Cd = 0.01; // قيمة منخفضة جداً لتقليل الاحتكاك بالهواء
const A = Math.PI * Math.pow(radius, 2);
const dragScale = 0.01; // قيمة منخفضة جداً لضمان عدم وجود تخامد ملحوظ

// --- ربط عناصر الواجهة ---
const setupSlider = (id, uiId, callback) => {
    const slider = document.getElementById(id);
    const display = document.getElementById(uiId);
    if (slider && display) {
        slider.oninput = (e) => {
            const val = parseFloat(e.target.value);
            display.innerText = val;
            callback(val);
        };
    }
};

setupSlider('slider-g', 'ui-val-g', (v) => { g = v; const el = document.getElementById('val-g-stat'); if(el) el.innerText = v; });
setupSlider('slider-l', 'ui-val-l', (v) => { stringLength = v; });
setupSlider('slider-m', 'ui-val-m', (v) => { mass = v; });
setupSlider('slider-ts', 'ui-val-ts', (v) => { timeScale = v; });

const uiLayer = document.getElementById('ui-layer');
if (uiLayer) {
    ['mousedown', 'mousemove', 'mouseup'].forEach(evt => {
        uiLayer.addEventListener(evt, (e) => e.stopPropagation());
    });
}

// --- بناء الأجسام الصلبة ---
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

// --- تهيئة البندولات ---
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
            angle: 0,
            aVel: 0,
            tension: 0,
            isDragged: false
        });
    }
}
init();
const resetBtn = document.getElementById('reset-btn');
if (resetBtn) resetBtn.onclick = init;

// --- نظام التفاعل (Raycasting) ---
let isDown = false, prev = { x: 0, y: 0 }, rot = { x: 0, y: 0.3 };
let selectedBall = null;
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

window.addEventListener('mousedown', (e) => {
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(pendulums.map(p => p.mesh));
    if (intersects.length > 0) {
        selectedBall = pendulums.find(p => p.mesh === intersects[0].object);
        selectedBall.isDragged = true;
        selectedBall.aVel = 0;
    } else {
        isDown = true;
    }
    prev = { x: e.clientX, y: e.clientY };
});

window.addEventListener('mousemove', (e) => {
    if (selectedBall) {
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const targetTarget = new THREE.Vector3();
        raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), targetTarget);
        let dx = Math.max(-stringLength * 0.99, Math.min(stringLength * 0.99, targetTarget.x - selectedBall.originX));
        selectedBall.angle = Math.asin(dx / stringLength);
        selectedBall.aVel = 0;
    } else if (isDown) {
        rot.x -= (e.clientX - prev.x) * 0.01;
        rot.y += (e.clientY - prev.y) * 0.01;
    }
    prev = { x: e.clientX, y: e.clientY };
});

window.addEventListener('mouseup', () => { if (selectedBall) { selectedBall.isDragged = false; selectedBall = null; } isDown = false; });

// --- الحلقة الفيزيائية ---
const clock = new THREE.Clock();

function animate() {
    requestAnimationFrame(animate);
    camera.position.set(35 * Math.sin(rot.x) * Math.cos(rot.y), 35 * Math.sin(rot.y) + 10, 35 * Math.cos(rot.x) * Math.cos(rot.y));
    camera.lookAt(0, 5, 0);

    let dt = Math.min(clock.getDelta() * timeScale, 0.05);
    let totalPE = 0, totalKE = 0, totalMom = 0;

    for (let p of pendulums) {
        let vLine = p.aVel * stringLength;
        if (!p.isDragged) {
            let Fg = -mass * g * Math.sin(p.angle);
            // تطبيق مقاومة هواء خفيفة جداً
            let Fd = -Math.sign(vLine) * (0.5 * Cd * rho * A * (vLine * vLine) * dragScale);
            p.aVel += ((Fg + Fd) / (mass * stringLength)) * dt;
            p.angle += p.aVel * dt;
        }

        let x = p.originX + stringLength * Math.sin(p.angle);
        let y = 12 - stringLength * Math.cos(p.angle);
        p.mesh.position.set(x, y, 0);
        p.s1.geometry.setFromPoints([new THREE.Vector3(p.originX, 12, 3), new THREE.Vector3(x, y, 0)]);
        p.s2.geometry.setFromPoints([new THREE.Vector3(p.originX, 12, -3), new THREE.Vector3(x, y, 0)]);

        totalPE += mass * g * (stringLength * (1 - Math.cos(p.angle)));
        totalKE += 0.5 * mass * (vLine * vLine);
        totalMom += Math.abs(mass * vLine);
    }

    // تصادمات مرنة جداً
    for (let i = 0; i < numBalls - 1; i++) {
        let p1 = pendulums[i], p2 = pendulums[i+1];
        let d = p2.mesh.position.x - p1.mesh.position.x;
        if (d < radius * 2) {
            let v1 = p1.aVel, v2 = p2.aVel;
            // تبادل سرعات مباشر مع معامل استرداد عالٍ (يمنع ضياع الطاقة)
            if (!p1.isDragged && !p2.isDragged) {
                p1.aVel = v2 * restitution;
                p2.aVel = v1 * restitution;
            }
            // تصحيح موقع لمنع الالتصاق
            let corr = (radius * 2 - d) / 2 / stringLength;
            if (!p1.isDragged) p1.angle -= corr;
            if (!p2.isDragged) p2.angle += corr;
        }
    }

    document.getElementById('val-pe').innerText = totalPE.toFixed(2);
    document.getElementById('val-ke').innerText = totalKE.toFixed(2);
    document.getElementById('val-te').innerText = (totalPE + totalKE).toFixed(2);
    document.getElementById('val-mom').innerText = totalMom.toFixed(2);
    renderer.render(scene, camera);
}
animate();