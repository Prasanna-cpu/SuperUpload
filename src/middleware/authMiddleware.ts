import jwt from "jsonwebtoken"
import express from "express";
import {prisma} from "../db/prisma";
import {AuthenticatedRequest} from "../interface/AuthenticatedRequest";



export const protect = async (req : AuthenticatedRequest, res : express.Response, next : express.NextFunction) => {
    const token = req.cookies.token
    if(!token) {
        return res.status(401).json({
            message : "Unauthorized , please login"
        })
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as jwt.JwtPayload;
        console.log("Decoded : ", decoded)
        if (!decoded.id) {
            return res.status(401).json({
                message : "Unauthorized , please login"
            });
        }

        const user = await prisma.user.findUnique({
            where: {
                id: decoded.id
            },
            select: {
                id: true,
                name: true,
                email: true,
                storageUsed: true,
                storageLimit: true,
                createdAt: true,
                updatedAt: true
            }
        });

        console.log("Authenticated User ", user)

        if (!user) {
            return res.status(401).json({
                message : "Unauthorized , please login"
            });
        }

        req.user = user;
        next();
    } catch {
        return res.status(401).json({
            message : "Unauthorized , please login"
        });
    }
}