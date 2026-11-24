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
    isPinned?: boolean;
    reactions?: ReactionItem[];
}

export interface ConversationItem {
    id: number;
    name: string;
    isGroup: boolean;
    lastMessage: string;
    unreadCount?: number;
    messages: MessageItem[];
    pinnedMessages?: MessageItem[];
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

