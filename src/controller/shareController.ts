import {AuthenticatedRequest} from "../interface/AuthenticatedRequest";
import express from "express";
import {prisma} from "../db/prisma";
import crypto from "crypto";
import {getSignedFileUrl} from "../service/s3/s3Service";

export const createShareLink = async (req: AuthenticatedRequest, res: express.Response) => {
    try{
        const resourceType = req.body.resource_type ?? req.body.resourceType;
        const resourceId = req.body.resource_id ?? req.body.resourceId;
        const { permission = "download", expires_at, expiresAt } = req.body;

        const targetExpiresAt = expires_at ?? expiresAt

        if(!["file", "folder"].includes(resourceType)){
            return res.status(400).json({
                status: res.statusCode,
                message: "Resource Type must be file or folder"
            })
        }

        const resource =
            resourceType === "file"
                ? await prisma.file.findUnique({
                    where: {
                        id: resourceId,
                        ownerId: req.user.id,
                        isTrashed: false
                    },
                    select: {
                        id: true
                    }
                })
                : await prisma.folder.findUnique({
                    where: {
                        id: resourceId,
                        ownerId: req.user.id,
                        isTrashed: false
                    },
                    select: {
                        id: true
                    }
                });

        if (!resource){
            return res.status(404).json({
                status: res.statusCode,
                message: `${resourceType} not found`
            })
        }

        const existing = await prisma.shareLink.findFirst({
            where: {
                resourceType,
                resourceId: resource.id,
                ownerId: req.user.id
            }
        });

        if (existing && existing.expiresAt && new Date() > new Date(existing.expiresAt)){
            await prisma.shareLink.delete({
                where: {
                    id: existing.id
                }
            })
        }
        else{
            return res.status(200).json({
                "share_link": existing,
                "is_existing": true
            })
        }

        const token = crypto.randomBytes(16).toString("hex");

        const shareLink = await prisma.shareLink.create({
            data: {
                token,
                resourceType,
                resourceId: resource.id,
                ownerId: req.user.id,
                permission,
                expiresAt: targetExpiresAt
                    ? new Date(targetExpiresAt)
                    : null
            }
        });

        return res.status(201).json({
            message: "Share Link created",
            status: res.statusCode,
            share_link: shareLink,
            is_existing: false
        });


    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to create share link"
        })
    }
}

export const getUserShareLinks = async (req: AuthenticatedRequest, res: express.Response) => {
    try{

        const activeShareLinks = await prisma.$transaction(async (tx) => {

            // 1. Fetch share links
            const shareLinks = await tx.shareLink.findMany({
                where: {
                    ownerId: req.user.id
                },
                orderBy: {
                    createdAt: "desc"
                }
            });

            // 2. Separate resource IDs
            const fileIds = shareLinks
                .filter((sl) => sl.resourceType === "file")
                .map((sl) => sl.resourceId);

            const folderIds = shareLinks
                .filter((sl) => sl.resourceType === "folder")
                .map((sl) => sl.resourceId);

            // 3. Fetch active files and their parent folders
            const files = fileIds.length > 0
                ? await tx.file.findMany({
                    where: {
                        id: { in: fileIds },
                        isTrashed: false
                    },
                    select: {
                        id: true,
                        name: true,
                        mimeType: true,
                        size: true,
                        folder: {
                            select: {
                                isTrashed: true
                            }
                        }
                    }
                })
                : [];

            // 4. Fetch active folders
            const folders = folderIds.length > 0
                ? await tx.folder.findMany({
                    where: {
                        id: { in: folderIds },
                        isTrashed: false
                    },
                    select: {
                        id: true,
                        name: true
                    }
                })
                : [];

            // 5. Create lookup maps
            const fileMap = new Map(files.map((f) => [f.id, f]));
            const folderMap = new Map(folders.map((f) => [f.id, f]));

            // 6. Combine share links with their resources
            return shareLinks.flatMap((sl) => {

                if (sl.resourceType === "file") {
                    const file = fileMap.get(sl.resourceId);

                    if (!file || file.folder?.isTrashed) {
                        return [];
                    }

                    return [{
                        ...sl,
                        resource: {
                            id: file.id,
                            name: file.name,
                            mime_type: file.mimeType,
                            size: file.size
                        }
                    }];
                }

                if (sl.resourceType === "folder") {
                    const folder = folderMap.get(sl.resourceId);

                    if (!folder) {
                        return [];
                    }

                    return [{
                        ...sl,
                        resource: {
                            id: folder.id,
                            name: folder.name
                        }
                    }];
                }

                return [];
            });
        });

        return res.status(200).json({
            status: res.statusCode,
            message: "User share links fetched successfully",
            share_links: activeShareLinks
        });

    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to fetch user share links"
        })
    }
}

