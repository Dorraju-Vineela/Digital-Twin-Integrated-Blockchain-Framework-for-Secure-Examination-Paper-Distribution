
const ExamChainDigitalTwin = (() => {
    const nodes = [
        { id: "NODE-01", name: "Examination Authority", type: "Authority", status: "ONLINE" },
        { id: "NODE-02", name: "Secure Paper Vault", type: "Storage", status: "ONLINE" },
        { id: "NODE-03", name: "Authorization Gateway", type: "Gateway", status: "ONLINE" },
        { id: "NODE-04", name: "University Distribution", type: "Institution", status: "ONLINE" },
        { id: "NODE-05", name: "Examination Centre", type: "Endpoint", status: "ONLINE" }
    ];

    const events = [];

    const recordEvent = (type, message, severity = "INFO") => {
        const event = {
            id: ExamChainUtils.generateId("TWIN"),
            type,
            message,
            severity,
            timestamp: new Date().toISOString()
        };

        events.unshift(event);
        ExamChainStorage.log(`TWIN_${type}`, message, severity);

        return event;
    };

    const getNodes = () => nodes.map(node => ({ ...node }));

    const getEvents = () => [...events];

    const movePaper = async paperId => {
        const paper = ExamChainStorage.get("papers")
            .find(item => item.id === paperId);

        if (!paper) {
            throw new Error("Examination paper not found");
        }

        if (nodes.some(node => node.status !== "ONLINE")) {
            recordEvent(
                "DISTRIBUTION_BLOCKED",
                "Paper movement stopped because a network node is unavailable.",
                "WARNING"
            );

            return false;
        }

        const route = nodes.map(node => node.id);

        for (let i = 0; i < route.length; i++) {
            recordEvent(
                "PAPER_MOVEMENT",
                `${paperId} reached ${nodes[i].name}`
            );

            await new Promise(resolve => setTimeout(resolve, 500));
        }

        ExamChainStorage.update("papers", paperId, {
            status: "Distributed",
            distributionRoute: route
        });

        return true;
    };

    const simulateThreat = type => {
        const target = nodes[Math.floor(Math.random() * nodes.length)];

        if (type === "UNAUTHORIZED_ACCESS") {
            recordEvent(
                "THREAT_BLOCKED",
                `Unauthorized access attempt detected at ${target.name}. Gateway access denied.`,
                "CRITICAL"
            );
        } else if (type === "TAMPERING") {
            recordEvent(
                "TAMPERING_DETECTED",
                `Integrity anomaly detected near ${target.name}. Paper distribution suspended.`,
                "CRITICAL"
            );
        } else if (type === "NETWORK_FAILURE") {
            target.status = "OFFLINE";

            recordEvent(
                "NODE_FAILURE",
                `${target.name} is offline. Distribution route isolated.`,
                "WARNING"
            );
        } else {
            throw new Error("Unsupported threat scenario");
        }

        return getEvents()[0];
    };

    const restoreNode = nodeId => {
        const node = nodes.find(item => item.id === nodeId);

        if (!node) return false;

        node.status = "ONLINE";

        recordEvent(
            "NODE_RECOVERED",
            `${node.name} successfully restored.`
        );

        return true;
    };

    const resetSimulation = () => {
        nodes.forEach(node => {
            node.status = "ONLINE";
        });

        events.length = 0;

        recordEvent(
            "SYSTEM_RESET",
            "Digital twin environment restored to normal operating conditions."
        );
    };

    return Object.freeze({
        getNodes,
        getEvents,
        movePaper,
        simulateThreat,
        restoreNode,
        resetSimulation
    });
})();

window.ExamChainDigitalTwin = ExamChainDigitalTwin;
