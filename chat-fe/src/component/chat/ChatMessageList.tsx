import { useState, type RefObject } from "react";
import type { CallLogItem, MessageItem, ReactionItem } from "../../types/chat.types.js";

const POPULAR_REACTIONS = ["❤️", "👍", "😂", "😮", "😢", "😡"];

interface ChatMessageListProps {
    messages: MessageItem[];
    pinnedMessages: MessageItem[];
    callLogs?: CallLogItem[];
    activeConversationName: string;
    isGroup: boolean;
    typingUser: string | null;
    messagesEndRef: RefObject<HTMLDivElement | null>;
    currentUserId?: number;
    onReactMessage?: (messageId: number, emoji: string) => void;
    onTogglePinMessage: (messageId: number, isPinned: boolean) => Promise<string | null>;
    //ham them nguoi vao phong
    onOpenAddMembers?: () => void;
    onStartCall?: (type: "audio" | "video") => void;
}

function groupReactions(reactions?: ReactionItem[]) {
    if (!reactions || reactions.length === 0) return [];
    const counts: Record<string, { count: number; userIds: number[] }> = {};
    for (const r of reactions) {
        if (!counts[r.emoji]) {
            counts[r.emoji] = { count: 0, userIds: [] };
        }
        counts[r.emoji].count += 1;
        counts[r.emoji].userIds.push(r.userId);
    }
    return Object.entries(counts).map(([emoji, data]) => ({
        emoji,
        count: data.count,
        userIds: data.userIds
    }));
}

