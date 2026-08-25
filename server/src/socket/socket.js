// server/src/socket/socket.js

const onlineUsers = new Map();

export const initializeSocket = (io) => {
  io.on("connection", (socket) => {
    console.log("🔌 Socket connected:", socket.id);

    // ==========================================
    // REGISTER USER
    // ==========================================

    const registerUser = (userId) => {
      if (!userId) {
        console.log("❌ Cannot register socket without user ID");
        return;
      }

      const normalizedUserId = String(userId);

      // Remove old socket for this user if one exists
      const oldSocketId = onlineUsers.get(normalizedUserId);

      if (oldSocketId && oldSocketId !== socket.id) {
        console.log(
          "♻️ Replacing old socket:",
          normalizedUserId,
          oldSocketId,
          "→",
          socket.id,
        );
      }

      onlineUsers.set(normalizedUserId, socket.id);

      // Save user ID on socket so disconnect is reliable
      socket.userId = normalizedUserId;

      console.log("=================================");
      console.log("👤 USER REGISTERED");
      console.log("User ID:", normalizedUserId);
      console.log("Socket ID:", socket.id);
      console.log("👥 ONLINE USERS:", Object.fromEntries(onlineUsers));
      console.log("=================================");
    };

    // Your React client uses "register"
    socket.on("register", registerUser);

    // Keep this for compatibility if another part of your app
    // still uses "user_online".
    socket.on("user_online", registerUser);

    // ==========================================
    // CALL USER
    // ==========================================

    socket.on("call-user", ({ receiverId, offer, callType = "voice" }) => {
      console.log("=================================");
      console.log("📞 CALL USER");
      console.log("Caller:", socket.userId);
      console.log("Receiver:", receiverId);
      console.log("Call type:", callType);

      if (!receiverId) {
        console.log("❌ Receiver ID missing");

        socket.emit("call-failed", {
          message: "Receiver ID is missing.",
        });

        return;
      }

      const receiverSocketId = getReceiverSocketId(receiverId);

      console.log("👥 ONLINE USERS:", Object.fromEntries(onlineUsers));
      console.log("🔎 Receiver socket:", receiverSocketId);

      if (!receiverSocketId) {
        console.log("❌ RECEIVER NOT FOUND:", receiverId);

        socket.emit("call-failed", {
          message: "User is offline.",
        });

        return;
      }

      io.to(receiverSocketId).emit("incoming-call", {
        callerId: socket.userId,
        offer,
        callType,
      });

      console.log("✅ CALL SENT TO RECEIVER");
      console.log("Receiver socket:", receiverSocketId);
      console.log("=================================");
    });

    // ==========================================
    // CALL ACCEPTED
    // ==========================================

    socket.on("call-accepted", ({ callerId, answer, callType = "voice" }) => {
      console.log("=================================");
      console.log("✅ CALL ACCEPTED");
      console.log("Caller:", callerId);
      console.log("Receiver:", socket.userId);
      console.log("Call type:", callType);

      if (!callerId) {
        console.log("❌ Caller ID missing");
        return;
      }

      const callerSocketId = getReceiverSocketId(callerId);

      console.log("🔎 Caller socket:", callerSocketId);

      if (!callerSocketId) {
        console.log("❌ CALLER NOT FOUND:", callerId);
        return;
      }

      io.to(callerSocketId).emit("call-answer", {
        answer,
        callType,
      });

      console.log("📤 Answer sent to caller");
      console.log("=================================");
    });

    // ==========================================
    // ICE CANDIDATE
    // ==========================================

    socket.on("ice-candidate", ({ receiverId, candidate }) => {
      console.log("🧊 ICE candidate");
      console.log("Sender:", socket.userId);
      console.log("Receiver:", receiverId);

      if (!receiverId || !candidate) {
        console.log("❌ Invalid ICE candidate");
        return;
      }

      const receiverSocketId = getReceiverSocketId(receiverId);

      console.log("Receiver socket:", receiverSocketId);

      if (!receiverSocketId) {
        console.log("❌ Receiver not found for ICE");
        return;
      }

      io.to(receiverSocketId).emit("ice-candidate", {
        candidate,
      });

      console.log("✅ ICE candidate forwarded");
    });

    // ==========================================
    // END CALL
    // ==========================================

    socket.on("end-call", ({ receiverId }) => {
      console.log("📴 END CALL");
      console.log("Sender:", socket.userId);
      console.log("Receiver:", receiverId);

      if (!receiverId) {
        return;
      }

      const receiverSocketId = getReceiverSocketId(receiverId);

      if (!receiverSocketId) {
        console.log("❌ Receiver not found when ending call");
        return;
      }

      io.to(receiverSocketId).emit("call-ended");

      console.log("✅ Call ended event sent");
    });

    // ==========================================
    // DISCONNECT
    // ==========================================

    socket.on("disconnect", () => {
      console.log("🔌 Socket disconnected:", socket.id);

      if (socket.userId) {
        const currentSocketId = onlineUsers.get(socket.userId);

        // Only remove this user if this socket is still
        // the active socket for that user.
        if (currentSocketId === socket.id) {
          onlineUsers.delete(socket.userId);
        }
      }

      console.log(
        "👥 ONLINE USERS AFTER DISCONNECT:",
        Object.fromEntries(onlineUsers),
      );
    });
  });
};

// ==========================================
// GET RECEIVER SOCKET ID
// ==========================================

export const getReceiverSocketId = (userId) => {
  if (!userId) {
    return undefined;
  }

  return onlineUsers.get(String(userId));
};

// ==========================================
// DEBUG HELPER
// ==========================================

export const getOnlineUsers = () => {
  return Object.fromEntries(onlineUsers);
};
