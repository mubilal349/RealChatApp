import express from "express";

import {
  sendGroupMessage,
  getGroupMessages,
} from "../controllers/groupMessageController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/:groupId/messages", authMiddleware, getGroupMessages);

router.post("/:groupId/messages", authMiddleware, sendGroupMessage);

export default router;
