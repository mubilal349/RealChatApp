import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";

import {
  createGroup,
  getGroups,
  addMember,
  addAdmin,
} from "../controllers/groupController.js";

const router = express.Router();

// ==========================================
// CREATE GROUP
// ==========================================

router.post("/", authMiddleware, createGroup);

// ==========================================
// GET MY GROUPS
// ==========================================

router.get("/", authMiddleware, getGroups);

// ==========================================
// ADD MEMBER
// ==========================================

router.post("/:groupId/members", authMiddleware, addMember);

// ==========================================
// MAKE MEMBER ADMIN
// ==========================================

router.put("/:groupId/members/:userId/admin", authMiddleware, addAdmin);

export default router;