export const accessShareLink = async (req: AuthenticatedRequest, res: express.Response) => {
    try{
        const { token } = req.params;

        const shareLink = await prisma.shareLink.findUnique({
            where: {
                token: token as string
            }
        });

        if (!shareLink){
            return res.status(404).json({
                status: res.statusCode,
                message: "Share link not found"
            })
        }

        if(shareLink?.expiresAt && new Date() > new Date(shareLink.expiresAt)){
            return res.status(410).json({
                status: res.statusCode,
                message: "This share link has expired."
            });
        }

        // Increment access count
        await prisma.shareLink.update({
            where: { id: shareLink.id },
            data: {
                accessCount: { increment: 1 }
            }
        });

// Fetch owner info
        const owner = await prisma.user.findUnique({
            where: { id: shareLink.ownerId },
            select: {
                id: true,
                name: true,
                email: true
            }
        });

        if(shareLink.resourceType === "file"){
            const file = await prisma.file.findUnique({
                where: {
                    id: shareLink.resourceId
                }
            });

            if(!file || file.isTrashed){
                return res.status(404).json({
                    status: res.statusCode,
                    message: "The file associated with this share link is not available."
                });
            }

            if(file.folderId){
                const parentFolder = await prisma.folder.findUnique({
                    where: {
                        id: file.folderId
                    },
                    select: {
                        isTrashed: true
                    }
                });

                if(!parentFolder || parentFolder.isTrashed){
                    return res.status(404).json({
                        status: res.statusCode,
                        message: "File is no longer available"
                    })
                }

                const downloadUrl = await getSignedFileUrl(file.s3Key)
                return res.status(200).json({
                    status: res.statusCode,
                    message: "Share Link of File accessed",
                    resource_type: "file",
                    file,
                    url: downloadUrl,
                    permission: shareLink.permission,
                    owner,
                })
            }
        }

        const folder = await prisma.folder.findUnique({
            where: {
                id: shareLink.resourceId
            }
        });

        if(!folder || folder.isTrashed){
            return res.status(404).json({
                status: res.statusCode,
                message: "The folder associated with this share link is not available."
            });
        }

        const [subfolders, files] = await prisma.$transaction(async (tx) =>
            Promise.all([
                tx.folder.findMany({
                    where: {
                        parentId: folder.id,
                        isTrashed: false
                    },
                    select: {
                        id: true,
                        name: true,
                        parentId: true,
                        createdAt: true
                    }
                }),

                tx.file.findMany({
                    where: {
                        folderId: folder.id,
                        isTrashed: false
                    }
                })
            ])
        );

        const filesWithUrls =  await Promise.all(
            files.map(async (f)=>({
                ...f,
                url: await getSignedFileUrl(f.s3Key)
            }))
        );

        return res.status(200).json({
            status: res.statusCode,
            message: "Share Link of Folder accessed",
            resource_type: "folder",
            folder,
            subfolders,
            files: filesWithUrls,
            permission: shareLink.permission,
            owner,
        })


    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to access share link"
        })
    }
}

export const deleteShareLink = async (req: AuthenticatedRequest, res: express.Response) => {
    try{
        const { count } = await prisma.shareLink.deleteMany({
            where: {
                id: req.params.id as string,
                ownerId: req.user.id
            }
        })

        if (count === 0) {
            return res.status(404).json({
                status: res.statusCode,
                message: "Share link not found"
            })
        }

        return res.status(200).json({
            status: res.statusCode,
            message: "Share link deleted successfully"
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to delete share link"
        })
    }
}