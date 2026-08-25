import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import { Server } from "socket.io";

import authRoutes from "./routes/authRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import conversationRoutes from "./routes/conversationRoutes.js";

import connectDB from "./config/db.js";

dotenv.config();

const app = express();

// ==========================================
// DATABASE
// ==========================================

connectDB();

// ==========================================
// MIDDLEWARE
// ==========================================

app.use(
  cors({
    origin: process.env.CLIENT_URL,
    credentials: true,
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ==========================================
// ROUTES
// ==========================================

app.use("/api/auth", authRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/users", userRoutes);
app.use("/api/conversations", conversationRoutes);

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Chat server is running",
  });
});

// ==========================================
// ROOT
// ==========================================

app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Real Chat API",
  });
});

// ==========================================
// HTTP SERVER
// ==========================================

const PORT = process.env.PORT || 8000;

const server = http.createServer(app);

// ==========================================
// SOCKET.IO
// ==========================================

const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL,
    credentials: true,
  },
});

// ==========================================
// ONLINE USERS
// ==========================================

const onlineUsers = new Map();

// ==========================================
// SOCKET CONNECTION
// ==========================================

io.on("connection", (socket) => {
  console.log("🔌 Socket connected:", socket.id);

  // ------------------------------------------
  // REGISTER USER
  // ------------------------------------------

  socket.on("register", (userId) => {
    if (!userId) return;

    socket.userId = userId;

    onlineUsers.set(userId, socket.id);

    console.log(`👤 User ${userId} is online`);
    console.log("Online users:", [...onlineUsers.keys()]);
  });

  // ------------------------------------------
  // VOICE CALL
  // ------------------------------------------

  socket.on("call-user", ({ receiverId, offer }) => {
    const receiverSocketId = onlineUsers.get(receiverId);

    if (!receiverSocketId) {
      socket.emit("call-failed", {
        message: "User is offline",
      });

      return;
    }

    io.to(receiverSocketId).emit("incoming-call", {
      callerId: socket.userId,
      offer,
    });

    console.log(`📞 Call from ${socket.userId} to ${receiverId}`);
  });

  // ------------------------------------------
  // CALL ACCEPTED
  // ------------------------------------------

  socket.on("call-accepted", ({ callerId, answer }) => {
    const callerSocketId = onlineUsers.get(callerId);

    if (!callerSocketId) {
      return;
    }

    io.to(callerSocketId).emit("call-answer", {
      answer,
    });

    console.log(`✅ Call accepted by ${socket.userId}`);
  });

  // ------------------------------------------
  // ICE CANDIDATE
  // ------------------------------------------

  socket.on("ice-candidate", ({ receiverId, candidate }) => {
    const receiverSocketId = onlineUsers.get(receiverId);

    if (!receiverSocketId) {
      return;
    }

    io.to(receiverSocketId).emit("ice-candidate", {
      candidate,
    });
  });

  // ------------------------------------------
  // END CALL
  // ------------------------------------------

  socket.on("end-call", ({ receiverId }) => {
    const receiverSocketId = onlineUsers.get(receiverId);

    if (!receiverSocketId) {
      return;
    }

    io.to(receiverSocketId).emit("call-ended");

    console.log(`📴 Call ended by ${socket.userId}`);
  });

  // ------------------------------------------
  // DISCONNECT
  // ------------------------------------------

  socket.on("disconnect", () => {
    console.log("❌ Socket disconnected:", socket.id);

    if (socket.userId) {
      onlineUsers.delete(socket.userId);

      console.log(`👤 User ${socket.userId} is offline`);
    }
  });
});

// ==========================================
// START SERVER
// ==========================================

server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);

  console.log(`🔌 Socket.IO running on http://localhost:${PORT}`);
});
