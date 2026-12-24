const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const path = require("path");

const matching = require("./server/matching");
const rateLimiter = require("./server/services/rateLimiter");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
    maxHttpBufferSize: 5e6 // 5MB — ছবির জন্য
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
    socket.on("send-message", (message) => {
        matching.sendMessage(socket, message, io);
    });

    // Send Image
    socket.on("send-image", (dataUrl) => {
        matching.sendImage(socket, dataUrl, io);
    });

    // Typing
    socket.on("typing", () => {
        matching.sendTyping(socket, io);
    });

    // Report / Block
    socket.on("report-stranger", () => {
        matching.blockUser(socket.id, io);
        socket.emit("reported");
    });

    // ✅ নতুন যোগ করা হয়েছে: Leave Chat (Back button)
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