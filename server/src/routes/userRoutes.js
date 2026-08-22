import express from "express";

import {
  searchUsers,
  updateProfile,
  changePassword,
  deleteAccount,
} from "../controllers/userController.js";

import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/search", authMiddleware, searchUsers);

router.put("/profile", authMiddleware, updateProfile);

router.put("/change-password", authMiddleware, changePassword);

router.delete("/me", authMiddleware, deleteAccount);

export default router;
