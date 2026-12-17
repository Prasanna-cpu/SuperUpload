import express from "express";
import {getTrashContents, clearTrash} from "../controller/trashController";
import {protect} from "../middleware/authMiddleware";

const trashRouter = express.Router()

trashRouter.use(protect);

trashRouter.get("/", getTrashContents)
trashRouter.post("/empty", clearTrash)

export default trashRouter