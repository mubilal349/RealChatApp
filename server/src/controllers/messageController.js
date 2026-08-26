import Message from "../models/Message.js";
import Conversation from "../models/Conversation.js";
import User from "../models/User.js";

import { getReceiverSocketId } from "../socket/socket.js";

// ==========================================
// GET CONVERSATIONS
// ==========================================

export const getConversations = async (req, res) => {
  try {
    const currentUserId = req.user._id;

    const conversations = await Conversation.find({
      participants: currentUserId,
    })
      .sort({ updatedAt: -1 })
      .populate("participants", "name username email avatar isOnline lastSeen");

    const result = [];

    for (const conversation of conversations) {
      // --------------------------------------
      // Find the other user
      // --------------------------------------

      const otherUser = conversation.participants.find(
        (user) => user._id.toString() !== currentUserId.toString(),
      );

      if (!otherUser) continue;

      // --------------------------------------
      // Get latest message
      // --------------------------------------

      const lastMessage = await Message.findOne({
        conversationId: conversation._id,
      }).sort({ createdAt: -1 });

      // --------------------------------------
      // Count unread messages
      // --------------------------------------

      const unreadCount = await Message.countDocuments({
        conversationId: conversation._id,
        receiver: currentUserId,
        seen: false,
      });

      // --------------------------------------
      // Prepare last message text
      // --------------------------------------

      let lastMessageText = "No messages yet";

      if (lastMessage) {
        if (lastMessage.messageType === "voice") {
          lastMessageText = "🎤 Voice message";
        } else if (lastMessage.messageType === "video") {
          lastMessageText = "📹 Video";
        } else if (lastMessage.messageType === "image") {
          lastMessageText = "📷 Image";
        } else if (lastMessage.messageType === "file") {
          lastMessageText = "📎 File";
        } else {
          lastMessageText = lastMessage.text || "No messages yet";
        }
      }

      // --------------------------------------
      // Add conversation
      // --------------------------------------

      result.push({
        conversationId: conversation._id,
        user: otherUser,

        lastMessage: lastMessageText,

        lastMessageAt: lastMessage?.createdAt || conversation.updatedAt,

        unreadCount,
      });
    }

    return res.status(200).json({
      success: true,
      count: result.length,
      data: result,
    });
  } catch (error) {
    console.error("Get conversations error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load conversations",
      error: error.message,
    });
  }
};

// ==========================================
// GET MESSAGES
// ==========================================

export const getMessages = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const { userId } = req.params;

    const conversation = await Conversation.findOne({
      participants: {
        $all: [currentUserId, userId],
      },
    });

    // --------------------------------------
    // No conversation yet
    // --------------------------------------

    if (!conversation) {
      return res.status(200).json({
        success: true,
        count: 0,
        data: [],
        conversationId: null,
      });
    }

    // --------------------------------------
    // Get messages
    // --------------------------------------

    const messages = await Message.find({
      conversationId: conversation._id,
    })
      .sort({ createdAt: 1 })
      .populate("sender", "name username email avatar")
      .populate("receiver", "name username email avatar");

    return res.status(200).json({
      success: true,
      count: messages.length,
      conversationId: conversation._id,
      data: messages,
    });
  } catch (error) {
    console.error("Get messages error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load messages",
      error: error.message,
    });
  }
};

// ==========================================
// SEND TEXT MESSAGE
// ==========================================

