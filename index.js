const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const matching = require("./server/matching");
const rateLimiter = require("./server/services/rateLimiter");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    maxHttpBufferSize: 1.5e7, // 15MB — বড় ছবির Base64 এবং বাফারের জন্য
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    },
    transports: ["websocket", "polling"],
    pingTimeout: 60000,
    pingInterval: 25000
});

app.use(express.static(path.join(__dirname, "public")));

let onlineUsers = 0;

io.on("connection", (socket) => {
    onlineUsers++;
    io.emit("online-count", onlineUsers);
    console.log("Connected:", socket.id);

    // Find Stranger
    socket.on("find-stranger", (preferences) => {
        if (!rateLimiter.checkLimit(socket.id, "matches")) {
            socket.emit("search-error", "You're searching too fast. Please wait a moment.");
            return;
        }
        matching.disconnectChat(socket.id, io);
        matching.findPartner(socket, {
            country: preferences?.country || "any",
            gender: preferences?.gender || "any",
            myGender: preferences?.myGender || "any",
            interest: preferences?.interest || "any"
        });
    });

    // Next Stranger
    socket.on("next-stranger", (preferences) => {
        if (!rateLimiter.checkLimit(socket.id, "matches")) {
            socket.emit("search-error", "You're searching too fast. Please wait a moment.");
            return;
        }
        matching.disconnectChat(socket.id, io);
        matching.findPartner(socket, {
            country: preferences?.country || "any",
            gender: preferences?.gender || "any",
            myGender: preferences?.myGender || "any",
            interest: preferences?.interest || "any"
        });
    });

    // Send Message
    socket.on("send-message", (payload) => {
        matching.sendMessage(socket, payload, io);
    });

    // Edit Message
    socket.on("edit-message", (payload) => {
        matching.editMessage(socket, payload, io);
    });

    // Unsend Message
    socket.on("unsend-message", (payload) => {
        matching.unsendMessage(socket, payload, io);
    });

    // Send Image
    socket.on("send-image", (payload) => {
        matching.sendImage(socket, payload, io);
    });

    // Typing
    socket.on("typing", () => {
        matching.sendTyping(socket, io);
    });

    // Report
    socket.on("report-stranger", () => {
        matching.blockUser(socket.id, io);
        socket.emit("reported");
    });

    // Leave Chat
    socket.on("leave-chat", () => {
        matching.disconnectChat(socket.id, io);
        socket.emit("left-chat");
    });

    // Disconnect
    socket.on("disconnect", () => {
        matching.disconnectChat(socket.id, io);
        rateLimiter.cleanup(socket.id);
        onlineUsers = Math.max(0, onlineUsers - 1);
        io.emit("online-count", onlineUsers);
        console.log("Disconnected:", socket.id);
    });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
    console.log(`TwoStangers running on port ${PORT}`);
});