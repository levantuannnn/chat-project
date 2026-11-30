import prisma from "../db/db.user.js";

export async function createConversation(memberUserIds: number[], isGroup = false, name?: string) {
    return prisma.conversation.create({
        data: {
            name,
            isGroup,
            members: {
                create: memberUserIds.map((userId) => ({
                    userId
                }))
            }
        },
        include: {
            members: {
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            name: true,
                            avatar: true
                        }
                    }
                }
            }
        }
    });
}
//ham them nguoi vao phong

export async function addConversationMembers(
    conversationId: number,
    requesterUserId: number,
    memberUserIds: number[]
) {
    return prisma.$transaction(async (tx) => {
        const conversation = await tx.conversation.findFirst({
            where: {
                id: conversationId,
                members: { some: { userId: requesterUserId } }
            },
            select: {
                id: true,
                isGroup: true,
                _count: { select: { members: true } }
            }
        });

        if (!conversation) {
            return { status: "not-found" as const };
        }

        const uniqueMemberIds = Array.from(new Set(memberUserIds))
            .filter(userId => userId !== requesterUserId);
        const existingMembers = await tx.conversationMember.findMany({
            where: {
                conversationId,
                userId: { in: uniqueMemberIds }
            },
            select: { userId: true }
        });
        const existingMemberIds = new Set(existingMembers.map(member => member.userId));
        const newMemberIds = uniqueMemberIds.filter(userId => !existingMemberIds.has(userId));

        for (const userId of newMemberIds) {
            await tx.conversationMember.upsert({
                where: {
                    conversationId_userId: {
                        conversationId,
                        userId
                    }
                },
                update: {},
                create: {
                    conversationId,
                    userId
                }
            });
        }

        const updatedConversation = await tx.conversation.update({
            where: { id: conversationId },
            data: {
                isGroup: conversation.isGroup || conversation._count.members + newMemberIds.length > 2
            },
            include: {
                members: {
                    include: {
                        user: {
                            select: {
                                id: true,
                                email: true,
                                name: true,
                                avatar: true
                            }
                        }
                    }
                }
            }
        });

        return { status: "added" as const, conversation: updatedConversation };
    });
}

export async function getUserConversations(userId: number) {
    return prisma.conversation.findMany({
        where: {
            members: {
                some: { userId }
            }
        },
        include: {
            members: {
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            name: true,
                            avatar: true
                        }
                    }
                }
            },
            messages: {
                orderBy: { createdAt: "desc" },
                take: 1
            }
        },
        orderBy: { updatedAt: "desc" }
    });
}

/**
 * Hàm lưu tin nhắn mới vào cơ sở dữ liệu
 * - Yêu cầu phòng chat đã được tạo trước đó để dùng ID hợp lệ từ database
 * - Lưu nội dung tin nhắn, senderId, conversationId
 * - Tự động cập nhật updatedAt của cuộc trò chuyện để đẩy lên đầu danh sách
 * - Trả về tin nhắn kèm thông tin người gửi (sender) và các reactions
 */
export async function saveMessage(conversationId: number, senderId: number, content: string) {
    return prisma.$transaction(async (tx) => {
        if (!Number.isInteger(conversationId) || conversationId <= 0 || conversationId > 2147483647) {
            throw new Error("conversationId không hợp lệ");
        }

        const conversationExists = await tx.conversation.findUnique({
            where: { id: conversationId }
        });

        if (!conversationExists) {
            throw new Error(`Không tìm thấy cuộc trò chuyện với ID ${conversationId}`);
        }

        // Lưu tin nhắn vào bảng Message
        const message = await tx.message.create({
            data: {
                conversationId,
                senderId,
                content
            },
            include: {
                sender: {
                    select: {
                        id: true,
                        email: true,
                        name: true,
                        avatar: true
                    }
                },
                reactions: {
                    include: {
                        user: {
                            select: {
                                id: true,
                                name: true,
                                email: true,
                                avatar: true
                            }
                        }
                    }
                }
            }
        });

        // Cập nhật updatedAt của cuộc trò chuyện để đẩy lên đầu
        await tx.conversation.update({
            where: { id: conversationId },
            data: { updatedAt: new Date() }
        });

        return message;
    });
}

