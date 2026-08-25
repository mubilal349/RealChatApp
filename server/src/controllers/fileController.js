import Message from "../models/Message.js";

export const uploadChatFile = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "No file uploaded",
      });
    }

    const { conversationId, receiver, messageType } = req.body;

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

    const fileUrl = `/uploads/${req.file.filename}`;

    const messageData = {
      conversationId,
      sender: req.user._id,
      receiver,
      messageType: messageType || "file",

      text: "",

      fileUrl,
      fileName: req.file.originalname,
      fileType: req.file.mimetype,
      fileSize: req.file.size,
    };

    // Video
    if (messageType === "video") {
      messageData.videoUrl = fileUrl;

      messageData.fileUrl = null;
    }

    const message = await Message.create(messageData);

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name username email avatar")
      .populate("receiver", "name username email avatar");

    return res.status(201).json({
      success: true,
      message: "File sent successfully",
      data: populatedMessage,
    });
  } catch (error) {
    console.error("Upload chat file error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send file",
      error: error.message,
    });
  }
};
