
const ExamChainSecurity = (() => {
    const threatWeights = {
        UNAUTHORIZED_ACCESS: 35,
        TAMPERING: 50,
        NETWORK_FAILURE: 20,
        MULTIPLE_LOGIN: 30,
        INTEGRITY_MISMATCH: 45
    };

    const classifyThreat = score => {
        if (score >= 70) return "CRITICAL";
        if (score >= 40) return "HIGH";
        if (score >= 20) return "MEDIUM";
        return "LOW";
    };

    const assess = (type, context = {}) => {
        const weight = threatWeights[type];

        if (weight === undefined) {
            throw new Error("Unknown security event");
        }

        const score = Math.min(
            100,
            weight + (context.repeatCount || 0) * 10
        );

        const incident = {
            id: ExamChainUtils.generateId("SEC"),
            type,
            score,
            severity: classifyThreat(score),
            context,
            status: score >= 40 ? "BLOCKED" : "MONITORED",
            timestamp: new Date().toISOString()
        };

        ExamChainStorage.add("alerts", incident);

        ExamChainStorage.log(
            "SECURITY_ASSESSMENT",
            `${type} classified as ${incident.severity} with risk score ${score}`,
            incident.severity
        );

        return incident;
    };

    const analyzeIntegrity = async (paperId) => {
        const paper = ExamChainStorage.get("papers")
            .find(item => item.id === paperId);

        if (!paper || !paper.hash) {
            throw new Error("Paper fingerprint unavailable");
        }

        const incident = assess("INTEGRITY_MISMATCH", {
            paperId,
            reason: "Manual integrity assessment requested"
        });

        return {
            paperId,
            fingerprint: paper.hash,
            incident
        };
    };

    const getThreats = () => {
        return [...ExamChainStorage.get("alerts")].reverse();
    };

    const getSecurityOverview = () => {
        const alerts = getThreats();

        return {
            totalIncidents: alerts.length,
            critical: alerts.filter(item => item.severity === "CRITICAL").length,
            high: alerts.filter(item => item.severity === "HIGH").length,
            medium: alerts.filter(item => item.severity === "MEDIUM").length,
            low: alerts.filter(item => item.severity === "LOW").length,
            blocked: alerts.filter(item => item.status === "BLOCKED").length
        };
    };

    const clearAlerts = () => {
        ExamChainStorage.set("alerts", []);

        ExamChainStorage.log(
            "SECURITY_ALERTS_CLEARED",
            "Security alert display was cleared."
        );
    };

    return Object.freeze({
        assess,
        analyzeIntegrity,
        getThreats,
        getSecurityOverview,
        clearAlerts
    });
})();

window.ExamChainSecurity = ExamChainSecurity;
