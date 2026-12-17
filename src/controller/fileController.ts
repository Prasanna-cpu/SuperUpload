import express from "express";
import {AuthenticatedRequest} from "../interface/AuthenticatedRequest";
import {prisma} from "../db/prisma";
import path from "path";
import {getSignedFileUrl, uploadToStorage} from "../service/s3/s3Service";
import crypto from 'crypto'
import {adjustUserStorage, cleanupShareLinks, permanentDeleteFileRecord} from "../service/storageService";


const SORT_MAP = {
    name_asc: { name: "asc" },
    name_desc: { name: "desc" },
    date_asc: { createdAt: "asc" },
    date_desc: { createdAt: "desc" },
    size_asc: { size: "asc" },
    size_desc: { size: "desc" }
} as const;

export const uploadFiles = async(req : AuthenticatedRequest, res : express.Response) => {
    try{
        if(!req.files?.length){
            return res.status(400).json({
                status: res.statusCode,
                message: "No files uploaded"
            })
        }

        const folderId = req.body.folder_id || req.body.folderId;
        let targetFolderId = null;

        if(folderId && folderId != "root"){
            const folder = await prisma.folder.findUnique({
                where: {
                    id: folderId,
                    ownerId: req.user.id,
                    isTrashed: false
                },
                select: {
                    id: true
                }
            })

            if(!folder){
                return res.status(404).json({
                    status: res.statusCode,
                    message: "Target folder not found"
                })
            }

            targetFolderId = folder.id;
        }

        const totalNewBytes = req.files.reduce((acc:any, f:any)=>acc + f.size, 0)

        if(Number(req.user.storage_used) + totalNewBytes > Number(req.user.storage_limit)){
            const limitGb = (Number(req.user.storage_limit) / (1024 * 1024 * 1024)).toFixed(1);
            return res.status(400).json({ error: `Upload exceeds storage quota limit of ${limitGb} GB.` });
        }

        const createdFiles = await Promise.all(
            req.files.map(async (multerFile : any) => {
                const fileExt = path.extname(multerFile.originalname);
                const randomString = crypto.randomBytes(8).toString("hex");

                const s3Key = `users/${req.user.id}/${Date.now()}_${randomString}${fileExt}`;

                // Upload to Neon Object Storage
                await uploadToStorage(
                    multerFile.buffer,
                    s3Key,
                    multerFile.mimetype
                );

                // Create database record
                const file = await prisma.file.create({
                    data: {
                        name: multerFile.originalname,
                        originalName: multerFile.originalname,
                        mimeType: multerFile.mimetype,
                        size: BigInt(multerFile.size),
                        s3Key,
                        folderId: targetFolderId,
                        ownerId: req.user.id
                    }
                });

                return file;
            })
        );

        const updatedStorage = await prisma.$transaction(async (tx) => {
            return await adjustUserStorage(
                tx,
                req.user.id,
                totalNewBytes
            );
        });

        return res.status(201).json({
            status: res.statusCode,
            message: "Files uploaded successfully",
            files: createdFiles,
            updatedStorage
        });
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Uploading files failed"
        })
    }
}

export const getFiles = async (req : AuthenticatedRequest, res : express.Response) => {
    try{
        const {folder, folder_id, search, sort = "name_asc", page = 1, limit = 50} = req.query

        const pageNum = Math.max(1, parseInt(typeof page === "string" ? page : "1", 10) || 1);
        const limitNum = Math.min(100, Math.max(1, parseInt(typeof limit === "string" ? limit : "50", 10) || 50));
        const offset = (pageNum - 1) * limitNum;
        const sortKey = typeof sort === "string" && Object.prototype.hasOwnProperty.call(SORT_MAP, sort)
            ? sort as keyof typeof SORT_MAP
            : "name_asc";
        const orderBy = SORT_MAP[sortKey];

        const folderValue = folder_id ?? folder;
        const targetFolder = typeof folderValue === "string" ? folderValue : null;
        const targetFolderId = !targetFolder || targetFolder === "null" || targetFolder === "root" ? null : targetFolder;
        const searchTerm = typeof search === "string" ? search.trim() : "";
        const isSearch = Boolean(searchTerm)
        const pattern = `%${searchTerm}%`;

        const whereCondition = {
            ownerId: req.user.id,
            isTrashed: false,
            ...(isSearch
                ? {
                    name: {
                        contains: pattern,
                        mode: "insensitive" as const
                    }
                }
                : {
                    folderId: targetFolderId
                })
        };

        const [rows, total] = await prisma.$transaction(async (tx) => {
            return await Promise.all([
                tx.file.findMany({
                    where: whereCondition,
                    orderBy,
                    take: limitNum,
                    skip: offset
                }),

                tx.file.count({
                    where: whereCondition
                })
            ]);
        });

        return res.status(200).json({
            status: res.statusCode,
            message: "Files fetched successfully",
            files: rows,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                pages: Math.ceil(total / limitNum)
            }
        });
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Fetching files failed"
        })
    }
}

