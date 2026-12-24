
document.addEventListener("DOMContentLoaded", () => {
    const loginForm = document.getElementById("loginForm");
    const userName = document.getElementById("userName");
    const userRole = document.getElementById("userRole");
    const loginButton = document.getElementById("loginButton");
    const authMessage = document.getElementById("authMessage");

    if (!loginForm) return;

    loginForm.addEventListener("submit", event => {
        event.preventDefault();

        const name = userName.value.trim();
        const role = userRole.value;

        authMessage.textContent = "";
        authMessage.style.color = "#ff8585";

        if (!name || !role) {
            authMessage.textContent = "Please complete all authentication fields.";
            return;
        }

        loginButton.disabled = true;
        loginButton.querySelector("span:first-child").textContent = "Verifying identity...";

        try {
            const session = ExamChainAuth.login(name, role);

            authMessage.style.color = "#39e6a4";
            authMessage.textContent = "Identity verified. Redirecting to command center...";

            loginButton.querySelector("span:first-child").textContent = "Access Granted";

            setTimeout(() => {
                window.location.href = "../dashboard/dashboard.html";
            }, 900);

        } catch (error) {
            authMessage.textContent = error.message;
            loginButton.disabled = false;
            loginButton.querySelector("span:first-child").textContent = "Authenticate & Continue";
        }
    });

    if (ExamChainAuth.isAuthenticated()) {
        window.location.replace("../dashboard/dashboard.html");
    }
});
