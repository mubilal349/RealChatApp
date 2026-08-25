const onlineUsers = new Map();

export const initializeSocket = (io) => {
  io.on("connection", (socket) => {
    console.log("Socket connected:", socket.id);

    socket.on("user_online", (userId) => {
      onlineUsers.set(userId.toString(), socket.id);

      console.log("User online:", userId, socket.id);
    });

    socket.on("disconnect", () => {
      for (const [userId, socketId] of onlineUsers.entries()) {
        if (socketId === socket.id) {
          onlineUsers.delete(userId);
          break;
        }
      }

      console.log("Socket disconnected:", socket.id);
    });
  });
};

export const getReceiverSocketId = (userId) => {
  return onlineUsers.get(userId.toString());
};
