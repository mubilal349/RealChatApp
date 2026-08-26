import mongoose from "mongoose";

const messageSchema = new mongoose.Schema(
  {
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },

    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    receiver: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    text: {
      type: String,
      default: "",
      trim: true,
    },

    messageType: {
      type: String,
      enum: ["text", "voice", "video", "image", "file"],
      default: "text",
    },

    // Voice
    audioUrl: {
      type: String,
      default: null,
    },

    audioDuration: {
      type: Number,
      default: 0,
    },

    // Video
    videoUrl: {
      type: String,
      default: null,
    },

    videoDuration: {
      type: Number,
      default: 0,
    },

    // Files / Documents
    fileUrl: {
      type: String,
      default: null,
    },

    fileName: {
      type: String,
      default: null,
    },

    fileType: {
      type: String,
      default: null,
    },

    fileSize: {
      type: Number,
      default: 0,
    },

    seen: {
      type: Boolean,
      default: false,
    },

    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Group",
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

export default mongoose.model("Message", messageSchema);
