import express from "express";
import { myInfo } from "../controllers/controllers.user.js";
import {
    getConversations,
    getAvailableUsers,
    getConversationMessages,
    getPinnedMessages,
    createConversation,
    getMessages,
    addMessage,
    setMessagePinned
} from "../controllers/chat.controller.js";

const router = express.Router();

// Tất cả route chat đều được bảo vệ bởi middleware xác thực myInfo
router.get("/conversations", myInfo, getConversations);
router.get("/users", myInfo, getAvailableUsers);
router.post("/conversations", myInfo, createConversation);
router.get("/conversations/:id/pinned-messages", myInfo, getPinnedMessages);
router.get("/conversations/:id/messages", myInfo, getConversationMessages);
router.get("/conversations/:id/messages", myInfo, getMessages)
router.post("/conversations/:id/messages", myInfo, addMessage)
//ghim tin nhan
router.patch("/conversations/:conversationId/messages/:messageId/pin", myInfo, setMessagePinned);
export default router;

