import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import sensible from "@fastify/sensible";
import Fastify from "fastify";
import { randomUUID } from "node:crypto";
import { Server } from "socket.io";
import { z } from "zod";
import { database, initializeDatabase } from "./database.js";
import { authenticate, issueToken, password } from "./security.js";

const app = Fastify({ logger: true });
await app.register(cors, { origin: process.env.WEB_ORIGIN || "http://localhost:3000" });
await app.register(jwt, { secret: process.env.JWT_SECRET || "replace-this-development-secret-before-deploying" });
await app.register(sensible);
const socketServer = new Server(app.server, { cors: { origin: process.env.WEB_ORIGIN || "http://localhost:3000" } });

const credentials = z.object({ email: z.string().email().transform(value => value.toLowerCase()), password: z.string().min(8).max(128) });
const body = <T>(schema: z.ZodType<T>, value: unknown) => schema.parse(value);
const conversationKey = (first: string, second: string) => first < second ? [first, second] : [second, first];
const publish = (conversationId: string, event: string, value: unknown) => socketServer.to(`conversation:${conversationId}`).emit(event, value);

app.post("/auth/register", async request => {
  const input = body(credentials, request.body);
  const id = randomUUID();
  const hash = await password.hash(input.password);
  await database.query("insert into users(id, email, password_hash) values($1, $2, $3)", [id, input.email, hash]);
  return { id, email: input.email, verificationRequired: true };
});

app.post("/auth/login", async request => {
  const input = body(credentials, request.body);
  const result = await database.query("select id, email, password_hash, email_verified from users where email = $1", [input.email]);
  const account = result.rows[0];
  if (!account || !(await password.verify(input.password, account.password_hash))) return app.httpErrors.unauthorized("Invalid credentials.");
  return { token: issueToken(app, { id: account.id, email: account.email, verified: account.email_verified }), user: { id: account.id, email: account.email, emailVerified: account.email_verified } };
});

app.get("/me", { preHandler: authenticate }, async request => ({ id: request.user.id, email: request.user.email, emailVerified: request.user.verified }));

app.patch("/me/privacy", { preHandler: authenticate }, async request => {
  const { discoverable } = body(z.object({ discoverable: z.boolean() }), request.body);
  await database.query("update users set discoverable = $1 where id = $2", [discoverable, request.user.id]);
  return { discoverable };
});

app.delete("/me", { preHandler: authenticate }, async request => {
  await database.query("delete from conversations where $1 in (first_user_id, second_user_id)", [request.user.id]);
  await database.query("delete from users where id = $1", [request.user.id]);
  return { deleted: true };
});

app.get("/users/find", { preHandler: authenticate }, async request => {
  if (!request.user.verified) return app.httpErrors.forbidden("Verify your email first.");
  const { email } = body(z.object({ email: z.string().email() }), request.query);
  const result = await database.query("select id, email from users where email = $1 and discoverable = true", [email.toLowerCase()]);
  return { user: result.rows[0] || null };
});

app.get("/conversations", { preHandler: authenticate }, async request => {
  const result = await database.query(`select c.*, first_account.email first_email, second_account.email second_email, json_agg(json_build_object('id', m.id, 'content', m.content, 'ownerID', m.owner_id, 'timestamp', m.created_at, 'messageStatus', m.status, 'replyTo', m.reply_to)) filter (where m.id is not null) messages
    from conversations c join users first_account on first_account.id = c.first_user_id join users second_account on second_account.id = c.second_user_id
    left join messages m on m.conversation_id = c.id where $1 in (c.first_user_id, c.second_user_id) group by c.id, first_account.email, second_account.email order by c.last_modified desc`, [request.user.id]);
  return { conversations: result.rows };
});

