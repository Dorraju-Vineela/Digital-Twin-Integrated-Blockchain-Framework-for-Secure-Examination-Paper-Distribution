
document.addEventListener("DOMContentLoaded", () => {
    const canvas = document.getElementById("background-canvas");

    if (canvas && window.THREE) {
        const scene = new THREE.Scene();

        const camera = new THREE.PerspectiveCamera(
            65,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );

        camera.position.z = 55;

        const renderer = new THREE.WebGLRenderer({
            canvas,
            alpha: true,
            antialias: true
        });

        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(window.innerWidth, window.innerHeight);

        const particleCount = 1800;
        const positions = new Float32Array(particleCount * 3);

        for (let i = 0; i < particleCount; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 120;
            positions[i * 3 + 1] = (Math.random() - 0.5) * 90;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 100;
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
            "position",
            new THREE.BufferAttribute(positions, 3)
        );

        const material = new THREE.PointsMaterial({
            color: 0x38d9ff,
            size: 0.11,
            transparent: true,
            opacity: 0.65,
            blending: THREE.AdditiveBlending
        });

        const particles = new THREE.Points(geometry, material);
        scene.add(particles);

        const clock = new THREE.Clock();

        let mouseX = 0;
        let mouseY = 0;
        let animationFrame;

        window.addEventListener("pointermove", event => {
            mouseX = (event.clientX / window.innerWidth - 0.5) * 2;
            mouseY = (event.clientY / window.innerHeight - 0.5) * 2;
        }, { passive: true });

        const animate = () => {
            animationFrame = requestAnimationFrame(animate);

            const elapsed = clock.getElapsedTime();

            particles.rotation.y = elapsed * 0.018 + mouseX * 0.025;
            particles.rotation.x = elapsed * 0.008 + mouseY * 0.025;

            renderer.render(scene, camera);
        };

        animate();

        window.addEventListener("resize", () => {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();

            renderer.setSize(window.innerWidth, window.innerHeight);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        });
    }

    const revealElements = document.querySelectorAll(
        ".technology-card, .metric-card, .architecture-step, .security-panel"
    );

    const revealObserver = new IntersectionObserver(entries => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add("revealed");
                revealObserver.unobserve(entry.target);
            }
        });
    }, {
        threshold: 0.15
    });

    revealElements.forEach(element => {
        element.classList.add("reveal-on-scroll");
        revealObserver.observe(element);
    });

    const heroVisual = document.querySelector(".hero-visual");

    if (heroVisual && window.matchMedia("(pointer: fine)").matches) {
        heroVisual.addEventListener("pointermove", event => {
            const bounds = heroVisual.getBoundingClientRect();

            const x = (event.clientX - bounds.left) / bounds.width - 0.5;
            const y = (event.clientY - bounds.top) / bounds.height - 0.5;

            heroVisual.style.transform =
                `perspective(900px) rotateY(${x * 5}deg) rotateX(${-y * 5}deg)`;
        });

        heroVisual.addEventListener("pointerleave", () => {
            heroVisual.style.transform = "";
        });
    }

    document.querySelectorAll("[data-current-year]").forEach(element => {
        element.textContent = new Date().getFullYear();
    });
});