export const sendMessage = async (req, res) => {
  try {
    const sender = req.user._id;

    const { conversationId, receiver, text, messageType = "text" } = req.body;

    // ==========================================
    // VALIDATION
    // ==========================================

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        message: "conversationId is required",
      });
    }

    if (!receiver) {
      return res.status(400).json({
        success: false,
        message: "Receiver is required",
      });
    }

    if (!text || !text.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message text is required",
      });
    }

    // ==========================================
    // VERIFY CONVERSATION
    // ==========================================

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: sender,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // ==========================================
    // VERIFY RECEIVER
    // ==========================================

    const receiverIsParticipant = conversation.participants.some(
      (id) => id.toString() === receiver.toString(),
    );

    if (!receiverIsParticipant) {
      return res.status(403).json({
        success: false,
        message: "Receiver is not part of this conversation",
      });
    }

    // ==========================================
    // CHECK RECEIVER USER
    // ==========================================

    const receiverUser = await User.findById(receiver);

    if (!receiverUser) {
      return res.status(404).json({
        success: false,
        message: "Receiver not found",
      });
    }

    // ==========================================
    // CREATE MESSAGE
    // ==========================================

    const message = await Message.create({
      conversationId,
      sender,
      receiver,
      text: text.trim(),
      messageType,
      seen: false,
    });

    // ==========================================
    // UPDATE CONVERSATION
    // ==========================================

    conversation.updatedAt = new Date();

    await conversation.save();

    // ==========================================
    // POPULATE MESSAGE
    // ==========================================

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name username email avatar")
      .populate("receiver", "name username email avatar");

    // ==========================================
    // REAL-TIME SOCKET MESSAGE
    // ==========================================

    const io = req.app.get("io");

    const receiverSocketId = getReceiverSocketId(receiver);

    console.log("=================================");
    console.log("📨 REAL-TIME MESSAGE");
    console.log("Sender:", sender.toString());
    console.log("Receiver:", receiver.toString());
    console.log("Receiver socket:", receiverSocketId);

    if (io && receiverSocketId) {
      io.to(receiverSocketId).emit("new-message-notification", {
        senderId: sender.toString(),

        senderName:
          populatedMessage?.sender?.name ||
          populatedMessage?.sender?.username ||
          "Someone",

        conversationId: conversationId.toString(),

        messageType: populatedMessage?.messageType || "text",

        text: populatedMessage?.text || "",

        newMessage: populatedMessage,
      });

      console.log("✅ MESSAGE SENT VIA SOCKET");
    } else {
      console.log("⚠️ Receiver is offline or socket not registered");
    }

    console.log("=================================");

    // ==========================================
    // HTTP RESPONSE
    // ==========================================

    return res.status(201).json({
      success: true,
      message: "Message sent successfully",
      data: populatedMessage,
    });
  } catch (error) {
    console.error("SEND MESSAGE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send message",
      error: error.message,
    });
  }
};

// ==========================================
// DELETE MESSAGE
// ==========================================

export const deleteMessage = async (req, res) => {
  try {
    console.log("========== DELETE MESSAGE ==========");

    console.log("Message ID:", req.params.messageId);

    console.log("Authenticated user:", req.user);

    const { messageId } = req.params;

    // --------------------------------------
    // Validate message ID
    // --------------------------------------

    if (!messageId) {
      return res.status(400).json({
        success: false,
        message: "Message ID is required",
      });
    }

    // --------------------------------------
    // Get logged-in user ID
    // --------------------------------------

    const currentUserId = req.user?.userId || req.user?.id || req.user?._id;

    if (!currentUserId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // --------------------------------------
    // Find message
    // --------------------------------------

    const message = await Message.findById(messageId);

    if (!message) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    console.log("Message:", message);

    // --------------------------------------
    // Get sender ID
    // --------------------------------------

    const senderId =
      message.sender?._id || message.sender?.id || message.sender;

    console.log("Sender ID:", senderId);

    console.log("Current User ID:", currentUserId);

    // --------------------------------------
    // ONLY MESSAGE OWNER CAN DELETE
    // --------------------------------------

    if (String(senderId) !== String(currentUserId)) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own messages.",
      });
    }

    // --------------------------------------
    // Delete message
    // --------------------------------------

    await Message.findByIdAndDelete(messageId);

    console.log("Message deleted successfully:", messageId);

    return res.status(200).json({
      success: true,
      message: "Message deleted successfully",
      messageId,
    });
  } catch (error) {
    console.error("DELETE MESSAGE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete message",
      error: error.message,
    });
  }
};