// Đồng thời export sendMessage để tương thích với các file đang gọi sendMessage
export const sendMessage = saveMessage;
export async function loadMesage(conversationId: number, limit: number = 20, check?: number) {
    const messages = await prisma.message.findMany({
        where: {
            conversationId,
            ...(check ? { id: { lt: check } } : {}) // Nhỏ hơn số check (id < check)
        },
        orderBy: { id: "desc" }, // Sắp xếp giảm dần để lấy 20 tin nhắn ngay liền kề trước mốc check
        take: limit,             // Giới hạn số lượng tin nhắn (LIMIT)
        include: {
            sender: {
                select: {
                    id: true,
                    email: true,
                    name: true,
                    avatar: true
                }
            },
            reactions: {
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            avatar: true
                        }
                    }
                }
            }
        }
    });

    // Đảo ngược lại theo chiều tăng dần để hiển thị theo thứ tự thời gian từ cũ -> mới
    return messages.reverse();
}
export async function getMessages(conversationId: number, take = 50) {
    return prisma.message.findMany({
        where: { conversationId },
        orderBy: { createdAt: "asc" },
        take,
        include: {
            sender: {
                select: {
                    id: true,
                    email: true,
                    name: true,
                    avatar: true
                }
            },
            reactions: {
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            avatar: true
                        }
                    }
                }
            }
        }
    });
}

//phan ghim tin nhan

export async function getPinnedMessages(conversationId: number, userId: number) {
    const conversation = await prisma.conversation.findFirst({
        where: {
            id: conversationId,
            members: { some: { userId } }
        },
        select: { id: true }
    });

    if (!conversation) {
        return null;
    }

    return prisma.message.findMany({
        where: { conversationId, isPinned: true },
        orderBy: { createdAt: "desc" },
        include: {
            sender: {
                select: {
                    id: true,
                    email: true,
                    name: true,
                    avatar: true
                }
            },
            reactions: {
                include: {
                    user: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            avatar: true
                        }
                    }
                }
            }
        }
    });
}

export async function setMessagePinned(
    conversationId: number,
    messageId: number,
    userId: number,
    isPinned: boolean
) {
    return prisma.$transaction(async (tx) => {
        const message = await tx.message.findFirst({
            where: {
                id: messageId,
                conversationId,
                conversation: {
                    is: {
                        members: { some: { userId } }
                    }
                }
            },
            select: { id: true }
        });

        if (!message) {
            return null;
        }

        return tx.message.update({
            where: { id: message.id },
            data: { isPinned },
            include: {
                sender: {
                    select: {
                        id: true,
                        email: true,
                        name: true,
                        avatar: true
                    }
                },
                reactions: {
                    include: {
                        user: {
                            select: {
                                id: true,
                                name: true,
                                email: true,
                                avatar: true
                            }
                        }
                    }
                }
            }
        });
    });
}

/**
 * 1. Thêm hoặc cập nhật Reaction (Thả cảm xúc)
 * Nếu người dùng đã thả cảm xúc cho tin nhắn này trước đó thì sẽ đổi sang emoji mới.
 */
export async function addReaction(messageId: number, userId: number, emoji: string) {
    return prisma.reaction.upsert({
        where: {
            messageId_userId: {
                messageId,
                userId
            }
        },
        update: {
            emoji
        },
        create: {
            messageId,
            userId,
            emoji
        },
        include: {
            user: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    avatar: true
                }
            }
        }
    });
}

/**
 * 2. Lấy danh sách Reaction của 1 tin nhắn (Trả về)
 */
export async function getMessageReactions(messageId: number) {
    return prisma.reaction.findMany({
        where: { messageId },
        include: {
            user: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                    avatar: true
                }
            }
        },
        orderBy: { createdAt: "asc" }
    });
}

