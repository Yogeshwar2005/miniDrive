import express from "express";
import {
  uploadFile,
  getFiles,
  deleteFile,
  moveFile
} from "../controllers/fileController.js";
import { verifyToken } from "../middleware/auth.js";

const router = express.Router();

router.post("/upload", verifyToken, uploadFile);
router.get("/", verifyToken, getFiles);
router.patch("/:id/move", verifyToken, moveFile);
router.delete("/:id", verifyToken, deleteFile);

export default router;
