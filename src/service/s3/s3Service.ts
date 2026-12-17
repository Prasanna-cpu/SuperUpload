import {GetObjectCommand, PutObjectCommand, DeleteObjectCommand, DeleteObjectsCommand, ListObjectVersionsCommand} from "@aws-sdk/client-s3"
import {BUCKET_NAME, client} from "../../aws/s3/s3";
import {getSignedUrl} from "@aws-sdk/s3-request-presigner";


export const uploadToStorage = async (fileBuffer : any, key : any, mimeType: any) => {
    const command = new PutObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key,
        Body: fileBuffer,
        ContentType: mimeType
    })

    await client.send(command)
    return {
        s3Key: key
    }
}

export const getSignedFileUrl = async (key : any) => {
    const command = new GetObjectCommand({
        Bucket: BUCKET_NAME,
        Key: key
    })
    return await getSignedUrl(client, command, {expiresIn : 360000})
}

export const deleteFromStorage = async (key : any) => {
    if (!key) return;
    try {
        const {Versions = [], DeleteMarkers = []} = await client.send(
            new ListObjectVersionsCommand({Bucket: BUCKET_NAME, Prefix: key})
        );

        const Objects = [...Versions, ...DeleteMarkers].filter((v)=> v.Key === key).map(({Key, VersionId})=> ({Key, VersionId}));

        if (Objects.length > 0){
            await client.send(new DeleteObjectsCommand({Bucket: BUCKET_NAME, Delete: { Objects }}));
        }
        else{
            await client.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: key }))
        }
    }
    catch (err) {
        try {
            await client.send(new DeleteObjectCommand({ Bucket: BUCKET_NAME, Key: key }));
        }
        catch (e) {
            console.error("[Storage Delete Error]:", (e as Error).message);
            throw e;
        }
    }
}

export const deleteMultipleFromStorage = async (keys : any) => {
    if(!keys?.length) return
    await Promise.all(keys.map(deleteFromStorage))
}