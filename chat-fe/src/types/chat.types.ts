export interface ReactionItem {
    id?: number;
    userId: number;
    emoji: string;
    user?: {
        id: number;
        name?: string | null;
        email?: string;
        avatar?: string | null;
    };
}

export interface MessageItem {
    id: number;
    sender: string;
    text: string;
    isMe: boolean;
    time: string;
    createdAt?: string;
    isPinned?: boolean;
    reactions?: ReactionItem[];
}

export interface CallLogItem {
    id: number;
    conversationId: number;
    callerId: number;
    receiverId?: number | null;
    callType: "audio" | "video" | string;
    status: "ringing" | "answered" | "missed" | "rejected" | "ended" | string;
    startedAt?: string | null;
    endedAt?: string | null;
    duration: number;
    createdAt: string;
    caller?: {
        id: number;
        name?: string | null;
        email?: string;
        avatar?: string | null;
    };
    receiver?: {
        id: number;
        name?: string | null;
        email?: string;
        avatar?: string | null;
    } | null;
}

export interface ConversationItem {
    id: number;
    name: string;
    isGroup: boolean;
    lastMessage: string;
    unreadCount?: number;
    messages: MessageItem[];
    pinnedMessages?: MessageItem[];
    callLogs?: CallLogItem[];
    memberIds?: number[];
}

export interface UserProfile {
    userId: number;
    email: string;
    isVerified: boolean;
}

export interface ChatUserOption {
    id: number;
    email: string;
    name: string | null;
}

