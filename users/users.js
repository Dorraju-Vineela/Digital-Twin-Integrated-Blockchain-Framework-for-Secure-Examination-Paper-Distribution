
document.addEventListener("DOMContentLoaded", async () => {
    const storage = window.ExamChainStorage;
    const auth = window.ExamChainAuth;

    if (!storage || !auth) {
        alert("EXAMCHAIN services could not be initialized.");
        return;
    }

    if (!auth.requireRole("Administrator")) return;

    const $ = id => document.getElementById(id);
    const session = auth.getSession();
    const sessionUser = session?.user || session || {};

    $("profileName").textContent = sessionUser.name || "Administrator";
    $("profileRole").textContent = sessionUser.role || "Administrator";
    $("profileAvatar").textContent = (sessionUser.name || "A").charAt(0).toUpperCase();

    let users = [];
    let editingId = null;

    const showToast = message => {
        const toast = $("toast");
        toast.textContent = message;
        toast.classList.add("show");
        setTimeout(() => toast.classList.remove("show"), 2600);
    };

    const getUsers = () => storage.get("users") || [];

    const saveUsers = records => {
        storage.set("users", records);
        users = records;
        render();
    };

    const logActivity = (action, details) => {
        storage.log(action, details);
    };

    const initials = name => name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map(part => part[0])
        .join("")
        .toUpperCase();

    const filteredUsers = () => {
        const query = $("searchUsers").value.toLowerCase().trim();
        const role = $("roleFilter").value;
        const status = $("statusFilter").value;

        return users.filter(user => {
            const matchesSearch = [
                user.name,
                user.id,
                user.role
            ].some(value => String(value || "").toLowerCase().includes(query));

            return matchesSearch &&
                (role === "all" || user.role === role) &&
                (status === "all" || user.status === status);
        });
    };

    const renderTable = () => {
        const records = filteredUsers();
        $("userTableBody").innerHTML = records.map(user => `
            <tr>
                <td>
                    <div class="user-identity">
                        <div class="user-avatar">${initials(user.name || "U")}</div>
                        <div>
                            <strong>${escapeHTML(user.name)}</strong>
                            <small>Institutional account</small>
                        </div>
                    </div>
                </td>
                <td>${escapeHTML(user.id)}</td>
                <td><span class="role-tag">${escapeHTML(user.role)}</span></td>
                <td><span class="status-tag ${user.status === "Active" ? "active" : "inactive"}">${escapeHTML(user.status)}</span></td>
                <td>${user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "Existing Account"}</td>
                <td>
                    <div class="action-buttons">
                        <button data-action="edit" data-id="${escapeHTML(user.id)}">Edit</button>
                        <button data-action="toggle" data-id="${escapeHTML(user.id)}">${user.status === "Active" ? "Disable" : "Enable"}</button>
                        <button class="delete-action" data-action="delete" data-id="${escapeHTML(user.id)}">Delete</button>
                    </div>
                </td>
            </tr>
        `).join("");

        $("emptyState").hidden = records.length !== 0;
        $("registryCount").textContent = `${records.length} RECORDS`;
    };

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);
    }

    const renderMetrics = () => {
        $("totalUsers").textContent = users.length.toString().padStart(2, "0");
        $("activeUsers").textContent = users.filter(user => user.status === "Active").length.toString().padStart(2, "0");
        $("inactiveUsers").textContent = users.filter(user => user.status !== "Active").length.toString().padStart(2, "0");
        $("adminUsers").textContent = users.filter(user => user.role === "Administrator" || user.role === "Principal").length.toString().padStart(2, "0");
    };

    const renderActivity = () => {
        const logs = (storage.get("auditLogs") || [])
            .filter(log => /USER_|IDENTITY_/i.test(log.action || ""))
            .slice(-5)
            .reverse();

        $("userActivity").innerHTML = logs.length
            ? logs.map(log => `
                <div class="activity-item">
                    ${escapeHTML(log.action)}
                    <small>${escapeHTML(log.details || "Identity management operation")} · ${log.timestamp ? new Date(log.timestamp).toLocaleString() : "Recently"}</small>
                </div>
            `).join("")
            : `<div class="activity-item">No identity operations recorded yet.<small>New account activity will appear here.</small></div>`;
    };

    const render = () => {
        renderMetrics();
        renderTable();
        renderActivity();
    };

    const openModal = user => {
        editingId = user?.id || null;
        $("modalTitle").textContent = user ? "Edit User Identity" : "Register New User";
        $("saveUserButton").textContent = user ? "Save Changes" : "Create Identity";
        $("userName").value = user?.name || "";
        $("userRole").value = user?.role || "";
        $("userStatus").value = user?.status || "Active";
        $("editingUserId").value = editingId || "";
        $("userModal").classList.add("show");
    };

    const closeModal = () => {
        $("userModal").classList.remove("show");
        $("userForm").reset();
        editingId = null;
    };

    $("addUserButton").addEventListener("click", () => openModal());
    $("closeModal").addEventListener("click", closeModal);
    $("cancelModal").addEventListener("click", closeModal);

    $("userModal").addEventListener("click", event => {
        if (event.target === $("userModal")) closeModal();
    });

    $("userForm").addEventListener("submit", event => {
        event.preventDefault();

        const name = $("userName").value.trim();
        const role = $("userRole").value;
        const status = $("userStatus").value;

        if (!name || !role || !status) {
            showToast("Complete all required fields.");
            return;
        }

        if (users.some(user =>
            user.name.toLowerCase() === name.toLowerCase() &&
            user.id !== editingId &&
            user.role === role
        )) {
            showToast("This identity already exists for that role.");
            return;
        }

        if (editingId) {
            const updated = users.map(user =>
                user.id === editingId
                    ? { ...user, name, role, status, updatedAt: new Date().toISOString() }
                    : user
            );

            saveUsers(updated);
            logActivity("USER_UPDATED", `${name} identity details updated`);
            showToast("User identity updated successfully.");
        } else {
            const newUser = {
                id: window.ExamChainUtils?.generateId("USR") || `USR-${Date.now()}`,
                name,
                role,
                status,
                createdAt: new Date().toISOString()
            };

            saveUsers([...users, newUser]);
            logActivity("USER_CREATED", `${name} registered as ${role}`);
            showToast("New institutional identity created.");
        }

        closeModal();
        render();
    });

    $("userTableBody").addEventListener("click", event => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;

        const user = users.find(record => record.id === button.dataset.id);
        if (!user) return;

        const action = button.dataset.action;

        if (action === "edit") {
            openModal(user);
            return;
        }

        if (action === "toggle") {
            const nextStatus = user.status === "Active" ? "Inactive" : "Active";

            if (user.id === sessionUser.id && nextStatus === "Inactive") {
                showToast("You cannot disable your current session.");
                return;
            }

            saveUsers(users.map(record =>
                record.id === user.id
                    ? { ...record, status: nextStatus }
                    : record
            ));

            logActivity("USER_STATUS_CHANGED", `${user.name} account changed to ${nextStatus}`);
            showToast(`Account ${nextStatus.toLowerCase()}.`);
            render();
            return;
        }

        if (action === "delete") {
            if (user.id === sessionUser.id) {
                showToast("You cannot delete your current session.");
                return;
            }

            if (!confirm(`Permanently delete ${user.name}'s account?`)) return;

            saveUsers(users.filter(record => record.id !== user.id));
            logActivity("USER_DELETED", `${user.name} account removed`);
            showToast("User account deleted.");
            render();
        }
    });

    ["searchUsers", "roleFilter", "statusFilter"].forEach(id => {
        $(id).addEventListener(id === "searchUsers" ? "input" : "change", renderTable);
    });

    $("sidebarToggle").addEventListener("click", () => {
        $("sidebar").classList.toggle("open");
    });

    $("logoutButton").addEventListener("click", () => auth.logout());

    users = getUsers();
    render();

    setInterval(() => {
        users = getUsers();
        render();
    }, 5000);
});