export const getFilesPreviewUrl = async (req : AuthenticatedRequest, res : express.Response) => {
    try{
        const file = await prisma.file.findUnique({
            where : {
                id: req.params.id as string,
                ownerId: req.user.id
            }
        })

        if(!file){
            return res.status(404).json({
                status: res.statusCode,
                message: "File not found"
            })
        }

        const previewUrl = await getSignedFileUrl(file.s3Key)
        return res.status(200).json({
            status: res.statusCode,
            message: "File preview URL fetched successfully",
            previewUrl
        })

    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Fetching file preview URL failed"
        })
    }
}

export const renameFile  = async (req : AuthenticatedRequest, res : express.Response)=> {
    try{
        const {name} = req.body
        if(!name.trim()){
            return res.status(400).json({
                status: res.statusCode,
                message: "Invalid file name"
            })
        }

        const [file] = await prisma.file.updateManyAndReturn({
            where: {
                id: req.params.id as string,
                ownerId: req.user.id,
                isTrashed: false
            },
            data: {
                name: name.trim()
            }
        });

        if(!file){
            return res.status(404).json({
                status: res.statusCode,
                message: "File not found"
            })
        }
        return res.status(200).json({
            status: res.statusCode,
            message: "File renamed successfully",
            file
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Renaming file failed"
        })
    }
}

export const moveFile = async (req : AuthenticatedRequest, res : express.Response) => {

    try{
        const targetFolder = req.body.target_folder ?? req.body.targetFolder;

        if(targetFolder){
            const destFolder = await prisma.folder.findUnique({
                where: {
                    id: targetFolder,
                    ownerId: req.user.id,
                    isTrashed: false
                },
                select: {
                    id: true
                }
            });

            if(!destFolder){
                return res.status(404).json({
                    status: res.statusCode,
                    message: "Target folder not found"
                })
            }
        }

        const [file] = await prisma.file.updateManyAndReturn({
            where: {
                id: req.params.id as string,
                ownerId: req.user.id,
                isTrashed: false
            },
            data: {
                folderId: targetFolder || null
            }
        });

        if(!file){
            return res.status(404).json({
                status: res.statusCode,
                message: "File not found"
            })
        }

        return res.status(200).json({
            status: res.statusCode,
            message: "File moved successfully",
            file
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Moving file failed"
        })
    }

}

export const softDeleteFile = async (req : AuthenticatedRequest, res : express.Response) => {
    try{
        const [file] = await prisma.file.updateManyAndReturn({
            where: {
                id: req.params.id as string,
                ownerId: req.user.id,
                isTrashed: false
            },
            data: {
                isTrashed: true,
                trashedAt: new Date()
            }
        });

        if(!file){
            return res.status(404).json({
                status: res.statusCode,
                message: "File not found"
            })
        }

        await cleanupShareLinks(prisma, [file.id], [])
        return res.status(200).json({
            status: res.statusCode,
            message: "File soft deleted successfully , and moved to trash",
            file
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Soft deleting file failed"
        })
    }
}

export const restoreFile = async (req : AuthenticatedRequest, res : express.Response) => {
    try{
        const [file] = await prisma.file.updateManyAndReturn({
            where: {
                id: req.params.id as string,
                ownerId: req.user.id,
                isTrashed: true
            },
            data: {
                isTrashed: false,
                trashedAt: null
            },
            select: {
                id: true
            }
        });

        if(!file){
            return res.status(404).json({
                status: res.statusCode,
                message: "File not found"
            })
        }
        return res.status(200).json({
            status: res.statusCode,
            message: "File Restored from trash"
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Restoring file failed"
        })
    }
}

export const permanentDeleteFile = async (req: AuthenticatedRequest, res: express.Response) => {
    try{
        const file = await prisma.file.findUnique({
            where : {
                id: req.params.id as string,
                ownerId: req.user.id
            }
        })

        if (!file) {
            return res.status(404).json({
                status: res.statusCode,
                message: "File not found"
            })
        }

        await permanentDeleteFileRecord(file.id, req.user.id)
        return res.status(200).json({
            status: res.statusCode,
            message: "File permanently deleted successfully"
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Permanent deletion of file failed"
        })
    }
}