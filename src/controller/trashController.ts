import express from "express";
import {emptyTrashHierarchy} from "../service/storageService";
import {AuthenticatedRequest} from "../interface/AuthenticatedRequest";
import {prisma} from "../db/prisma";

export const clearTrash = async (req: AuthenticatedRequest, res: express.Response) => {
    try{
        await emptyTrashHierarchy(req.user.id)
        return res.status(200).json({
            status: res.statusCode,
            message: "Trash cleared successfully"
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Clearing Trash Failed"
        })
    }
}

export const getTrashContents = async (req: AuthenticatedRequest, res: express.Response) => {
    try{
        const [files, folders] = await prisma.$transaction(async (tx) => {
            return await Promise.all([
                tx.file.findMany({
                    where: {
                        ownerId: req.user.id,
                        isTrashed: true
                    },
                    orderBy: {
                        trashedAt: "desc"
                    }
                }),

                tx.folder.findMany({
                    where: {
                        ownerId: req.user.id,
                        isTrashed: true
                    },
                    orderBy: {
                        trashedAt: "desc"
                    }
                })
            ]);
        });

        return res.status(200).json({
            status: res.statusCode,
            message: "Trash contents fetched successfully",
            files,
            folders
        });
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Fetching Trash Contents Failed"
        })
    }
}