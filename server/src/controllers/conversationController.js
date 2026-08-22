import Conversation from "../models/Conversation.js";
import User from "../models/User.js";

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

export const getConversations = async (req, res) => {
  try {
    const currentUserId = req.user._id;

    console.log("========== GET CONVERSATIONS ==========");
    console.log("Current user:", currentUserId);

    const conversations = await Conversation.find({
      participants: currentUserId,
    })
      .populate("participants", "name username email avatar isOnline")
      .sort({ updatedAt: -1 });

    const result = conversations.map((conversation) => {
      const otherUser = conversation.participants.find(
        (participant) =>
          participant._id.toString() !== currentUserId.toString(),
      );

      return {
        conversationId: conversation._id,
        user: otherUser,
        lastMessage: conversation.lastMessage || "",
        lastMessageAt: conversation.lastMessageAt || null,
        unreadCount: conversation.unreadCount || 0,
      };
    });

    console.log("Conversations returned:", result);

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
