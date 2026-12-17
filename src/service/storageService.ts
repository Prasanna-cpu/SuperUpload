import {prisma} from "../db/prisma";
import { Prisma } from "../generated/prisma/client.js";
import {deleteMultipleFromStorage} from "./s3/s3Service";

export const getFolderHierarchyIds = async (folderId : string, ownerId: string) => {
    const descendants = await prisma.folder.findMany({
        where: {
            path: {
                has: folderId
            },
            ownerId: ownerId
        },
        select: {
            id: true
        }
    });

    return [folderId, ...descendants.map((f) => f.id)]
}

export const adjustUserStorage = async (tx : Prisma.TransactionClient, userId : string, deltaBytes : any) => {
    const user = await tx.user.update({
        where: {
            id: userId
        },
        data: {
            storageUsed: {
                increment: deltaBytes
            }
        },
        select: {
            storageUsed: true
        }
    })

    return user ? Number(user.storageUsed) : null

}

export const cleanupShareLinks = async (tx: Prisma.TransactionClient , fileIds : string[] = [], allFolderIds : string[] = []) => {
    if (fileIds.length === 0 && allFolderIds.length === 0) {
        return
    }

    const allIds = [...fileIds, ...allFolderIds]

    if(allIds.length === 0) return

    await tx.shareLink.deleteMany({
        where: {
            resourceId: {
                in: allIds
            }
        }
    })
}

export const softDeleteFolderHierarchy = async(folderId : string, ownerId : string) => {
    const allFolderIds = await getFolderHierarchyIds(folderId, ownerId)
    const now = new Date()

    const files = await prisma.file.findMany({
        where: {
            folderId: {
                in: allFolderIds
            },
            ownerId: ownerId,
            isTrashed: false
        },
        select: {
            id: true
        }
    });

    const fileIds = files.map((f) => f.id)

    await prisma.$transaction(async (tx) => {
        await tx.folder.updateMany({
            where: {
                id: {
                    in: allFolderIds
                },
                ownerId
            },
            data: {
                isTrashed: true,
                trashedAt: now
            }
        });

        if (fileIds.length > 0) {
            await tx.file.updateMany({
                where: {
                    id: {
                        in: fileIds
                    },
                    ownerId
                },
                data: {
                    isTrashed: true,
                    trashedAt: now
                }
            });
        }

        await cleanupShareLinks(tx, fileIds, allFolderIds);
    });
}

export const restoreFolderHierarchy = async (folderId : string, ownerId : string ) => {
    const allFolderIds = await getFolderHierarchyIds(folderId, ownerId)

    await prisma.$transaction(async (tx) => {
        await tx.folder.updateMany({
            where: {
                id: {
                    in: allFolderIds
                },
                ownerId
            },
            data: {
                isTrashed: false,
                trashedAt: null
            }
        });

        await tx.file.updateMany({
            where: {
                folderId: {
                    in: allFolderIds
                },
                ownerId
            },
            data: {
                isTrashed: false,
                trashedAt: null
            }
        });
    });
}

export const permanentDeleteFolderHierarchy = async (folderId: string, ownerId: string)=> {
    const allFolderIds = await getFolderHierarchyIds(folderId, ownerId)
    const files = await prisma.file.findMany({
        where: {
            folderId: {
                in: allFolderIds
            },
            ownerId
        },
        select: {
            id: true,
            s3Key: true,
            size: true
        }
    });

    const s3Keys = files.map((f) => f.s3Key);
    const fileIds = files.map((f) => f.id);

    const totalFreedSize = files.reduce(
        (acc, f) => acc + f.size,
        0n
    );

// Delete objects from S3
    if (s3Keys.length > 0) {
        await deleteMultipleFromStorage(s3Keys);
    }

// Perform database deletions and storage adjustment atomically
    await prisma.$transaction(async (tx) => {

        // Delete file records
        if (fileIds.length > 0) {
            await tx.file.deleteMany({
                where: {
                    id: {
                        in: fileIds
                    },
                    ownerId
                }
            });
        }

        // Delete associated share links
        const allIds = [...fileIds, ...allFolderIds];

        if (allIds.length > 0) {
            await tx.shareLink.deleteMany({
                where: {
                    resourceId: {
                        in: allIds
                    }
                }
            });
        }

        // Delete folder records
        await tx.folder.deleteMany({
            where: {
                id: {
                    in: allFolderIds
                },
                ownerId
            }
        });

        // Adjust user's storage usage
        if (totalFreedSize > 0n) {
            await adjustUserStorage(tx, ownerId, -totalFreedSize);
        }
    });
}