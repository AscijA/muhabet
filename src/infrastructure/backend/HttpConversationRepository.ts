import { Conversation, ConversationId, ConversationParticipant } from "src/domain/conversations/Conversation";
import { ConversationRepository } from "src/domain/conversations/ConversationRepository";
import { Message, MessageStatus } from "src/domain/conversations/Message";
import { api } from "./backendClient";

const conversation = (item: any): Conversation => ({ id: item.id, chatId: item.id, participantIDs: [item.first_user_id, item.second_user_id], blockedBy: item.blocked_by || [], lastModified: item.last_modified, participants: [{ userID: item.first_user_id, email: item.first_email, blockStatus: false, deleteStatus: false }, { userID: item.second_user_id, email: item.second_email, blockStatus: false, deleteStatus: false }], messages: (item.messages || []).map((message: any) => ({ messageID: message.id, content: message.content, ownerID: message.ownerID, timestamp: message.timestamp, messageStatus: message.messageStatus, contentType: "text", replyTo: message.replyTo || undefined })) });

export class HttpConversationRepository implements ConversationRepository {
  watchForUser = (_id: string, observer: (items: Conversation[]) => void) => { const refresh = () => api<{ conversations: unknown[] }>("/conversations").then(result => observer(result.conversations.map(conversation))).catch(() => observer([])); refresh(); const timer = window.setInterval(refresh, 3_000); return () => window.clearInterval(timer); };
  getMessagePage = async (id: string) => (await api<{ conversations: unknown[] }>("/conversations")).conversations.map(conversation).find(item => item.id === id)?.messages || [];
  create = async (participants: ConversationParticipant[]) => (await api<{ conversation: { id: string } }>("/conversations", { method: "POST", body: JSON.stringify({ userId: participants[1].userID }) })).conversation.id;
  updateParticipants = async () => undefined;
  setBlocked = async (id: string, _userId: string, blocked: boolean) => { await api(`/conversations/${id}/block`, { method: "POST", body: JSON.stringify({ blocked }) }); };
  anonymizeUser = async () => undefined;
  sendMessage = async (id: ConversationId, message: Message) => { await api(`/conversations/${id}/messages`, { method: "POST", body: JSON.stringify({ content: message.content, replyTo: message.replyTo }) }); };
  updateMessage = async (conversationId: string, messageId: string, changes: Partial<Message>) => { await api(`/conversations/${conversationId}/messages/${messageId}`, { method: "PATCH", body: JSON.stringify({ content: changes.content, deleted: changes.deletedAt !== undefined }) }); };
  updateMessageStatus = async (conversationId: string, messageId: string, status: MessageStatus) => { await api(`/conversations/${conversationId}/messages/${messageId}`, { method: "PATCH", body: JSON.stringify({ status }) }); };
}
