// TwoStangers Random Matching System

const rateLimiter = require("./services/rateLimiter");

const waitingUsers = new Map();
const activeChats = new Map();
const blockedPairs = new Set();
const messageStore = new Map(); // messageId -> { sender, partner, type, text, deleted }

function canMatch(user1, user2) {
    if (user1.id === user2.id) return false;

    const p1 = user1.preferences;
    const p2 = user2.preferences;

    if (
        blockedPairs.has(`${user1.id}|${user2.id}`) ||
        blockedPairs.has(`${user2.id}|${user1.id}`)
    ) return false;

    if (p1.country !== "any" && p2.country !== "any" && p1.country !== p2.country) return false;
    if (p1.interest !== "any" && p2.interest !== "any" && p1.interest !== p2.interest) return false;

    if (p1.gender !== "any" && p2.myGender !== "any") {
        if (p1.gender !== p2.myGender) return false;
    }
    if (p2.gender !== "any" && p1.myGender !== "any") {
        if (p2.gender !== p1.myGender) return false;
    }

    return true;
}

function removeFromQueue(socketId) {
    waitingUsers.delete(socketId);
}

function cleanupMessagesForSocket(socketId) {
    for (const [msgId, msg] of messageStore) {
        if (msg.sender === socketId || msg.partner === socketId) {
            messageStore.delete(msgId);
        }
    }
}

function findPartner(socket, preferences) {
    removeFromQueue(socket.id);

    const currentUser = { id: socket.id, socket, preferences };

    for (const [id, user] of waitingUsers) {
        if (!user.socket.connected) {
            waitingUsers.delete(id);
            continue;
        }

        if (canMatch(currentUser, user)) {
            waitingUsers.delete(id);

            const roomId = [socket.id, user.id].sort().join("_");

            socket.join(roomId);
            user.socket.join(roomId);

            activeChats.set(socket.id, { partner: user.id, room: roomId });
            activeChats.set(user.id, { partner: socket.id, room: roomId });

            socket.emit("matched", { partner: "Stranger" });
            user.socket.emit("matched", { partner: "Stranger" });

            return true;
        }
    }

    waitingUsers.set(socket.id, currentUser);
    socket.emit("searching");
    return false;
}

function disconnectChat(socketId, io) {
    removeFromQueue(socketId);

    const chat = activeChats.get(socketId);
    if (!chat) return;

    const partnerId = chat.partner;
    const roomId = chat.room;

    activeChats.delete(socketId);
    cleanupMessagesForSocket(socketId);

    const partner = io.sockets.sockets.get(partnerId);
    if (partner) {
        partner.leave(roomId);
        activeChats.delete(partnerId);
        cleanupMessagesForSocket(partnerId);
        partner.emit("stranger-disconnected");
    }
}

function sendMessage(socket, payload, io) {
    const chat = activeChats.get(socket.id);
    if (!chat) return;

    let id, message;
    if (typeof payload === "string") {
        id = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        message = payload;
    } else if (payload && typeof payload === "object") {
        id = typeof payload.id === "string" ? payload.id.slice(0, 64) : `m_${Date.now()}`;
        message = payload.text;
    } else {
        return;
    }

    if (typeof message !== "string") return;
    const cleanMessage = message.trim();
    if (!cleanMessage || cleanMessage.length > 2000) return;

    if (!rateLimiter.checkLimit(socket.id, "messages")) {
        socket.emit("rate-limited", {
            type: "message",
            message: "You're sending messages too fast. Please slow down a bit."
        });
        return;
    }

    const partner = io.sockets.sockets.get(chat.partner);
    if (!partner || !partner.connected) {
        disconnectChat(socket.id, io);
        return;
    }

    const time = new Date().toISOString();
    messageStore.set(id, {
        sender: socket.id,
        partner: partner.id,
        type: "text",
        text: cleanMessage,
        deleted: false
    });

    partner.emit("receive-message", {
        id,
        text: cleanMessage,
        time
    });
}

function editMessage(socket, payload, io) {
    const chat = activeChats.get(socket.id);
    if (!chat) return;

    if (!payload || typeof payload.id !== "string" || typeof payload.newText !== "string") return;

    if (!rateLimiter.checkLimit(socket.id, "edits")) {
        socket.emit("rate-limited", {
            type: "edit",
            message: "Too many edits. Please wait a moment."
        });
        return;
    }

    const msg = messageStore.get(payload.id);
    if (!msg || msg.sender !== socket.id || msg.deleted) return;

    const cleanNew = payload.newText.trim();
    if (!cleanNew || cleanNew.length > 2000) return;

    msg.text = cleanNew;

    const partner = io.sockets.sockets.get(chat.partner);
    if (partner && partner.connected) {
        partner.emit("message-edited", {
            id: payload.id,
            newText: cleanNew
        });
    }

    socket.emit("message-edit-confirmed", {
        id: payload.id,
        newText: cleanNew
    });
}

function unsendMessage(socket, payload, io) {
    const chat = activeChats.get(socket.id);
    if (!chat) return;

    if (!payload || typeof payload.id !== "string") return;

    const msg = messageStore.get(payload.id);
    if (!msg || msg.sender !== socket.id) return;

    msg.deleted = true;
    msg.text = "This message was unsent";

    const partner = io.sockets.sockets.get(chat.partner);
    if (partner && partner.connected) {
        partner.emit("message-unsent", { id: payload.id });
    }

    socket.emit("message-unsend-confirmed", { id: payload.id });
}

function sendTyping(socket, io) {
    const chat = activeChats.get(socket.id);
    if (!chat) return;

    const partner = io.sockets.sockets.get(chat.partner);
    if (!partner || !partner.connected) return;

    partner.emit("stranger-typing");
}

function blockUser(socketId, io) {
    const chat = activeChats.get(socketId);
    if (!chat) return;

    const partnerId = chat.partner;
    blockedPairs.add(`${socketId}|${partnerId}`);
    blockedPairs.add(`${partnerId}|${socketId}`);

    disconnectChat(socketId, io);
}

const MAX_IMAGE_STRING_LENGTH = 10 * 1024 * 1024; // ~10MB base64 string

function sendImage(socket, payload, io) {
    let id, dataUrl;
    if (typeof payload === "string") {
        id = `img_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        dataUrl = payload;
    } else if (payload && typeof payload === "object") {
        id = typeof payload.id === "string" ? payload.id.slice(0, 64) : `img_${Date.now()}`;
        dataUrl = payload.dataUrl;
    } else {
        return;
    }

    if (typeof dataUrl !== "string") return;
    if (!dataUrl.startsWith("data:image/")) return;

    const chat = activeChats.get(socket.id);
    if (!chat) return;

    if (dataUrl.length > MAX_IMAGE_STRING_LENGTH) return;

    if (!rateLimiter.checkLimit(socket.id, "images")) {
        socket.emit("rate-limited", {
            type: "image",
            message: "You're sending images too fast. Please wait a moment."
        });
        return;
    }

    const partner = io.sockets.sockets.get(chat.partner);
    if (!partner || !partner.connected) {
        disconnectChat(socket.id, io);
        return;
    }

    const time = new Date().toISOString();
    messageStore.set(id, {
        sender: socket.id,
        partner: partner.id,
        type: "image",
        deleted: false
    });

    partner.emit("receive-image", {
        id,
        dataUrl,
        time
    });
}

module.exports = {
    findPartner,
    disconnectChat,
    sendMessage,
    editMessage,
    unsendMessage,
    sendTyping,
    blockUser,
    sendImage
};