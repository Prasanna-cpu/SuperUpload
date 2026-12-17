
import express, { Request, Response } from "express";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import authRouter from "./router/authRouter";
import folderRouter from "./router/folderRouter";
import fileRouter from "./router/fileRouter";
import trashRouter from "./router/trashRouter";
import shareRouter from "./router/shareRouter";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cookieParser())

app.get("/", (req: Request, res: Response) => {
    res.status(200).json({
        message: "Express + TypeScript API is running!"
    });
});

app.get("/health", (req: Request, res: Response) => {
    res.status(200).json({
        status: "UP"
    });
});

app.use("/api/auth", authRouter)
app.use("/api/folders", folderRouter)
app.use("/api/files", fileRouter)
app.use("/api/trash", trashRouter)
app.use("/api/share", shareRouter)

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});


console.log("Started")