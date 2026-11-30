import type { RefObject } from "react";
import type { CallStatus, CallType } from "../../hooks/useP2PCall.js";

interface P2PCallModalProps {
    callStatus: CallStatus;
    callType: CallType;
    peerName: string;
    isMicMuted: boolean;
    isCameraOff: boolean;
    callError: string | null;
    callDuration: number;
    localVideoRef: RefObject<HTMLVideoElement | null>;
    remoteVideoRef: RefObject<HTMLVideoElement | null>;
    remoteAudioRef: RefObject<HTMLAudioElement | null>;
    onAccept: () => void;
    onReject: () => void;
    onEnd: () => void;
    onToggleMic: () => void;
    onToggleCamera: () => void;
    onDismissError: () => void;
}

function formatDuration(seconds: number) {
    const mins = Math.floor(seconds / 60).toString().padStart(2, "0");
    const secs = (seconds % 60).toString().padStart(2, "0");
    return `${mins}:${secs}`;
}

export default function P2PCallModal({
    callStatus,
    callType,
    peerName,
    isMicMuted,
    isCameraOff,
    callError,
    callDuration,
    localVideoRef,
    remoteVideoRef,
    remoteAudioRef,
    onAccept,
    onReject,
    onEnd,
    onToggleMic,
    onToggleCamera,
    onDismissError
}: P2PCallModalProps) {
    return (
        <>
            {/* Audio element luôn sẵn sàng để phát âm thanh từ đối phương */}
            <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />

            {/* Thông báo lỗi cuộc gọi */}
            {callError && callStatus === "idle" && (
                <div className="fixed top-16 right-4 z-50 flex items-center gap-3 rounded-2xl border border-rose-200 bg-white px-4 py-3 shadow-lg shadow-rose-500/10">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shrink-0" />
                    <p className="text-xs sm:text-sm font-medium text-rose-700">{callError}</p>
                    <button
                        type="button"
                        onClick={onDismissError}
                        className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* Modal cuộc gọi */}
            {callStatus !== "idle" && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
                    <div className="relative w-full max-w-2xl overflow-hidden rounded-3xl bg-slate-900 border border-slate-800 shadow-2xl text-white">
                        {/* Video Call Layout */}
                        {callType === "video" && (callStatus === "connected" || callStatus === "calling") ? (
                            <div className="relative h-[420px] sm:h-[480px] w-full bg-slate-950 flex items-center justify-center">
                                {/* Remote Video */}
                                <video
                                    ref={remoteVideoRef}
                                    autoPlay
                                    playsInline
                                    className={`h-full w-full object-cover ${callStatus === "connected" ? "opacity-100" : "opacity-0"}`}
                                />

                                {/* Trạng thái đang đổ chuông */}
                                {callStatus === "calling" && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3">
                                        <div className="w-20 h-20 rounded-full bg-indigo-600/30 border-2 border-indigo-400 flex items-center justify-center text-2xl font-bold animate-pulse">
                                            {peerName[0]?.toUpperCase() || "U"}
                                        </div>
                                        <h3 className="text-lg font-bold">{peerName}</h3>
                                        <p className="text-sm text-slate-300">Đang gọi video...</p>
                                    </div>
                                )}

                                {/* Local Video (PiP góc phải) */}
                                <div className="absolute bottom-20 right-4 h-36 w-28 sm:h-40 sm:w-32 overflow-hidden rounded-2xl border-2 border-slate-700 bg-slate-800 shadow-xl">
                                    <video
                                        ref={localVideoRef}
                                        autoPlay
                                        muted
                                        playsInline
                                        className={`h-full w-full object-cover ${isCameraOff ? "hidden" : ""}`}
                                    />
                                    {isCameraOff && (
                                        <div className="flex h-full w-full items-center justify-center text-xs text-slate-400">
                                            Đã tắt cam
                                        </div>
                                    )}
                                </div>

                                {/* Tên & Thời gian */}
                                <div className="absolute top-4 left-4 rounded-full bg-slate-900/70 px-3.5 py-1.5 backdrop-blur-md flex items-center gap-2">
                                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                                    <span className="text-xs font-semibold">{peerName}</span>
                                    {callStatus === "connected" && (
                                        <span className="text-xs text-slate-300 font-mono">
                                            {formatDuration(callDuration)}
                                        </span>
                                    )}
                                </div>
                            </div>
                        ) : (
                            /* Audio Call hoặc Incoming Call Layout */
                            <div className="flex flex-col items-center justify-center py-14 px-6 text-center bg-gradient-to-b from-slate-900 to-slate-950">
                                <div className={`w-24 h-24 rounded-full bg-indigo-600/20 border-2 border-indigo-500 flex items-center justify-center text-3xl font-bold mb-5 ${callStatus !== "connected" ? "animate-pulse" : ""}`}>
                                    {peerName[0]?.toUpperCase() || "U"}
                                </div>
                                <h3 className="text-xl font-bold text-white">{peerName}</h3>
                                <p className="mt-1.5 text-sm text-slate-300">
                                    {callStatus === "incoming" && `Cuộc gọi ${callType === "video" ? "video" : "thoại"} đến...`}
                                    {callStatus === "calling" && "Đang đổ chuông..."}
                                    {callStatus === "connected" && `Đang trò chuyện • ${formatDuration(callDuration)}`}
                                </p>
                            </div>
                        )}

                        {/* Thanh điều khiển */}
                        <div className="flex items-center justify-center gap-4 bg-slate-900/95 px-6 py-4 border-t border-slate-800">
                            {callStatus === "incoming" ? (
                                <>
                                    <button
                                        type="button"
                                        onClick={onReject}
                                        className="flex items-center gap-2 rounded-full bg-rose-600 hover:bg-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-rose-600/30 transition-all cursor-pointer"
                                    >
                                        Từ chối
                                    </button>
                                    <button
                                        type="button"
                                        onClick={onAccept}
                                        className="flex items-center gap-2 rounded-full bg-emerald-600 hover:bg-emerald-500 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-600/30 transition-all cursor-pointer"
                                    >
                                        Trả lời
                                    </button>
                                </>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        onClick={onToggleMic}
                                        title={isMicMuted ? "Bật mic" : "Tắt mic"}
                                        className={`rounded-full px-4 py-3 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                                            isMicMuted
                                                ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                                : "bg-slate-800 hover:bg-slate-700 text-slate-200"
                                        }`}
                                    >
                                        {isMicMuted ? "🔇 Đã tắt mic" : "🎙️ Micro"}
                                    </button>

                                    {callType === "video" && (
                                        <button
                                            type="button"
                                            onClick={onToggleCamera}
                                            title={isCameraOff ? "Bật camera" : "Tắt camera"}
                                            className={`rounded-full px-4 py-3 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                                                isCameraOff
                                                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                                                    : "bg-slate-800 hover:bg-slate-700 text-slate-200"
                                            }`}
                                        >
                                            {isCameraOff ? "📷 Đã tắt cam" : "📹 Camera"}
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={onEnd}
                                        className="rounded-full bg-rose-600 hover:bg-rose-500 px-6 py-3 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-rose-600/30 transition-all cursor-pointer"
                                    >
                                        Kết thúc
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

