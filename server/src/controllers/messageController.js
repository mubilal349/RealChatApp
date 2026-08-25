import Message from "../models/Message.js";
import Conversation from "../models/Conversation.js";
import User from "../models/User.js";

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
      .populate("participants", "name username email avatar isOnline");

    const result = [];

    for (const conversation of conversations) {
      const otherUser = conversation.participants.find(
        (user) => user._id.toString() !== currentUserId.toString(),
      );

      if (!otherUser) continue;

      const lastMessage = await Message.findOne({
        conversationId: conversation._id,
      }).sort({ createdAt: -1 });

      result.push({
        conversationId: conversation._id,
        user: otherUser,
        lastMessage: lastMessage?.text || "",
        lastMessageAt: lastMessage?.createdAt || conversation.updatedAt,
        unreadCount: 0,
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

    if (!conversation) {
      return res.status(200).json({
        success: true,
        count: 0,
        data: [],
        conversationId: null,
      });
    }

    const messages = await Message.find({
      conversationId: conversation._id,
    })
      .sort({ createdAt: 1 })
      .populate("sender", "name username email")
      .populate("receiver", "name username email");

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
// SEND MESSAGE
// ==========================================

export const sendMessage = async (req, res) => {
  try {
    const sender = req.user._id;

    const { conversationId, receiver, text, messageType = "text" } = req.body;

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

    // Verify conversation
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

    // Verify receiver belongs to conversation
    const receiverIsParticipant = conversation.participants.some(
      (id) => id.toString() === receiver.toString(),
    );

    if (!receiverIsParticipant) {
      return res.status(403).json({
        success: false,
        message: "Receiver is not part of this conversation",
      });
    }

    const receiverUser = await User.findById(receiver);

    if (!receiverUser) {
      return res.status(404).json({
        success: false,
        message: "Receiver not found",
      });
    }

    const message = await Message.create({
      conversationId,
      sender,
      receiver,
      text: text.trim(),
      messageType,
      seen: false,
    });

    // Update conversation timestamp
    conversation.updatedAt = new Date();
    await conversation.save();

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name username email")
      .populate("receiver", "name username email");

    return res.status(201).json({
      success: true,
      message: "Message sent successfully",
      data: populatedMessage,
    });
  } catch (error) {
    console.error("Send message error:", error);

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
// MARK AS READ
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

    const conversation = await Conversation.findById(conversationId);

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    const message = await Message.create({
      conversationId,
      sender: req.user._id,
      receiver,
      text: "",
      messageType: "voice",
      audioUrl,
      audioDuration: Number(audioDuration) || 0,
      isRead: false,
    });

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name username avatar")
      .populate("receiver", "name username avatar");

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
