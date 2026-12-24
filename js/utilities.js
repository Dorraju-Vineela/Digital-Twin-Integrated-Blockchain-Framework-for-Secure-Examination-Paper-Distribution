
const ExamChainUtils = (() => {
    const generateId = (prefix = "EX") => {
        const uniquePart = crypto.randomUUID()
            .replaceAll("-", "")
            .slice(0, 12)
            .toUpperCase();

        return `${prefix}-${uniquePart}`;
    };

    const sha256 = async data => {
        const buffer = typeof data === "string"
            ? new TextEncoder().encode(data)
            : data;

        const digest = await crypto.subtle.digest("SHA-256", buffer);

        return Array.from(new Uint8Array(digest))
            .map(byte => byte.toString(16).padStart(2, "0"))
            .join("");
    };

    const fingerprintFile = async file => {
        if (!(file instanceof File)) {
            throw new Error("A valid file is required");
        }

        return sha256(await file.arrayBuffer());
    };

    const formatDate = value => {
        return new Intl.DateTimeFormat("en-IN", {
            dateStyle: "medium",
            timeStyle: "short"
        }).format(new Date(value));
    };

    const formatFileSize = bytes => {
        if (bytes < 1024) return `${bytes} B`;

        const units = ["KB", "MB", "GB"];
        let size = bytes / 1024;
        let index = 0;

        while (size >= 1024 && index < units.length - 1) {
            size /= 1024;
            index++;
        }

        return `${size.toFixed(2)} ${units[index]}`;
    };

    const validateFile = (file, maxSize = 25 * 1024 * 1024) => {
        const allowedTypes = [
            "application/pdf",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ];

        if (!file) {
            return { valid: false, message: "Select a document first." };
        }

        if (!allowedTypes.includes(file.type)) {
            return { valid: false, message: "Only PDF and DOCX files are accepted." };
        }

        if (file.size > maxSize) {
            return { valid: false, message: "Document exceeds the 25 MB limit." };
        }

        return { valid: true, message: "Document validation successful." };
    };

    const truncateHash = (hash, length = 12) => {
        if (!hash) return "N/A";

        return `${hash.slice(0, length)}...${hash.slice(-8)}`;
    };

    const downloadJSON = (data, filename = "examchain-export.json") => {
        const blob = new Blob(
            [JSON.stringify(data, null, 2)],
            { type: "application/json" }
        );

        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");

        anchor.href = url;
        anchor.download = filename;
        anchor.click();

        URL.revokeObjectURL(url);
    };

    return Object.freeze({
        generateId,
        sha256,
        fingerprintFile,
        formatDate,
        formatFileSize,
        validateFile,
        truncateHash,
        downloadJSON
    });
})();

window.ExamChainUtils = ExamChainUtils;
