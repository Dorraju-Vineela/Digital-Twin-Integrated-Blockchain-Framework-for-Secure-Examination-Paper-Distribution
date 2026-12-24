
document.addEventListener("DOMContentLoaded", () => {
    if (!window.ExamChainAuth?.isAuthenticated()) {
        window.location.href = "../authentication/authentication.html";
        return;
    }

    const $ = id => document.getElementById(id);
    const storage = window.ExamChainStorage;
    const engine = window.ExamChainBlockchain;

    const session = window.ExamChainAuth.getSession();

    $("profileName").textContent = session?.name || "Administrator";
    $("profileRole").textContent = session?.role || "System Authority";
    $("profileAvatar").textContent = (session?.name || "E").charAt(0).toUpperCase();

    $("logoutButton").addEventListener("click", () => ExamChainAuth.logout());

    $("sidebarToggle").addEventListener("click", () => {
        $("sidebar").classList.toggle("open");
    });

    engine.initialize();

    let selectedBlock = null;
    let ledgerBlocks = [];
    let scene;
    let camera;
    let renderer;
    let backgroundRenderer;
    let animationFrame;
    let chainObjects = [];
    let packetObjects = [];
    let particleField;
    let networkGroup;
    let pointerX = 0;
    let pointerY = 0;
    let clock;

    const shortHash = hash => hash ? `${hash.slice(0, 15)}...${hash.slice(-9)}` : "UNAVAILABLE";

    const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);

    function getTransactions() {
        return ledgerBlocks.flatMap(block => {
            const data = block.data;
            const transactions = Array.isArray(data) ? data : [data];

            return transactions.map(transaction => ({
                ...transaction,
                blockIndex: block.index,
                timestamp: transaction?.timestamp || block.timestamp,
                hash: block.hash
            }));
        });
    }

    function renderStatistics() {
        const transactions = getTransactions();
        const valid = engine.verifyChain();

        $("totalBlocks").textContent = String(ledgerBlocks.length).padStart(2, "0");
        $("totalTransactions").textContent = String(transactions.length).padStart(2, "0");
        $("chainIntegrity").textContent = valid === true || valid?.valid === true ? "VALID" : "CHECK";
        $("integrityCaption").textContent = valid === true || valid?.valid === true
            ? "Cryptographic links verified"
            : "Verification required";

        $("networkStatus").textContent = "ONLINE";
        $("syncStatus").textContent = "SYNCHRONIZED";
    }

    function renderBlocks(filter = "") {
        const query = filter.toLowerCase();

        const filtered = ledgerBlocks.filter(block => {
            const text = [
                block.index,
                block.hash,
                block.previousHash,
                JSON.stringify(block.data)
            ].join(" ").toLowerCase();

            return text.includes(query);
        });

        $("blockList").innerHTML = filtered.length
            ? filtered.slice().reverse().map(block => `
                <button class="block-row ${selectedBlock === block.index ? "selected" : ""}" data-index="${block.index}">
                    <span class="block-number">#${block.index}</span>
                    <span class="block-hash">${escapeHTML(shortHash(block.hash))}</span>
                    <span>${Array.isArray(block.data) ? block.data.length : 1}</span>
                    <span class="block-status">VERIFIED</span>
                </button>
            `).join("")
            : `<div class="empty-ledger">No matching blockchain records found.</div>`;

        document.querySelectorAll(".block-row").forEach(row => {
            row.addEventListener("click", () => selectBlock(Number(row.dataset.index)));
        });
    }

    function selectBlock(index) {
        const block = ledgerBlocks.find(item => item.index === index);
        if (!block) return;

        selectedBlock = index;

        $("blockDetails").innerHTML = `
            <div class="detail-item">
                <span>BLOCK INDEX</span>
                <strong>#${escapeHTML(block.index)}</strong>
            </div>
            <div class="detail-item">
                <span>BLOCK HASH</span>
                <strong>${escapeHTML(block.hash)}</strong>
            </div>
            <div class="detail-item">
                <span>PREVIOUS HASH</span>
                <strong>${escapeHTML(block.previousHash)}</strong>
            </div>
            <div class="detail-item">
                <span>NONCE / PROOF</span>
                <strong>${escapeHTML(block.nonce ?? "N/A")}</strong>
            </div>
            <div class="detail-item">
                <span>BLOCK TIMESTAMP</span>
                <strong>${escapeHTML(ExamChainUtils.formatDate(block.timestamp))}</strong>
            </div>
            <div class="detail-item">
                <span>TRANSACTION DATA</span>
                <strong>${escapeHTML(JSON.stringify(block.data))}</strong>
            </div>
        `;

        renderBlocks($("blockSearch").value);
        highlightBlock(index);
    }

    function renderTransactions() {
        const transactions = getTransactions().reverse().slice(0, 12);

        $("transactionList").innerHTML = transactions.length
            ? transactions.map(transaction => `
                <div class="transaction-row">
                    <span class="transaction-type">${escapeHTML(transaction.type || transaction.action || "LEDGER RECORD")}</span>
                    <span>${escapeHTML(transaction.id || transaction.paperId || shortHash(transaction.hash))}</span>
                    <span>#${escapeHTML(transaction.blockIndex)}</span>
                    <span>${escapeHTML(ExamChainUtils.formatDate(transaction.timestamp))}</span>
                    <span class="transaction-success">RECORDED</span>
                </div>
            `).join("")
            : `<div class="empty-ledger">No transactions have been recorded yet.</div>`;
    }

    function refreshLedger() {
        ledgerBlocks = storage.get("blocks") || [];
        renderStatistics();
        renderBlocks($("blockSearch").value);
        renderTransactions();

        if (selectedBlock !== null && ledgerBlocks.some(block => block.index === selectedBlock)) {
            selectBlock(selectedBlock);
        } else {
            selectedBlock = null;
            $("blockDetails").innerHTML = `
                <div class="inspector-placeholder">
                    <div class="placeholder-icon">⬡</div>
                    <strong>Select a block</strong>
                    <p>Choose a ledger block to inspect its cryptographic properties.</p>
                </div>
            `;
        }

        buildNetwork();
    }

    function showValidation(message, success) {
        $("validationResult").textContent = success ? "INTEGRITY CONFIRMED" : "INTEGRITY FAILURE";
        $("validationResult").style.color = success ? "#43e5ad" : "#ff647f";
        $("validationMessage").textContent = message;
        $("validationMessage").style.color = success ? "#43dbaa" : "#ff7388";
    }

    $("verifyChain").addEventListener("click", () => {
        const result = engine.verifyChain();
        const valid = result === true || result?.valid === true;

        showValidation(
            valid
                ? `All ${ledgerBlocks.length} blocks passed the local cryptographic chain verification.`
                : typeof result === "string"
                    ? result
                    : "The ledger verification did not pass. Inspect the blockchain engine and stored records.",
            valid
        );

        storage.log(
            "BLOCKCHAIN_VALIDATION",
            valid ? "Ledger integrity verified." : "Ledger integrity verification failed.",
            valid ? "INFO" : "HIGH"
        );

        renderStatistics();
    });

    $("refreshLedger").addEventListener("click", refreshLedger);
    $("blockSearch").addEventListener("input", event => renderBlocks(event.target.value));

    $("resetCamera").addEventListener("click", () => {
        if (!camera || !networkGroup) return;
        camera.position.set(0, 3, 12);
        networkGroup.rotation.set(0, 0, 0);
    });

    function createBackground() {
        if (!window.THREE) return;

        const canvas = $("ledgerCanvas");
        const width = canvas.clientWidth || window.innerWidth;
        const height = canvas.clientHeight || window.innerHeight;

        const bgScene = new THREE.Scene();
        const bgCamera = new THREE.PerspectiveCamera(65, width / height, 0.1, 1000);
        bgCamera.position.z = 30;

        backgroundRenderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true
        });

        backgroundRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        backgroundRenderer.setSize(width, height, false);

        const geometry = new THREE.BufferGeometry();
        const positions = [];
        const colors = [];

        for (let i = 0; i < 1800; i++) {
            positions.push(
                (Math.random() - 0.5) * 100,
                (Math.random() - 0.5) * 65,
                (Math.random() - 0.5) * 75
            );

            const shade = Math.random();
            colors.push(0.15 + shade * 0.15, 0.55 + shade * 0.35, 0.85 + shade * 0.15);
        }

        geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));

        particleField = new THREE.Points(
            geometry,
            new THREE.PointsMaterial({
                size: 0.075,
                vertexColors: true,
                transparent: true,
                opacity: 0.8,
                blending: THREE.AdditiveBlending,
                depthWrite: false
            })
        );

        bgScene.add(particleField);

        const animateBackground = () => {
            animationFrame = requestAnimationFrame(animateBackground);
            particleField.rotation.y += 0.00025;
            particleField.rotation.x += 0.00008;
            backgroundRenderer.render(bgScene, bgCamera);
        };

        animateBackground();

        window.addEventListener("resize", () => {
            const w = canvas.clientWidth || window.innerWidth;
            const h = canvas.clientHeight || window.innerHeight;
            bgCamera.aspect = w / h;
            bgCamera.updateProjectionMatrix();
            backgroundRenderer.setSize(w, h, false);
        });
    }

    function createNetwork() {
        if (!window.THREE) {
            $("chainLoading").innerHTML = "3D ENGINE UNAVAILABLE";
            return;
        }

        const canvas = $("chainCanvas");
        const width = canvas.clientWidth || 800;
        const height = canvas.clientHeight || 370;

        scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x081426, 0.027);

        camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 1000);
        camera.position.set(0, 3, 12);

        renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true
        });

        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(width, height, false);
        renderer.outputEncoding = THREE.sRGBEncoding;

        clock = new THREE.Clock();
        networkGroup = new THREE.Group();
        scene.add(networkGroup);

        scene.add(new THREE.AmbientLight(0x729dff, 1.3));

        const cyanLight = new THREE.PointLight(0x12cfff, 3, 30);
        cyanLight.position.set(-5, 5, 6);
        scene.add(cyanLight);

        const violetLight = new THREE.PointLight(0x8155ff, 3, 30);
        violetLight.position.set(5, -3, 5);
        scene.add(violetLight);

        const floorGrid = new THREE.GridHelper(35, 45, 0x17639c, 0x102b4b);
        floorGrid.position.y = -3.1;
        floorGrid.material.transparent = true;
        floorGrid.material.opacity = 0.24;
        networkGroup.add(floorGrid);

        const ambientGeometry = new THREE.BufferGeometry();
        const ambientPositions = [];

        for (let i = 0; i < 650; i++) {
            ambientPositions.push(
                (Math.random() - 0.5) * 35,
                (Math.random() - 0.5) * 16,
                (Math.random() - 0.5) * 25
            );
        }

        ambientGeometry.setAttribute(
            "position",
            new THREE.Float32BufferAttribute(ambientPositions, 3)
        );

        const ambientParticles = new THREE.Points(
            ambientGeometry,
            new THREE.PointsMaterial({
                color: 0x31caff,
                size: 0.045,
                transparent: true,
                opacity: 0.7,
                blending: THREE.AdditiveBlending
            })
        );

        networkGroup.add(ambientParticles);

        buildNetwork();

        const raycaster = new THREE.Raycaster();
        const pointer = new THREE.Vector2();

        canvas.addEventListener("click", event => {
            const rect = canvas.getBoundingClientRect();
            pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

            raycaster.setFromCamera(pointer, camera);
            const hits = raycaster.intersectObjects(chainObjects);

            if (hits.length) {
                const index = hits[0].object.userData.blockIndex;
                selectBlock(index);
            }
        });

        canvas.addEventListener("pointermove", event => {
            const rect = canvas.getBoundingClientRect();
            pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
            pointerY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
        });

        const animate = () => {
            requestAnimationFrame(animate);

            const elapsed = clock.getElapsedTime();

            networkGroup.rotation.y += (pointerX * 0.13 - networkGroup.rotation.y) * 0.012;
            networkGroup.rotation.x += (-pointerY * 0.07 - networkGroup.rotation.x) * 0.012;

            chainObjects.forEach((object, index) => {
                object.position.y = object.userData.baseY + Math.sin(elapsed * 1.2 + index) * 0.09;
                object.rotation.y += 0.002;
                object.rotation.x += 0.001;
            });

            packetObjects.forEach(packet => {
                packet.progress = (packet.progress + packet.speed) % 1;
                const t = packet.progress;
                packet.mesh.position.lerpVectors(packet.start, packet.end, t);
            });

            ambientParticles.rotation.y = elapsed * 0.018;
            renderer.render(scene, camera);
        };

        animate();

        window.addEventListener("resize", () => {
            const w = canvas.clientWidth || 800;
            const h = canvas.clientHeight || 370;
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h, false);
        });
    }

    function buildNetwork() {
        if (!networkGroup) return;

        chainObjects.forEach(object => networkGroup.remove(object));
        packetObjects.forEach(packet => networkGroup.remove(packet.mesh));

        chainObjects = [];
        packetObjects = [];

        const count = Math.min(Math.max(ledgerBlocks.length, 5), 10);
        const visibleBlocks = ledgerBlocks.slice(-count);
        const positions = [];

        visibleBlocks.forEach((block, index) => {
            const x = (index - (count - 1) / 2) * 2.35;
            const y = Math.sin(index * 1.25) * 0.7;
            const z = Math.cos(index * 0.85) * 0.65;

            positions.push(new THREE.Vector3(x, y, z));

            const group = new THREE.Group();
            group.position.copy(positions[index]);
            group.userData.baseY = y;
            group.userData.blockIndex = block.index;

            const latest = index === visibleBlocks.length - 1;
            const genesis = block.index === 0;
            const color = latest ? 0x24d8ff : genesis ? 0x9b72ff : 0x258bda;

            const geometry = new THREE.BoxGeometry(1.15, 1.15, 1.15);

            const material = new THREE.MeshStandardMaterial({
                color,
                emissive: color,
                emissiveIntensity: latest ? 0.65 : 0.28,
                metalness: 0.7,
                roughness: 0.22,
                transparent: true,
                opacity: 0.94
            });

            const cube = new THREE.Mesh(geometry, material);
            group.add(cube);

            const edges = new THREE.LineSegments(
                new THREE.EdgesGeometry(geometry),
                new THREE.LineBasicMaterial({
                    color: latest ? 0x83f2ff : 0x67bfff,
                    transparent: true,
                    opacity: 0.95
                })
            );

            group.add(edges);

            const halo = new THREE.Mesh(
                new THREE.BoxGeometry(1.4, 1.4, 1.4),
                new THREE.MeshBasicMaterial({
                    color,
                    wireframe: true,
                    transparent: true,
                    opacity: 0.16
                })
            );

            group.add(halo);
            group.userData.blockIndex = block.index;

            networkGroup.add(group);
            chainObjects.push(group);
        });

        for (let i = 0; i < positions.length - 1; i++) {
            const points = [
                positions[i],
                positions[i + 1]
            ];

            const curve = new THREE.CatmullRomCurve3(points);
            const line = new THREE.Mesh(
                new THREE.TubeGeometry(curve, 30, 0.025, 6, false),
                new THREE.MeshBasicMaterial({
                    color: 0x21bfff,
                    transparent: true,
                    opacity: 0.65
                })
            );

            networkGroup.add(line);

            const packet = new THREE.Mesh(
                new THREE.SphereGeometry(0.105, 12, 12),
                new THREE.MeshBasicMaterial({
                    color: 0x9df8ff
                })
            );

            networkGroup.add(packet);

            packetObjects.push({
                mesh: packet,
                start: positions[i].clone(),
                end: positions[i + 1].clone(),
                progress: Math.random(),
                speed: 0.003 + Math.random() * 0.004
            });
        }

        $("chainLoading").classList.add("hidden");
    }

    function highlightBlock(index) {
        chainObjects.forEach(object => {
            const active = object.userData.blockIndex === index;
            object.scale.setScalar(active ? 1.22 : 1);
        });
    }

    if (window.THREE) {
        try {
            createBackground();
            createNetwork();
        } catch (error) {
            $("chainLoading").textContent = "3D VISUALIZATION COULD NOT INITIALIZE";
            console.error("Blockchain visualization:", error);
        }
    } else {
        $("chainLoading").textContent = "THREE.JS COULD NOT BE LOADED";
    }

    refreshLedger();

    setInterval(() => {
        const currentCount = storage.get("blocks")?.length || 0;

        if (currentCount !== ledgerBlocks.length) {
            refreshLedger();
        }
    }, 3000);
});
