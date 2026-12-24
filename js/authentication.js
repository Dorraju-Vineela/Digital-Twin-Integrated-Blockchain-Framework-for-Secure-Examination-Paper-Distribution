
const ExamChainAuth = (() => {
    const SESSION_KEY = "examchain_session";

    const roles = {
        PRINCIPAL: "Principal",
        CONTROLLER: "Controller",
        ADMINISTRATOR: "Administrator"
    };

    const getSession = () => {
        try {
            return JSON.parse(sessionStorage.getItem(SESSION_KEY));
        } catch {
            return null;
        }
    };

    const login = (name, role) => {
        if (!name || !Object.values(roles).includes(role)) {
            throw new Error("Invalid authentication details");
        }

        const users = ExamChainStorage.get("users");

        const user = users.find(
            item => item.name === name && item.role === role
        );

        if (!user || user.status !== "Active") {
            throw new Error("User is not authorized");
        }

        const session = {
            id: user.id,
            name: user.name,
            role: user.role,
            loginTime: new Date().toISOString()
        };

        sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));

        ExamChainStorage.log(
            "USER_LOGIN",
            `${user.name} logged into EXAMCHAIN`
        );

        return session;
    };

    const logout = () => {
        const session = getSession();

        if (session) {
            ExamChainStorage.log(
                "USER_LOGOUT",
                `${session.name} logged out`
            );
        }

        sessionStorage.removeItem(SESSION_KEY);
        window.location.href = "../index.html";
    };

    const hasRole = (...allowedRoles) => {
        const session = getSession();

        return Boolean(session && allowedRoles.includes(session.role));
    };

    const requireRole = (...allowedRoles) => {
        if (!hasRole(...allowedRoles)) {
            window.location.replace("../authentication/authentication.html");
            return false;
        }

        return true;
    };

    const isAuthenticated = () => Boolean(getSession());

    return Object.freeze({
        roles,
        login,
        logout,
        getSession,
        hasRole,
        requireRole,
        isAuthenticated
    });
})();

window.ExamChainAuth = ExamChainAuth;
