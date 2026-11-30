import { useEffect, useReducer, useRef, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { io, type Socket } from "socket.io-client";
import type { CallLogItem, ChatUserOption, ConversationItem, MessageItem, ReactionItem } from "../types/chat.types.js";
import { chatReducer, initialChatState } from "./chatReducer.js";

interface ApiMessage {
    id: number;
    senderId: number;
    content: string;
    createdAt: string;
    isPinned?: boolean;
    sender?: { name?: string | null; email?: string };
    reactions?: ReactionItem[];
}

function toMessageItem(message: ApiMessage, currentUserId: number): MessageItem {
    return {
        id: message.id,
        sender: Number(message.senderId) === currentUserId
            ? "Tôi"
            : message.sender?.name || message.sender?.email || "Người dùng",
        text: message.content,
        isMe: Number(message.senderId) === currentUserId,
        time: new Date(message.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit"
        }),
        createdAt: message.createdAt,
        isPinned: message.isPinned ?? false,
        reactions: message.reactions || []
    };
}

export default function useChat() {
    const navigate = useNavigate();
    const [state, dispatch] = useReducer(chatReducer, initialChatState);

    // Socket Refs
    const socketRef = useRef<Socket | null>(null);
    const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
    const messagesEndRef = useRef<HTMLDivElement | null>(null);

    const activeConversation =
        state.conversations.find(c => c.id === state.activeConversationId) ??
        state.conversations[0] ?? {
            id: 0,
            name: "Chưa có cuộc trò chuyện",
            isGroup: false,
            lastMessage: "",
            messages: []
        };

    // 1. Tự động cuộn xuống cuối tin nhắn mới
    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [activeConversation?.messages]);

    // 2. Load the signed-in user and their conversations from the API.
    useEffect(() => {
        async function fetchUserData() {
            try {
                const profileResponse = await fetch("/auth/checks", {
                    method: "GET",
                    credentials: "same-origin"
                });
                const profile = await profileResponse.json();
                if (!profileResponse.ok || !profile.success || !profile.user) {
                    throw new Error(profile.message || "Không thể xác thực người dùng.");
                }

                const userId = Number(profile.user.userId || profile.user.id);
                dispatch({
                    type: "SET_USER_PROFILE",
                    payload: {
                        currentUserId: Number.isFinite(userId) ? userId : undefined,
                        userEmail: profile.user.email,
                        isVerified:
                            typeof profile.user.isVerified === "boolean"
                                ? profile.user.isVerified
                                : undefined
                    }
                });

                const conversationsResponse = await fetch("/chat/conversations", {
                    method: "GET",
                    credentials: "same-origin"
                });
                const conversationsData = await conversationsResponse.json();
                if (
                    !conversationsResponse.ok ||
                    !conversationsData.success ||
                    !Array.isArray(conversationsData.data)
                ) {
                    throw new Error(conversationsData.message || "Không thể tải danh sách cuộc trò chuyện.");
                }

                dispatch({
                    type: "SET_CONVERSATIONS",
                    payload: conversationsData.data.map((conversation: {
                        id: number;
                        name?: string | null;
                        isGroup: boolean;
                        members?: Array<{
                            userId: number;
                            user?: { name?: string | null; email?: string };
                        }>;
                        messages?: Array<{ content: string }>;
                    }) => {
                        const otherMember = conversation.members?.find(
                            member => Number(member.userId) !== userId
                        );

                        return {
                            id: Number(conversation.id),
                            name: conversation.isGroup
                                ? conversation.name || "Nhóm chat"
                                : otherMember?.user?.name ||
                                otherMember?.user?.email ||
                                conversation.name ||
                                "Cuộc trò chuyện",
                            isGroup: conversation.isGroup,
                            lastMessage: conversation.messages?.[0]?.content || "",
                            messages: [],
                            memberIds: conversation.members?.map(member => Number(member.userId)) || []
                        };
                    })
                });

                const usersResponse = await fetch("/chat/users", {
                    method: "GET",
                    credentials: "same-origin"
                });
                const usersData = await usersResponse.json();
                if (!usersResponse.ok || !usersData.success || !Array.isArray(usersData.data)) {
                    throw new Error(usersData.message || "Không thể tải danh sách tài khoản.");
                }

                dispatch({
                    type: "SET_AVAILABLE_USERS",
                    payload: usersData.data.map((user: ChatUserOption) => ({
                        id: Number(user.id),
                        email: user.email,
                        name: user.name
                    }))
                });
            } catch (err) {
                console.error("Không thể tải dữ liệu người dùng và cuộc trò chuyện:", err);
            }
        }
        fetchUserData();
    }, []);

    // 3. Kết nối Socket.IO Real-time
    useEffect(() => {
        const socket = io({
            withCredentials: true,
            transports: ["websocket", "polling"],
            reconnectionAttempts: 10,
            reconnectionDelay: 1000
        });
        socketRef.current = socket;

        socket.on("connect", () => {
            dispatch({ type: "SET_CONNECTED", payload: true });
            socket.emit("join_room", state.activeConversationId);
        });

        socket.on("disconnect", () => {
            dispatch({ type: "SET_CONNECTED", payload: false });
        });

        // Lắng nghe tin nhắn mới
        socket.on("receive_message", (message: {
            id?: number;
            conversationId: number;
            senderId: number;
            content: string;
            createdAt?: string;
            sender?: { name?: string; email?: string };
        }) => {
            const convId = Number(message.conversationId);
            const isMe = Number(message.senderId) === state.currentUserId;
            const senderName = isMe ? "Tôi" : (message.sender?.name || message.sender?.email || "Người dùng");

            const newMsgItem: MessageItem = {
                id: message.id || Date.now(),
                sender: senderName,
                text: message.content,
                isMe,
                time: new Date(message.createdAt || Date.now()).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                createdAt: message.createdAt || new Date().toISOString(),
                reactions: []
            };

            dispatch({
                type: "RECEIVE_MESSAGE",
                payload: {
                    conversationId: convId,
                    message: newMsgItem
                }
            });
        });

        // Lắng nghe trạng thái đang gõ (typing)
        socket.on("user_typing", (data: { conversationId: number; userName: string }) => {
            if (Number(data.conversationId) === state.activeConversationId) {
                dispatch({ type: "SET_TYPING_USER", payload: data.userName });
            }
        });

        socket.on("user_stop_typing", (data: { conversationId: number }) => {
            if (Number(data.conversationId) === state.activeConversationId) {
                dispatch({ type: "SET_TYPING_USER", payload: null });
            }
        });

        // Lắng nghe cập nhật cảm xúc (Reaction) Real-time
        socket.on("reaction_updated", (data: {
            messageId: number;
            conversationId: number;
            reactions: Array<{ id?: number; userId: number; emoji: string }>;
        }) => {
            dispatch({
                type: "UPDATE_REACTIONS",
                payload: {
                    conversationId: Number(data.conversationId),
                    messageId: Number(data.messageId),
                    reactions: data.reactions
                }
            });
        });

        // Lắng nghe nhật ký cuộc gọi mới (CallLog)
        socket.on("call_logged", (log: CallLogItem) => {
            dispatch({ type: "ADD_CALL_LOG", payload: log });
        });

        return () => {
            socket.disconnect();
        };
    }, [state.currentUserId, state.activeConversationId]);

    // 4. Load saved messages when entering a conversation.
    useEffect(() => {
        async function fetchRoomMessages() {
            try {
                const res = await fetch(`/chat/conversations/${state.activeConversationId}/messages`, {
                    method: "GET",
                    credentials: "same-origin"
                });
                if (!res.ok) {
                    throw new Error(`Tải lịch sử tin nhắn thất bại (HTTP ${res.status}).`);
                }
                const data = await res.json();

                if (data.success && Array.isArray(data.data)) {
                    const formattedMessages: MessageItem[] = data.data.map((msg: ApiMessage) =>
                        toMessageItem(msg, state.currentUserId)
                    );

                    dispatch({
                        type: "SET_ROOM_MESSAGES",
                        payload: {
                            conversationId: state.activeConversationId,
                            messages: formattedMessages
                        }
                    });
                }
            } catch (error) {
                console.error("Lỗi khi tải lịch sử tin nhắn:", error);
            }
        }

        if (state.activeConversationId > 0) {
            fetchRoomMessages();
        }
    }, [state.activeConversationId, state.currentUserId]);

    useEffect(() => {
        async function fetchPinnedMessages() {
            try {
                const response = await fetch(
                    `/chat/conversations/${state.activeConversationId}/pinned-messages`,
                    { credentials: "same-origin" }
                );
                const result = await response.json();
                if (!response.ok || !result.success || !Array.isArray(result.data)) {
                    throw new Error(result.message || `Tải tin nhắn đã ghim thất bại (HTTP ${response.status}).`);
                }

                dispatch({
                    type: "SET_PINNED_MESSAGES",
                    payload: {
                        conversationId: state.activeConversationId,
                        messages: result.data.map((message: ApiMessage) =>
                            toMessageItem(message, state.currentUserId)
                        )
                    }
                });
            } catch (error) {
                console.error("Lỗi khi tải tin nhắn đã ghim:", error);
            }
        }

        if (state.activeConversationId > 0) {
            fetchPinnedMessages();
        }
    }, [state.activeConversationId, state.currentUserId]);

    useEffect(() => {
        async function fetchCallLogs() {
            try {
                const response = await fetch(
                    `/chat/conversations/${state.activeConversationId}/calls`,
                    { credentials: "same-origin" }
                );
                const result = await response.json();
                if (!response.ok || !result.success || !Array.isArray(result.data)) {
                    return;
                }

                dispatch({
                    type: "SET_CALL_LOGS",
                    payload: {
                        conversationId: state.activeConversationId,
                        callLogs: result.data as CallLogItem[]
                    }
                });
            } catch (error) {
                console.error("Lỗi khi tải lịch sử cuộc gọi:", error);
            }
        }

        if (state.activeConversationId > 0) {
            fetchCallLogs();
        }
    }, [state.activeConversationId]);

    // 5. Chọn phòng chat khác
    function handleSelectConversation(id: number) {
        if (socketRef.current && socketRef.current.connected) {
            socketRef.current.emit("leave_room", state.activeConversationId);
            socketRef.current.emit("join_room", id);
        }
        dispatch({ type: "SELECT_CONVERSATION", payload: id });
    }

    // 6. Xử lý gõ phím
    function handleInputChange(e: ChangeEvent<HTMLInputElement>) {
        dispatch({ type: "SET_INPUT_MESSAGE", payload: e.target.value });

        if (socketRef.current && socketRef.current.connected) {
            const displayName = state.userEmail.split("@")[0] || "Người dùng";
            socketRef.current.emit("typing", {
                conversationId: activeConversation.id,
                userName: displayName
            });

            if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
            typingTimeoutRef.current = setTimeout(() => {
                socketRef.current?.emit("stop_typing", {
                    conversationId: activeConversation.id,
                    userName: displayName
                });
            }, 1800);
        }
    }

    // 7. Gửi tin nhắn Real-time
    function handleSendMessage(e: FormEvent) {
        e.preventDefault();
        const content = state.inputMessage.trim();
        if (!content || !activeConversation.id) return;

        dispatch({ type: "SET_INPUT_MESSAGE", payload: "" });
        const displayName = state.userEmail.split("@")[0] || "Người dùng";

        if (socketRef.current && socketRef.current.connected) {
            socketRef.current.emit("stop_typing", {
                conversationId: activeConversation.id,
                userName: displayName
            });

            socketRef.current.emit("send_message", {
                conversationId: activeConversation.id,
                senderId: state.currentUserId,
                content
            });
        } else {
            // Fallback khi mất kết nối socket
            const fallbackMsg: MessageItem = {
                id: Date.now(),
                sender: "Tôi",
                text: content,
                isMe: true,
                time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
            };
            dispatch({
                type: "ADD_FALLBACK_MESSAGE",
                payload: {
                    conversationId: activeConversation.id,
                    message: fallbackMsg
                }
            });
        }
    }

    // 8. Tạo phòng chat mới
    async function handleCreateConversation(e: FormEvent) {
        e.preventDefault();
        const trimmedName = state.newChatName.trim();
        const selectedMemberIds = state.selectedMemberIds.filter(
            userId => userId !== state.currentUserId
        );
        if (
            !selectedMemberIds.length ||
            (!state.isNewGroup && selectedMemberIds.length !== 1) ||
            (state.isNewGroup && !trimmedName)
        ) {
            console.error("Hãy chọn thành viên hợp lệ và nhập tên nhóm nếu tạo nhóm.");
            return;
        }

        if (!Number.isSafeInteger(state.currentUserId) || state.currentUserId <= 0) {
            console.error("Không thể tạo cuộc trò chuyện: chưa có ID người dùng hợp lệ.");
            return;
        }

        try {
            const response = await fetch("/chat/conversations", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                credentials: "same-origin",
                body: JSON.stringify({
                    memberIds: [state.currentUserId, ...selectedMemberIds],
                    isGroup: state.isNewGroup,
                    name: state.isNewGroup ? trimmedName : undefined
                })
            });
            const result = await response.json();
            if (!response.ok || !result.success || !result.data) {
                throw new Error(result.message || `Tạo cuộc trò chuyện thất bại (HTTP ${response.status}).`);
            }

            const conversationId = Number(result.data.id);
            if (!Number.isSafeInteger(conversationId) || conversationId <= 0) {
                throw new Error("Máy chủ trả về ID cuộc trò chuyện không hợp lệ.");
            }

            const selectedUser = state.availableUsers.find(
                user => user.id === selectedMemberIds[0]
            );
            const newConv: ConversationItem = {
                id: conversationId,
                name: state.isNewGroup
                    ? trimmedName
                    : selectedUser?.name ||
                    selectedUser?.email ||
                    "Cuộc trò chuyện",
                isGroup: state.isNewGroup,
                lastMessage: "",
                messages: [],
                memberIds: [state.currentUserId, ...selectedMemberIds]
            };
            dispatch({ type: "CREATE_CONVERSATION", payload: newConv });
        } catch (error) {
            console.error("Không thể tạo cuộc trò chuyện:", error);
        }
    }

    // 9. Đăng xuất
    async function handleLogout() {
        try {
            await fetch("/auth/logouts", {
                method: "POST",
                credentials: "same-origin"
            });
        } catch (error) {
            console.error("Lỗi khi đăng xuất:", error);
        } finally {
            navigate("/main");
        }
    }

    // 10. Thả / Gỡ cảm xúc (Reaction)
    function handleReactMessage(messageId: number, emoji: string) {
        if (socketRef.current && socketRef.current.connected) {
            socketRef.current.emit("send_reaction", {
                messageId,
                conversationId: activeConversation.id,
                userId: state.currentUserId,
                emoji
            });
        }
    }

    async function handleTogglePinMessage(messageId: number, isPinned: boolean): Promise<string | null> {
        if (!activeConversation.id) return "Vui lòng chọn một phòng chat trước.";

        try {
            const response = await fetch(
                `/chat/conversations/${activeConversation.id}/messages/${messageId}/pin`,
                {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({ isPinned })
                }
            );
            const result = await response.json();
            if (!response.ok || !result.success || !result.data) {
                throw new Error(result.message || `Cập nhật ghim thất bại (HTTP ${response.status}).`);
            }

            dispatch({
                type: "SET_MESSAGE_PINNED",
                payload: {
                    conversationId: activeConversation.id,
                    message: toMessageItem(result.data as ApiMessage, state.currentUserId)
                }
            });
            return null;
        } catch (error) {
            console.error("Không thể cập nhật trạng thái ghim tin nhắn:", error);
            return error instanceof Error ? error.message : "Lỗi không xác định.";
        }
    }

    async function handleAddMembers(memberIds: number[]): Promise<string | null> {
        if (!activeConversation.id) {
            return "Vui lòng chọn một phòng chat trước.";
        }

        try {
            const response = await fetch(
                `/chat/conversations/${activeConversation.id}/members`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({ memberIds })
                }
            );
            const result = await response.json();
            if (!response.ok || !result.success || !Array.isArray(result.data?.members)) {
                throw new Error(result.message || `Thêm thành viên thất bại (HTTP ${response.status}).`);
            }

            dispatch({
                type: "UPDATE_CONVERSATION_MEMBERS",
                payload: {
                    conversationId: activeConversation.id,
                    memberIds: result.data.members.map((member: { userId: number }) =>
                        Number(member.userId)
                    ),
                    isGroup: Boolean(result.data.isGroup),
                    name: result.data.isGroup
                        ? result.data.name || "Nhóm chat"
                        : activeConversation.name
                }
            });
            dispatch({ type: "SET_SHOW_ADD_MEMBERS_MODAL", payload: false });
            return null;
        } catch (error) {
            console.error("Không thể thêm thành viên vào phòng chat:", error);
            return error instanceof Error ? error.message : "Không thể thêm thành viên.";
        }
    }

    // 11. Chèn Emoji vào ô nhập tin nhắn
    function handleInsertEmoji(emoji: string) {
        dispatch({ type: "APPEND_INPUT_MESSAGE", payload: emoji });
    }

    // Helpers cập nhật state nhỏ tương thích component con
    const setIsMobileSidebarOpen = (val: boolean | ((prev: boolean) => boolean)) =>
        dispatch({ type: "SET_MOBILE_SIDEBAR", payload: val });

    const setSearchTerm = (term: string) =>
        dispatch({ type: "SET_SEARCH_TERM", payload: term });

    const setShowNewChatModal = (show: boolean) =>
        dispatch({ type: "SET_SHOW_NEW_CHAT_MODAL", payload: show });

    const setShowAddMembersModal = (show: boolean) =>
        dispatch({ type: "SET_SHOW_ADD_MEMBERS_MODAL", payload: show });

    const setNewChatName = (name: string) =>
        dispatch({ type: "SET_NEW_CHAT_NAME", payload: name });

    const setIsNewGroup = (isGroup: boolean) => {
        dispatch({ type: "SET_IS_NEW_GROUP", payload: isGroup });
        if (!isGroup && state.selectedMemberIds.length > 1) {
            dispatch({
                type: "SET_SELECTED_MEMBER_IDS",
                payload: [state.selectedMemberIds[0]]
            });
        }
    };

    const handleToggleMember = (userId: number) => {
        const selected = state.selectedMemberIds;
        const nextSelection = state.isNewGroup
            ? selected.includes(userId)
                ? selected.filter(selectedId => selectedId !== userId)
                : [...selected, userId]
            : selected.includes(userId)
                ? []
                : [userId];
        dispatch({ type: "SET_SELECTED_MEMBER_IDS", payload: nextSelection });
    };

    const actions = {
        setIsMobileSidebarOpen,
        setSearchTerm,
        setShowNewChatModal,
        setShowAddMembersModal,
        setNewChatName,
        setIsNewGroup,
        handleToggleMember,
        handleSelectConversation,
        handleInputChange,
        handleSendMessage,
        handleCreateConversation,
        handleReactMessage,
        handleTogglePinMessage,
        handleAddMembers,
        handleInsertEmoji,
        handleLogout
    };

    return {
        state,
        activeConversation,
        refs: { messagesEndRef, socketRef },
        actions
    };
}
