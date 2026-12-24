
document.addEventListener("DOMContentLoaded", async () => {
    const $ = id => document.getElementById(id);
    const storage = window.ExamChainStorage;
    const security = window.ExamChainSecurity;
    const blockchain = window.ExamChainBlockchain;
    const twin = window.ExamChainDigitalTwin;

    const session = window.ExamChainAuth?.getSession();

    if (!session) {
        window.location.href = "../authentication/authentication.html";
        return;
    }

    const user = session.user || session;
    $("profileName").textContent = user.name || "Administrator";
    $("profileRole").textContent = user.role || "Security Operations";
    $("profileAvatar").textContent = (user.name || "A").charAt(0).toUpperCase();

    $("logoutButton").addEventListener("click", () => {
        window.ExamChainAuth.logout();
    });

    $("sidebarToggle").addEventListener("click", () => {
        $("sidebar").classList.toggle("open");
    });

    const severity = value => {
        const level = String(value || "INFO").toUpperCase();
        if (level.includes("CRITICAL") || level.includes("HIGH") || level.includes("ERROR")) return "critical";
        if (level.includes("WARN") || level.includes("MEDIUM")) return "warning";
        return "normal";
    };

    const events = () => {
        const audit = storage.get("auditLogs") || [];
        const alerts = storage.get("alerts") || [];

        return [...alerts.map(item => ({
            ...item,
            title: item.title || item.type || "Security Alert",
            details: item.details || item.message || "Security event detected",
            timestamp: item.timestamp || item.createdAt,
            severity: item.severity || "WARNING"
        })), ...audit.map(item => ({
            ...item,
            title: item.action || "System Activity",
            details: item.details || "Platform activity recorded",
            timestamp: item.timestamp,
            severity: item.severity || "INFO"
        }))]
        .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    };

    function renderEvents() {
        const feed = $("securityEventFeed");
        const records = events().slice(0, 30);

        if (!records.length) {
            feed.innerHTML = '<div class="empty-state">No security events recorded. Monitoring is active.</div>';
            return;
        }

        feed.innerHTML = records.map(item => {
            const level = severity(item.severity);
            const time = item.timestamp ? new Date(item.timestamp).toLocaleString() : "Time unavailable";

            return `
                <div class="event-row">
                    <div class="event-symbol">${level === "critical" ? "!" : level === "warning" ? "⚠" : "◈"}</div>
                    <div class="event-content">
                        <strong>${escapeHTML(item.title)}</strong>
                        <p>${escapeHTML(item.details)}</p>
                        <small>${escapeHTML(time)}</small>
                    </div>
                    <span class="event-severity ${level}">${level.toUpperCase()}</span>
                </div>
            `;
        }).join("");
    }

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    function refreshMetrics() {
        const records = events();
        const alerts = storage.get("alerts") || [];
        const papers = storage.get("papers") || [];
        const nodes = twin.getNodes();
        const blocks = storage.get("blocks") || [];

        $("activeThreats").textContent = String(alerts.filter(item =>
            !["RESOLVED", "BLOCKED", "CLOSED"].includes(String(item.status || "").toUpperCase())
        ).length).padStart(2, "0");

        $("blockedAttempts").textContent = String(records.filter(item =>
            /blocked|prevented|rejected/i.test(`${item.title} ${item.details}`)
        ).length).padStart(2, "0");

        $("integrityChecks").textContent = String(papers.filter(item =>
            item.integrityStatus && item.integrityStatus !== "PENDING"
        ).length).padStart(2, "0");

        $("protectedNodes").textContent = String(nodes.filter(node => node.status === "online").length).padStart(2, "0");

        const chainValid = blockchain.verifyChain();
        const onlineNodes = nodes.filter(node => node.status === "online").length;
        const score = Math.max(0, Math.min(100,
            (chainValid ? 40 : 0) + Math.round(onlineNodes / Math.max(nodes.length, 1) * 30) + 28
        ));

        $("securityScore").innerHTML = `${score}<span>/100</span>`;
        $("securityScoreBar").style.width = `${score}%`;
        $("securityStatus").textContent = score >= 90 ? "SYSTEM DEFENCES OPTIMAL" : score >= 65 ? "SECURITY ATTENTION REQUIRED" : "SECURITY RISK DETECTED";

        setHealth("blockchainHealth", "blockchainHealthBar", chainValid, chainValid ? 98 : 15);
        setHealth("twinHealth", "twinHealthBar", onlineNodes === nodes.length, nodes.length ? onlineNodes / nodes.length * 100 : 0);

        const vaultHealthy = papers.every(paper => paper.integrityStatus !== "MISMATCH");
        setHealth("vaultHealth", "vaultHealthBar", vaultHealthy, vaultHealthy ? 96 : 20);

        const approvals = storage.get("approvals") || [];
        const authorizationHealthy = !approvals.some(item => String(item.decision).toUpperCase() === "REJECTED");
        setHealth("authorizationHealth", "authorizationHealthBar", authorizationHealthy, authorizationHealthy ? 94 : 30);

        $("networkHealth").textContent = onlineNodes === nodes.length ? "ALL SYSTEMS NOMINAL" : "NODE CONNECTIVITY WARNING";
        $("lastUpdated").textContent = `LAST UPDATED ${new Date().toLocaleTimeString()}`;

        renderEvents();
    }

    function setHealth(label, bar, healthy, percentage) {
        $(label).textContent = healthy ? "SECURE" : "ATTENTION";
        $(label).style.color = healthy ? "#45dfac" : "#ff718d";
        $(bar).style.width = `${percentage}%`;
        $(bar).style.background = healthy ? "linear-gradient(90deg,#00b9e8,#35e4a5)" : "#ff5378";
    }

    $("refreshEvents").addEventListener("click", () => {
        refreshMetrics();
        $("responseConsole").lastChild.textContent = " EVENT INTELLIGENCE REFRESHED";
    });

    $("runAssessment").addEventListener("click", async () => {
        const button = $("runAssessment");
        button.disabled = true;
        button.textContent = "Analyzing Infrastructure...";

        await new Promise(resolve => setTimeout(resolve, 900));

        const valid = blockchain.verifyChain();
        const nodes = twin.getNodes();
        const online = nodes.filter(node => node.status === "online").length;

        refreshMetrics();

        const passed = valid && online === nodes.length;
        $("assessmentMessage").textContent = passed
            ? "Assessment complete. No infrastructure failures detected."
            : "Assessment complete. Review blockchain integrity and network connectivity.";

        storage.log("SECURITY_ASSESSMENT", passed ? "Infrastructure assessment passed" : "Infrastructure issues detected", passed ? "INFO" : "WARNING");

        renderEvents();
        button.disabled = false;
        button.textContent = "Run Security Assessment ↗";
    });

    document.querySelectorAll("[data-threat]").forEach(button => {
        button.addEventListener("click", () => {
            const type = button.dataset.threat;
            const result = security.assess(type, {source: "Security Monitor", simulated: true});

            const message = result?.message || "Threat scenario processed by security engine.";
            $("responseConsole").lastChild.textContent = ` ${message}`;

            storage.log("THREAT_SIMULATION", `${type}: ${message}`, "WARNING");

            refreshMetrics();
            renderEvents();
        });
    });

    let scene;
    let camera;
    let renderer;
    let animationFrame;
    const networkCanvas = $("securityNetworkCanvas");

    if (window.THREE && networkCanvas) {
        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
        camera.position.set(0, 0, 13);

        renderer = new THREE.WebGLRenderer({
            canvas: networkCanvas,
            alpha: true,
            antialias: true
        });

        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        const points = [
            [-4, 0, 0],
            [-2, 1.5, 0],
            [0, 0, 0],
            [2, 1.5, 0],
            [4, 0, 0],
            [0, -1.8, 0]
        ];

        const nodes = points.map((position, index) => {
            const mesh = new THREE.Mesh(
                new THREE.IcosahedronGeometry(index === 2 ? .48 : .3, 2),
                new THREE.MeshBasicMaterial({
                    color: index === 2 ? 0x00dfff : 0x32e8b0,
                    wireframe: true
                })
            );

            mesh.position.set(...position);
            scene.add(mesh);
            return mesh;
        });

        const material = new THREE.LineBasicMaterial({
            color: 0x168fcd,
            transparent: true,
            opacity: .5
        });

        [[0,1],[1,2],[2,3],[3,4],[2,5],[0,5],[4,5]].forEach(([a,b]) => {
            const geometry = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(...points[a]),
                new THREE.Vector3(...points[b])
            ]);

            scene.add(new THREE.Line(geometry, material));
        });

        function resize() {
            const width = networkCanvas.clientWidth;
            const height = networkCanvas.clientHeight;
            if (!width || !height) return;

            renderer.setSize(width, height, false);
            camera.aspect = width / height;
            camera.updateProjectionMatrix();
        }

        function animate() {
            animationFrame = requestAnimationFrame(animate);
            const time = performance.now() * .001;

            nodes.forEach((node, index) => {
                node.rotation.x = time * .35;
                node.rotation.y = time * .5;
                node.scale.setScalar(1 + Math.sin(time * 2 + index) * .08);
            });

            renderer.render(scene, camera);
        }

        resize();
        animate();
        window.addEventListener("resize", resize);
    }

    await blockchain.initialize();
    refreshMetrics();

    setInterval(refreshMetrics, 5000);

    window.addEventListener("beforeunload", () => {
        cancelAnimationFrame(animationFrame);
        renderer?.dispose();
    });
});
