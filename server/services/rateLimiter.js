// server/services/rateLimiter.js

const buckets = new Map();

const LIMITS = {
    messages: { max: 8, windowMs: 3000 },
    images:   { max: 2, windowMs: 10000 },
    matches:  { max: 10, windowMs: 5000 },
    edits:    { max: 6, windowMs: 3000 }
};

function getBucket(socketId) {
    let b = buckets.get(socketId);
    if (!b) {
        b = { messages: [], images: [], matches: [], edits: [] };
        buckets.set(socketId, b);
    }
    return b;
}

function checkLimit(socketId, type) {
    const config = LIMITS[type];
    if (!config) return true;

    const bucket = getBucket(socketId);
    const arr = bucket[type] || (bucket[type] = []);
    const now = Date.now();

    while (arr.length > 0 && now - arr[0] > config.windowMs) {
        arr.shift();
    }

    if (arr.length >= config.max) return false;

    arr.push(now);
    return true;
}

function cleanup(socketId) {
    buckets.delete(socketId);
}

module.exports = { checkLimit, cleanup };