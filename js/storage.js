
const ExamChainStorage = (() => {
    const STORAGE_KEY = "examchain_database";

    const initialData = {
        papers: [],
        approvals: [],
        blocks: [],
        distributions: [],
        alerts: [],
        auditLogs: [],
        users: [
            {
                id: "USR-001",
                name: "Principal",
                role: "Principal",
                status: "Active"
            },
            {
                id: "USR-002",
                name: "Controller of Examinations",
                role: "Controller",
                status: "Active"
            },
            {
                id: "USR-003",
                name: "Examination Administrator",
                role: "Administrator",
                status: "Active"
            }
        ],
        settings: {
            networkStatus: "Online",
            securityMode: "Active"
        }
    };

    const load = () => {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);

            return stored ? JSON.parse(stored) : structuredClone(initialData);
        } catch {
            return structuredClone(initialData);
        }
    };

    let database = load();

    const save = () => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(database));
    };

    const get = collection => {
        return database[collection] ?? null;
    };

    const set = (collection, value) => {
        if (!(collection in database)) {
            throw new Error("Invalid storage collection");
        }

        database[collection] = value;
        save();
    };

    const add = (collection, record) => {
        if (!Array.isArray(database[collection])) {
            throw new Error("Invalid storage collection");
        }

        database[collection].push(record);
        save();

        return record;
    };

    const update = (collection, id, changes) => {
        const records = database[collection];

        if (!Array.isArray(records)) return null;

        const index = records.findIndex(record => record.id === id);

        if (index === -1) return null;

        records[index] = {
            ...records[index],
            ...changes
        };

        save();

        return records[index];
    };

    const remove = (collection, id) => {
        if (!Array.isArray(database[collection])) return false;

        const originalLength = database[collection].length;

        database[collection] = database[collection].filter(
            record => record.id !== id
        );

        save();

        return database[collection].length !== originalLength;
    };

    const log = (action, details, severity = "INFO") => {
        const entry = {
            id: crypto.randomUUID(),
            action,
            details,
            severity,
            timestamp: new Date().toISOString()
        };

        add("auditLogs", entry);

        return entry;
    };

    const reset = () => {
        database = structuredClone(initialData);
        save();
    };

    save();

    return Object.freeze({
        get,
        set,
        add,
        update,
        remove,
        log,
        reset
    });
})();

window.ExamChainStorage = ExamChainStorage;
