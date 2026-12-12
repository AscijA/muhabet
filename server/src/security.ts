import bcrypt from "bcryptjs";
import { FastifyInstance, FastifyRequest } from "fastify";

type TokenUser = { id: string; email: string; verified: boolean };

declare module "@fastify/jwt" { interface FastifyJWT { user: TokenUser } }

export const password = { hash: (value: string) => bcrypt.hash(value, 12), verify: (value: string, hash: string) => bcrypt.compare(value, hash) };

export const authenticate = async (request: FastifyRequest) => { await request.jwtVerify<TokenUser>(); };

export const issueToken = (app: FastifyInstance, user: TokenUser) => app.jwt.sign(user, { expiresIn: "7d" });
