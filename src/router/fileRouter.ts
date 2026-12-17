import express from "express";
import {protect} from "../middleware/authMiddleware";
import {upload} from "../middleware/uploadMiddleware";
import {getFiles, uploadFiles, restoreFile, renameFile, moveFile, permanentDeleteFile, softDeleteFile, getFilesPreviewUrl} from "../controller/fileController";

const fileRouter = express.Router()
fileRouter.use(protect)

fileRouter.post("/upload", upload.array("files", 10), uploadFiles)
fileRouter.get("/", getFiles)
fileRouter.get("/:id/preview", getFilesPreviewUrl)
fileRouter.patch("/:id/rename", renameFile)
fileRouter.patch("/:id/move", moveFile)
fileRouter.delete("/:id", softDeleteFile)
fileRouter.post("/:id/restore", restoreFile)
fileRouter.delete("/:id/permanent", permanentDeleteFile)

export default fileRouter