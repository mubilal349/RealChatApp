import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import http from "http";
import { Server } from "socket.io";
import path from "path";

import authRoutes from "./routes/authRoutes.js";
import messageRoutes from "./routes/messageRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import conversationRoutes from "./routes/conversationRoutes.js";

import connectDB from "./config/db.js";
import { initializeSocket } from "./socket/socket.js";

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
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true,
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ==========================================
// SERVE UPLOADED FILES
// ==========================================
//
// Files should be stored like:
//
// server/
// └── src/
//     ├── uploads/
//     │   └── voice/
//     │       └── voice-123.webm
//     └── server.js
//
// They will be accessible at:
//
// http://localhost:8000/uploads/voice/voice-123.webm
//

app.use("/uploads", express.static(path.join(process.cwd(), "src", "uploads")));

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
    origin: process.env.CLIENT_URL || "http://localhost:5173",

    credentials: true,
  },
});

// Make Socket.IO available inside
// controllers through req.app.get("io")

app.set("io", io);

// ==========================================
// INITIALIZE SOCKET
// ==========================================

initializeSocket(io);

// ==========================================
// START SERVER
// ==========================================

server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);

  console.log(`🔌 Socket.IO running on http://localhost:${PORT}`);

  console.log(`📁 Uploads available at http://localhost:${PORT}/uploads`);
});
