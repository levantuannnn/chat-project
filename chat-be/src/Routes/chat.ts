import express from "express";
import { myInfo } from "../controllers/controllers.user.js";
import {
    getConversations,
    getAvailableUsers,
    addConversationMembers,
    getConversationMessages,
    getPinnedMessages,
    createConversation,
    getMessages,
    addMessage,
    setMessagePinned,
    p2pcall,
    getCallHistory
} from "../controllers/chat.controller.js";

const router = express.Router();

// Tất cả route chat đều được bảo vệ bởi middleware xác thực myInfo
router.get("/conversations", myInfo, getConversations);
router.get("/users", myInfo, getAvailableUsers);
router.post("/conversations", myInfo, createConversation);
router.post("/conversations/:id/members", myInfo, addConversationMembers);
router.get("/conversations/:id/pinned-messages", myInfo, getPinnedMessages);
router.get("/conversations/:id/messages", myInfo, getConversationMessages);
router.get("/conversations/:id/messages", myInfo, getMessages)
router.post("/conversations/:id/messages", myInfo, addMessage)
//ghim tin nhan
router.patch("/conversations/:conversationId/messages/:messageId/pin", myInfo, setMessagePinned);
//p2p call & call history
router.post("/p2p-call", myInfo, p2pcall);
router.get("/conversations/:id/calls", myInfo, getCallHistory);
export default router;

