import express from "express"
import {AuthenticatedRequest} from "../interface/AuthenticatedRequest";
import {prisma} from "../db/prisma";
import {
    permanentDeleteFolderHierarchy,
    restoreFolderHierarchy,
    softDeleteFolderHierarchy
} from "../service/storageService";

export const createFolder = async(req : AuthenticatedRequest, res: express.Response) => {
    try{
        const {name, parent, parent_id} = req.body
        const targetParent = parent_id ?? parent

        if(!name?.trim()){
            return res.status(400).json({
                status : res.statusCode,
                message : "Folder name is needed"
            })
        }

        let folderPath : string[] = []

        if(targetParent){
            const parentFolder = await prisma.folder.findFirst({
                where: {
                    id: targetParent,
                    ownerId: req.user.id,
                    isTrashed: false
                },
                select: {
                    id: true,
                    path: true
                }
            });

            if (!parentFolder){
                return res.status(404).json({
                    status: 404,
                    message: "Parent folder not found"
                })
            }
            folderPath = [...(parentFolder.path || []), parentFolder.id]
        }

        const existing = await prisma.folder.findFirst({
            where: {
                name: name.trim(),
                parentId: targetParent || null,
                ownerId: req.user.id,
                isTrashed: false
            },
            select: {
                id: true
            }
        })

        if(existing){
            return res.status(409).json({
                status: 409,
                message: "Folder with the same name already exists in the target location"
            })
        }

        const folder = await prisma.folder.create({
            data : {
                name: name.trim(),
                parentId: targetParent || null,
                ownerId: req.user.id,
                path: folderPath
            }
        })

        return res.status(201).json({
            status: res.statusCode,
            message: "Folder created successfully",
            folder
        })
    }
    catch (e) {
        return res.status(500).json({
            status: 500,
            message: "Failed to fetch user"
        })
    }
}

export const getFolders = async(req : AuthenticatedRequest, res: express.Response) => {
    try{
        const parent = req.query.parent_id ?? req.query.parent;
        // if (parent !== undefined && typeof parent !== "string") {
        //     return res.status(400).json({
        //         status: 400,
        //         message: "Invalid parent folder id"
        //     })
        // }

        const parentId = !parent || parent === "null" ? null : parent;

        const folders = await prisma.folder.findMany({
            where: {
                ownerId: req.user.id,
                parentId: parentId as string,
                isTrashed: false
            },
            orderBy: {
                name: "asc"
            }
        });

        return res.status(200).json({
            status: res.statusCode,
            message: "Folders fetched successfully",
            folders
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to fetch folders"
        })
    }
}


export const getFolderDetails = async (req : AuthenticatedRequest, res: express.Response) => {
    try{
        const folder = await prisma.folder.findFirst({
            where: {
                id: req.params.id as string,
                ownerId: req.user.id,
                isTrashed: false
            }
        });

        if(!folder){
            return res.status(404).json({
                status: res.statusCode,
                message: "Folder not found"
            })
        }

        const ancestorIds = folder.path || []
        const ancestors = ancestorIds.length > 0
            ? await prisma.folder.findMany({
                where: {
                    id: {
                        in: ancestorIds
                    }
                },
                select: {
                    id: true,
                    name: true
                }
            })
            : [];

        const ancestorMap = new Map(ancestors.map(ancestor => [ancestor.id, ancestor.name]));
        const breadcrumbs = [
            {id: null, name: "My Drive"},
            ...ancestorIds.map((aid)=> ({id: aid, name: ancestorMap.get(aid) ?? ""})),
            {id: folder.id, name: folder.name}
        ];

        return res.status(200).json({
            status: res.statusCode,
            message: "Fetched Folder Details",
            folder,
            breadcrumbs
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to fetch folder details"
        })
    }
}

export const renameFolder = async (req : AuthenticatedRequest, res: express.Response)=> {
    try{
        const {name} = req.body
        if(!name?.trim()){
            return res.status(400).json({
                status: res.statusCode,
                message: "Folder name is needed"
            })
        }

        const [folder] = await prisma.folder.updateManyAndReturn({
            where: {
                id: req.params.id as string,
                ownerId: req.user.id,
                isTrashed: false
            },
            data: {
                name: name.trim()
            }
        });

        if (!folder){
            return res.status(404).json({
                status: res.statusCode,
                message: "Folder not found"
            })
        }

        return res.status(200).json({
            status: res.statusCode,
            message: "Folder renamed successfully",
            folder
        })
    }
    catch (e){
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to fetch folder details"
        })
    }
}

