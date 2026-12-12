import { Pool } from "pg";

export const database = new Pool({ connectionString: process.env.DATABASE_URL || "postgres://muhabet:muhabet@localhost:5432/muhabet" });

export const initializeDatabase = async () => {
  await database.query(`
    create table if not exists users (
      id uuid primary key, email text unique not null, password_hash text not null,
      email_verified boolean not null default false, discoverable boolean not null default true,
      created_at timestamptz not null default now()
    );
    create table if not exists conversations (
      id uuid primary key, first_user_id uuid not null references users(id), second_user_id uuid not null references users(id),
      blocked_by uuid[] not null default '{}', last_modified timestamptz not null default now(),
      unique(first_user_id, second_user_id)
    );
    create table if not exists messages (
      id uuid primary key, conversation_id uuid not null references conversations(id) on delete cascade,
      owner_id uuid not null references users(id), content varchar(4000) not null, reply_to uuid references messages(id),
      status text not null default 'SENT', deleted_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
    );
    create index if not exists messages_conversation_created on messages(conversation_id, created_at);
  `);
};
