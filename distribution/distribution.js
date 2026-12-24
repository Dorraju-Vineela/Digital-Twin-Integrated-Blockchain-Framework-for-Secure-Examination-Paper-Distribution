
document.addEventListener("DOMContentLoaded", async () => {
    const $ = id => document.getElementById(id);

    const storage = window.ExamChainStorage;
    const blockchain = window.ExamChainBlockchain;
    const twin = window.ExamChainDigitalTwin;

    const EXPECTED_CHAIN_ID = 1337;
    let walletAccount = null;
    let walletChainId = null;
    let ganacheOnline = false;
    let ganacheBlock = 0;
    let processing = false;
    let scene;
    let camera;
    let renderer;
    let networkGroup;
    let packets = [];
    let nodes = [];

    function message(id, value) {
        const element = $(id);
        if (element) element.textContent = value;
    }

    function button(id, callback) {
        const element = $(id);
        if (!element) {
            console.warn(`Missing button: ${id}`);
            return;
        }

        element.type = "button";
        element.addEventListener("click", event => {
            event.preventDefault();
            callback(event);
        });
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[character]);
    }

    function shortHash(value) {
        return value
            ? `${value.slice(0, 12)}...${value.slice(-8)}`
            : "Pending";
    }

    function setIndicator(id, connected, label) {
        const element = $(id);
        if (!element) return;

        element.classList.toggle("connected", connected);
        element.innerHTML = `<i></i> ${escapeHTML(label)}`;
    }

    function getRPC() {
        const element = $("rpcEndpoint");

        const value = element?.value ||
            element?.textContent ||
            "http://127.0.0.1:7545";

        return value.trim();
    }

    function getExpectedChain() {
        const element = $("ganacheChainId");
        const value = Number(element?.value || element?.textContent || EXPECTED_CHAIN_ID);

        return Number.isFinite(value) ? value : EXPECTED_CHAIN_ID;
    }

    async function rpcRequest(method, params = []) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);

        try {
            const response = await fetch(getRPC(), {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    jsonrpc: "2.0",
                    method,
                    params,
                    id: Date.now()
                }),
                signal: controller.signal
            });

            if (!response.ok) {
                throw new Error(`RPC returned HTTP ${response.status}`);
            }

            const result = await response.json();

            if (result.error) {
                throw new Error(result.error.message);
            }

            return result.result;
        } finally {
            clearTimeout(timeout);
        }
    }

    function updateWallet() {
        const connected = Boolean(walletAccount);

        setIndicator(
            "walletIndicator",
            connected,
            connected ? "CONNECTED" : "DISCONNECTED"
        );

        message(
            "walletAddress",
            connected
                ? walletAccount
                : "Not connected"
        );

        message(
            "walletNetwork",
            connected
                ? parseInt(walletChainId, 16) === getExpectedChain()
                    ? "Ganache Local"
                    : "External Network"
                : "Awaiting connection"
        );

        message(
            "walletChainId",
            walletChainId
                ? String(parseInt(walletChainId, 16))
                : "---"
        );
    }

    async function connectWallet() {
        const element = $("connectWallet");

        message("walletMessage", "Connecting to MetaMask...");
        if (element) element.textContent = "CONNECTING...";

        if (!window.ethereum) {
            walletAccount = null;
            walletChainId = null;
            updateWallet();

            message("walletAddress", "DEMO-WALLET-EXC-001");
            message(
                "walletMessage",
                "MetaMask not detected. Demo mode is available."
            );

            if (element) element.textContent = "CONNECT WALLET";
            return;
        }

        try {
            const accounts = await window.ethereum.request({
                method: "eth_requestAccounts"
            });

            if (!accounts || !accounts.length) {
                throw new Error("No wallet account was returned.");
            }

            walletAccount = accounts[0];

            walletChainId = await window.ethereum.request({
                method: "eth_chainId"
            });

            updateWallet();

            message(
                "walletMessage",
                parseInt(walletChainId, 16) === getExpectedChain()
                    ? "MetaMask successfully connected to Ganache."
                    : "Wallet connected. Please check your selected network."
            );
        } catch (error) {
            message(
                "walletMessage",
                error.code === 4001
                    ? "Connection request rejected in MetaMask."
                    : `Connection failed: ${error.message}`
            );
        }

        if (element) element.textContent = "CONNECT WALLET";
    }

    function disconnectWallet() {
        walletAccount = null;
        walletChainId = null;
        updateWallet();
        message("walletAddress", "Not connected");
        message("walletMessage", "Wallet disconnected.");
    }

    async function connectGanache() {
        const element = $("connectGanache");

        message("ganacheMessage", "Connecting to local Ganache RPC...");
        if (element) element.textContent = "CONNECTING...";

        try {
            const [chainId, blockNumber] = await Promise.all([
                rpcRequest("eth_chainId"),
                rpcRequest("eth_blockNumber")
            ]);

            const actualChainId = parseInt(chainId, 16);

            ganacheBlock = parseInt(blockNumber, 16);
            ganacheOnline = true;

            setIndicator("ganacheIndicator", true, "CONNECTED");

            message("ganacheChainId", String(actualChainId));
            message("ganacheBlockHeight", ganacheBlock.toLocaleString());

            message(
                "ganacheMessage",
                actualChainId === getExpectedChain()
                    ? "Ganache RPC connection established."
                    : `Connected to chain ${actualChainId}. Check your configured Chain ID.`
            );

            return true;
        } catch (error) {
            ganacheOnline = false;

            setIndicator("ganacheIndicator", false, "OFFLINE");
            message("ganacheBlockHeight", "---");

            message(
                "ganacheMessage",
                error.name === "AbortError"
                    ? "Connection timed out. Check Ganache RPC."
                    : `Connection failed: ${error.message}`
            );

            return false;
        } finally {
            if (element) element.textContent = "CONNECT GANACHE";
        }
    }

    function getApprovals(paperId) {
        const approvals = storage?.get("approvals") || [];

        const required = [
            "Principal",
            "Controller",
            "Administrator"
        ];

        return required.every(authority =>
            approvals.some(approval =>
                approval.paperId === paperId &&
                approval.authority === authority &&
                approval.decision === "APPROVED"
            )
        );
    }

    function isEligible(paper) {
        return Boolean(
            paper &&
            paper.approved === true &&
            paper.authorizationStatus === "APPROVED" &&
            paper.integrityStatus === "VERIFIED" &&
            getApprovals(paper.id)
        );
    }

    function renderPaperOptions() {
        if (!storage || !$("paperSelect")) return;

        const papers = storage.get("papers") || [];
        const select = $("paperSelect");
        const previous = select.value;

        const eligible = papers.filter(isEligible);

        select.innerHTML = `
            <option value="">Select an authorized paper</option>
            ${eligible.map(paper => `
                <option value="${escapeHTML(paper.id)}">
                    ${escapeHTML(paper.title)} · ${escapeHTML(paper.code)}
                </option>
            `).join("")}
        `;

        if (eligible.some(paper => paper.id === previous)) {
            select.value = previous;
        }

        message(
            "authorizedPapers",
            String(eligible.length).padStart(2, "0")
        );

        updateChecks();
    }

    function updateChecks() {
        const paper = (storage?.get("papers") || [])
            .find(item => item.id === $("paperSelect")?.value);

        const eligible = isEligible(paper);

        message(
            "signatureCheck",
            paper
                ? eligible
                    ? "Three authority approvals verified"
                    : "Authorization or integrity verification incomplete"
                : "Waiting for paper selection"
        );

        message(
            "integrityCheck",
            paper
                ? paper.integrityStatus === "VERIFIED"
                    ? "SHA-256 integrity verified"
                    : "Integrity verification required"
                : "Waiting for paper selection"
        );

        message(
            "ledgerCheck",
            ganacheOnline
                ? `Ganache online · Block ${ganacheBlock}`
                : "Prototype ledger available"
        );

        const release = $("initiateDistribution");
        if (release) release.disabled = processing || !eligible;
    }

    function resetSteps() {
        [
            "stepAuthorization",
            "stepWallet",
            "stepSigning",
            "stepConfirmation",
            "stepDelivery"
        ].forEach(id => {
            const element = $(id);
            if (!element) return;

            element.classList.remove("active", "completed");

            const icon = element.querySelector("i");
            if (icon) icon.textContent = "○";
        });

        message("executionStatus", "STANDBY");
        message("packetStatus", "STANDBY");
    }

    function setStep(id, state) {
        const element = $(id);
        if (!element) return;

        element.classList.remove("active", "completed");
        element.classList.add(state);

        const icon = element.querySelector("i");

        if (icon) {
            icon.textContent = state === "completed"
                ? "✓"
                : "◉";
        }
    }

    function wait(time) {
        return new Promise(resolve => setTimeout(resolve, time));
    }

    async function createSignature(paper, destination) {
        const signedMessage = [
            "EXAMCHAIN DISTRIBUTION AUTHORIZATION",
            `Paper ID: ${paper.id}`,
            `Paper: ${paper.title}`,
            `Destination: ${destination}`,
            `Fingerprint: ${paper.hash}`,
            `Timestamp: ${new Date().toISOString()}`
        ].join("\n");

        if (walletAccount && window.ethereum) {
            const accounts = await window.ethereum.request({
                method: "eth_accounts"
            });

            if (!accounts.includes(walletAccount)) {
                throw new Error("MetaMask account changed. Reconnect your wallet.");
            }

            const signature = await window.ethereum.request({
                method: "personal_sign",
                params: [signedMessage, walletAccount]
            });

            return {
                signer: walletAccount,
                signature,
                mode: "METAMASK"
            };
        }

        return {
            signer: "DEMO-WALLET-EXC-001",
            signature: `SIMULATED-${Date.now()}`,
            mode: "SIMULATED"
        };
    }

    async function distributePaper() {
        if (processing) return;

        const paperId = $("paperSelect")?.value;
        const destination = $("destinationSelect")?.value;

        const paper = (storage?.get("papers") || [])
            .find(item => item.id === paperId);

        if (!isEligible(paper)) {
            message(
                "distributionMessage",
                "Distribution blocked. Complete all three approvals and integrity verification."
            );
            return;
        }

        if (!destination) {
            message(
                "distributionMessage",
                "Please select a destination examination centre."
            );
            return;
        }

        if (
            walletAccount &&
            parseInt(walletChainId, 16) !== getExpectedChain()
        ) {
            message(
                "distributionMessage",
                "Switch MetaMask to your configured Ganache network before signing."
            );
            return;
        }

        processing = true;

        const releaseButton = $("initiateDistribution");
        if (releaseButton) {
            releaseButton.disabled = true;
            releaseButton.textContent = "PROCESSING...";
        }

        resetSteps();

        try {
            message("executionStatus", "VALIDATING");

            setStep("stepAuthorization", "active");
            await wait(500);

            if (!isEligible(paper)) {
                throw new Error("Paper authorization has changed.");
            }

            setStep("stepAuthorization", "completed");
            setStep("stepWallet", "active");

            await wait(500);

            setStep("stepWallet", "completed");
            setStep("stepSigning", "active");

            message("executionStatus", "REQUESTING SIGNATURE");

            const proof = await createSignature(paper, destination);

            setStep("stepSigning", "completed");
            setStep("stepConfirmation", "active");

            message("executionStatus", "RECORDING LEDGER");

            const distributionId = ExamChainUtils.generateId("DIST");

            const transaction = {
                type: "EXAMINATION_PAPER_DISTRIBUTED",
                distributionId,
                paperId: paper.id,
                destination,
                signer: proof.signer,
                signatureMode: proof.mode,
                signature: proof.signature,
                timestamp: new Date().toISOString()
            };

            const block = await blockchain.addTransaction(transaction);

            const distribution = {
                id: distributionId,
                paperId: paper.id,
                paperTitle: paper.title,
                paperCode: paper.code,
                destination,
                signer: proof.signer,
                signature: proof.signature,
                signatureMode: proof.mode,
                network: ganacheOnline ? "Ganache Local" : "Prototype Ledger",
                networkMode: ganacheOnline ? "GANACHE_CONNECTED" : "SIMULATED",
                status: "CONFIRMED",
                hash: block?.hash || null,
                createdAt: new Date().toISOString()
            };

            storage.add("distributions", distribution);

            storage.update("papers", paper.id, {
                status: "Distributed",
                distributionId,
                distributionDestination: destination,
                distributedAt: distribution.createdAt
            });

            setStep("stepConfirmation", "completed");
            setStep("stepDelivery", "active");

            message("executionStatus", "DELIVERING");

            if (twin) {
                try {
                    await twin.movePaper(paper.id);
                } catch (error) {
                    console.warn("Digital twin delivery simulation:", error.message);
                }
            }

            await wait(700);

            setStep("stepDelivery", "completed");

            message("executionStatus", "COMPLETED");
            message("packetStatus", "DELIVERED");

            message(
                "distributionMessage",
                `Secure distribution completed for ${paper.title}. ${proof.mode === "METAMASK" ? "Real wallet signature obtained." : "Demo signature generated."} The record was added to the local EXAMCHAIN ledger.`
            );

            storage.log(
                "EXAMINATION_PAPER_DISTRIBUTED",
                `${paper.title} delivered to ${destination}. Reference: ${distributionId}`,
                "INFO"
            );

            renderHistory();
            renderStatistics();
            renderPaperOptions();

            if ($("paperSelect")) $("paperSelect").value = "";
            if ($("destinationSelect")) $("destinationSelect").value = "";

        } catch (error) {
            message("executionStatus", "INTERRUPTED");
            message("packetStatus", "HALTED");

            message(
                "distributionMessage",
                `Distribution interrupted: ${error.message}`
            );

            console.error("EXAMCHAIN distribution:", error);

        } finally {
            processing = false;

            if (releaseButton) {
                releaseButton.textContent = "⇢ INITIATE SECURE DISTRIBUTION";
            }

            updateChecks();
        }
    }

    function renderHistory() {
        const container = $("deliveryHistory");
        if (!container || !storage) return;

        const records = (storage.get("distributions") || []).slice().reverse();

        container.innerHTML = records.length
            ? records.map(record => `
                <div class="history-row">
                    <span>${escapeHTML(record.id)}</span>
                    <span>${escapeHTML(record.paperTitle)}</span>
                    <span>${escapeHTML(record.destination)}</span>
                    <span>${escapeHTML(shortHash(record.hash))}</span>
                    <span class="history-success">${escapeHTML(record.status)}</span>
                </div>
            `).join("")
            : `<div class="empty-history">No distribution records available.</div>`;
    }

    function renderStatistics() {
        if (!storage) return;

        const records = storage.get("distributions") || [];
        const blocks = storage.get("blocks") || [];

        message("totalDistributions", String(records.length).padStart(2, "0"));

        message(
            "successfulDeliveries",
            String(records.filter(item => item.status === "CONFIRMED").length)
                .padStart(2, "0")
        );

        message("transactionCount", String(blocks.length).padStart(2, "0"));
        message("gatewayStatus", "OPERATIONAL");
    }

    function createBackground() {
        if (!window.THREE || !$("distributionCanvas")) return;

        const canvas = $("distributionCanvas");
        const scene = new THREE.Scene();

        const camera = new THREE.PerspectiveCamera(
            65,
            canvas.clientWidth / Math.max(canvas.clientHeight, 1),
            0.1,
            1000
        );

        camera.position.z = 35;

        const renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true
        });

        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(canvas.clientWidth, canvas.clientHeight);

        const positions = [];

        for (let i = 0; i < 1200; i++) {
            positions.push(
                (Math.random() - 0.5) * 100,
                (Math.random() - 0.5) * 65,
                (Math.random() - 0.5) * 80
            );
        }

        const geometry = new THREE.BufferGeometry();

        geometry.setAttribute(
            "position",
            new THREE.Float32BufferAttribute(positions, 3)
        );

        const particles = new THREE.Points(
            geometry,
            new THREE.PointsMaterial({
                color: 0x29bfff,
                size: 0.07,
                transparent: true,
                opacity: 0.75
            })
        );

        scene.add(particles);

        function animate() {
            requestAnimationFrame(animate);
            particles.rotation.y += 0.0003;
            renderer.render(scene, camera);
        }

        animate();

        window.addEventListener("resize", () => {
            const width = canvas.clientWidth;
            const height = Math.max(canvas.clientHeight, 1);

            camera.aspect = width / height;
            camera.updateProjectionMatrix();
            renderer.setSize(width, height);
        });
    }

    function createNetwork() {
        if (!window.THREE || !$("distributionNetworkCanvas")) return;

        const canvas = $("distributionNetworkCanvas");

        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(
            48,
            canvas.clientWidth / Math.max(canvas.clientHeight, 1),
            0.1,
            100
        );

        camera.position.set(0, 2, 12);

        renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true
        });

        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(canvas.clientWidth, canvas.clientHeight);

        networkGroup = new THREE.Group();
        scene.add(networkGroup);

        scene.add(new THREE.AmbientLight(0xffffff, 1.5));

        const light = new THREE.PointLight(0x22cfff, 4, 30);
        light.position.set(0, 4, 5);
        scene.add(light);

        const data = [
            { x: -5, y: 0, color: 0x9b70ff },
            { x: -2.5, y: 1, color: 0x23cfff },
            { x: 0, y: 0, color: 0x43e8b0 },
            { x: 2.5, y: 1, color: 0x348cff },
            { x: 5, y: 0, color: 0xf2b75b }
        ];

        const positions = [];

        data.forEach((item, index) => {
            const group = new THREE.Group();

            group.position.set(item.x, item.y, 0);
            group.userData.baseY = item.y;

            const sphere = new THREE.Mesh(
                new THREE.IcosahedronGeometry(0.45, 2),
                new THREE.MeshStandardMaterial({
                    color: item.color,
                    emissive: item.color,
                    emissiveIntensity: 0.5,
                    metalness: 0.7,
                    roughness: 0.2
                })
            );

            group.add(sphere);

            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(0.75, 0.015, 8, 48),
                new THREE.MeshBasicMaterial({
                    color: item.color,
                    transparent: true,
                    opacity: 0.65
                })
            );

            ring.rotation.x = Math.PI / 2;
            group.add(ring);

            networkGroup.add(group);
            nodes.push(group);

            positions.push(new THREE.Vector3(item.x, item.y, 0));
        });

        for (let i = 0; i < positions.length - 1; i++) {
            const curve = new THREE.LineCurve3(
                positions[i],
                positions[i + 1]
            );

            networkGroup.add(new THREE.Mesh(
                new THREE.TubeGeometry(curve, 40, 0.025, 8, false),
                new THREE.MeshBasicMaterial({
                    color: 0x23bfff,
                    transparent: true,
                    opacity: 0.7
                })
            ));

            const packet = new THREE.Mesh(
                new THREE.SphereGeometry(0.09, 12, 12),
                new THREE.MeshBasicMaterial({ color: 0xc4faff })
            );

            networkGroup.add(packet);

            packets.push({
                mesh: packet,
                start: positions[i].clone(),
                end: positions[i + 1].clone(),
                progress: Math.random()
            });
        }

        const clock = new THREE.Clock();

        function animate() {
            requestAnimationFrame(animate);

            const time = clock.getElapsedTime();

            networkGroup.rotation.y = Math.sin(time * 0.15) * 0.1;

            nodes.forEach((node, index) => {
                node.position.y =
                    node.userData.baseY + Math.sin(time * 1.5 + index) * 0.12;

                node.rotation.y += 0.008;
            });

            packets.forEach(packet => {
                packet.progress = (packet.progress + 0.004) % 1;

                packet.mesh.position.lerpVectors(
                    packet.start,
                    packet.end,
                    packet.progress
                );
            });

            renderer.render(scene, camera);
        }

        animate();

        message("activeNodes", "05 NODES");

        window.addEventListener("resize", () => {
            const width = canvas.clientWidth;
            const height = Math.max(canvas.clientHeight, 1);

            camera.aspect = width / height;
            camera.updateProjectionMatrix();
            renderer.setSize(width, height);
        });
    }

    button("connectWallet", connectWallet);
    button("disconnectWallet", disconnectWallet);
    button("connectGanache", connectGanache);
    button("refreshNetwork", connectGanache);
    button("initiateDistribution", distributePaper);

    button("refreshDeliveries", () => {
        renderHistory();
        renderStatistics();
        renderPaperOptions();
    });

    $("paperSelect")?.addEventListener("change", updateChecks);

    const session = window.ExamChainAuth?.getSession();

    if (session) {
        message("profileName", session.name);
        message("profileRole", session.role);
        message("profileAvatar", session.name?.charAt(0).toUpperCase() || "E");
    }

    button("logoutButton", () => {
        window.ExamChainAuth?.logout();
    });

    button("sidebarToggle", () => {
        $("sidebar")?.classList.toggle("open");
    });

    if (window.ethereum?.on) {
        window.ethereum.on("accountsChanged", accounts => {
            walletAccount = accounts[0] || null;
            updateWallet();
            updateChecks();
        });

        window.ethereum.on("chainChanged", chainId => {
            walletChainId = chainId;
            updateWallet();
            updateChecks();
        });
    }

    try {
        createBackground();
        createNetwork();
    } catch (error) {
        console.error("3D initialization:", error);
    }

    if (blockchain) {
        try {
            await blockchain.initialize();
        } catch (error) {
            console.error("Blockchain initialization:", error);
        }
    }

    updateWallet();
    setIndicator("ganacheIndicator", false, "DISCONNECTED");

    message(
        "walletMessage",
        window.ethereum
            ? "MetaMask detected. Click Connect Wallet."
            : "MetaMask not detected. Demo mode available."
    );

    message("ganacheMessage", "Click Connect Ganache to test your local node.");

    renderPaperOptions();
    renderHistory();
    renderStatistics();
    resetSteps();

    if ($("connectGanache")) {
        $("connectGanache").disabled = false;
    }

    if ($("connectWallet")) {
        $("connectWallet").disabled = false;
    }

    setInterval(() => {
        renderStatistics();
    }, 10000);
});
