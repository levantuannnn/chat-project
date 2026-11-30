import type { Request, Response, NextFunction } from "express";
import {
    createConversation as createConvModel,
    //them nguoi dung
    addConversationMembers as addConversationMembersModel,
    getUserConversations as getUserConvsModel,
    getMessages as getMessagesModel,
    getPinnedMessages as getPinnedMessagesModel,
    loadMesage as loadMesageModel,
    saveMessage as saveMessageModel,
    setMessagePinned as setMessagePinnedModel,
    getCallHistory as getCallHistoryModel
} from "../model/model.chat.js";
import { getAvailableUsers as getAvailableUsersModel } from "../model/model.user.js";
import { getIO, isUserOnline } from "./socket.controller.js";

const DEFAULT_ICE_SERVERS = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" }
];

export async function getConversations(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = typeof req.user === "object" && req.user !== null && "userId" in req.user
            ? Number(req.user.userId)
            : Number(req.query.userId);

        if (!userId) {
            return res.status(400).json({ success: false, message: "Thiếu userId" });
        }

        const conversations = await getUserConvsModel(userId);
        return res.status(200).json({ success: true, data: conversations });
    } catch (error) {
        next(error);
    }
}
export async function getMessages(req: Request, res: Response, next: NextFunction) {
    try {
        const conversationId = Number(req.params.id);
        if (!conversationId) {
            return res.status(400).json({ success: false, message: "conversationId không hợp lệ" });
        }

        const check = req.query.check ? Number(req.query.check) : undefined;
        const messages = await loadMesageModel(conversationId, 20, check);
        return res.status(200).json({ success: true, data: messages });
    } catch (error) {
        next(error);
    }
}
export async function getConversationMessages(req: Request, res: Response, next: NextFunction) {
    try {
        const conversationId = Number(req.params.id);
        if (!conversationId) {
            return res.status(400).json({ success: false, message: "conversationId không hợp lệ" });
        }

        const messages = await getMessagesModel(conversationId);
        return res.status(200).json({ success: true, data: messages });
    } catch (error) {
        next(error);
    }
}
//ghim tin nhan

function getAuthenticatedUserId(req: Request): number | undefined {
    const user = req.user;
    if (typeof user !== "object" || user === null || typeof user.userId !== "number") {
        return undefined;
    }
    return user.userId;
}

function isPositiveUserId(value: unknown): value is number {
    return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export async function getAvailableUsers(req: Request, res: Response, next: NextFunction) {
    const userId = getAuthenticatedUserId(req);
    if (!userId) {
        return res.status(401).json({ success: false, message: "Không xác định được người dùng" });
    }

    try {
        const users = await getAvailableUsersModel(userId);
        return res.status(200).json({ success: true, data: users });
    } catch (error) {
        next(error);
    }
}
//ham them nguoi dung

export async function addConversationMembers(req: Request, res: Response, next: NextFunction) {
    const conversationId = Number(req.params.id);
    const requesterUserId = getAuthenticatedUserId(req);
    const { memberIds } = req.body as { memberIds?: unknown };
    const validMemberIds = Array.isArray(memberIds)
        ? memberIds.filter(isPositiveUserId)
        : [];

    if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
        return res.status(400).json({ success: false, message: "conversationId không hợp lệ" });
    }
    if (!requesterUserId) {
        return res.status(401).json({ success: false, message: "Không xác định được người dùng" });
    }
    if (
        !Array.isArray(memberIds) ||
        memberIds.length === 0 ||
        validMemberIds.length !== memberIds.length
    ) {
        return res.status(400).json({ success: false, message: "Danh sách thành viên không hợp lệ" });
    }

    try {
        const result = await addConversationMembersModel(
            conversationId,
            requesterUserId,
            validMemberIds
        );
        if (result.status === "not-found") {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy phòng chat hoặc bạn không phải thành viên"
            });
        }
        return res.status(200).json({ success: true, data: result.conversation });
    } catch (error) {
        next(error);
    }
}

export async function getPinnedMessages(req: Request, res: Response, next: NextFunction) {
    const conversationId = Number(req.params.id);
    const userId = getAuthenticatedUserId(req);
    if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
        return res.status(400).json({ success: false, message: "conversationId không hợp lệ" });
    }
    if (!userId) {
        return res.status(401).json({ success: false, message: "Không xác định được người dùng" });
    }

    try {
        const messages = await getPinnedMessagesModel(conversationId, userId);
        if (!messages) {
            return res.status(404).json({ success: false, message: "Không tìm thấy cuộc trò chuyện" });
        }
        return res.status(200).json({ success: true, data: messages });
    } catch (error) {
        next(error);
    }
}