/**
 * 3. Thả/Gỡ cảm xúc thông minh kiểu Messenger (Toggle Reaction)
 * - Nếu bấm lại đúng emoji đã thả -> Gỡ bỏ reaction (Delete).
 * - Nếu bấm emoji khác hoặc chưa thả -> Thêm mới hoặc đổi sang emoji đó (Upsert).
 */
export async function toggleReaction(messageId: number, userId: number, emoji: string) {
    const existing = await prisma.reaction.findUnique({
        where: {
            messageId_userId: {
                messageId,
                userId
            }
        }
    });

    if (existing && existing.emoji === emoji) {
        // Gỡ bỏ reaction nếu bấm lại icon cũ
        await prisma.reaction.delete({
            where: {
                messageId_userId: {
                    messageId,
                    userId
                }
            }
        });
        return { action: "removed", messageId, userId, emoji };
    }

    // Thả mới hoặc đổi sang icon khác
    const reaction = await addReaction(messageId, userId, emoji);
    return { action: "added", reaction };
}

/**
 * 4. Xóa cảm xúc của người dùng trên tin nhắn
 */
export async function removeReaction(messageId: number, userId: number) {
    return prisma.reaction.deleteMany({
        where: { messageId, userId }
    });
}

// ==========================================
// QUẢN LÝ LỊCH SỬ CUỘC GỌI (CALL LOGS)
// ==========================================

const callUserSelect = {
    id: true,
    name: true,
    email: true,
    avatar: true
};

export async function createCallLog(params: {
    conversationId: number;
    callerId: number;
    receiverId?: number;
    callType?: "audio" | "video";
    status?: "ringing" | "answered" | "missed" | "rejected" | "ended";
}) {
    const { conversationId, callerId, receiverId, callType = "video", status = "ringing" } = params;
    return prisma.callLog.create({
        data: {
            conversationId,
            callerId,
            receiverId: receiverId ?? null,
            callType,
            status
        },
        include: {
            caller: { select: callUserSelect },
            receiver: { select: callUserSelect }
        }
    });
}

export async function markCallAnswered(callLogId: number) {
    return prisma.callLog.update({
        where: { id: callLogId },
        data: {
            status: "answered",
            startedAt: new Date()
        },
        include: {
            caller: { select: callUserSelect },
            receiver: { select: callUserSelect }
        }
    });
}

export async function finishCallLog(
    callLogId: number,
    finalStatus?: "ended" | "rejected" | "missed"
) {
    const existing = await prisma.callLog.findUnique({
        where: { id: callLogId }
    });
    if (!existing) return null;

    // Nếu đã kết thúc trước đó thì không ghi đè
    if (["ended", "rejected", "missed"].includes(existing.status)) {
        return prisma.callLog.findUnique({
            where: { id: callLogId },
            include: {
                caller: { select: callUserSelect },
                receiver: { select: callUserSelect }
            }
        });
    }

    const endedAt = new Date();
    const resolvedStatus =
        finalStatus ?? (existing.status === "answered" ? "ended" : "missed");

    let duration = 0;
    if (existing.startedAt && resolvedStatus === "ended") {
        duration = Math.max(0, Math.round((endedAt.getTime() - existing.startedAt.getTime()) / 1000));
    }

    return prisma.callLog.update({
        where: { id: callLogId },
        data: {
            status: resolvedStatus,
            endedAt,
            duration
        },
        include: {
            caller: { select: callUserSelect },
            receiver: { select: callUserSelect }
        }
    });
}

export async function getCallHistory(conversationId: number, userId: number, limit = 50) {
    const isMember = await prisma.conversation.findFirst({
        where: {
            id: conversationId,
            members: { some: { userId } }
        },
        select: { id: true }
    });

    if (!isMember) return null;

    return prisma.callLog.findMany({
        where: { conversationId },
        orderBy: { createdAt: "asc" },
        take: limit,
        include: {
            caller: { select: callUserSelect },
            receiver: { select: callUserSelect }
        }
    });
}

