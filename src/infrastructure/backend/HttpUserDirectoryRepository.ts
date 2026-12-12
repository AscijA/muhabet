import { UserDirectoryRepository } from "src/domain/identity/UserDirectoryRepository";
import { api } from "./backendClient";
export class HttpUserDirectoryRepository implements UserDirectoryRepository {
  findByEmail = async (email: string) => (await api<{ user: { id: string } | null }>(`/users/find?email=${encodeURIComponent(email)}`)).user?.id || null;
}