export async function setMessagePinned(req: Request, res: Response, next: NextFunction) {
    const conversationId = Number(req.params.conversationId);
    const messageId = Number(req.params.messageId);
    const userId = getAuthenticatedUserId(req);
    const { isPinned } = req.body as { isPinned?: unknown };

    if (
        !Number.isSafeInteger(conversationId) || conversationId <= 0 ||
        !Number.isSafeInteger(messageId) || messageId <= 0
    ) {
        return res.status(400).json({ success: false, message: "ID cuộc trò chuyện hoặc tin nhắn không hợp lệ" });
    }
    if (typeof isPinned !== "boolean") {
        return res.status(400).json({ success: false, message: "isPinned phải là true hoặc false" });
    }
    if (!userId) {
        return res.status(401).json({ success: false, message: "Không xác định được người dùng" });
    }

    try {
        const message = await setMessagePinnedModel(conversationId, messageId, userId, isPinned);
        if (!message) {
            return res.status(404).json({ success: false, message: "Không tìm thấy tin nhắn trong cuộc trò chuyện này" });
        }
        return res.status(200).json({ success: true, data: message });
    } catch (error) {
        next(error);
    }
}

export async function addMessage(req: Request, res: Response, next: NextFunction) {
    const { conversationId, senderId, content } = req.body;
    try {
        const message = await saveMessageModel(conversationId, senderId, content);
        return res.status(201).json({ success: true, data: message });
    }
    catch (error) {
        res.json({
            message: `loi ${error}`
        })
    }
}
export async function createConversation(req: Request, res: Response, next: NextFunction) {
    try {
        const userId = getAuthenticatedUserId(req);
        if (!userId) {
            return res.status(401).json({ success: false, message: "Không xác định được người dùng" });
        }

        const { memberIds, isGroup, name } = req.body as {
            memberIds?: unknown;
            isGroup?: unknown;
            name?: unknown;
        };
        const validMemberIds = Array.isArray(memberIds)
            ? memberIds.filter(isPositiveUserId)
            : [];
        if (typeof isGroup !== "boolean") {
            return res.status(400).json({ success: false, message: "isGroup phải là true hoặc false" });
        }
        if (
            !Array.isArray(memberIds) ||
            memberIds.length === 0 ||
            validMemberIds.length !== memberIds.length
        ) {
            return res.status(400).json({ success: false, message: "Danh sách thành viên không hợp lệ" });
        }

        const conversationMembers = Array.from(new Set([...validMemberIds, userId]));
        const isGroupChat = isGroup;
        if ((!isGroupChat && conversationMembers.length !== 2) || (isGroupChat && conversationMembers.length < 2)) {
            return res.status(400).json({
                success: false,
                message: isGroupChat
                    ? "Nhóm chat cần có ít nhất một thành viên khác"
                    : "Cuộc trò chuyện riêng cần chọn đúng một thành viên"
            });
        }

        const conversation = await createConvModel(
            conversationMembers,
            isGroupChat,
            typeof name === "string" ? name.trim() || undefined : undefined
        );
        return res.status(201).json({ success: true, data: conversation });
    } catch (error) {
        next(error);
    }
}

export async function p2pcall(req: Request, res: Response, next: NextFunction) {
    try {
        const callerId = getAuthenticatedUserId(req);
        if (!callerId) {
            return res.status(401).json({ success: false, message: "Không xác định được người dùng" });
        }

        const { targetUserId, conversationId, callType, offer, callerName } = req.body as {
            targetUserId?: unknown;
            conversationId?: unknown;
            callType?: unknown;
            offer?: unknown;
            callerName?: unknown;
        };

        const parsedTargetId = Number(targetUserId);
        if (!isPositiveUserId(parsedTargetId) || parsedTargetId === callerId) {
            return res.status(400).json({ success: false, message: "targetUserId không hợp lệ" });
        }

        const online = isUserOnline(parsedTargetId);
        if (!online) {
            return res.status(409).json({
                success: false,
                online: false,
                message: "Người dùng hiện không trực tuyến"
            });
        }

        const io = getIO();
        if (io && offer) {
            io.to(`user_${parsedTargetId}`).emit("incoming_call", {
                conversationId: conversationId ? Number(conversationId) : undefined,
                callerId,
                callerName: typeof callerName === "string" ? callerName : "Người dùng",
                targetUserId: parsedTargetId,
                callType: callType === "audio" ? "audio" : "video",
                offer
            });
        }

        return res.status(200).json({
            success: true,
            online: true,
            data: {
                targetUserId: parsedTargetId,
                iceServers: DEFAULT_ICE_SERVERS
            }
        });
    } catch (error) {
        next(error);
    }
}

export async function getCallHistory(req: Request, res: Response, next: NextFunction) {
    try {
        const conversationId = Number(req.params.id);
        const userId = getAuthenticatedUserId(req);

        if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
            return res.status(400).json({ success: false, message: "conversationId không hợp lệ" });
        }
        if (!userId) {
            return res.status(401).json({ success: false, message: "Không xác định được người dùng" });
        }

        const calls = await getCallHistoryModel(conversationId, userId);
        if (!calls) {
            return res.status(404).json({ success: false, message: "Không tìm thấy cuộc trò chuyện" });
        }

        return res.status(200).json({ success: true, data: calls });
    } catch (error) {
        next(error);
    }
}