// ==========================================
// MARK MESSAGES AS READ
// ==========================================

export const markMessagesAsRead = async (req, res) => {
  try {
    const currentUserId = req.user._id;

    const { userId } = req.params;

    const conversation = await Conversation.findOne({
      participants: {
        $all: [currentUserId, userId],
      },
    });

    if (!conversation) {
      return res.status(200).json({
        success: true,
        message: "No conversation found",
      });
    }

    await Message.updateMany(
      {
        conversationId: conversation._id,

        receiver: currentUserId,

        seen: false,
      },
      {
        $set: {
          seen: true,
        },
      },
    );

    return res.status(200).json({
      success: true,
      message: "Messages marked as read",
    });
  } catch (error) {
    console.error("Mark messages read error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to mark messages as read",
      error: error.message,
    });
  }
};

// ==========================================
// VOICE MESSAGE
// ==========================================

export const sendVoiceMessage = async (req, res) => {
  try {
    const { conversationId, receiver, audioUrl, audioDuration } = req.body;

    // ==========================================
    // VALIDATION
    // ==========================================

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        message: "Conversation ID is required",
      });
    }

    if (!receiver) {
      return res.status(400).json({
        success: false,
        message: "Receiver is required",
      });
    }

    if (!audioUrl) {
      return res.status(400).json({
        success: false,
        message: "Audio URL is required",
      });
    }

    // ==========================================
    // VERIFY CONVERSATION
    // ==========================================

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: req.user._id,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // ==========================================
    // VERIFY RECEIVER
    // ==========================================

    const receiverIsParticipant = conversation.participants.some(
      (id) => id.toString() === receiver.toString(),
    );

    if (!receiverIsParticipant) {
      return res.status(403).json({
        success: false,
        message: "Receiver is not part of this conversation",
      });
    }

    // ==========================================
    // VERIFY RECEIVER USER
    // ==========================================

    const receiverUser = await User.findById(receiver);

    if (!receiverUser) {
      return res.status(404).json({
        success: false,
        message: "Receiver not found",
      });
    }

    // ==========================================
    // CREATE VOICE MESSAGE
    // ==========================================

    const message = await Message.create({
      conversationId,

      sender: req.user._id,

      receiver,

      text: "",

      messageType: "voice",

      audioUrl,

      audioDuration: Number(audioDuration) || 0,

      seen: false,
    });

    // ==========================================
    // UPDATE CONVERSATION
    // ==========================================

    conversation.updatedAt = new Date();

    await conversation.save();

    // ==========================================
    // POPULATE MESSAGE
    // ==========================================

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name username email avatar")
      .populate("receiver", "name username email avatar");

    // ==========================================
    // REAL-TIME SOCKET
    // ==========================================

    const io = req.app.get("io");

    const receiverSocketId = getReceiverSocketId(receiver);

    console.log("=================================");

    console.log("🎤 REAL-TIME VOICE MESSAGE");

    console.log("Sender:", req.user._id.toString());

    console.log("Receiver:", receiver.toString());

    console.log("Receiver socket:", receiverSocketId);

    if (io && receiverSocketId) {
      io.to(receiverSocketId).emit("new-message-notification", {
        senderId: req.user._id.toString(),

        senderName:
          populatedMessage?.sender?.name ||
          populatedMessage?.sender?.username ||
          "Someone",

        conversationId: conversationId.toString(),

        messageType: "voice",

        text: "",

        newMessage: populatedMessage,
      });

      console.log("✅ VOICE MESSAGE SENT VIA SOCKET");
    } else {
      console.log("⚠️ Receiver is offline or socket not registered");
    }

    console.log("=================================");

    // ==========================================
    // HTTP RESPONSE
    // ==========================================

    return res.status(201).json({
      success: true,
      message: "Voice message sent successfully",
      data: populatedMessage,
    });
  } catch (error) {
    console.error("Send voice message error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send voice message",
      error: error.message,
    });
  }
};
