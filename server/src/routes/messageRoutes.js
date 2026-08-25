import express from "express";

import authMiddleware from "../middleware/authMiddleware.js";
import uploadAudio from "../middleware/uploadAudio.js";
import uploadFile from "../middleware/uploadFile.js";

import { uploadChatFile } from "../controllers/fileController.js";

import {
  getMessages,
  sendMessage,
  markMessagesAsRead,
  deleteMessage,
  sendVoiceMessage,
} from "../controllers/messageController.js";

import { uploadVoiceMessage } from "../controllers/voiceController.js";

const router = express.Router();

// ==========================================
// UPLOAD  FILE
// ==========================================
router.post(
  "/upload-file",
  authMiddleware,
  uploadFile.single("file"),
  uploadChatFile,
);

// ==========================================
// UPLOAD VOICE AUDIO FILE
// ==========================================

router.post(
  "/upload-audio",
  authMiddleware,
  uploadAudio.single("audio"),
  uploadVoiceMessage,
);

// ==========================================
// CREATE VOICE MESSAGE
// ==========================================

router.post("/voice", authMiddleware, sendVoiceMessage);

// ==========================================
// GET MESSAGES
// ==========================================

router.get("/:userId", authMiddleware, getMessages);

// ==========================================
// SEND TEXT MESSAGE
// ==========================================

router.post("/", authMiddleware, sendMessage);

// ==========================================
// MARK MESSAGES AS READ
// ==========================================

router.put("/read/:userId", authMiddleware, markMessagesAsRead);

// ==========================================
// DELETE MESSAGE
// ==========================================

router.delete("/:messageId", authMiddleware, deleteMessage);

export default router;
