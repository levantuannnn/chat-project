import type { CallLogItem, ChatUserOption, ConversationItem, MessageItem, ReactionItem } from "../types/chat.types.js";

export interface ChatState {
    currentUserId: number;
    userEmail: string;
    isVerified: boolean;
    isConnected: boolean;
    typingUser: string | null;
    searchTerm: string;
    isMobileSidebarOpen: boolean;

    // Modal tạo cuộc trò chuyện
    showNewChatModal: boolean;
    showAddMembersModal: boolean;
    newChatName: string;
    isNewGroup: boolean;
    availableUsers: ChatUserOption[];
    selectedMemberIds: number[];

    // Danh sách & phòng chat hiện tại
    conversations: ConversationItem[];
    activeConversationId: number;
    inputMessage: string;
}

export type ChatAction =
    | {
          type: "SET_USER_PROFILE";
          payload: {
              currentUserId?: number;
              userEmail?: string;
              isVerified?: boolean;
          };
      }
    | { type: "SET_CONNECTED"; payload: boolean }
    | { type: "SET_CONVERSATIONS"; payload: ConversationItem[] }
    | { type: "SET_TYPING_USER"; payload: string | null }
    | { type: "SET_SEARCH_TERM"; payload: string }
    | { type: "SET_MOBILE_SIDEBAR"; payload: boolean | ((prev: boolean) => boolean) }
    | { type: "SET_SHOW_NEW_CHAT_MODAL"; payload: boolean }
    | { type: "SET_SHOW_ADD_MEMBERS_MODAL"; payload: boolean }
    | { type: "SET_NEW_CHAT_NAME"; payload: string }
    | { type: "SET_IS_NEW_GROUP"; payload: boolean }
    | { type: "SET_AVAILABLE_USERS"; payload: ChatUserOption[] }
    | { type: "SET_SELECTED_MEMBER_IDS"; payload: number[] }
    | {
          type: "UPDATE_CONVERSATION_MEMBERS";
          payload: {
              conversationId: number;
              memberIds: number[];
              isGroup: boolean;
              name: string;
          };
      }
    | { type: "SET_INPUT_MESSAGE"; payload: string }
    | { type: "APPEND_INPUT_MESSAGE"; payload: string }
    | { type: "SELECT_CONVERSATION"; payload: number }
    | {
          type: "RECEIVE_MESSAGE";
          payload: {
              conversationId: number;
              message: MessageItem;
          };
      }
    | {
          type: "UPDATE_REACTIONS";
          payload: {
              conversationId: number;
              messageId: number;
              reactions: ReactionItem[];
          };
      }
    | {
          type: "SET_ROOM_MESSAGES";
          payload: {
              conversationId: number;
              messages: MessageItem[];
          };
      }
    | {
          type: "SET_CALL_LOGS";
          payload: {
              conversationId: number;
              callLogs: CallLogItem[];
          };
      }
    | {
          type: "ADD_CALL_LOG";
          payload: CallLogItem;
      }
    | {
          type: "SET_PINNED_MESSAGES";
          payload: {
              conversationId: number;
              messages: MessageItem[];
          };
      }
    | {
          type: "SET_MESSAGE_PINNED";
          payload: {
              conversationId: number;
              message: MessageItem;
          };
      }
    | { type: "CREATE_CONVERSATION"; payload: ConversationItem }
    | {
          type: "ADD_FALLBACK_MESSAGE";
          payload: {
              conversationId: number;
              message: MessageItem;
          };
      };

