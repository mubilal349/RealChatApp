import Group from "../models/Group.js";
import GroupMessage from "../models/GroupMessage.js";

// ==========================================
// SEND GROUP MESSAGE
// ==========================================

export const sendGroupMessage = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { text } = req.body;

    const userId = req.user._id;

    if (!text || !text.trim()) {
      return res.status(400).json({
        success: false,
        message: "Message text is required",
      });
    }

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found",
      });
    }

    // Check membership
    const isMember = group.members.some(
      (member) => String(member.user) === String(userId),
    );

    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not a member of this group",
      });
    }

    const message = await GroupMessage.create({
      groupId,
      sender: userId,
      text: text.trim(),
    });

    const populatedMessage = await GroupMessage.findById(message._id).populate(
      "sender",
      "name username email avatar",
    );

    return res.status(201).json({
      success: true,
      message: "Group message sent successfully",
      data: populatedMessage,
    });
  } catch (error) {
    console.error("SEND GROUP MESSAGE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send group message",
      error: error.message,
    });
  }
};

// ==========================================
// GET GROUP MESSAGES
// ==========================================

export const getGroupMessages = async (req, res) => {
  try {
    const { groupId } = req.params;
    const userId = req.user._id;

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found",
      });
    }

    const isMember = group.members.some(
      (member) => String(member.user) === String(userId),
    );

    if (!isMember) {
      return res.status(403).json({
        success: false,
        message: "You are not a member of this group",
      });
    }

    const messages = await GroupMessage.find({
      groupId,
    })
      .sort({ createdAt: 1 })
      .populate("sender", "name username email avatar");

    return res.status(200).json({
      success: true,
      data: messages,
    });
  } catch (error) {
    console.error("GET GROUP MESSAGES ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load group messages",
      error: error.message,
    });
  }
};
