import express from "express";

import {
  createConversation,
  getConversations,
} from "../controllers/conversationController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/", authMiddleware, createConversation);

router.get("/", authMiddleware, getConversations);

export default router;