export const initialChatState: ChatState = {
    currentUserId: 0,
    userEmail: "user@example.com",
    isVerified: false,
    isConnected: false,
    typingUser: null,
    searchTerm: "",
    isMobileSidebarOpen: false,

    showNewChatModal: false,
    showAddMembersModal: false,
    newChatName: "",
    isNewGroup: false,
    availableUsers: [],
    selectedMemberIds: [],

    conversations: [],
    activeConversationId: 0,
    inputMessage: ""
};

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
    switch (action.type) {
        case "SET_USER_PROFILE":
            return {
                ...state,
                currentUserId: action.payload.currentUserId ?? state.currentUserId,
                userEmail: action.payload.userEmail ?? state.userEmail,
                isVerified: action.payload.isVerified ?? state.isVerified
            };

        case "SET_CONNECTED":
            return {
                ...state,
                isConnected: action.payload
            };

        case "SET_CONVERSATIONS":
            return {
                ...state,
                conversations: action.payload,
                activeConversationId: action.payload[0]?.id ?? 0
            };

        case "SET_TYPING_USER":
            return {
                ...state,
                typingUser: action.payload
            };

        case "SET_SEARCH_TERM":
            return {
                ...state,
                searchTerm: action.payload
            };

        case "SET_MOBILE_SIDEBAR": {
            const nextVal =
                typeof action.payload === "function"
                    ? action.payload(state.isMobileSidebarOpen)
                    : action.payload;
            return {
                ...state,
                isMobileSidebarOpen: nextVal
            };
        }

        case "SET_SHOW_NEW_CHAT_MODAL":
            return {
                ...state,
                showNewChatModal: action.payload
            };

        case "SET_SHOW_ADD_MEMBERS_MODAL":
            return {
                ...state,
                showAddMembersModal: action.payload
            };

        case "SET_NEW_CHAT_NAME":
            return {
                ...state,
                newChatName: action.payload
            };

        case "SET_IS_NEW_GROUP":
            return {
                ...state,
                isNewGroup: action.payload
            };

        case "SET_AVAILABLE_USERS":
            return {
                ...state,
                availableUsers: action.payload
            };

        case "SET_SELECTED_MEMBER_IDS":
            return {
                ...state,
                selectedMemberIds: action.payload
            };

        case "UPDATE_CONVERSATION_MEMBERS":
            return {
                ...state,
                conversations: state.conversations.map(conversation =>
                    conversation.id === action.payload.conversationId
                        ? {
                              ...conversation,
                              memberIds: action.payload.memberIds,
                              isGroup: action.payload.isGroup,
                              name: action.payload.name
                          }
                        : conversation
                )
            };

        case "SET_INPUT_MESSAGE":
            return {
                ...state,
                inputMessage: action.payload
            };

        case "APPEND_INPUT_MESSAGE":
            return {
                ...state,
                inputMessage: state.inputMessage + action.payload
            };

        case "SELECT_CONVERSATION":
            return {
                ...state,
                activeConversationId: action.payload,
                isMobileSidebarOpen: false,
                typingUser: null
            };

        case "RECEIVE_MESSAGE": {
            const { conversationId, message } = action.payload;
            return {
                ...state,
                conversations: state.conversations.map(conv => {
                    if (conv.id === conversationId) {
                        if (conv.messages.some(m => m.id === message.id)) return conv;
                        return {
                            ...conv,
                            lastMessage: message.text,
                            messages: [...conv.messages, message]
                        };
                    }
                    return conv;
                })
            };
        }

        case "UPDATE_REACTIONS": {
            const { conversationId, messageId, reactions } = action.payload;
            return {
                ...state,
                conversations: state.conversations.map(conv => {
                    if (conv.id === conversationId) {
                        return {
                            ...conv,
                            messages: conv.messages.map(m =>
                                m.id === messageId ? { ...m, reactions } : m
                            )
                        };
                    }
                    return conv;
                })
            };
        }

        case "SET_ROOM_MESSAGES": {
            const { conversationId, messages } = action.payload;
            return {
                ...state,
                conversations: state.conversations.map(conv => {
                    if (conv.id === conversationId) {
                        return {
                            ...conv,
                            lastMessage:
                                messages[messages.length - 1]?.text || conv.lastMessage,
                            messages
                        };
                    }
                    return conv;
                })
            };
        }

        case "SET_CALL_LOGS": {
            const { conversationId, callLogs } = action.payload;
            return {
                ...state,
                conversations: state.conversations.map(conv =>
                    conv.id === conversationId ? { ...conv, callLogs } : conv
                )
            };
        }

        case "ADD_CALL_LOG": {
            const log = action.payload;
            return {
                ...state,
                conversations: state.conversations.map(conv => {
                    if (conv.id !== log.conversationId) return conv;
                    const existing = conv.callLogs ?? [];
                    const filtered = existing.filter(item => item.id !== log.id);
                    return {
                        ...conv,
                        callLogs: [...filtered, log]
                    };
                })
            };
        }

        case "SET_PINNED_MESSAGES": {
            const { conversationId, messages } = action.payload;
            return {
                ...state,
                conversations: state.conversations.map(conv =>
                    conv.id === conversationId
                        ? { ...conv, pinnedMessages: messages }
                        : conv
                )
            };
        }

        case "SET_MESSAGE_PINNED": {
            const { conversationId, message } = action.payload;
            return {
                ...state,
                conversations: state.conversations.map(conv => {
                    if (conv.id !== conversationId) return conv;
                    const messages = conv.messages.map(existing =>
                        existing.id === message.id ? message : existing
                    );
                    const pinnedMessages = (conv.pinnedMessages ?? [])
                        .filter(existing => existing.id !== message.id);
                    if (message.isPinned) pinnedMessages.push(message);
                    return { ...conv, messages, pinnedMessages };
                })
            };
        }

        case "CREATE_CONVERSATION":
            return {
                ...state,
                conversations: [action.payload, ...state.conversations],
                activeConversationId: action.payload.id,
                newChatName: "",
                isNewGroup: false,
                selectedMemberIds: [],
                showNewChatModal: false,
                showAddMembersModal: false,
                isMobileSidebarOpen: false,
                typingUser: null
            };

        case "ADD_FALLBACK_MESSAGE": {
            const { conversationId, message } = action.payload;
            return {
                ...state,
                conversations: state.conversations.map(conv =>
                    conv.id === conversationId
                        ? {
                              ...conv,
                              lastMessage: message.text,
                              messages: [...conv.messages, message]
                          }
                        : conv
                )
            };
        }

        default:
            return state;
    }
}

