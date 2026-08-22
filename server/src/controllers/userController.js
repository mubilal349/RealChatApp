import User from "../models/User.js";

// ==========================================
// SEARCH USERS
// ==========================================

export const searchUsers = async (req, res) => {
  try {
    console.log("========== SEARCH USERS ==========");

    console.log("Authenticated user:", req.user?._id);

    console.log("Query:", req.query);

    const currentUserId = req.user._id;

    const query = req.query.q?.trim();

    if (!query) {
      return res.status(200).json({
        success: true,
        count: 0,
        data: [],
      });
    }

    const users = await User.find({
      _id: {
        $ne: currentUserId,
      },

      $or: [
        {
          name: {
            $regex: query,
            $options: "i",
          },
        },
        {
          username: {
            $regex: query,
            $options: "i",
          },
        },
        {
          email: {
            $regex: query,
            $options: "i",
          },
        },
      ],
    })
      .select("_id name username email avatar isOnline")
      .limit(20);

    console.log("Users found:", users.length);

    console.log(
      "Users:",
      users.map((user) => ({
        id: user._id,
        name: user.name,
        username: user.username,
        email: user.email,
      })),
    );

    console.log("=================================");

    return res.status(200).json({
      success: true,
      count: users.length,
      data: users,
    });
  } catch (error) {
    console.error("SEARCH USERS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to search users",
      error: error.message,
    });
  }
};
