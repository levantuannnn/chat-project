import useChat from "../hooks/useChat";
import useP2PCall from "../hooks/useP2PCall";
import ChatNavbar from "../Component/chat/ChatNavbar";
import ChatSidebar from "../Component/chat/ChatSidebar";
import ChatMessageList from "../Component/chat/ChatMessageList";
import ChatInput from "../Component/chat/ChatInput";
import CreateChatModal from "../Component/chat/CreateChatModal";
import AddMembersModal from "../Component/chat/AddMembersModal";
import P2PCallModal from "../component/chat/P2PCallModal";

export default function Home() {
    const {
        state,
        activeConversation,
        refs: { messagesEndRef, socketRef },
        actions
    } = useChat();
    const {
        currentUserId,
        userEmail,
        isVerified,
        isConnected,
        isMobileSidebarOpen,
        conversations,
        availableUsers,
        selectedMemberIds,
        searchTerm,
        typingUser,
        inputMessage,
        showNewChatModal,
        showAddMembersModal,
        newChatName,
        isNewGroup
    } = state;
    const {
        setIsMobileSidebarOpen,
        setSearchTerm,
        setShowNewChatModal,
        setShowAddMembersModal,
        setNewChatName,
        setIsNewGroup,
        handleSelectConversation,
        handleInputChange,
        handleSendMessage,
        handleCreateConversation,
        handleToggleMember,
        handleReactMessage,
        handleTogglePinMessage,
        handleAddMembers,
        handleInsertEmoji,
        handleLogout
    } = actions;

    const p2pCall = useP2PCall({
        socketRef,
        currentUserId,
        userEmail,
        isConnected
    });

    function handleStartCall(type: "audio" | "video") {
        const targetUserId = activeConversation.memberIds?.find(
            memberId => memberId !== currentUserId
        );
        p2pCall.startCall({
            targetUserId,
            peerDisplayName: activeConversation.name,
            convId: activeConversation.id,
            type
        });
    }

    return (
        <div className="h-screen w-full bg-slate-50 flex flex-col overflow-hidden font-sans text-left">
            {/* 1. Header trên cùng */}
            <ChatNavbar
                userEmail={userEmail}
                isVerified={isVerified}
                isConnected={isConnected}
                onToggleMobileSidebar={() => setIsMobileSidebarOpen(prev => !prev)}
                onLogout={handleLogout}
            />

            {/* 2. Khu vực làm việc Chat */}
            <div className="flex-1 flex overflow-hidden relative">
                {/* 2.1 Cột danh sách phòng chat bên trái */}
                <ChatSidebar
                    conversations={conversations}
                    activeConversationId={activeConversation.id}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    onSelectConversation={handleSelectConversation}
                    onOpenNewChatModal={() => setShowNewChatModal(true)}
                    isMobileSidebarOpen={isMobileSidebarOpen}
                    onCloseMobileSidebar={() => setIsMobileSidebarOpen(false)}
                />

                {/* 2.2 Khung nội dung chat chính */}
                <div className="flex-1 flex flex-col bg-slate-50/50 min-w-0 min-h-0 h-full overflow-hidden">
                    <ChatMessageList
                        messages={activeConversation.messages}
                        pinnedMessages={activeConversation.pinnedMessages ?? []}
                        callLogs={activeConversation.callLogs ?? []}
                        activeConversationName={activeConversation.name}
                        isGroup={activeConversation.isGroup}
                        typingUser={typingUser}
                        messagesEndRef={messagesEndRef}
                        currentUserId={currentUserId}
                        onReactMessage={handleReactMessage}
                        onTogglePinMessage={handleTogglePinMessage}
                        onOpenAddMembers={() => setShowAddMembersModal(true)}
                        onStartCall={handleStartCall}
                    />

                    <ChatInput
                        inputMessage={inputMessage}
                        activeConversationName={activeConversation.name}
                        onInputChange={handleInputChange}
                        onSendMessage={handleSendMessage}
                        onSelectEmoji={handleInsertEmoji}
                    />
                </div>
            </div>

            {/* 3. Modal tạo phòng chat mới */}
            <CreateChatModal
                isOpen={showNewChatModal}
                onClose={() => setShowNewChatModal(false)}
                newChatName={newChatName}
                onNameChange={setNewChatName}
                isNewGroup={isNewGroup}
                onGroupChange={setIsNewGroup}
                users={availableUsers}
                selectedMemberIds={selectedMemberIds}
                onToggleMember={handleToggleMember}
                onSubmit={handleCreateConversation}
            />

            <AddMembersModal
                isOpen={showAddMembersModal}
                users={availableUsers}
                existingMemberIds={activeConversation.memberIds ?? []}
                onClose={() => setShowAddMembersModal(false)}
                onSubmit={handleAddMembers}
            />

            {/* 4. Modal gọi điện P2P (Audio/Video WebRTC) */}
            <P2PCallModal
                callStatus={p2pCall.callStatus}
                callType={p2pCall.callType}
                peerName={p2pCall.peerName}
                isMicMuted={p2pCall.isMicMuted}
                isCameraOff={p2pCall.isCameraOff}
                callError={p2pCall.callError}
                callDuration={p2pCall.callDuration}
                localVideoRef={p2pCall.localVideoRef}
                remoteVideoRef={p2pCall.remoteVideoRef}
                remoteAudioRef={p2pCall.remoteAudioRef}
                onAccept={p2pCall.acceptCall}
                onReject={p2pCall.rejectCall}
                onEnd={p2pCall.endCall}
                onToggleMic={p2pCall.toggleMic}
                onToggleCamera={p2pCall.toggleCamera}
                onDismissError={p2pCall.dismissError}
            />
        </div>
    );
}
