import { AuthGateway } from "src/domain/identity/AuthGateway";
import { HttpAuthGateway } from "src/infrastructure/backend/HttpAuthGateway";
import { InMemoryAuthGateway } from "src/infrastructure/testing/InMemoryAuthGateway";

const authGateway: AuthGateway = import.meta.env.VITE_E2E === "true"
  ? new InMemoryAuthGateway()
  : new HttpAuthGateway();

export const authServices = { auth: authGateway };
