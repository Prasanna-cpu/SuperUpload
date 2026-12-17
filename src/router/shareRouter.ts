import express from "express"
import {accessShareLink, createShareLink, getUserShareLinks, deleteShareLink} from "../controller/shareController";
import {protect} from "../middleware/authMiddleware";

const shareRouter = express.Router()

// Public link access (anyone with the link)
shareRouter.get("/access/:token", accessShareLink)

// Protected share management endpoints
shareRouter.use(protect)

shareRouter.post("/", createShareLink)
shareRouter.get("/", getUserShareLinks)
shareRouter.delete("/:id", deleteShareLink)

export default shareRouter