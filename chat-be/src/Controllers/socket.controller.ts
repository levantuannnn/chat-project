import { Server, Socket } from "socket.io";
import { sendMessage, toggleReaction, getMessageReactions } from "../model/model.chat.js";

interface SendMessagePayload {
    conversationId: number;
    senderId: number;
    content: string;
}

interface TypingPayload {
    conversationId: number;
    userName: string;
}

interface ReactionPayload {
    messageId: number;
    conversationId: number;
    userId: number;
    emoji: string;
}

interface CallUserPayload {
    conversationId?: number;
    callerId: number;
    callerName?: string;
    targetUserId?: number;
    callType?: "audio" | "video";
    offer: unknown;
}

interface AcceptCallPayload {
    conversationId?: number;
    callerId: number;
    targetUserId?: number;
    answer: unknown;
}

interface RejectCallPayload {
    conversationId?: number;
    callerId: number;
    targetUserId?: number;
    reason?: string;
}

interface EndCallPayload {
    conversationId?: number;
    fromUserId?: number;
    targetUserId?: number;
}

interface IceCandidatePayload {
    conversationId?: number;
    fromUserId?: number;
    targetUserId?: number;
    candidate: unknown;
}

interface RenegotiatePayload {
    conversationId?: number;
    fromUserId?: number;
    targetUserId?: number;
    offer?: unknown;
    answer?: unknown;
}

let ioInstance: Server | null = null;
const onlineUsers = new Map<number, Set<string>>();

export function getIO(): Server | null {
    return ioInstance;
}

export function isUserOnline(userId: number): boolean {
    const sockets = onlineUsers.get(userId);
    return Boolean(sockets && sockets.size > 0);
}

function relaySignal(
    socket: Socket,
    event: string,
    payload: unknown,
    targetUserId?: number,
    conversationId?: number
) {
    if (targetUserId && ioInstance) {
        ioInstance.to(`user_${targetUserId}`).emit(event, payload);
        return;
    }
    if (conversationId) {
        socket.to(`room_${conversationId}`).emit(event, payload);
    }
}

