import { createMobileApiClient } from "@scholonix/mobile-shared";
import { useCampusAuthStore } from "../store/auth-store";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || "https://www.scholonix.com";

export const campusApiClient = createMobileApiClient({
  baseUrl: API_BASE_URL,
  getToken: () => useCampusAuthStore.getState().session?.token ?? null,
  onUnauthorized: () => {
    void useCampusAuthStore.getState().clearSession();
  },
});
