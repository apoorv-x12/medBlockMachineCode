const { parentPort } = require('worker_threads');
const crypto = require('crypto');

// Simulate heavy CPU-bound task
const simulateHeavyEncryption = () => {
    crypto.pbkdf2Sync('secret', 'salt', 500000, 64, 'sha512');
};

parentPort.on('message', () => {
    simulateHeavyEncryption();
    parentPort.postMessage('done');
});