export function registerSocketHandlers(io: Server) {
    ioInstance = io;

    io.on("connection", (socket: Socket) => {
        console.log(`[Socket.io] Client đã kết nối: ${socket.id}`);

        // 0. Đăng ký userId để nhận tín hiệu cuộc gọi P2P trực tiếp
        socket.on("register_user", (userId: number | string) => {
            const numericUserId = Number(userId);
            if (!Number.isSafeInteger(numericUserId) || numericUserId <= 0) return;

            socket.data.userId = numericUserId;
            socket.join(`user_${numericUserId}`);

            const userSockets = onlineUsers.get(numericUserId) ?? new Set<string>();
            userSockets.add(socket.id);
            onlineUsers.set(numericUserId, userSockets);

            console.log(`[Socket.io] User ${numericUserId} đã đăng ký socket ${socket.id}`);
        });

        // 1. Tham gia phòng trò chuyện (Join room)
        socket.on("join_room", (conversationId: number | string) => {
            const roomName = `room_${conversationId}`;
            socket.join(roomName);
            console.log(`[Socket.io] Socket ${socket.id} đã vào phòng: ${roomName}`);
        });

        // 2. Rời phòng trò chuyện (Leave room)
        socket.on("leave_room", (conversationId: number | string) => {
            const roomName = `room_${conversationId}`;
            socket.leave(roomName);
            console.log(`[Socket.io] Socket ${socket.id} đã rời phòng: ${roomName}`);
        });

        // 3. Xử lý gửi tin nhắn Real-time & lưu vào database
        socket.on("send_message", async (
            payload: SendMessagePayload,
            callback?: (res: { success: boolean; data?: unknown; error?: string }) => void
        ) => {
            try {
                const { conversationId, senderId, content } = payload;
                if (!conversationId || !senderId || !content?.trim()) {
                    if (callback) callback({ success: false, error: "Dữ liệu tin nhắn không hợp lệ" });
                    return;
                }

                // Lưu tin nhắn vào MySQL qua hàm sendMessage trong model.chat
                const savedMessage = await sendMessage(
                    Number(conversationId),
                    Number(senderId),
                    content.trim()
                );

                const roomName = `room_${conversationId}`;

                // Phát tin nhắn đến tất cả thành viên trong phòng trò chuyện đó
                io.to(roomName).emit("receive_message", savedMessage);

                if (callback) {
                    callback({ success: true, data: savedMessage });
                }
            } catch (error) {
                console.error("[Socket.io] Lỗi khi xử lý send_message:", error);
                if (callback) {
                    callback({ success: false, error: "Không thể lưu và gửi tin nhắn" });
                }
            }
        });

        // 4. Sự kiện người dùng đang nhập tin nhắn (Typing indicator)
        socket.on("typing", (payload: TypingPayload) => {
            const roomName = `room_${payload.conversationId}`;
            socket.to(roomName).emit("user_typing", payload);
        });

        // 5. Sự kiện dừng nhập tin nhắn (Stop typing)
        socket.on("stop_typing", (payload: TypingPayload) => {
            const roomName = `room_${payload.conversationId}`;
            socket.to(roomName).emit("user_stop_typing", payload);
        });

        // 6. Xử lý thả cảm xúc (Reaction) Real-time
        socket.on("send_reaction", async (payload: ReactionPayload) => {
            try {
                const { messageId, conversationId, userId, emoji } = payload;
                if (!messageId || !conversationId || !userId || !emoji) return;

                await toggleReaction(Number(messageId), Number(userId), emoji);
                const updatedReactions = await getMessageReactions(Number(messageId));

                const roomName = `room_${conversationId}`;
                io.to(roomName).emit("reaction_updated", {
                    messageId: Number(messageId),
                    conversationId: Number(conversationId),
                    reactions: updatedReactions
                });
            } catch (err) {
                console.error("[Socket.io] Lỗi xử lý reaction:", err);
            }
        });

        // 7. WebRTC P2P Call Signaling
        // 7.1 Gọi cho người dùng khác (gửi SDP offer)
        socket.on("call_user", (
            payload: CallUserPayload,
            callback?: (res: { success: boolean; offline?: boolean; error?: string }) => void
        ) => {
            const { conversationId, callerId, callerName, targetUserId, callType = "video", offer } = payload;
            if (!callerId || !offer || (!targetUserId && !conversationId)) {
                callback?.({ success: false, error: "Thiếu thông tin cuộc gọi P2P" });
                return;
            }

            if (targetUserId && !isUserOnline(Number(targetUserId))) {
                callback?.({ success: false, offline: true, error: "Người dùng hiện không trực tuyến" });
                return;
            }

            relaySignal(
                socket,
                "incoming_call",
                {
                    conversationId,
                    callerId: Number(callerId),
                    callerName: callerName ?? "Người dùng",
                    targetUserId: targetUserId ? Number(targetUserId) : undefined,
                    callType,
                    offer
                },
                targetUserId ? Number(targetUserId) : undefined,
                conversationId
            );

            callback?.({ success: true });
        });

        // 7.2 Chấp nhận cuộc gọi (gửi SDP answer)
        socket.on("accept_call", (payload: AcceptCallPayload) => {
            const { conversationId, callerId, targetUserId, answer } = payload;
            if (!answer || (!callerId && !conversationId)) return;

            relaySignal(
                socket,
                "call_accepted",
                {
                    conversationId,
                    callerId: Number(callerId),
                    targetUserId: targetUserId ? Number(targetUserId) : undefined,
                    answer
                },
                callerId ? Number(callerId) : undefined,
                conversationId
            );
        });

        // 7.3 Từ chối / báo bận cuộc gọi
        socket.on("reject_call", (payload: RejectCallPayload) => {
            const { conversationId, callerId, targetUserId, reason } = payload;
            if (!callerId && !conversationId) return;

            relaySignal(
                socket,
                "call_rejected",
                {
                    conversationId,
                    callerId: Number(callerId),
                    targetUserId: targetUserId ? Number(targetUserId) : undefined,
                    reason: reason ?? "Người nhận đã từ chối cuộc gọi"
                },
                callerId ? Number(callerId) : undefined,
                conversationId
            );
        });

        // 7.4 Kết thúc / hủy cuộc gọi
        socket.on("end_call", (payload: EndCallPayload) => {
            const { conversationId, fromUserId, targetUserId } = payload;
            if (!targetUserId && !conversationId) return;

            relaySignal(
                socket,
                "call_ended",
                {
                    conversationId,
                    fromUserId: fromUserId ? Number(fromUserId) : undefined,
                    targetUserId: targetUserId ? Number(targetUserId) : undefined
                },
                targetUserId ? Number(targetUserId) : undefined,
                conversationId
            );
        });

        // 7.5 Trao đổi ICE Candidate để thiết lập kết nối P2P trực tiếp
        socket.on("ice_candidate", (payload: IceCandidatePayload) => {
            const { conversationId, fromUserId, targetUserId, candidate } = payload;
            if (!candidate || (!targetUserId && !conversationId)) return;

            relaySignal(
                socket,
                "ice_candidate",
                {
                    conversationId,
                    fromUserId: fromUserId ? Number(fromUserId) : undefined,
                    candidate
                },
                targetUserId ? Number(targetUserId) : undefined,
                conversationId
            );
        });

        // 7.6 Renegotiation (khi bật/tắt camera hoặc chia sẻ màn hình giữa cuộc gọi)
        socket.on("webrtc_offer", (payload: RenegotiatePayload) => {
            if (!payload.offer) return;
            relaySignal(socket, "webrtc_offer", payload, payload.targetUserId ? Number(payload.targetUserId) : undefined, payload.conversationId);
        });

        socket.on("webrtc_answer", (payload: RenegotiatePayload) => {
            if (!payload.answer) return;
            relaySignal(socket, "webrtc_answer", payload, payload.targetUserId ? Number(payload.targetUserId) : undefined, payload.conversationId);
        });

        // 8. Ngắt kết nối
        socket.on("disconnect", () => {
            const userId = socket.data.userId as number | undefined;
            if (userId) {
                const userSockets = onlineUsers.get(userId);
                if (userSockets) {
                    userSockets.delete(socket.id);
                    if (userSockets.size === 0) {
                        onlineUsers.delete(userId);
                    }
                }
            }
            console.log(`[Socket.io] Client đã ngắt kết nối: ${socket.id}`);
        });
    });
}
