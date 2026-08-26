import Conversation from "../models/Conversation.js";
import User from "../models/User.js";
import Message from "../models/Message.js";

// ==========================================
// CREATE CONVERSATION
// ==========================================

export const createConversation = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const { userId } = req.body;

    console.log("========== CREATE CONVERSATION ==========");
    console.log("Current user:", currentUserId);
    console.log("Other user:", userId);

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "User ID is required",
      });
    }

    if (currentUserId.toString() === userId.toString()) {
      return res.status(400).json({
        success: false,
        message: "You cannot create a conversation with yourself",
      });
    }

    const otherUser = await User.findById(userId);

    if (!otherUser) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Find existing conversation
    let conversation = await Conversation.findOne({
      participants: {
        $all: [currentUserId, userId],
      },
    });

    // Create if it doesn't exist
    if (!conversation) {
      conversation = await Conversation.create({
        participants: [currentUserId, userId],
      });

      console.log("New conversation created:", conversation._id);
    } else {
      console.log("Existing conversation:", conversation._id);
    }

    const populatedConversation = await Conversation.findById(
      conversation._id,
    ).populate("participants", "name username email avatar isOnline");

    return res.status(200).json({
      success: true,
      message: "Conversation ready",
      data: populatedConversation,
    });
  } catch (error) {
    console.error("CREATE CONVERSATION ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create conversation",
      error: error.message,
    });
  }
};

// ==========================================
// GET CONVERSATIONS
// ==========================================

// ==========================================
// GET CONVERSATIONS
// ==========================================

export const getConversations = async (req, res) => {
  try {
    const currentUserId = req.user._id;

    console.log("========== GET CONVERSATIONS ==========");
    console.log("Current user:", currentUserId);

    const conversations = await Conversation.find({
      participants: currentUserId,
    })
      .populate("participants", "name username email avatar isOnline lastSeen")
      .sort({ updatedAt: -1 });

    const result = [];

    for (const conversation of conversations) {
      // --------------------------------------
      // Find the other user
      // --------------------------------------

      const otherUser = conversation.participants.find(
        (participant) =>
          participant._id.toString() !== currentUserId.toString(),
      );

      if (!otherUser) {
        continue;
      }

      // --------------------------------------
      // Get latest message
      // --------------------------------------

      const lastMessage = await Message.findOne({
        conversationId: conversation._id,
      }).sort({ createdAt: -1 });

      // --------------------------------------
      // Count unread messages
      //
      // Only messages RECEIVED by the current
      // user and not seen yet are unread.
      // --------------------------------------

      const unreadCount = await Message.countDocuments({
        conversationId: conversation._id,
        receiver: currentUserId,
        seen: false,
      });

      // --------------------------------------
      // Format last message
      // --------------------------------------

      let lastMessageText = "No messages yet";

      if (lastMessage) {
        switch (lastMessage.messageType) {
          case "voice":
            lastMessageText = "🎤 Voice message";
            break;

          case "video":
            lastMessageText = "📹 Video";
            break;

          case "image":
            lastMessageText = "📷 Image";
            break;

          case "file":
            lastMessageText = "📎 File";
            break;

          default:
            lastMessageText = lastMessage.text || "No messages yet";
        }
      }

      // --------------------------------------
      // Add conversation to result
      // --------------------------------------

      result.push({
        conversationId: conversation._id,
        user: otherUser,

        lastMessage: lastMessageText,

        lastMessageAt: lastMessage?.createdAt || conversation.updatedAt,

        unreadCount,
      });
    }

    console.log("Conversations returned:", JSON.stringify(result, null, 2));

    return res.status(200).json({
      success: true,
      count: result.length,
      data: result,
    });
  } catch (error) {
    console.error("GET CONVERSATIONS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load conversations",
      error: error.message,
    });
  }
};

// ==========================================
// DELETE CONVERSATION
// ==========================================

export const deleteConversation = async (req, res) => {
  try {
    const currentUserId = req.user._id;
    const { conversationId } = req.params;

    console.log("========== DELETE CONVERSATION ==========");
    console.log("Current user:", currentUserId);
    console.log("Conversation:", conversationId);

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        message: "Conversation ID is required",
      });
    }

    const conversation = await Conversation.findOne({
      _id: conversationId,
      participants: currentUserId,
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: "Conversation not found",
      });
    }

    // Delete messages
    await Message.deleteMany({
      conversationId: conversation._id,
    });

    // Delete conversation
    await Conversation.findByIdAndDelete(conversation._id);

    return res.status(200).json({
      success: true,
      message: "Conversation deleted successfully",
    });
  } catch (error) {
    console.error("DELETE CONVERSATION ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete conversation",
      error: error.message,
    });
  }
};
