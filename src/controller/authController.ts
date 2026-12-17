import express from "express";
import {prisma} from "../db/prisma";
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import {AuthenticatedRequest} from "../interface/AuthenticatedRequest";

export const sendTokenResponse = (res : express.Response, userId : any, statusCode = 200, extraData = {}) => {
    const token = jwt.sign({
        id : userId
    }, process.env.JWT_SECRET as string, {
        expiresIn : "7d"
    })

    const isProduction = process.env.NODE_ENV === "production"

    res.cookie("token", token, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax"
    })

    res.status(statusCode).json({
        token , ...extraData
    })

}


export const registerUser = async (req : express.Request, res: express.Response) => {
    try{
        const {name, email, password} = req.body
        if(!name?.trim() || !email?.trim() || !password){
            return res.status(400).json({
                status : res.statusCode,
                message : "Name , Email and Password required"
            })
        }

        const normalizedEmail = (email as string).toLowerCase().trim()
        const existing = await prisma.user.findUnique({
            where : {
                email : normalizedEmail
            },
            select : {
                id : true
            }
        })

        if(existing) {
            return res.status(409).json({
                status : res.statusCode,
                message : "User with this email already exists"
            })
        }

        if((password as string).length < 5){
            return res.status(400).json({
                status : res.statusCode,
                message : "Password length should be min 5"
            })
        }

        const salt = await bcrypt.genSalt(10)
        const hashedPassword = await bcrypt.hash(password, salt)

        const storageLimit = Number(process.env.MAX_STORAGE)

        const user = await prisma.user.create({
            data : {
                name: (name as string).trim(),
                email: normalizedEmail,
                password: hashedPassword,
                storageLimit: BigInt(storageLimit)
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
        })

        return sendTokenResponse(res, user.id, res.statusCode, { user })

    }
    catch (error) {
        console.error("Failed to register user:", error)
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to register user"
        })
    }
}
export default registerUser

export const loginUser = async (req : express.Request, res: express.Response) => {
    try {
        const {email, password} = req.body
        if (!email?.trim() || !password) {
            return res.status(400).json({
                status: res.statusCode,
                message: "Email and Password required"
            })
        }

        const user = await prisma.user.findUnique({
            where: {
                email: (email as string).toLowerCase().trim()
            },
            select: {
                id: true,
                name: true,
                email: true,
                password: true,
                storageUsed: true,
                storageLimit: true,
                createdAt: true,
                updatedAt: true
            }
        })

        if (!user) {
            return res.status(401).json({
                status: 401,
                message: "Invalid credentials"
            })
        }

        const isMatch = await bcrypt.compare(password, user.password)
        if (!isMatch) {
            return res.status(401).json({
                status: res.statusCode,
                message: "Invalid credentials"
            })
        }
        const { password: _password, ...safeUser } = user
        return sendTokenResponse(res, safeUser.id, res.statusCode, { user: safeUser })
    }
    catch (e) {
        console.error("Failed to login user:", e)
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to login user"
        })
    }
}

export const logoutUser = async (req: express.Request, res: express.Response) => {
    try {
        const isProduction = process.env.NODE_ENV === "production"
        res.clearCookie("token", {
            httpOnly: true,
            secure: isProduction,
            sameSite: isProduction ? "none" : "lax"
        })

        return res.status(200).json({
            status: res.statusCode,
            message: "User logged out successfully"
        })
    } catch (error) {
        console.error("Failed to logout user:", error)
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to logout user"
        })
    }
}

export const getMe = async (req : AuthenticatedRequest, res : express.Response) => {
    try{
        const user = req.user
        if (!user) {
            return res.status(401).json({
                status: res.statusCode,
                message: "Unauthorized, please login"
            })
        }
        return res.status(200).json({
            status: res.statusCode,
            user
        })
    }
    catch (e) {
        return res.status(500).json({
            status: res.statusCode,
            message: "Failed to fetch user"
        })
    }
}