export default function ChatMessageList({
    messages,
    pinnedMessages,
    callLogs = [],
    activeConversationName,
    isGroup,
    typingUser,
    messagesEndRef,
    currentUserId,
    onReactMessage,
    onTogglePinMessage,
    onOpenAddMembers,
    onStartCall
}: ChatMessageListProps) {
    // Lưu ID tin nhắn đang mở thanh chọn reaction trên mobile
    const [activeReactionMsgId, setActiveReactionMsgId] = useState<number | null>(null);
    const [pinningMessageId, setPinningMessageId] = useState<number | null>(null);
    const [pinError, setPinError] = useState<string | null>(null);
    const [showCallHistory, setShowCallHistory] = useState(false);
    const [showMessageSearch, setShowMessageSearch] = useState(false);
    const [messageSearchTerm, setMessageSearchTerm] = useState("");

    const normalizedMsgQuery = messageSearchTerm.trim().toLowerCase();
    const matchedMessages = normalizedMsgQuery
        ? messages.filter(m =>
              m.text.toLowerCase().includes(normalizedMsgQuery) ||
              m.sender.toLowerCase().includes(normalizedMsgQuery)
          )
        : [];

    function scrollToMessage(messageId: number) {
        const el = document.getElementById(`message-${messageId}`);
        if (el) {
            el.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    }

    function formatCallDuration(seconds: number) {
        const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
        const secs = (seconds % 60).toString().padStart(2, "0");
        return `${mins}:${secs}`;
    }

    function getCallStatusLabel(log: CallLogItem) {
        const typeLabel = log.callType === "audio" ? "Cuộc gọi thoại" : "Cuộc gọi video";
        if (log.status === "ended" || log.status === "answered") {
            return `${typeLabel} • ${formatCallDuration(log.duration)}`;
        }
        if (log.status === "rejected") return `${typeLabel} bị từ chối`;
        if (log.status === "missed") return `${typeLabel} nhỡ`;
        return `${typeLabel} đang gọi`;
    }

    async function togglePin(messageId: number, isPinned: boolean) {
        setPinError(null);
        setPinningMessageId(messageId);
        try {
            const error = await onTogglePinMessage(messageId, isPinned);
            if (error) {
                setPinError(error);
                return;
            }
            setActiveReactionMsgId(null);
        } catch (error) {
            setPinError(error instanceof Error ? error.message : "Không thể cập nhật ghim.");
        } finally {
            setPinningMessageId(null);
        }
    }

    return (
        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden bg-slate-50/50">
            {/* Header of Active Chat Window */}
            <div className="h-14 bg-white border-b border-slate-200/80 px-4 sm:px-6 flex items-center justify-between shadow-2xs shrink-0">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                        {isGroup ? "#" : activeConversationName[0]?.toUpperCase()}
                    </div>
                    <div>
                        <h2 className="text-xs sm:text-sm font-bold text-gray-900 leading-tight">
                            {activeConversationName}
                        </h2>
                        <span className="text-[10px] text-emerald-600 font-medium flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            {isGroup ? "Nhóm Real-time" : "Trực tuyến"}
                        </span>
                    </div>
                </div>

                <div className="flex items-center gap-2 text-slate-400">
                    {onStartCall && !isGroup && (
                        <>
                            <button
                                type="button"
                                onClick={() => onStartCall("audio")}
                                title="Gọi thoại P2P"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                                </svg>
                            </button>
                            <button
                                type="button"
                                onClick={() => onStartCall("video")}
                                title="Gọi video P2P"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                            >
                                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                </svg>
                            </button>
                        </>
                    )}
                    <button
                        type="button"
                        onClick={() => setShowMessageSearch(prev => !prev)}
                        className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                            showMessageSearch
                                ? "bg-indigo-100 text-indigo-700"
                                : "text-slate-500 hover:bg-slate-100 hover:text-indigo-600"
                        }`}
                        title="Tìm kiếm tin nhắn trong cuộc trò chuyện"
                    >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowCallHistory(prev => !prev)}
                        className={`rounded-lg px-2 py-1 text-xs font-medium transition-colors cursor-pointer ${
                            showCallHistory
                                ? "bg-emerald-100 text-emerald-700"
                                : "text-slate-600 hover:bg-slate-100"
                        }`}
                        title="Xem lịch sử cuộc gọi"
                    >
                        📞 {callLogs.length}
                    </button>
                    <span className="text-xs font-medium text-slate-500">
                        {messages.length} tin nhắn
                    </span>
                    <button
                        type="button"
                        onClick={onOpenAddMembers}
                        className="rounded-lg px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                    >
                        + Thành viên
                    </button>
                </div>
            </div>

            {pinnedMessages.length > 0 && (
                <div className="flex items-center gap-2 px-4 sm:px-6 py-2 bg-indigo-50 border-b border-indigo-100 overflow-x-auto">
                    <span className="text-xs font-semibold text-indigo-700 shrink-0">Đã ghim:</span>
                    {pinnedMessages.map(message => (
                        <div
                            key={message.id}
                            className="flex items-center gap-2 max-w-64 rounded-full bg-white pl-3 pr-1 py-1 text-xs text-indigo-800 border border-indigo-100 shrink-0"
                        >
                            <span className="truncate" title={message.text}>{message.text}</span>
                            <button
                                type="button"
                                onClick={() => void togglePin(message.id, false)}
                                disabled={pinningMessageId === message.id}
                                className="rounded-full px-1.5 py-0.5 text-indigo-600 hover:bg-indigo-100 shrink-0"
                                title="Bỏ ghim tin nhắn"
                            >
                                Bỏ ghim
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {showMessageSearch && (
                <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-slate-200 space-y-2">
                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            value={messageSearchTerm}
                            onChange={(e) => setMessageSearchTerm(e.target.value)}
                            placeholder="Tìm kiếm tin nhắn trong cuộc trò chuyện này..."
                            autoFocus
                            className="flex-1 px-3 py-1.5 rounded-xl bg-slate-100 text-xs text-gray-800 placeholder:text-gray-400 outline-none focus:ring-2 focus:ring-indigo-500/20"
                        />
                        {messageSearchTerm && (
                            <span className="text-[11px] font-medium text-slate-500 shrink-0">
                                {matchedMessages.length} kết quả
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={() => {
                                setMessageSearchTerm("");
                                setShowMessageSearch(false);
                            }}
                            className="text-xs text-slate-400 hover:text-slate-600 px-1.5 py-1 cursor-pointer"
                        >
                            Đóng
                        </button>
                    </div>
                    {normalizedMsgQuery && (
                        <div className="max-h-32 overflow-y-auto space-y-1">
                            {matchedMessages.length === 0 ? (
                                <p className="text-xs text-slate-400">Không có tin nhắn nào khớp.</p>
                            ) : (
                                matchedMessages.map(m => (
                                    <button
                                        key={`search-${m.id}`}
                                        type="button"
                                        onClick={() => scrollToMessage(m.id)}
                                        className="w-full text-left flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 hover:bg-indigo-50 text-slate-700 transition-colors cursor-pointer"
                                    >
                                        <span className="truncate">
                                            <strong className="text-indigo-700">{m.sender}:</strong> {m.text}
                                        </span>
                                        <span className="text-[10px] text-slate-400 shrink-0 ml-2">{m.time}</span>
                                    </button>
                                ))
                            )}
                        </div>
                    )}
                </div>
            )}

            {showCallHistory && (
                <div className="max-h-40 overflow-y-auto px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">Lịch sử cuộc gọi</span>
                        <button
                            type="button"
                            onClick={() => setShowCallHistory(false)}
                            className="text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                        >
                            Đóng
                        </button>
                    </div>
                    {callLogs.length === 0 ? (
                        <p className="text-xs text-slate-400 py-1">Chưa có cuộc gọi nào trong cuộc trò chuyện này.</p>
                    ) : (
                        [...callLogs].reverse().map(log => {
                            const isCaller = Number(log.callerId) === currentUserId;
                            const callerLabel = isCaller
                                ? "Bạn"
                                : log.caller?.name || log.caller?.email || "Người dùng";
                            const isMissedOrRejected = log.status === "missed" || log.status === "rejected";
                            const timeLabel = new Date(log.createdAt).toLocaleString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                                day: "2-digit",
                                month: "2-digit"
                            });

                            return (
                                <div
                                    key={log.id}
                                    className="flex items-center justify-between rounded-xl bg-white px-3 py-1.5 text-xs border border-slate-200/80"
                                >
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span>{log.callType === "audio" ? "📞" : "📹"}</span>
                                        <span className={`font-medium truncate ${isMissedOrRejected ? "text-rose-600" : "text-slate-800"}`}>
                                            {callerLabel}: {getCallStatusLabel(log)}
                                        </span>
                                    </div>
                                    <span className="text-[11px] text-slate-400 shrink-0 ml-2">{timeLabel}</span>
                                </div>
                            );
                        })
                    )}
                </div>
            )}

            {pinError && (
                <p className="px-4 py-2 text-sm text-red-600" role="alert">
                    Không thể cập nhật ghim: {pinError}
                </p>
            )}

            {/* Message Bubble Feed + Call Logs Timeline */}
            <div className="flex-1 overflow-y-auto min-h-0 p-4 sm:p-6 space-y-4 overscroll-contain">
                {[
                    ...messages.map((msg, idx) => ({
                        kind: "message" as const,
                        timestamp: msg.createdAt ? new Date(msg.createdAt).getTime() : idx,
                        msg
                    })),
                    ...callLogs.map((log) => ({
                        kind: "call" as const,
                        timestamp: new Date(log.createdAt).getTime(),
                        log
                    }))
                ]
                    .sort((a, b) => a.timestamp - b.timestamp)
                    .map((entry) => {
                        if (entry.kind === "call") {
                            const log = entry.log;
                            const isCaller = Number(log.callerId) === currentUserId;
                            const callerLabel = isCaller
                                ? "Bạn"
                                : log.caller?.name || log.caller?.email || "Người dùng";
                            const isMissedOrRejected = log.status === "missed" || log.status === "rejected";
                            const timeLabel = new Date(log.createdAt).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit"
                            });

                            return (
                                <div key={`call-${log.id}`} className="flex justify-center my-2">
                                    <div
                                        className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium border shadow-2xs ${
                                            isMissedOrRejected
                                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                                : "bg-white text-slate-700 border-slate-200"
                                        }`}
                                    >
                                        <span>{log.callType === "audio" ? "📞" : "📹"}</span>
                                        <span>
                                            {callerLabel}: {getCallStatusLabel(log)}
                                        </span>
                                        <span className="text-[10px] opacity-70">• {timeLabel}</span>
                                    </div>
                                </div>
                            );
                        }

                        const msg = entry.msg;
                        const reactionGroups = groupReactions(msg.reactions);
                        const isPickerOpen = activeReactionMsgId === msg.id;

                        return (
                        <div
                            key={msg.id}
                            id={`message-${msg.id}`}
                            className={`flex flex-col group relative ${msg.isMe ? "items-end" : "items-start"}`}
                        >
                            <div className="flex items-center gap-2 mb-1 px-1">
                                <span className="text-xs font-semibold text-slate-600">{msg.sender}</span>
                                <span className="text-[10px] text-slate-400">{msg.time}</span>
                                {msg.isPinned && (
                                    <span className="text-[10px] text-indigo-600 font-medium">Đã ghim</span>
                                )}
                            </div>

                            {/* Bubble Container */}
                            <div className="relative max-w-md">
                                {/* Thanh chọn cảm xúc mở khi bấm nút 😄 */}
                                <div
                                    className={`
                                        absolute -top-10 z-20 flex items-center gap-1 px-2.5 py-1
                                        bg-white/95 backdrop-blur-xl rounded-full shadow-xl border border-slate-200/90
                                        animate-fade-in text-base select-none transition-all duration-150
                                        ${isPickerOpen ? "flex" : "hidden"}
                                        ${msg.isMe ? "right-0" : "left-0"}
                                    `}
                                >
                                    <button
                                        type="button"
                                        onClick={() => void togglePin(msg.id, !msg.isPinned)}
                                        disabled={pinningMessageId === msg.id}
                                        className="rounded-full px-2 py-1 text-xs text-indigo-700 hover:bg-indigo-50 whitespace-nowrap"
                                        title={msg.isPinned ? "Bỏ ghim tin nhắn" : "Ghim tin nhắn"}
                                    >
                                        {msg.isPinned ? "Bỏ ghim" : "Ghim tin nhắn"}
                                    </button>
                                    {POPULAR_REACTIONS.map((emoji) => (
                                        <button
                                            key={emoji}
                                            type="button"
                                            onClick={() => {
                                                onReactMessage?.(msg.id, emoji);
                                                setActiveReactionMsgId(null);
                                            }}
                                            className="hover:scale-135 active:scale-90 transition-transform p-1 cursor-pointer leading-none"
                                            title={`Thả ${emoji}`}
                                        >
                                            {emoji}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex items-center gap-1.5">
                                    {/* Nút thả cảm xúc cho tin nhắn của người khác (bên phải bubble) */}
                                    {!msg.isMe && (
                                        <button
                                            type="button"
                                            onClick={() => setActiveReactionMsgId(prev => prev === msg.id ? null : msg.id)}
                                            title="Thả cảm xúc"
                                            className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1 rounded-full text-slate-400 hover:text-indigo-600 hover:bg-slate-100 cursor-pointer order-last"
                                        >
                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                        </button>
                                    )}

                                    {/* Bong bóng tin nhắn */}
                                    <div
                                        className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed shadow-xs ${msg.isMe
                                            ? "bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-br-none"
                                            : "bg-white text-slate-800 border border-slate-200/70 rounded-bl-none"
                                            }`}
                                    >
                                        {msg.text}
                                    </div>

                                    {/* Nút thả cảm xúc cho tin nhắn của chính mình (bên trái bubble) */}
                                    {msg.isMe && (
                                        <button
                                            type="button"
                                            onClick={() => setActiveReactionMsgId(prev => prev === msg.id ? null : msg.id)}
                                            title="Thả cảm xúc"
                                            className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity p-1 rounded-full text-slate-400 hover:text-indigo-600 hover:bg-slate-100 cursor-pointer order-first"
                                        >
                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                            </svg>
                                        </button>
                                    )}
                                </div>

                                {/* Danh sách Reaction đã thả bên dưới tin nhắn */}
                                {reactionGroups.length > 0 && (
                                    <div
                                        className={`flex flex-wrap items-center gap-1 mt-1 ${msg.isMe ? "justify-end" : "justify-start"
                                            }`}
                                    >
                                        {reactionGroups.map(({ emoji, count, userIds }) => {
                                            const hasMyReaction = currentUserId ? userIds.includes(currentUserId) : false;

                                            return (
                                                <button
                                                    key={emoji}
                                                    type="button"
                                                    onClick={() => onReactMessage?.(msg.id, emoji)}
                                                    title={hasMyReaction ? "Bấm để gỡ cảm xúc" : "Bấm để thả cảm xúc"}
                                                    className={`
                                                        flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold
                                                        shadow-2xs transition-all cursor-pointer active:scale-95
                                                        ${hasMyReaction
                                                            ? "bg-indigo-50 border border-indigo-400 text-indigo-700"
                                                            : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                                                        }
                                                    `}
                                                >
                                                    <span>{emoji}</span>
                                                    <span className="text-[11px] font-bold">{count}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}

                {/* Typing Indicator */}
                {typingUser && (
                    <div className="flex items-center gap-2 text-xs text-indigo-600 italic px-2 animate-pulse">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" />
                        <span>{typingUser} đang soạn tin nhắn...</span>
                    </div>
                )}

                <div ref={messagesEndRef} />
            </div>
        </div>
    );
}

