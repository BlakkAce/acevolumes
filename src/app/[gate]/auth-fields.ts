import { PASSWORD_MIN } from "@/lib/studio/password";

export type AuthField = {
  name: string;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  hint?: string;
  minLength?: number;
};

export const NEW_PASSWORD_FIELDS: AuthField[] = [
  { name: "password", label: "New password", type: "password", autoComplete: "new-password", minLength: PASSWORD_MIN, hint: `At least ${PASSWORD_MIN} characters. A few random words work well.` },
  { name: "again", label: "New password again", type: "password", autoComplete: "new-password", minLength: PASSWORD_MIN },
];
