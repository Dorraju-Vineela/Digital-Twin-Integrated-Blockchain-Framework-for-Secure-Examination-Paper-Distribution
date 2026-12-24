
document.addEventListener("DOMContentLoaded", async () => {
    if (!ExamChainAuth.requireRole(
        "Principal",
        "Controller",
        "Administrator"
    )) return;

    const session = ExamChainAuth.getSession();

    const elements = {
        profileName: document.getElementById("profileName"),
        profileRole: document.getElementById("profileRole"),
        profileAvatar: document.getElementById("profileAvatar"),
        totalPapers: document.getElementById("totalPapers"),
        totalApprovals: document.getElementById("totalApprovals"),
        totalBlocks: document.getElementById("totalBlocks"),
        totalThreats: document.getElementById("totalThreats"),
        latestBlockHash: document.getElementById("latestBlockHash"),
        blockchainStatus: document.getElementById("blockchainStatus"),
        twinNodes: document.getElementById("twinNodes"),
        securityScore: document.getElementById("securityScore"),
        securityStatus: document.getElementById("securityStatus"),
        criticalThreats: document.getElementById("criticalThreats"),
        highThreats: document.getElementById("highThreats"),
        mediumThreats: document.getElementById("mediumThreats"),
        recentActivity: document.getElementById("recentActivity"),
        systemClock: document.getElementById("systemClock"),
        currentDate: document.getElementById("currentDate")
    };

    elements.profileName.textContent = session.name;
    elements.profileRole.textContent = session.role;
    elements.profileAvatar.textContent = session.name.charAt(0).toUpperCase();

    const updateClock = () => {
        const now = new Date();

        elements.systemClock.textContent = now.toLocaleTimeString("en-IN");
        elements.currentDate.textContent = now.toLocaleDateString("en-IN", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        });
    };

    const renderMetrics = () => {
        const papers = ExamChainStorage.get("papers");
        const approvals = ExamChainStorage.get("approvals");
        const threats = ExamChainStorage.get("alerts");
        const blocks = ExamChainStorage.get("blocks");

        elements.totalPapers.textContent = String(papers.length).padStart(2, "0");
        elements.totalApprovals.textContent = String(approvals.length).padStart(2, "0");
        elements.totalBlocks.textContent = String(blocks.length).padStart(2, "0");
        elements.totalThreats.textContent = String(threats.length).padStart(2, "0");

        const latestBlock = blocks.at(-1);

        elements.latestBlockHash.textContent = latestBlock
            ? ExamChainUtils.truncateHash(latestBlock.hash, 16)
            : "No blocks recorded";

        elements.blockchainStatus.textContent = blocks.length
            ? "LEDGER ACTIVE"
            : "AWAITING RECORDS";
    };

    const renderTwinNodes = () => {
        const nodes = ExamChainDigitalTwin.getNodes();

        elements.twinNodes.replaceChildren();

        nodes.forEach(node => {
            const row = document.createElement("div");
            row.className = "twin-node";

            const dot = document.createElement("span");
            dot.className = "twin-node-dot";

            const name = document.createElement("span");
            name.textContent = node.name;

            const status = document.createElement("strong");
            status.textContent = node.status;

            if (node.status !== "ONLINE") {
                dot.style.background = "#ff536d";
                dot.style.boxShadow = "0 0 9px #ff536d";
                status.style.color = "#ff8295";
            }

            row.append(dot, name, status);
            elements.twinNodes.appendChild(row);
        });
    };

    const renderSecurity = () => {
        const overview = ExamChainSecurity.getSecurityOverview();

        const incidents = ExamChainStorage.get("alerts");

        const risk = incidents.reduce(
            (total, incident) => total + incident.score,
            0
        );

        const score = Math.max(0, 100 - Math.min(100, risk));

        elements.securityScore.textContent = score;
        elements.securityStatus.textContent = score >= 70
            ? "Environment Stable"
            : score >= 40
                ? "Elevated Risk Detected"
                : "Critical Risk Detected";

        elements.securityScore.style.color = score >= 70
            ? "#4be0a9"
            : score >= 40
                ? "#ffc46b"
                : "#ff647c";

        elements.criticalThreats.textContent = overview.critical;
        elements.highThreats.textContent = overview.high;
        elements.mediumThreats.textContent = overview.medium;
    };

    const renderActivity = () => {
        const logs = ExamChainStorage.get("auditLogs")
            .slice(-6)
            .reverse();

        elements.recentActivity.replaceChildren();

        if (!logs.length) {
            const empty = document.createElement("div");
            empty.className = "empty-activity";
            empty.textContent = "No recorded system activity yet.";
            elements.recentActivity.appendChild(empty);
            return;
        }

        logs.forEach(log => {
            const item = document.createElement("div");
            item.className = "activity-item";

            const marker = document.createElement("span");
            marker.className = "activity-marker";

            const content = document.createElement("div");
            const title = document.createElement("strong");
            const description = document.createElement("small");

            title.textContent = log.action;
            description.textContent =
                `${log.details} · ${ExamChainUtils.formatDate(log.timestamp)}`;

            content.append(title, description);
            item.append(marker, content);

            elements.recentActivity.appendChild(item);
        });
    };

    const refreshDashboard = () => {
        renderMetrics();
        renderTwinNodes();
        renderSecurity();
        renderActivity();
    };

    document.getElementById("logoutButton").addEventListener("click", () => {
        ExamChainAuth.logout();
    });

    const sidebar = document.getElementById("sidebar");
    const sidebarToggle = document.getElementById("sidebarToggle");

    sidebarToggle.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });

    document.addEventListener("click", event => {
        if (
            window.innerWidth <= 760 &&
            !sidebar.contains(event.target) &&
            !sidebarToggle.contains(event.target)
        ) {
            sidebar.classList.remove("open");
        }
    });

    await ExamChainBlockchain.initialize();

    updateClock();
    refreshDashboard();

    setInterval(updateClock, 1000);
    setInterval(refreshDashboard, 3000);
});
