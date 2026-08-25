import Message from "../models/Message.js";
import { getReceiverSocketId } from "../socket/socket.js";

// ==========================================
// UPLOAD VOICE FILE
// ==========================================

export const uploadVoiceMessage = async (req, res) => {
  try {
    console.log("🎤 Voice upload request");

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Audio file is required",
      });
    }

    console.log("📁 Uploaded file:");
    console.log(req.file);

    const audioUrl = `/uploads/voice/${req.file.filename}`;

    console.log("🔊 Audio URL:", audioUrl);

    return res.status(200).json({
      success: true,
      message: "Audio uploaded successfully",
      audioUrl,
      filename: req.file.filename,
      mimeType: req.file.mimetype,
      size: req.file.size,
    });
  } catch (error) {
    console.error("❌ Voice upload error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to upload audio",
      error: error.message,
    });
  }
};

// ==========================================
// SEND VOICE MESSAGE
// ==========================================

export const sendVoiceMessage = async (req, res) => {
  try {
    const { conversationId, receiver, audioUrl, audioDuration } = req.body;

    console.log("🎤 Voice message request:");
    console.log({
      conversationId,
      receiver,
      audioUrl,
      audioDuration,
    });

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
    // CREATE MESSAGE
    // ==========================================

    const message = await Message.create({
      conversationId,

      sender: req.user._id,

      receiver,

      // Your schema currently requires text.
      // Empty string satisfies the field requirement.
      text: "",

      messageType: "voice",

      audioUrl,

      audioDuration: Number(audioDuration) || 0,

      seen: false,
    });

    // ==========================================
    // POPULATE MESSAGE
    // ==========================================

    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name username email avatar")
      .populate("receiver", "name username email avatar");

    console.log("✅ Voice message saved:", populatedMessage);

    // ==========================================
    // SOCKET.IO
    // ==========================================

    const io = req.app.get("io");

    if (io) {
      const receiverSocketId = getReceiverSocketId(receiver);

      console.log("📡 Receiver socket:", receiverSocketId);

      if (receiverSocketId) {
        io.to(receiverSocketId).emit("receive_message", populatedMessage);

        console.log("📤 Voice message delivered to receiver");
      } else {
        console.log("⚠️ Receiver is offline");
      }
    }

    // ==========================================
    // RESPONSE TO SENDER
    // ==========================================

    return res.status(201).json({
      success: true,
      message: "Voice message sent successfully",
      data: populatedMessage,
    });
  } catch (error) {
    console.error("❌ Send voice message error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to send voice message",
      error: error.message,
    });
  }
};
