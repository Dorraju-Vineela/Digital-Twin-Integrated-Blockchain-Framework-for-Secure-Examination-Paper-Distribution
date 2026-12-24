
document.addEventListener("DOMContentLoaded", () => {
    if (!ExamChainAuth.isAuthenticated()) {
        window.location.href = "../authentication/authentication.html";
        return;
    }

    const $ = id => document.getElementById(id);

    const authorities = [
        { role: "Principal", name: "Principal", status: "principalStatus" },
        { role: "Controller", name: "Controller of Examinations", status: "controllerStatus" },
        { role: "Administrator", name: "Examination Administrator", status: "administratorStatus" }
    ];

    const session = ExamChainAuth.getSession();
    const currentAuthority = authorities.find(a => a.role === session?.role);
    let selectedPaperId = null;

    $("profileName").textContent = session?.name || "Authorized User";

    const getPapers = () => ExamChainStorage.get("papers") || [];
    const getApprovals = () => ExamChainStorage.get("approvals") || [];

    const getPaperApprovals = paperId =>
        getApprovals().filter(a => a.paperId === paperId);

    const getDecision = paperId => {
        const records = getPaperApprovals(paperId);
        const rejected = records.find(a => a.decision === "REJECTED");
        const approved = records.filter(a => a.decision === "APPROVED");

        return {
            records,
            rejected,
            approved,
            complete: approved.length === authorities.length && !rejected
        };
    };

    const getStatus = paperId => {
        const decision = getDecision(paperId);

        if (decision.rejected) return "REJECTED";
        if (decision.complete) return "APPROVED";

        return "PENDING";
    };

    const logEvent = (action, details, severity = "INFO") => {
        ExamChainStorage.log(action, details, severity);
    };

    const recordOnBlockchain = async data => {
        try {
            await ExamChainBlockchain.addTransaction(data);
            return true;
        } catch (error) {
            logEvent("Blockchain authorization recording failed", data.paperId, "HIGH");
            return false;
        }
    };

    const updateAuthorityCards = paperId => {
        const decision = getDecision(paperId);

        authorities.forEach(authority => {
            const card = document.querySelector(
                `[data-authority="${authority.role}"]`
            );

            const record = decision.records.find(
                a => a.authority === authority.role
            );

            const status = $(authority.status);

            card.classList.remove("approved", "rejected");

            if (!record) {
                status.textContent = "AWAITING SIGNATURE";
                return;
            }

            if (record.decision === "APPROVED") {
                card.classList.add("approved");
                status.textContent = "SIGNATURE RECORDED";
            } else {
                card.classList.add("rejected");
                status.textContent = "REQUEST REJECTED";
            }
        });

        const gate = $("releaseIndicator");
        const message = $("releaseMessage");
        const gateStatus = $("gateStatus");
        const state = getStatus(paperId);

        gate.classList.remove("unlocked");

        if (state === "APPROVED") {
            gate.textContent = "UNLOCKED";
            gate.classList.add("unlocked");
            message.textContent = "All three authorities have approved. Paper is eligible for release.";
            gateStatus.textContent = "AUTHORIZATION COMPLETE";
        } else if (state === "REJECTED") {
            gate.textContent = "BLOCKED";
            message.textContent = "Authorization rejected. Examination paper cannot be released.";
            gateStatus.textContent = "RELEASE BLOCKED";
        } else {
            const count = decision.approved.length;
            gate.textContent = "LOCKED";
            message.textContent = `${count} of 3 required authority signatures recorded.`;
            gateStatus.textContent = "AWAITING AUTHORIZATIONS";
        }
    };

    const renderStats = () => {
        const papers = getPapers();

        const states = papers.map(p => getStatus(p.id));
        const signatures = getApprovals().filter(
            a => a.decision === "APPROVED"
        ).length;

        $("pendingCount").textContent = String(
            states.filter(s => s === "PENDING").length
        ).padStart(2, "0");

        $("approvedCount").textContent = String(
            states.filter(s => s === "APPROVED").length
        ).padStart(2, "0");

        $("rejectedCount").textContent = String(
            states.filter(s => s === "REJECTED").length
        ).padStart(2, "0");

        $("signatureCount").textContent = String(signatures).padStart(2, "0");
    };

    const renderQueue = () => {
        const search = $("paperSearch").value.toLowerCase().trim();
        const filter = $("statusFilter").value;

        const papers = getPapers().filter(paper => {
            const matchesSearch = [
                paper.title,
                paper.code,
                paper.fileName
            ].some(value => String(value || "").toLowerCase().includes(search));

            return matchesSearch && (filter === "ALL" || getStatus(paper.id) === filter);
        });

        $("queueCount").textContent = `${papers.length} PAPERS`;

        const queue = $("authorizationQueue");
        queue.innerHTML = "";

        if (!papers.length) {
            queue.innerHTML = '<div class="empty-state">No matching examination papers found.</div>';
            return;
        }

        papers.forEach(paper => {
            const decision = getDecision(paper.id);
            const state = getStatus(paper.id);

            const item = document.createElement("div");
            item.className = "queue-item";

            if (paper.id === selectedPaperId) {
                item.classList.add("selected");
            }

            const top = document.createElement("div");
            top.className = "queue-item-top";

            const details = document.createElement("div");
            const title = document.createElement("strong");
            title.textContent = paper.title;

            const subtitle = document.createElement("small");
            subtitle.textContent = `${paper.code} · ${paper.fileName}`;

            details.append(title, subtitle);

            const badge = document.createElement("span");
            badge.className = `queue-status ${state.toLowerCase()}`;
            badge.textContent = state;

            top.append(details, badge);

            const progress = document.createElement("div");
            progress.className = "signature-progress";

            const bar = document.createElement("span");
            bar.style.width = `${decision.approved.length / 3 * 100}%`;

            progress.appendChild(bar);

            const count = document.createElement("small");
            count.textContent = `${decision.approved.length}/3 authority signatures`;

            item.append(top, progress, count);

            item.addEventListener("click", () => {
                selectedPaperId = paper.id;
                renderAll();
            });

            queue.appendChild(item);
        });
    };

    const renderSelectedPaper = () => {
        const paper = getPapers().find(p => p.id === selectedPaperId);
        const container = $("selectedPaper");

        if (!paper) {
            container.innerHTML = `
                <div class="selection-placeholder">
                    <div class="placeholder-icon">⌕</div>
                    <strong>Select an examination paper</strong>
                    <span>Choose a request from the authorization queue to review its details.</span>
                </div>`;
            $("approveButton").disabled = true;
            $("rejectButton").disabled = true;
            return;
        }

        const decision = getDecision(paper.id);
        const state = getStatus(paper.id);

        container.innerHTML = `
            <div class="selected-paper-details">
                <h4></h4>
                <div class="paper-detail-row"><span>Paper Code</span><strong></strong></div>
                <div class="paper-detail-row"><span>Exam Session</span><strong></strong></div>
                <div class="paper-detail-row"><span>Document</span><strong></strong></div>
                <div class="paper-detail-row"><span>SHA-256 Fingerprint</span><strong></strong></div>
                <div class="paper-detail-row"><span>Approval Progress</span><strong></strong></div>
                <div class="paper-detail-row"><span>Current Status</span><strong></strong></div>
            </div>`;

        const detail = container.querySelector(".selected-paper-details");
        const fields = detail.querySelectorAll(".paper-detail-row strong");

        detail.querySelector("h4").textContent = paper.title;
        fields[0].textContent = paper.code || "N/A";
        fields[1].textContent = paper.session || "N/A";
        fields[2].textContent = paper.fileName || "N/A";
        fields[3].textContent = paper.hash || "Not available";
        fields[4].textContent = `${decision.approved.length}/3 signatures`;
        fields[5].textContent = state;

        const ownRecord = decision.records.find(
            a => a.authority === session?.role
        );

        const canAct = Boolean(
            currentAuthority &&
            !ownRecord &&
            state === "PENDING"
        );

        $("approveButton").disabled = !canAct;
        $("rejectButton").disabled = !canAct;

        $("approveButton").textContent = currentAuthority
            ? `Approve as ${currentAuthority.name}`
            : "Authority Access Required";

        $("decisionMessage").textContent = !currentAuthority
            ? "Your account does not have an authorization authority role."
            : ownRecord
                ? "Your authority decision has already been recorded for this paper."
                : state !== "PENDING"
                    ? "This authorization request is closed."
                    : "Review the document details before recording your decision.";

        $("decisionMessage").style.color = "#8ba2c1";

        $("approvalRemarks").disabled = !canAct;

        updateAuthorityCards(paper.id);
    };

    const renderHistory = () => {
        const records = getApprovals().slice().reverse();
        const table = $("authorizationHistory");

        table.innerHTML = "";

        if (!records.length) {
            table.innerHTML = `
                <tr>
                    <td colspan="5" class="empty-state">No authorization events recorded.</td>
                </tr>`;
            return;
        }

        records.forEach(record => {
            const paper = getPapers().find(p => p.id === record.paperId);
            const row = document.createElement("tr");

            const values = [
                paper?.title || record.paperId,
                record.authorityName || record.authority,
                record.decision,
                record.remarks || "No remarks",
                ExamChainUtils.formatDate(record.timestamp)
            ];

            values.forEach((value, index) => {
                const cell = document.createElement("td");
                cell.textContent = value;

                if (index === 2) {
                    cell.className = record.decision === "REJECTED"
                        ? "history-decision rejected"
                        : "history-decision";
                }

                row.appendChild(cell);
            });

            table.appendChild(row);
        });
    };

    const renderAll = () => {
        renderStats();
        renderQueue();
        renderSelectedPaper();
        renderHistory();
    };

    const submitDecision = async decision => {
        const paper = getPapers().find(p => p.id === selectedPaperId);

        if (!paper || !currentAuthority) return;

        const currentState = getStatus(paper.id);
        const existing = getPaperApprovals(paper.id).find(
            a => a.authority === session.role
        );

        if (currentState !== "PENDING" || existing) {
            $("decisionMessage").textContent =
                "This authority has already submitted a decision or the request is closed.";
            return;
        }

        const remarks = $("approvalRemarks").value.trim();

        if (decision === "REJECTED" && !remarks) {
            $("decisionMessage").textContent =
                "Please provide a reason before rejecting this examination paper.";
            $("decisionMessage").style.color = "#ff7c88";
            return;
        }

        if (decision === "APPROVED" && paper.integrityStatus === "MISMATCH") {
            $("decisionMessage").textContent =
                "Integrity mismatch detected. This paper cannot be approved.";
            $("decisionMessage").style.color = "#ff7c88";
            return;
        }

        const record = {
            id: ExamChainUtils.generateId("SIG"),
            paperId: paper.id,
            authority: session.role,
            authorityName: session.name,
            decision,
            remarks: remarks || "Approved after document review",
            timestamp: new Date().toISOString()
        };

        $("approveButton").disabled = true;
        $("rejectButton").disabled = true;
        $("decisionMessage").textContent = "Recording authorization decision...";

        try {
            ExamChainStorage.add("approvals", record);

            const result = getDecision(paper.id);
            const finalStatus = result.rejected
                ? "REJECTED"
                : result.complete
                    ? "APPROVED"
                    : "PENDING";

            ExamChainStorage.update("papers", paper.id, {
                authorizationStatus: finalStatus,
                approved: finalStatus === "APPROVED",
                status: finalStatus === "APPROVED"
                    ? "Authorized for Distribution"
                    : finalStatus === "REJECTED"
                        ? "Authorization Rejected"
                        : "Awaiting Multi-Signature Approval"
            });

            logEvent(
                `AUTHORIZATION ${decision}`,
                `${session.name} submitted ${decision.toLowerCase()} for ${paper.code}`,
                decision === "REJECTED" ? "HIGH" : "INFO"
            );

            await recordOnBlockchain({
                type: `AUTHORITY_${decision}`,
                paperId: paper.id,
                authority: session.role,
                authorityName: session.name,
                decision,
                timestamp: record.timestamp
            });

            if (finalStatus === "APPROVED") {
                await recordOnBlockchain({
                    type: "PAPER_RELEASE_AUTHORIZED",
                    paperId: paper.id,
                    documentHash: paper.hash,
                    signatures: authorities.map(a => a.role)
                });

                logEvent(
                    "MULTI-SIGNATURE THRESHOLD REACHED",
                    `${paper.code} passed all three authorization levels`
                );
            }

            if (finalStatus === "REJECTED") {
                logEvent(
                    "EXAMINATION RELEASE BLOCKED",
                    `${paper.code} rejected by ${session.name}`,
                    "HIGH"
                );
            }

            $("decisionMessage").textContent = finalStatus === "APPROVED"
                ? "All three signatures recorded. Examination paper is authorized for release."
                : finalStatus === "REJECTED"
                    ? "Request rejected. Examination paper release is blocked."
                    : "Decision successfully recorded. Awaiting remaining authority signatures.";

            $("decisionMessage").style.color = "#45ddb2";
            $("approvalRemarks").value = "";

            renderAll();
        } catch (error) {
            $("decisionMessage").textContent =
                error.message || "Unable to record the authorization decision.";
            $("decisionMessage").style.color = "#ff7c88";
            renderAll();
        }
    };

    $("approveButton").addEventListener("click", () => {
        submitDecision("APPROVED");
    });

    $("rejectButton").addEventListener("click", () => {
        submitDecision("REJECTED");
    });

    $("paperSearch").addEventListener("input", renderQueue);
    $("statusFilter").addEventListener("change", renderQueue);

    $("sidebarToggle").addEventListener("click", () => {
        $("sidebar").classList.toggle("open");
    });

    $("logoutButton").addEventListener("click", () => {
        ExamChainAuth.logout();
    });

    renderAll();
});
