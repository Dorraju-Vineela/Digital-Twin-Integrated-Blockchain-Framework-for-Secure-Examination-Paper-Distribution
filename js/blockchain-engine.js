
const ExamChainBlockchain = (() => {
    const DIFFICULTY = 2;

    const createBlock = async (data, previousHash, index) => {
        const block = {
            index,
            timestamp: new Date().toISOString(),
            data,
            previousHash,
            nonce: 0,
            hash: ""
        };

        let hash;

        do {
            block.nonce++;
            hash = await ExamChainUtils.sha256(
                `${block.index}|${block.timestamp}|${JSON.stringify(block.data)}|${block.previousHash}|${block.nonce}`
            );
        } while (!hash.startsWith("0".repeat(DIFFICULTY)));

        block.hash = hash;

        return block;
    };

    const initialize = async () => {
        const blocks = ExamChainStorage.get("blocks");

        if (blocks.length === 0) {
            const genesis = await createBlock(
                { type: "GENESIS", network: "EXAMCHAIN" },
                "0".repeat(64),
                0
            );

            ExamChainStorage.add("blocks", genesis);
        }

        return ExamChainStorage.get("blocks");
    };

    const addTransaction = async transaction => {
        const blocks = await initialize();
        const previousBlock = blocks[blocks.length - 1];

        const block = await createBlock(
            transaction,
            previousBlock.hash,
            blocks.length
        );

        ExamChainStorage.add("blocks", block);

        ExamChainStorage.log(
            "BLOCK_CREATED",
            `Block ${block.index} recorded: ${transaction.type || "TRANSACTION"}`
        );

        return block;
    };

    const verifyChain = async () => {
        const blocks = ExamChainStorage.get("blocks");

        if (!blocks.length) {
            return { valid: false, message: "Blockchain is empty." };
        }

        for (let i = 0; i < blocks.length; i++) {
            const block = blocks[i];

            const calculatedHash = await ExamChainUtils.sha256(
                `${block.index}|${block.timestamp}|${JSON.stringify(block.data)}|${block.previousHash}|${block.nonce}`
            );

            if (calculatedHash !== block.hash) {
                return {
                    valid: false,
                    message: `Block ${block.index} hash mismatch.`
                };
            }

            if (!block.hash.startsWith("0".repeat(DIFFICULTY))) {
                return {
                    valid: false,
                    message: `Block ${block.index} fails proof-of-work validation.`
                };
            }

            if (i > 0 && block.previousHash !== blocks[i - 1].hash) {
                return {
                    valid: false,
                    message: `Block ${block.index} previous hash mismatch.`
                };
            }

            if (i === 0 && block.previousHash !== "0".repeat(64)) {
                return {
                    valid: false,
                    message: "Genesis block validation failed."
                };
            }
        }

        return {
            valid: true,
            message: "All blocks and hash links verified successfully.",
            totalBlocks: blocks.length
        };
    };

    const getStatistics = () => {
        const blocks = ExamChainStorage.get("blocks");

        return {
            totalBlocks: blocks.length,
            latestBlock: blocks.length
                ? blocks[blocks.length - 1].index
                : null,
            latestHash: blocks.length
                ? blocks[blocks.length - 1].hash
                : null
        };
    };

    return Object.freeze({
        initialize,
        addTransaction,
        verifyChain,
        getStatistics
    });
})();

window.ExamChainBlockchain = ExamChainBlockchain;
