
document.addEventListener("DOMContentLoaded", async () => {
    const $ = id => document.getElementById(id);
    const storage = window.ExamChainStorage;
    const blockchain = window.ExamChainBlockchain;
    const auth = window.ExamChainAuth;

    const session = auth?.getSession();

    if (!session) {
        location.href = "../authentication/authentication.html";
        return;
    }

    const user = session.user || session;

    $("profileName").textContent = user.name || "Administrator";
    $("profileRole").textContent = user.role || "System Auditor";
    $("profileAvatar").textContent = (user.name || "A")[0].toUpperCase();

    $("logoutButton").addEventListener("click", () => auth.logout());

    $("sidebarToggle").addEventListener("click", () => {
        $("sidebar").classList.toggle("open");
    });

    let records = [];
    let filtered = [];
    let currentPage = 1;
    const pageSize = 8;

    const classify = action => {
        const value = String(action || "").toUpperCase();

        if (/LOGIN|LOGOUT|AUTHENTICATION/.test(value)) return "AUTH";
        if (/PAPER|UPLOAD|VAULT|INTEGRITY/.test(value)) return "PAPER";
        if (/APPROVAL|AUTHORIZATION|SIGNATURE/.test(value)) return "AUTHORIZATION";
        if (/BLOCK|CHAIN|LEDGER|TRANSACTION/.test(value)) return "BLOCKCHAIN";
        if (/DISTRIBUTION|DELIVERY|RELEASE/.test(value)) return "DISTRIBUTION";
        if (/THREAT|SECURITY|INTRUSION|BREACH/.test(value)) return "SECURITY";

        return "SYSTEM";
    };

    const normalize = (item, index) => {
        const action = item.action || item.title || "System Activity";

        return {
            id: item.id || `AUD-${String(index + 1).padStart(5, "0")}`,
            action,
            actor: item.actor || item.user || item.username || "System",
            category: item.category || classify(action),
            severity: String(item.severity || "INFO").toUpperCase(),
            timestamp: item.timestamp || item.createdAt || null,
            details: item.details || item.message || "No additional details available."
        };
    };

    function loadRecords() {
        const logs = storage.get("auditLogs") || [];

        records = logs
            .map(normalize)
            .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));

        const blocks = storage.get("blocks") || [];

        $("totalEvents").textContent = String(records.length).padStart(3, "0");
        $("securityEvents").textContent = String(
            records.filter(item => item.category === "SECURITY").length
        ).padStart(3, "0");

        $("blockchainRecords").textContent = String(blocks.length).padStart(3, "0");

        $("checkedRecords").textContent = records.length;
        $("checkedBlocks").textContent = blocks.length;

        filtered = [...records];
        renderTable();
        renderTimeline();

        $("auditLastUpdated").textContent = `UPDATED ${new Date().toLocaleTimeString()}`;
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

    function renderTable() {
        const body = $("auditTableBody");
        const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

        currentPage = Math.min(currentPage, totalPages);

        const start = (currentPage - 1) * pageSize;
        const pageRecords = filtered.slice(start, start + pageSize);

        $("recordCount").textContent = `${filtered.length} RECORDS`;
        $("paginationInfo").textContent = filtered.length
            ? `Showing ${start + 1}-${Math.min(start + pageSize, filtered.length)} of ${filtered.length}`
            : "Showing 0 records";

        $("currentPage").textContent = `${currentPage} / ${totalPages}`;
        $("previousPage").disabled = currentPage === 1;
        $("nextPage").disabled = currentPage === totalPages;

        if (!pageRecords.length) {
            body.innerHTML = '<tr><td colspan="7" class="empty-state">No matching audit records found.</td></tr>';
            return;
        }

        body.innerHTML = pageRecords.map(item => {
            const date = item.timestamp
                ? new Date(item.timestamp).toLocaleString()
                : "Unavailable";

            const severity = ["INFO", "WARNING", "ERROR", "CRITICAL"].includes(item.severity)
                ? item.severity
                : "INFO";

            return `
                <tr>
                    <td class="event-id">${escapeHTML(item.id)}</td>
                    <td class="event-action">${escapeHTML(item.action)}</td>
                    <td>${escapeHTML(item.actor)}</td>
                    <td><span class="category-pill">${escapeHTML(item.category)}</span></td>
                    <td>${escapeHTML(date)}</td>
                    <td><span class="severity-pill ${severity}">${severity}</span></td>
                    <td><button class="details-button" data-details="${escapeHTML(item.id)}">Inspect</button></td>
                </tr>
            `;
        }).join("");
    }

    function applyFilters() {
        const query = $("auditSearch").value.trim().toLowerCase();
        const category = $("categoryFilter").value;
        const severity = $("severityFilter").value;

        filtered = records.filter(item => {
            const searchable = `${item.id} ${item.action} ${item.actor} ${item.details}`.toLowerCase();

            return searchable.includes(query) &&
                (category === "ALL" || item.category === category) &&
                (severity === "ALL" || item.severity === severity);
        });

        currentPage = 1;
        renderTable();
    }

    $("auditSearch").addEventListener("input", applyFilters);
    $("categoryFilter").addEventListener("change", applyFilters);
    $("severityFilter").addEventListener("change", applyFilters);

    $("resetFilters").addEventListener("click", () => {
        $("auditSearch").value = "";
        $("categoryFilter").value = "ALL";
        $("severityFilter").value = "ALL";
        applyFilters();
    });

    $("previousPage").addEventListener("click", () => {
        if (currentPage > 1) {
            currentPage--;
            renderTable();
        }
    });

    $("nextPage").addEventListener("click", () => {
        if (currentPage * pageSize < filtered.length) {
            currentPage++;
            renderTable();
        }
    });

    $("auditTableBody").addEventListener("click", event => {
        const button = event.target.closest("[data-details]");
        if (!button) return;

        const item = records.find(record => record.id === button.dataset.details);
        if (!item) return;

        alert(
            `EVENT: ${item.id}\n\n` +
            `ACTIVITY: ${item.action}\n\n` +
            `ACTOR: ${item.actor}\n\n` +
            `CATEGORY: ${item.category}\n\n` +
            `SEVERITY: ${item.severity}\n\n` +
            `TIMESTAMP: ${item.timestamp || "Unavailable"}\n\n` +
            `DETAILS: ${item.details}`
        );
    });

    $("exportAudit").addEventListener("click", () => {
        if (!filtered.length) {
            alert("No audit records available to export.");
            return;
        }

        const columns = ["id", "action", "actor", "category", "severity", "timestamp", "details"];

        const csv = [
            columns.join(","),
            ...filtered.map(item => columns.map(key =>
                `"${String(item[key] ?? "").replace(/"/g, '""')}"`
            ).join(","))
        ].join("\n");

        const blob = new Blob(["\uFEFF" + csv], {
            type: "text/csv;charset=utf-8;"
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = `EXAMCHAIN_Audit_${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();

        URL.revokeObjectURL(url);
    });

    $("verifyAudit").addEventListener("click", async () => {
        const button = $("verifyAudit");

        button.disabled = true;
        button.textContent = "Verifying...";

        try {
            await new Promise(resolve => setTimeout(resolve, 700));

            const valid = blockchain.verifyChain();
            const blocks = storage.get("blocks") || [];

            $("checkedRecords").textContent = records.length;
            $("checkedBlocks").textContent = blocks.length;
            $("lastVerification").textContent = new Date().toLocaleTimeString();

            if (valid) {
                $("verificationStatus").textContent = "VALID";
                $("verificationStatus").style.color = "#45dfac";
                $("integrityTitle").textContent = "Blockchain Integrity Verified";
                $("integrityMessage").textContent =
                    "The blockchain validation passed. Audit records are displayed from the local activity database.";
                $("integrityResult").style.borderColor = "rgba(45, 220, 165, .35)";
            } else {
                $("verificationStatus").textContent = "FAILED";
                $("verificationStatus").style.color = "#ff718d";
                $("integrityTitle").textContent = "Blockchain Validation Failed";
                $("integrityMessage").textContent =
                    "A blockchain consistency issue was detected. Review the ledger before trusting its records.";
                $("integrityResult").style.borderColor = "rgba(255, 75, 109, .4)";
            }

            storage.log(
                "AUDIT_VERIFICATION",
                valid ? "Blockchain integrity verification passed" : "Blockchain integrity verification failed",
                valid ? "INFO" : "ERROR"
            );

            loadRecords();
        } catch (error) {
            $("integrityTitle").textContent = "Verification Error";
            $("integrityMessage").textContent = error.message;
            $("verificationStatus").textContent = "ERROR";
            $("verificationStatus").style.color = "#ff718d";
        } finally {
            button.disabled = false;
            button.textContent = "⬡ Verify Integrity";
        }
    });

    function renderTimeline() {
        const timeline = $("auditTimeline");
        const latest = records.slice(0, 5);

        if (!latest.length) {
            timeline.innerHTML = '<div class="timeline-empty">No activity has been recorded yet.</div>';
            return;
        }

        timeline.innerHTML = latest.map(item => `
            <div class="timeline-item">
                <strong>${escapeHTML(item.action)}</strong>
                <p>${escapeHTML(item.actor)} · ${escapeHTML(item.category)}</p>
                <small>${escapeHTML(item.timestamp ? new Date(item.timestamp).toLocaleString() : "Time unavailable")}</small>
            </div>
        `).join("");
    }

    await blockchain.initialize();
    loadRecords();

    setInterval(loadRecords, 5000);
});