app.post("/conversations", { preHandler: authenticate }, async request => {
  if (!request.user.verified) return app.httpErrors.forbidden("Verify your email first.");
  const { userId } = body(z.object({ userId: z.string().uuid() }), request.body);
  const [first, second] = conversationKey(request.user.id, userId);
  const id = randomUUID();
  const result = await database.query("insert into conversations(id, first_user_id, second_user_id) values($1,$2,$3) on conflict(first_user_id, second_user_id) do update set last_modified = now() returning *", [id, first, second]);
  return { conversation: result.rows[0] };
});

app.post("/conversations/:id/block", { preHandler: authenticate }, async request => {
  const { blocked } = body(z.object({ blocked: z.boolean() }), request.body);
  const result = await database.query("select * from conversations where id = $1 and $2 in (first_user_id, second_user_id)", [(request.params as { id: string }).id, request.user.id]);
  const conversation = result.rows[0];
  if (!conversation) return app.httpErrors.notFound();
  const blockedBy = new Set<string>(conversation.blocked_by); if (blocked) blockedBy.add(request.user.id); else blockedBy.delete(request.user.id);
  await database.query("update conversations set blocked_by = $1, last_modified = now() where id = $2", [[...blockedBy], conversation.id]);
  publish(conversation.id, "conversation:blocked", { conversationId: conversation.id, blockedBy: [...blockedBy] });
  return { blockedBy: [...blockedBy] };
});

app.post("/conversations/:id/messages", { preHandler: authenticate }, async request => {
  const input = body(z.object({ content: z.string().trim().min(1).max(4000), replyTo: z.string().uuid().optional() }), request.body);
  const id = (request.params as { id: string }).id;
  const access = await database.query("select * from conversations where id = $1 and $2 in (first_user_id, second_user_id)", [id, request.user.id]);
  const conversation = access.rows[0];
  if (!conversation || conversation.blocked_by.length) return app.httpErrors.forbidden("This conversation is blocked.");
  const messageId = randomUUID();
  const result = await database.query("insert into messages(id, conversation_id, owner_id, content, reply_to) values($1,$2,$3,$4,$5) returning *", [messageId, id, request.user.id, input.content, input.replyTo || null]);
  await database.query("update conversations set last_modified = now() where id = $1", [id]);
  publish(id, "message:created", result.rows[0]); return { message: result.rows[0] };
});

app.patch("/conversations/:conversationId/messages/:messageId", { preHandler: authenticate }, async request => {
  const { content, status, deleted } = body(z.object({ content: z.string().trim().min(1).max(4000).optional(), status: z.enum(["SENT", "DELIVERED", "SEEN"]).optional(), deleted: z.boolean().optional() }), request.body);
  const { conversationId, messageId } = request.params as { conversationId: string; messageId: string };
  const result = await database.query("select m.*, c.blocked_by from messages m join conversations c on c.id = m.conversation_id where m.id=$1 and m.conversation_id=$2 and $3 in (c.first_user_id,c.second_user_id)", [messageId, conversationId, request.user.id]);
  const message = result.rows[0]; if (!message || message.blocked_by.length) return app.httpErrors.forbidden();
  if ((content || deleted) && message.owner_id !== request.user.id) return app.httpErrors.forbidden();
  const update = await database.query("update messages set content=coalesce($1,content), status=coalesce($2,status), deleted_at=case when $3 then now() else deleted_at end, updated_at=now() where id=$4 returning *", [deleted ? "" : content || null, status || null, deleted || false, messageId]);
  publish(conversationId, "message:updated", update.rows[0]); return { message: update.rows[0] };
});

socketServer.use((socket, next) => { try { socket.data.user = app.jwt.verify(socket.handshake.auth.token); next(); } catch { next(new Error("Unauthorized")); } });
socketServer.on("connection", socket => socket.on("conversation:join", async (id: string) => {
  const user = socket.data.user as { id: string };
  const result = await database.query("select 1 from conversations where id = $1 and $2 in (first_user_id, second_user_id)", [id, user.id]);
  if (result.rowCount) socket.join(`conversation:${id}`);
}));

await initializeDatabase();
await app.listen({ port: Number(process.env.PORT || 4000), host: "0.0.0.0" });
