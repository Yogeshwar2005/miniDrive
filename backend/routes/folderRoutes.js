import express from "express";
import {
  createFolder,
  getRootFolders,
  getFolderContents,
  renameFolder,
  deleteFolder,
  getFolderTree
} from "../controllers/folderController.js";

import { verifyToken } from "../middleware/auth.js";

const router = express.Router();

router.post("/", verifyToken, createFolder);

router.get("/root", verifyToken, getRootFolders);
router.get("/tree", verifyToken, getFolderTree);
router.get("/:id", verifyToken, getFolderContents);

router.patch("/:id", verifyToken, renameFolder);

router.delete("/:id", verifyToken, deleteFolder);

export default router;
