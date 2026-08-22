import express from "express";

import {
  createConversation,
  getConversations,
  deleteConversation,
} from "../controllers/conversationController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

// Create conversation
router.post("/", authMiddleware, createConversation);

// Get conversations
router.get("/", authMiddleware, getConversations);

// Delete conversation
router.delete("/:conversationId", authMiddleware, deleteConversation);

export default router;
