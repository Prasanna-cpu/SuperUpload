import express from "express";
import {protect} from "../middleware/authMiddleware";
import {createFolder, getFolderDetails, getFolders, renameFolder, moveFolder, softDeleteFolder, permanentDeleteFolder, restoreFolder} from "../controller/folderController";

const folderRouter = express.Router()

folderRouter.use(protect)

folderRouter.post("/", createFolder)
folderRouter.get("/", getFolders)
folderRouter.get("/:id", getFolderDetails)
folderRouter.patch("/:id/rename", renameFolder)
folderRouter.patch("/:id/move", moveFolder)
folderRouter.delete("/:id", softDeleteFolder)
folderRouter.post("/:id/restore", restoreFolder)
folderRouter.delete("/:id/permanent", permanentDeleteFolder)

export default folderRouter

