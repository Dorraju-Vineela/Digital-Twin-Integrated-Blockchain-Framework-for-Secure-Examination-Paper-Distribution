
document.addEventListener("DOMContentLoaded", () => {
    if (!ExamChainAuth.isAuthenticated()) {
        window.location.href = "../authentication/authentication.html";
        return;
    }

    const $ = id => document.getElementById(id);

    const canvas = $("twinCanvas");
    const viewport = $("networkViewport");

    let renderer;
    let scene;
    let camera;
    let particles;
    let animationFrame;
    let transferRunning = false;
    let threatEvents = 0;
    let simulationEvents = [];
    let lastEventCount = 0;

    const nodePositions = [
        [-4, 0, 0],
        [0, 2.5, 0],
        [4, 0, 0],
        [-2, -2.5, 0],
        [2, -2.5, 0]
    ];

    const connections = [
        [0, 1],
        [1, 2],
        [0, 3],
        [3, 4],
        [4, 2],
        [1, 4]
    ];

    const create3DNetwork = () => {
        if (!window.THREE || !canvas) return;

        scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x071020, 0.035);

        camera = new THREE.PerspectiveCamera(
            55,
            viewport.clientWidth / viewport.clientHeight,
            0.1,
            100
        );

        camera.position.set(0, 0, 12);

        renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true
        });

        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(viewport.clientWidth, viewport.clientHeight);

        const ambient = new THREE.AmbientLight(0x8bbcff, 1.2);
        scene.add(ambient);

        const light = new THREE.PointLight(0x36d9ff, 2, 20);
        light.position.set(0, 3, 5);
        scene.add(light);

        const nodeGeometry = new THREE.SphereGeometry(0.12, 20, 20);

        nodePositions.forEach((position, index) => {
            const material = new THREE.MeshBasicMaterial({
                color: index === 2 ? 0xa47aff : 0x36d9ff
            });

            const node = new THREE.Mesh(nodeGeometry, material);
            node.position.set(...position);
            scene.add(node);

            const glow = new THREE.Mesh(
                new THREE.SphereGeometry(0.25, 16, 16),
                new THREE.MeshBasicMaterial({
                    color: 0x36d9ff,
                    transparent: true,
                    opacity: 0.12
                })
            );

            glow.position.set(...position);
            scene.add(glow);
        });

        connections.forEach(([start, end]) => {
            const geometry = new THREE.BufferGeometry().setFromPoints([
                new THREE.Vector3(...nodePositions[start]),
                new THREE.Vector3(...nodePositions[end])
            ]);

            const line = new THREE.Line(
                geometry,
                new THREE.LineBasicMaterial({
                    color: 0x328aff,
                    transparent: true,
                    opacity: 0.55
                })
            );

            scene.add(line);
        });

        const particleGeometry = new THREE.BufferGeometry();
        const positions = [];

        for (let i = 0; i < 700; i++) {
            positions.push(
                (Math.random() - 0.5) * 15,
                (Math.random() - 0.5) * 9,
                (Math.random() - 0.5) * 5
            );
        }

        particleGeometry.setAttribute(
            "position",
            new THREE.Float32BufferAttribute(positions, 3)
        );

        particles = new THREE.Points(
            particleGeometry,
            new THREE.PointsMaterial({
                color: 0x4b9dff,
                size: 0.025,
                transparent: true,
                opacity: 0.65
            })
        );

        scene.add(particles);

        const animate = () => {
            animationFrame = requestAnimationFrame(animate);

            particles.rotation.y += 0.0005;
            particles.rotation.z += 0.0002;

            scene.rotation.y = Math.sin(Date.now() * 0.0003) * 0.04;

            renderer.render(scene, camera);
        };

        animate();
    };

    const resizeNetwork = () => {
        if (!renderer || !camera) return;

        camera.aspect = viewport.clientWidth / viewport.clientHeight;
        camera.updateProjectionMatrix();

        renderer.setSize(
            viewport.clientWidth,
            viewport.clientHeight
        );
    };

    const addEvent = (message, severity = "INFO") => {
        simulationEvents.unshift({
            message,
            severity,
            time: new Date()
        });

        simulationEvents = simulationEvents.slice(0, 30);
        renderEvents();
    };

    const renderEvents = () => {
        const container = $("twinEventStream");
        container.replaceChildren();

        if (!simulationEvents.length) {
            const empty = document.createElement("div");
            empty.className = "event-placeholder";
            empty.textContent = "Waiting for simulation events...";
            container.appendChild(empty);
            return;
        }

        simulationEvents.forEach(event => {
            const row = document.createElement("div");
            const indicator = document.createElement("span");
            const message = document.createElement("span");
            const time = document.createElement("small");

            row.style.display = "flex";
            row.style.alignItems = "center";
            row.style.gap = "9px";

            indicator.style.width = "7px";
            indicator.style.height = "7px";
            indicator.style.flexShrink = "0";
            indicator.style.borderRadius = "50%";
            indicator.style.background = event.severity === "CRITICAL"
                ? "#ff536d"
                : event.severity === "WARNING"
                    ? "#ffc46b"
                    : "#36d9ff";

            message.style.fontSize = "9px";
            message.style.flex = "1";
            message.textContent = event.message;

            time.style.color = "#8292b3";
            time.style.fontSize = "8px";
            time.textContent = event.time.toLocaleTimeString();

            row.append(indicator, message, time);
            container.appendChild(row);
        });
    };

    const renderNodes = () => {
        const nodes = ExamChainDigitalTwin.getNodes();
        const container = $("twinNodeMonitor");

        container.replaceChildren();

        let online = 0;

        nodes.forEach(node => {
            const row = document.createElement("div");
            const name = document.createElement("strong");
            const status = document.createElement("span");

            name.textContent = node.name;
            name.style.fontSize = "10px";

            status.textContent = node.status;
            status.style.fontSize = "9px";
            status.style.color = node.status === "ONLINE"
                ? "#45e0a5"
                : "#ff536d";

            row.style.display = "flex";
            row.style.justifyContent = "space-between";
            row.style.alignItems = "center";

            row.append(name, status);
            container.appendChild(row);

            if (node.status === "ONLINE") online++;

            const visualNode = document.querySelector(
                `[data-node="${node.id}"]`
            );

            if (visualNode) {
                const state = visualNode.querySelector(".node-state");
                state.textContent = node.status;
                state.style.color = node.status === "ONLINE"
                    ? "#45e0a5"
                    : "#ff536d";

                visualNode.style.borderColor = node.status === "ONLINE"
                    ? "#3d83d5"
                    : "#ff536d";

                visualNode.style.opacity = node.status === "ONLINE"
                    ? "1"
                    : "0.55";
            }
        });

        $("nodeCount").textContent = String(nodes.length).padStart(2, "0");
        $("connectionCount").textContent = String(
            Math.min(online, nodes.length - 1)
        ).padStart(2, "0");

        const healthy = online === nodes.length;

        $("networkStatus").textContent = healthy
            ? "● NETWORK ONLINE"
            : "● NETWORK DEGRADED";

        $("networkStatus").style.color = healthy
            ? "#45e0a5"
            : "#ff536d";

        $("environmentStatus").textContent = healthy
            ? "ENVIRONMENT OPERATIONAL"
            : "INFRASTRUCTURE DEGRADED";
    };

    const updateThreatCount = () => {
        const alerts = ExamChainStorage.get("alerts");

        $("threatCount").textContent = String(alerts.length).padStart(2, "0");
    };

    const setResponse = (message, severity = "INFO") => {
        $("responseStatus").textContent = message;

        const indicator = $("responseIndicator");

        indicator.style.background = severity === "CRITICAL"
            ? "#ff536d"
            : severity === "WARNING"
                ? "#ffc46b"
                : "#36d9ff";

        indicator.style.boxShadow = `0 0 10px ${indicator.style.background}`;
    };

    const simulateTransfer = async () => {
        if (transferRunning) return;

        const nodes = ExamChainDigitalTwin.getNodes();

        if (nodes.some(node => node.status !== "ONLINE")) {
            setResponse("Transfer blocked: infrastructure unavailable", "CRITICAL");
            addEvent("Distribution prevented due to node failure", "CRITICAL");
            return;
        }

        transferRunning = true;

        $("transmissionStatus").textContent = "IN PROGRESS";
        $("responseStatus").textContent = "Establishing secure route...";

        addEvent("Secure transmission initiated");

        const papers = ExamChainStorage.get("papers");
        const paper = papers[0] || {
            id: ExamChainUtils.generateId("SIM-PAPER"),
            status: "AUTHORIZED"
        };

        let temporary = false;

        if (!papers.length) {
            ExamChainStorage.add("papers", paper);
            temporary = true;
        }

        try {
            await ExamChainDigitalTwin.movePaper(paper.id);

            $("transmissionStatus").textContent = "COMPLETED";
            setResponse("Secure delivery completed successfully");
            addEvent("Virtual examination paper reached destination");

        } catch (error) {
            $("transmissionStatus").textContent = "FAILED";
            setResponse("Transmission interrupted", "CRITICAL");
            addEvent(error.message || "Transmission failure", "CRITICAL");

        } finally {
            if (temporary) {
                ExamChainStorage.remove("papers", paper.id);
            }

            transferRunning = false;
            renderNodes();
        }
    };

    const simulateThreat = type => {
        try {
            const result = ExamChainDigitalTwin.simulateThreat(type);

            threatEvents++;
            updateThreatCount();
            renderNodes();

            const descriptions = {
                UNAUTHORIZED_ACCESS: "Unauthorized access attempt detected",
                TAMPERING: "Examination paper integrity violation detected",
                NETWORK_FAILURE: "Virtual network node failure detected"
            };

            const message = descriptions[type] || "Security event detected";

            setResponse(
                result && result.status === "BLOCKED"
                    ? "Threat detected and blocked"
                    : "Threat detected and monitored",
                type === "NETWORK_FAILURE" ? "WARNING" : "CRITICAL"
            );

            addEvent(message, type === "NETWORK_FAILURE" ? "WARNING" : "CRITICAL");

            if (type === "NETWORK_FAILURE") {
                $("transmissionStatus").textContent = "INTERRUPTED";
            }

        } catch (error) {
            setResponse("Simulation could not be completed", "WARNING");
            addEvent(error.message || "Simulation error", "WARNING");
        }
    };

    const resetEnvironment = () => {
        if (transferRunning) return;

        ExamChainDigitalTwin.resetSimulation();

        simulationEvents = [];
        threatEvents = 0;

        $("transmissionStatus").textContent = "IDLE";

        setResponse("Virtual infrastructure restored");

        addEvent("Digital Twin environment reinitialized");

        renderNodes();
        updateThreatCount();
    };

    $("simulateTransfer").addEventListener("click", simulateTransfer);

    document.querySelectorAll("[data-threat]").forEach(button => {
        button.addEventListener("click", () => {
            simulateThreat(button.dataset.threat);
        });
    });

    $("twinReset").addEventListener("click", resetEnvironment);

    window.addEventListener("resize", resizeNetwork);

    create3DNetwork();
    renderNodes();
    updateThreatCount();

    addEvent("Digital Twin simulation engine initialized");
    addEvent("Five virtual infrastructure nodes registered");
    addEvent("Secure communication channels established");

    setInterval(() => {
        renderNodes();
        updateThreatCount();
    }, 2000);
});
