
document.addEventListener("DOMContentLoaded", () => {
    if (!ExamChainAuth.isAuthenticated()) {
        window.location.href = "../authentication/authentication.html";
        return;
    }

    const $ = id => document.getElementById(id);

    const elements = {
        form: $("uploadForm"),
        title: $("paperTitle"),
        code: $("paperCode"),
        session: $("examSession"),
        file: $("paperFile"),
        zone: $("uploadZone"),
        fileName: $("fileName"),
        fileSize: $("fileSize"),
        message: $("uploadMessage"),
        button: $("registerButton"),
        table: $("paperTableBody"),
        search: $("paperSearch"),
        hash: $("latestHash"),
        verify: $("verifyLatest"),
        verification: $("verificationMessage"),
        activity: $("vaultActivity"),
        profile: $("profileName")
    };

    let selectedFile = null;
    let latestPaperId = null;

    const session = ExamChainAuth.getSession();
    elements.profile.textContent = session?.name || "Authorized User";

    const getPapers = () => ExamChainStorage.get("papers") || [];

    const notify = (message, severity = "INFO") => {
        ExamChainStorage.log("VAULT: " + message, "Paper Vault", severity);
        renderActivity();
    };

    const selectFile = file => {
        if (!file) return;

        const validation = ExamChainUtils.validateFile(file);

        if (!validation.valid) {
            elements.message.textContent = validation.message;
            elements.message.style.color = "#ff727f";
            return;
        }

        selectedFile = file;
        elements.fileName.textContent = file.name;
        elements.fileSize.textContent = ExamChainUtils.formatFileSize(file.size);
        elements.message.textContent = "Document selected successfully.";
        elements.message.style.color = "#45ddb2";
    };

    elements.file.addEventListener("change", event => {
        selectFile(event.target.files[0]);
    });

    ["dragenter", "dragover"].forEach(type => {
        elements.zone.addEventListener(type, event => {
            event.preventDefault();
            elements.zone.classList.add("dragging");
        });
    });

    ["dragleave", "drop"].forEach(type => {
        elements.zone.addEventListener(type, event => {
            event.preventDefault();
            elements.zone.classList.remove("dragging");
        });
    });

    elements.zone.addEventListener("drop", event => {
        selectFile(event.dataTransfer.files[0]);
    });

    const renderStats = () => {
        const papers = getPapers();
        const alerts = ExamChainStorage.get("alerts") || [];

        $("totalPapers").textContent = String(papers.length).padStart(2, "0");
        $("verifiedPapers").textContent = String(
            papers.filter(p => p.integrityStatus === "VERIFIED").length
        ).padStart(2, "0");
        $("pendingPapers").textContent = String(
            papers.filter(p => !p.approved).length
        ).padStart(2, "0");
        $("incidentCount").textContent = String(
            alerts.filter(a => a.type === "INTEGRITY_MISMATCH").length
        ).padStart(2, "0");
    };

    const renderPapers = () => {
        const query = elements.search.value.toLowerCase().trim();

        const papers = getPapers().filter(paper =>
            [paper.title, paper.code, paper.fileName, paper.id]
                .some(value => String(value || "").toLowerCase().includes(query))
        );

        elements.table.innerHTML = "";

        if (!papers.length) {
            elements.table.innerHTML = `
                <tr>
                    <td colspan="6" class="empty-state">
                        No matching examination documents found.
                    </td>
                </tr>`;
            return;
        }

        papers.forEach(paper => {
            const status = paper.integrityStatus === "VERIFIED"
                ? "Verified"
                : paper.status === "Distributed"
                    ? "Distributed"
                    : "Pending Approval";

            const statusClass = paper.integrityStatus === "VERIFIED"
                ? ""
                : "pending";

            const row = document.createElement("tr");

            const values = [
                paper.title,
                paper.code || "N/A",
                ExamChainUtils.truncateHash(paper.hash || "", 18),
                status,
                ExamChainUtils.formatDate(paper.createdAt),
                "Verify"
            ];

            const titleCell = document.createElement("td");
            titleCell.innerHTML = `
                <span class="paper-name"></span>
                <span class="paper-meta"></span>`;
            titleCell.querySelector(".paper-name").textContent = values[0];
            titleCell.querySelector(".paper-meta").textContent = paper.fileName || "Document";
            row.appendChild(titleCell);

            values.slice(1, 5).forEach((value, index) => {
                const cell = document.createElement("td");

                if (index === 1) {
                    cell.className = "hash-cell";
                }

                if (index === 2) {
                    const badge = document.createElement("span");
                    badge.className = "status-pill " + statusClass;
                    badge.textContent = value;
                    cell.appendChild(badge);
                } else {
                    cell.textContent = value;
                }

                row.appendChild(cell);
            });

            const actionCell = document.createElement("td");
            const action = document.createElement("button");
            action.className = "action-button";
            action.textContent = "Verify";
            action.addEventListener("click", () => verifyPaper(paper.id));
            actionCell.appendChild(action);
            row.appendChild(actionCell);

            elements.table.appendChild(row);
        });
    };

    const renderActivity = () => {
        const logs = (ExamChainStorage.get("auditLogs") || []).slice(-7).reverse();

        elements.activity.innerHTML = "";

        if (!logs.length) {
            elements.activity.innerHTML =
                '<div class="empty-activity">No vault activity recorded yet.</div>';
            return;
        }

        logs.forEach(log => {
            const entry = document.createElement("div");
            entry.className = "activity-entry";

            const marker = document.createElement("span");
            marker.className = "activity-marker";

            const details = document.createElement("div");
            const title = document.createElement("strong");
            title.textContent = log.action || "Vault activity";

            const description = document.createElement("small");
            description.textContent = log.details || "Repository event";

            details.append(title, description);

            const time = document.createElement("span");
            time.className = "activity-time";
            time.textContent = ExamChainUtils.formatDate(log.timestamp);

            entry.append(marker, details, time);
            elements.activity.appendChild(entry);
        });
    };

    const refresh = () => {
        renderStats();
        renderPapers();
        renderActivity();
    };

    const registerPaper = async event => {
        event.preventDefault();

        if (!selectedFile) {
            elements.message.textContent = "Please select an examination document.";
            return;
        }

        elements.button.disabled = true;
        elements.button.textContent = "Generating Secure Fingerprint...";

        try {
            const hash = await ExamChainUtils.fingerprintFile(selectedFile);

            const paper = {
                id: ExamChainUtils.generateId("PAPER"),
                title: elements.title.value.trim(),
                code: elements.code.value.trim().toUpperCase(),
                session: elements.session.value,
                fileName: selectedFile.name,
                fileSize: selectedFile.size,
                hash,
                status: "Waiting for Authorization",
                approved: false,
                integrityStatus: "PENDING",
                createdAt: new Date().toISOString()
            };

            ExamChainStorage.add("papers", paper);

            try {
                await ExamChainBlockchain.addTransaction({
                    type: "PAPER_REGISTERED",
                    paperId: paper.id,
                    title: paper.title,
                    documentHash: paper.hash,
                    registeredBy: session?.name || "Authorized User"
                });
            } catch (error) {
                ExamChainStorage.log(
                    "Blockchain registration requires attention",
                    paper.id,
                    "HIGH"
                );
            }

            latestPaperId = paper.id;
            elements.hash.textContent = hash;
            elements.verification.textContent = "Document fingerprint generated successfully.";
            elements.message.textContent = "Examination paper registered successfully.";
            elements.message.style.color = "#45ddb2";

            notify("Examination paper registered: " + paper.code);

            elements.form.reset();
            selectedFile = null;
            elements.fileName.textContent = "No document selected";
            elements.fileSize.textContent = "Waiting for document";

            refresh();
        } catch (error) {
            elements.message.textContent = error.message || "Fingerprint generation failed.";
            elements.message.style.color = "#ff727f";
        } finally {
            elements.button.disabled = false;
            elements.button.textContent = "Generate Fingerprint & Register";
        }
    };

    const verifyPaper = async paperId => {
        const paper = getPapers().find(item => item.id === paperId);

        if (!paper) return;

        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".pdf,.docx";

        input.addEventListener("change", async () => {
            const file = input.files[0];
            if (!file) return;

            const validation = ExamChainUtils.validateFile(file);

            if (!validation.valid) {
                elements.verification.textContent = validation.message;
                return;
            }

            try {
                elements.verification.textContent = "Analyzing document fingerprint...";

                const currentHash = await ExamChainUtils.fingerprintFile(file);
                const matches = currentHash === paper.hash;

                ExamChainStorage.update("papers", paper.id, {
                    integrityStatus: matches ? "VERIFIED" : "MISMATCH"
                });

                if (matches) {
                    elements.hash.textContent = currentHash;
                    elements.verification.textContent = "Integrity confirmed. Document fingerprint matches.";
                    notify("Integrity verification successful: " + paper.code);
                } else {
                    elements.verification.textContent = "WARNING: Document fingerprint mismatch detected.";
                    ExamChainSecurity.assess("INTEGRITY_MISMATCH", {
                        paperId: paper.id,
                        title: paper.title
                    });
                    notify("Integrity mismatch detected: " + paper.code, "HIGH");
                }

                refresh();
            } catch (error) {
                elements.verification.textContent = "Verification failed: " + error.message;
            }
        });

        input.click();
    };

    elements.form.addEventListener("submit", registerPaper);

    elements.verify.addEventListener("click", () => {
        const papers = getPapers();

        if (!papers.length) {
            elements.verification.textContent = "No documents available for verification.";
            return;
        }

        verifyPaper(latestPaperId || papers[papers.length - 1].id);
    });

    elements.search.addEventListener("input", renderPapers);
    $("refreshPapers").addEventListener("click", refresh);

    $("sidebarToggle").addEventListener("click", () => {
        $("sidebar").classList.toggle("open");
    });

    $("logoutButton").addEventListener("click", () => {
        ExamChainAuth.logout();
    });

    const papers = getPapers();

    if (papers.length) {
        latestPaperId = papers[papers.length - 1].id;
        elements.hash.textContent = papers[papers.length - 1].hash;
    }

    refresh();
});
