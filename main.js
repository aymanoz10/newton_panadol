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
setupSlider('slider-d', 'ui-val-d', (v) => { damping = v; });
setupSlider('slider-ts', 'ui-val-ts', (v) => { timeScale = v; });

// منع تداخل حركة الكاميرا مع السلايدرز
const uiLayer = document.getElementById('ui-layer');
if (uiLayer) {
    ['mousedown', 'mousemove', 'mouseup'].forEach(evt => {
        uiLayer.addEventListener(evt, (e) => e.stopPropagation());
    });
}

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
            angle: 0, aVel: 0,
            isDragged: false 
        });
    }
}
init();
const resetBtn = document.getElementById('reset-btn');
if (resetBtn) resetBtn.onclick = init;


let isDown = false, prev = { x: 0, y: 0 }, rot = { x: 0, y: 0.3 };
let selectedBall = null; 

const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();

window.addEventListener('mousedown', (e) => {
    
    mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
    mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    
    raycaster.setFromCamera(mouse, camera);
    
   
    const ballMeshes = pendulums.map(p => p.mesh);
    const intersects = raycaster.intersectObjects(ballMeshes);
    
    if (intersects.length > 0) {
        // العثور على البندول المرتبط بالمجسم الذي تم الضغط عليه
        selectedBall = pendulums.find(p => p.mesh === intersects[0].object);
        selectedBall.isDragged = true;
        selectedBall.aVel = 0; 
    } else {
        isDown = true; // إذا لم يضغط على كرة، يتم تحريك الكاميرا
    }
    prev = { x: e.clientX, y: e.clientY };
});

window.addEventListener('mousemove', (e) => {
    if (selectedBall) {
        
        mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
        
        raycaster.setFromCamera(mouse, camera);
        
        
        const planeZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
        const targetTarget = new THREE.Vector3();
        raycaster.ray.intersectPlane(planeZ, targetTarget);
        
        
        let dx = targetTarget.x - selectedBall.originX;
        
       
        dx = Math.max(-stringLength * 0.99, Math.min(stringLength * 0.99, dx));
        
       
        selectedBall.angle = Math.asin(dx / stringLength);
        selectedBall.aVel = 0; 
    } else if (isDown) {
        
        rot.x -= (e.clientX - prev.x) * 0.01;
        rot.y += (e.clientY - prev.y) * 0.01;
    }
    prev = { x: e.clientX, y: e.clientY };
});

window.addEventListener('mouseup', () => {
    if (selectedBall) {
        selectedBall.isDragged = false;
        selectedBall = null; 
    }
    isDown = false;
});

// --- حلقة المحاكاة والتحديث ---
function animate() {
    requestAnimationFrame(animate);
    
    // تحديث موقع الكاميرا
    camera.position.set(35 * Math.sin(rot.x) * Math.cos(rot.y), 35 * Math.sin(rot.y) + 10, 35 * Math.cos(rot.x) * Math.cos(rot.y));
    camera.lookAt(0, 5, 0);

    const dt = 0.016 * timeScale;
    let totalPE = 0, totalKE = 0, totalMom = 0;

    
    for (let p of pendulums) {
        if (!p.isDragged) {
            let acc = -(g / stringLength) * Math.sin(p.angle);
            p.aVel = (p.aVel + acc * dt) * damping;
            p.angle += p.aVel * dt;
        }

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

    // حساب التصادمات بين الكرات
    for (let i = 0; i < numBalls - 1; i++) {
        let p1 = pendulums[i], p2 = pendulums[i+1];
        let d = p2.mesh.position.x - p1.mesh.position.x;
        if (d < radius * 2) {
            let v1 = p1.aVel, v2 = p2.aVel;
            
            
            if (!p1.isDragged) p1.aVel = v2 * restitution;
            if (!p2.isDragged) p2.aVel = v1 * restitution;
            
            let corr = (radius * 2 - d) / 2 / stringLength;
            if (!p1.isDragged) p1.angle -= corr; 
            if (!p2.isDragged) p2.angle += corr;
        }
    }

    
    const peEl = document.getElementById('val-pe');
    const keEl = document.getElementById('val-ke');
    const teEl = document.getElementById('val-te');
    const momEl = document.getElementById('val-mom');
    
    if (peEl) peEl.innerText = totalPE.toFixed(2);
    if (keEl) keEl.innerText = totalKE.toFixed(2);
    if (teEl) teEl.innerText = (totalPE + totalKE).toFixed(2);
    if (momEl) momEl.innerText = totalMom.toFixed(2);

    renderer.render(scene, camera);
}
animate();