export const moveFolder = async (req : AuthenticatedRequest, res: express.Response) => {
    try{
        const targetParent = req.body.target_parent ?? req.body.targetParent;
        const folderId = req.params.id as string;

        if (targetParent == folderId){
            return res.status(400).json({
                status: res.status,
                message : "Can't move folder into itself"
            })
        }

        const folder = await prisma.folder.findUnique({
            where : {
                id: folderId,
                ownerId: req.user.id,
                isTrashed: false
            }
        })

        if (!folder){
            return res.status(404).json({
                status: res.statusCode,
                message: "Folder not found"
            })
        }

        let newPath : string[] = []

        if(targetParent){
            const targetFolder = await prisma.folder.findUnique({
                where: {
                    id: targetParent,
                    ownerId: req.user.id,
                    isTrashed: false
                }
            });

            if (!targetFolder){
                return res.status(404).json({
                    status: res.statusCode,
                    message: "Target parent folder not found"
                })
            }

            const targetPath = targetFolder.path || []

            if (targetPath.includes(folderId)){
                return res.status(400).json({
                    status: res.statusCode,
                    message: "Cannot move folder into its own subfolder"
                })
            }

            newPath = [...targetPath, targetFolder.id]

            await prisma.folder.update({
                where: {
                    id: folderId
                },
                data: {
                    parentId: targetParent || null,
                    path: newPath
                }
            });

            const descendants = await prisma.folder.findMany({
                where: {
                    path: {
                        has: folderId
                    },
                    ownerId: req.user.id
                },
                select: {
                    id: true,
                    path: true
                }
            });

            if(descendants.length > 0) {
                await Promise.all(
                    descendants.map((desc) => {
                        const folderIndex = desc.path.findIndex((p) => p === folderId);
                        const subPath = folderIndex !== -1 ? desc.path.slice(folderIndex + 1) : [];
                        const updatedPath = [...newPath, folderId, ...subPath];

                        return prisma.folder.update({
                            where: {
                                id: desc.id
                            },
                            data: {
                                path: updatedPath
                            }
                        });
                    })
                )
            }

            const updated = await prisma.folder.findUnique({
                where: {
                    id: folderId
                }
            })

            return res.status(200).json({
                status: res.statusCode,
                message: "Folder moved successfully",
                data: updated
            })

        }
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to move folder"
        })
    }
}

export const softDeleteFolder = async (req : AuthenticatedRequest, res : express.Response)=>  {
    try{
        const folder = await prisma.folder.findUnique({
            where: {
                id: req.params.id as string,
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
                message: "Folder not found"
            })
        }

        await softDeleteFolderHierarchy(folder.id, req.user.id)

        return res.status(200).json({
            status: res.statusCode,
            message: "Folder soft deleted successfully, and moved to thrash"
        })

    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to soft delete folder"
        })
    }
}

export const restoreFolder = async (req : AuthenticatedRequest, res : express.Response) => {
    try{
        const folder = await prisma.folder.findUnique({
            where: {
                id: req.params.id as string,
                ownerId: req.user.id,
                isTrashed: true
            },
            select: {
                id: true
            }
        });

        if(!folder) {
            return res.status(404).json({
                status: res.statusCode,
                message: "Folder not found or not in trash"
            })
        }

        await restoreFolderHierarchy(folder.id, req.user.id)

        return res.status(200).json({
            status: res.statusCode,
            message: "Folder restored successfully"
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to restore folder"
        })
    }
}

export const permanentDeleteFolder = async (req : AuthenticatedRequest, res : express.Response) => {
    try{
        const folder = await prisma.folder.findUnique({
            where: {
                id: req.params.id as string,
                ownerId: req.user.id,
                isTrashed: true
            },
            select: {
                id: true
            }
        });

        if(!folder){
            return res.status(404).json({
                status: res.statusCode,
                message: "Folder Not found"
            })
        }

        await permanentDeleteFolderHierarchy(folder.id, req.user.id)

        return res.status(200).json({
            status: res.statusCode,
            message: "Folder permanently deleted successfully"
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to permanently delete folder"
        })
    }
}
