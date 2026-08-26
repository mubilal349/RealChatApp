import Group from "../models/Group.js";
import User from "../models/User.js";

// ==========================================
// CREATE GROUP
// ==========================================

export const createGroup = async (req, res) => {
  try {
    const { name, description, avatar } = req.body;
    const creatorId = req.user._id;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Group name is required",
      });
    }

    const group = await Group.create({
      name: name.trim(),
      description: description?.trim() || "",
      avatar: avatar || "",
      createdBy: creatorId,
      members: [
        {
          user: creatorId,
          role: "admin",
        },
      ],
    });

    const populatedGroup = await Group.findById(group._id)
      .populate("createdBy", "name username email avatar")
      .populate("members.user", "name username email avatar");

    return res.status(201).json({
      success: true,
      message: "Group created successfully",
      data: populatedGroup,
    });
  } catch (error) {
    console.error("CREATE GROUP ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create group",
      error: error.message,
    });
  }
};

// ==========================================
// GET MY GROUPS
// ==========================================

export const getGroups = async (req, res) => {
  try {
    const userId = req.user._id;

    const groups = await Group.find({
      "members.user": userId,
    })
      .sort({ updatedAt: -1 })
      .populate("createdBy", "name username email avatar")
      .populate("members.user", "name username email avatar");

    return res.status(200).json({
      success: true,
      count: groups.length,
      data: groups,
    });
  } catch (error) {
    console.error("GET GROUPS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load groups",
      error: error.message,
    });
  }
};

// ==========================================
// ADD MEMBER
// ==========================================

export const addMember = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { userId } = req.body;
    const currentUserId = req.user._id;

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found",
      });
    }

    // Check whether current user is an admin
    const currentMember = group.members.find(
      (member) => String(member.user) === String(currentUserId),
    );

    if (!currentMember || currentMember.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only admins can add members",
      });
    }

    // Check user exists
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Check if already a member
    const alreadyMember = group.members.some(
      (member) => String(member.user) === String(userId),
    );

    if (alreadyMember) {
      return res.status(400).json({
        success: false,
        message: "User is already a member",
      });
    }

    // Add user as normal member
    group.members.push({
      user: userId,
      role: "member",
    });

    await group.save();

    const updatedGroup = await Group.findById(groupId)
      .populate("createdBy", "name username email avatar")
      .populate("members.user", "name username email avatar");

    return res.status(200).json({
      success: true,
      message: "Member added successfully",
      data: updatedGroup,
    });
  } catch (error) {
    console.error("ADD MEMBER ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to add member",
      error: error.message,
    });
  }
};

// ==========================================
// PROMOTE MEMBER
// ==========================================

export const promoteMember = async (req, res) => {
  try {
    const { groupId, userId } = req.params;
    const currentUserId = req.user._id;

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found",
      });
    }

    // Find current user's membership
    const currentMember = group.members.find(
      (member) => member.user.toString() === currentUserId.toString(),
    );

    // Only admins can promote
    if (!currentMember || currentMember.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only group admins can promote members",
      });
    }

    const memberToPromote = group.members.find(
      (member) => member.user.toString() === userId.toString(),
    );

    if (!memberToPromote) {
      return res.status(404).json({
        success: false,
        message: "Member not found in this group",
      });
    }

    if (memberToPromote.role === "admin") {
      return res.status(400).json({
        success: false,
        message: "User is already an admin",
      });
    }

    memberToPromote.role = "admin";

    await group.save();

    const updatedGroup = await Group.findById(groupId)
      .populate("createdBy", "name username email avatar")
      .populate("members.user", "name username email avatar");

    return res.status(200).json({
      success: true,
      message: "Member promoted to admin",
      data: updatedGroup,
    });
  } catch (error) {
    console.error("PROMOTE MEMBER ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to promote member",
      error: error.message,
    });
  }
};

// ==========================================
// ADD ADMIN
// ==========================================

export const addAdmin = async (req, res) => {
  try {
    const { groupId, userId } = req.params;
    const currentUserId = req.user._id;

    const group = await Group.findById(groupId);

    if (!group) {
      return res.status(404).json({
        success: false,
        message: "Group not found",
      });
    }

    // Find current user's membership
    const currentMember = group.members.find(
      (member) => member.user.toString() === currentUserId.toString(),
    );

    // Only existing admins can add another admin
    if (!currentMember || currentMember.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Only group admins can add admins",
      });
    }

    // Find target member
    const member = group.members.find(
      (member) => member.user.toString() === userId.toString(),
    );

    if (!member) {
      return res.status(404).json({
        success: false,
        message: "User is not a member of this group",
      });
    }

    // Already admin
    if (member.role === "admin") {
      return res.status(400).json({
        success: false,
        message: "User is already an admin",
      });
    }

    // Promote member
    member.role = "admin";

    await group.save();

    const updatedGroup = await Group.findById(groupId)
      .populate("createdBy", "name username email avatar")
      .populate("members.user", "name username email avatar");

    return res.status(200).json({
      success: true,
      message: "User promoted to admin successfully",
      data: updatedGroup,
    });
  } catch (error) {
    console.error("ADD ADMIN ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to add admin",
      error: error.message,
    });
  }
};
