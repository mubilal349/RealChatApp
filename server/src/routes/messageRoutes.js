import express from "express";

import {
  getMessages,
  sendMessage,
  markMessagesAsRead,
  deleteMessage,
} from "../controllers/messageController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/:userId", authMiddleware, getMessages);

router.post("/", authMiddleware, sendMessage);

router.put("/read/:userId", authMiddleware, markMessagesAsRead);

router.delete("/:messageId", authMiddleware, deleteMessage);

export default router;
