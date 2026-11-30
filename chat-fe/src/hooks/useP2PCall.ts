import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { Socket } from "socket.io-client";

export type CallType = "audio" | "video";
export type CallStatus = "idle" | "calling" | "incoming" | "connected";

interface UseP2PCallParams {
    socketRef: RefObject<Socket | null>;
    currentUserId: number;
    userEmail: string;
    isConnected: boolean;
}

interface IncomingCallData {
    conversationId?: number;
    callLogId?: number;
    callerId: number;
    callerName?: string;
    targetUserId?: number;
    callType?: CallType;
    offer: RTCSessionDescriptionInit;
}

const DEFAULT_ICE_CONFIG: RTCConfiguration = {
    iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
    ]
};

export default function useP2PCall({
    socketRef,
    currentUserId,
    userEmail,
    isConnected
}: UseP2PCallParams) {
    const [callStatus, setCallStatus] = useState<CallStatus>("idle");
    const [callType, setCallType] = useState<CallType>("video");
    const [peerUserId, setPeerUserId] = useState<number | null>(null);
    const [peerName, setPeerName] = useState<string>("");
    const [conversationId, setConversationId] = useState<number | null>(null);
    const [isMicMuted, setIsMicMuted] = useState(false);
    const [isCameraOff, setIsCameraOff] = useState(false);
    const [callError, setCallError] = useState<string | null>(null);
    const [callDuration, setCallDuration] = useState(0);

    const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
    const localStreamRef = useRef<MediaStream | null>(null);
    const remoteStreamRef = useRef<MediaStream | null>(null);
    const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
    const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

    const localVideoRef = useRef<HTMLVideoElement | null>(null);
    const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
    const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

    const peerUserIdRef = useRef<number | null>(null);
    const conversationIdRef = useRef<number | null>(null);
    const callLogIdRef = useRef<number | null>(null);
    const callStatusRef = useRef<CallStatus>("idle");

    useEffect(() => {
        peerUserIdRef.current = peerUserId;
    }, [peerUserId]);

    useEffect(() => {
        conversationIdRef.current = conversationId;
    }, [conversationId]);

    useEffect(() => {
        callStatusRef.current = callStatus;
    }, [callStatus]);

    // Bộ đếm thời gian cuộc gọi khi đã kết nối
    useEffect(() => {
        if (callStatus !== "connected") {
            setCallDuration(0);
            return;
        }
        const timer = setInterval(() => {
            setCallDuration(prev => prev + 1);
        }, 1000);
        return () => clearInterval(timer);
    }, [callStatus]);

    const attachMediaElements = useCallback(() => {
        if (localVideoRef.current && localStreamRef.current) {
            localVideoRef.current.srcObject = localStreamRef.current;
        }
        if (remoteVideoRef.current && remoteStreamRef.current) {
            remoteVideoRef.current.srcObject = remoteStreamRef.current;
        }
        if (remoteAudioRef.current && remoteStreamRef.current) {
            remoteAudioRef.current.srcObject = remoteStreamRef.current;
        }
    }, []);

    // Gắn lại stream mỗi khi UI modal chuyển trạng thái (incoming -> connected, v.v.)
    useEffect(() => {
        attachMediaElements();
    }, [callStatus, callType, attachMediaElements]);

    const cleanupCall = useCallback(() => {
        if (peerConnectionRef.current) {
            peerConnectionRef.current.onicecandidate = null;
            peerConnectionRef.current.ontrack = null;
            peerConnectionRef.current.onconnectionstatechange = null;
            peerConnectionRef.current.close();
            peerConnectionRef.current = null;
        }

        if (localStreamRef.current) {
            localStreamRef.current.getTracks().forEach(track => track.stop());
            localStreamRef.current = null;
        }

        if (remoteStreamRef.current) {
            remoteStreamRef.current.getTracks().forEach(track => track.stop());
            remoteStreamRef.current = null;
        }

        if (localVideoRef.current) localVideoRef.current.srcObject = null;
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = null;

        pendingOfferRef.current = null;
        pendingCandidatesRef.current = [];
        callLogIdRef.current = null;
        setCallStatus("idle");
        setPeerUserId(null);
        setPeerName("");
        setConversationId(null);
        setIsMicMuted(false);
        setIsCameraOff(false);
    }, []);

    const flushPendingCandidates = useCallback(async (pc: RTCPeerConnection) => {
        const queued = [...pendingCandidatesRef.current];
        pendingCandidatesRef.current = [];
        for (const candidate of queued) {
            try {
                await pc.addIceCandidate(new RTCIceCandidate(candidate));
            } catch (err) {
                console.error("[WebRTC] Lỗi thêm ICE candidate:", err);
            }
        }
    }, []);

    const createPeerConnection = useCallback(
        (targetId: number | null, convId: number | null) => {
            const pc = new RTCPeerConnection(DEFAULT_ICE_CONFIG);
            const remoteStream = new MediaStream();
            remoteStreamRef.current = remoteStream;

            pc.onicecandidate = (event) => {
                if (event.candidate && socketRef.current?.connected) {
                    socketRef.current.emit("ice_candidate", {
                        conversationId: convId ?? undefined,
                        fromUserId: currentUserId,
                        targetUserId: targetId ?? undefined,
                        candidate: event.candidate.toJSON()
                    });
                }
            };

            pc.ontrack = (event) => {
                event.streams[0]?.getTracks().forEach(track => {
                    if (!remoteStream.getTracks().some(t => t.id === track.id)) {
                        remoteStream.addTrack(track);
                    }
                });
                if (event.track && !remoteStream.getTracks().some(t => t.id === event.track.id)) {
                    remoteStream.addTrack(event.track);
                }
                attachMediaElements();
            };

            pc.onconnectionstatechange = () => {
                if (
                    pc.connectionState === "failed" ||
                    pc.connectionState === "disconnected" ||
                    pc.connectionState === "closed"
                ) {
                    if (pc.connectionState === "failed") {
                        setCallError("Kết nối P2P bị gián đoạn.");
                    }
                    cleanupCall();
                }
            };

            peerConnectionRef.current = pc;
            return pc;
        },
        [attachMediaElements, cleanupCall, currentUserId, socketRef]
    );

    const getUserMediaStream = useCallback(async (type: CallType) => {
        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error("Trình duyệt không hỗ trợ gọi audio/video (cần HTTPS hoặc localhost).");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: type === "video"
        });
        localStreamRef.current = stream;
        attachMediaElements();
        return stream;
    }, [attachMediaElements]);

    // Đăng ký user & lắng nghe sự kiện P2P Call từ Socket.IO
    useEffect(() => {
        const socket = socketRef.current;
        if (!socket || !isConnected) return;

        if (currentUserId > 0) {
            socket.emit("register_user", currentUserId);
        }

        const handleIncomingCall = (data: IncomingCallData) => {
            if (callStatusRef.current !== "idle") {
                // Đang bận cuộc gọi khác -> tự động từ chối
                socket.emit("reject_call", {
                    conversationId: data.conversationId,
                    callerId: data.callerId,
                    targetUserId: currentUserId,
                    reason: "Người nhận đang có cuộc gọi khác"
                });
                return;
            }

            setCallError(null);
            pendingOfferRef.current = data.offer;
            callLogIdRef.current = data.callLogId ? Number(data.callLogId) : null;
            setPeerUserId(Number(data.callerId));
            setPeerName(data.callerName || "Người dùng");
            setConversationId(data.conversationId ? Number(data.conversationId) : null);
            setCallType(data.callType === "audio" ? "audio" : "video");
            setCallStatus("incoming");
        };

        const handleCallAccepted = async (data: { answer: RTCSessionDescriptionInit }) => {
            const pc = peerConnectionRef.current;
            if (!pc || !data.answer) return;

            try {
                await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
                await flushPendingCandidates(pc);
                setCallStatus("connected");
            } catch (err) {
                console.error("[WebRTC] Lỗi xử lý call_accepted:", err);
                setCallError("Không thể thiết lập kết nối P2P.");
                cleanupCall();
            }
        };

        const handleCallRejected = (data: { reason?: string }) => {
            setCallError(data.reason || "Cuộc gọi đã bị từ chối.");
            cleanupCall();
        };

        const handleCallEnded = () => {
            cleanupCall();
        };

        const handleIceCandidate = async (data: { candidate: RTCIceCandidateInit }) => {
            if (!data.candidate) return;
            const pc = peerConnectionRef.current;
            if (pc && pc.remoteDescription) {
                try {
                    await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
                } catch (err) {
                    console.error("[WebRTC] Lỗi thêm ICE candidate:", err);
                }
            } else {
                pendingCandidatesRef.current.push(data.candidate);
            }
        };

        socket.on("incoming_call", handleIncomingCall);
        socket.on("call_accepted", handleCallAccepted);
        socket.on("call_rejected", handleCallRejected);
        socket.on("call_ended", handleCallEnded);
        socket.on("ice_candidate", handleIceCandidate);

        return () => {
            socket.off("incoming_call", handleIncomingCall);
            socket.off("call_accepted", handleCallAccepted);
            socket.off("call_rejected", handleCallRejected);
            socket.off("call_ended", handleCallEnded);
            socket.off("ice_candidate", handleIceCandidate);
        };
    }, [cleanupCall, currentUserId, flushPendingCandidates, isConnected, socketRef]);

    // Bắt đầu gọi đi
    const startCall = useCallback(
        async ({
            targetUserId,
            peerDisplayName,
            convId,
            type = "video"
        }: {
            targetUserId?: number;
            peerDisplayName: string;
            convId: number;
            type?: CallType;
        }) => {
            if (!socketRef.current?.connected) {
                setCallError("Chưa kết nối tới máy chủ Socket.IO.");
                return;
            }
            if (callStatusRef.current !== "idle") return;

            setCallError(null);
            setCallType(type);
            setPeerUserId(targetUserId ?? null);
            setPeerName(peerDisplayName);
            setConversationId(convId);
            setCallStatus("calling");

            try {
                const stream = await getUserMediaStream(type);
                const pc = createPeerConnection(targetUserId ?? null, convId);
                stream.getTracks().forEach(track => pc.addTrack(track, stream));

                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);

                const callerName = userEmail.split("@")[0] || "Người dùng";
                socketRef.current.emit(
                    "call_user",
                    {
                        conversationId: convId,
                        callerId: currentUserId,
                        callerName,
                        targetUserId,
                        callType: type,
                        offer
                    },
                    (res: { success: boolean; offline?: boolean; callLogId?: number; error?: string }) => {
                        if (!res?.success) {
                            setCallError(res?.error || "Không thể kết nối cuộc gọi.");
                            cleanupCall();
                            return;
                        }
                        if (res.callLogId) {
                            callLogIdRef.current = Number(res.callLogId);
                        }
                    }
                );
            } catch (err) {
                setCallError(
                    err instanceof Error
                        ? err.message
                        : "Không thể truy cập micro hoặc camera."
                );
                cleanupCall();
            }
        },
        [cleanupCall, createPeerConnection, currentUserId, getUserMediaStream, socketRef, userEmail]
    );

    // Chấp nhận cuộc gọi đến
    const acceptCall = useCallback(async () => {
        const offer = pendingOfferRef.current;
        if (!offer || !socketRef.current?.connected) return;

        try {
            const stream = await getUserMediaStream(callType);
            const pc = createPeerConnection(peerUserIdRef.current, conversationIdRef.current);
            stream.getTracks().forEach(track => pc.addTrack(track, stream));

            await pc.setRemoteDescription(new RTCSessionDescription(offer));
            await flushPendingCandidates(pc);

            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);

            socketRef.current.emit("accept_call", {
                conversationId: conversationIdRef.current ?? undefined,
                callLogId: callLogIdRef.current ?? undefined,
                callerId: peerUserIdRef.current,
                targetUserId: currentUserId,
                answer
            });

            setCallStatus("connected");
        } catch (err) {
            setCallError(
                err instanceof Error
                    ? err.message
                    : "Không thể nhận cuộc gọi (kiểm tra quyền mic/camera)."
            );
            cleanupCall();
        }
    }, [callType, cleanupCall, createPeerConnection, currentUserId, flushPendingCandidates, getUserMediaStream, socketRef]);

    // Từ chối cuộc gọi đến
    const rejectCall = useCallback(() => {
        if (socketRef.current?.connected && (peerUserIdRef.current || conversationIdRef.current)) {
            socketRef.current.emit("reject_call", {
                conversationId: conversationIdRef.current ?? undefined,
                callLogId: callLogIdRef.current ?? undefined,
                callerId: peerUserIdRef.current,
                targetUserId: currentUserId,
                reason: "Người nhận đã từ chối cuộc gọi"
            });
        }
        cleanupCall();
    }, [cleanupCall, currentUserId, socketRef]);

    // Kết thúc / hủy cuộc gọi
    const endCall = useCallback(() => {
        if (socketRef.current?.connected && (peerUserIdRef.current || conversationIdRef.current)) {
            socketRef.current.emit("end_call", {
                conversationId: conversationIdRef.current ?? undefined,
                callLogId: callLogIdRef.current ?? undefined,
                fromUserId: currentUserId,
                targetUserId: peerUserIdRef.current ?? undefined
            });
        }
        cleanupCall();
    }, [cleanupCall, currentUserId, socketRef]);

    // Bật / tắt mic
    const toggleMic = useCallback(() => {
        if (!localStreamRef.current) return;
        const nextMuted = !isMicMuted;
        localStreamRef.current.getAudioTracks().forEach(track => {
            track.enabled = !nextMuted;
        });
        setIsMicMuted(nextMuted);
    }, [isMicMuted]);

    // Bật / tắt camera
    const toggleCamera = useCallback(() => {
        if (!localStreamRef.current) return;
        const nextOff = !isCameraOff;
        localStreamRef.current.getVideoTracks().forEach(track => {
            track.enabled = !nextOff;
        });
        setIsCameraOff(nextOff);
    }, [isCameraOff]);

    const dismissError = useCallback(() => setCallError(null), []);

    return {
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
        startCall,
        acceptCall,
        rejectCall,
        endCall,
        toggleMic,
        toggleCamera,
        dismissError
    };
}

