import { MESSAGES } from "./messages";

export const EMAIL_FORMAT = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export type LoginField = "email" | "password";
export type RegisterField = "name" | "email" | "password";

export type LoginErrors = Partial<Record<LoginField, string>>;
export type RegisterErrors = Partial<Record<RegisterField, string>>;

export function validateLogin(input: { email: string; password: string }): LoginErrors {
  const errors: LoginErrors = {};
  const email = input.email.trim();
  if (email.length === 0) {
    errors.email = MESSAGES.emailRequired;
  } else if (email.length > 254 || !EMAIL_FORMAT.test(email)) {
    errors.email = MESSAGES.emailInvalid;
  }
  if (input.password.length === 0) {
    errors.password = MESSAGES.passwordRequired;
  }
  return errors;
}

export function validateRegister(input: {
  name: string;
  email: string;
  password: string;
}): RegisterErrors {
  const errors: RegisterErrors = {};
  if (input.name.trim().length === 0) {
    errors.name = MESSAGES.nameRequired;
  }
  const email = input.email.trim();
  if (email.length === 0) {
    errors.email = MESSAGES.emailRequired;
  } else if (email.length > 254 || !EMAIL_FORMAT.test(email)) {
    errors.email = MESSAGES.emailInvalid;
  }
  if (input.password.length === 0) {
    errors.password = MESSAGES.passwordRequired;
  } else {
    const length = [...input.password].length;
    if (length < 15 || length > 128 || !input.password.isWellFormed()) {
      errors.password = MESSAGES.passwordLength;
    }
  }
  return errors;
}

export function firstErrorField<Field extends string>(
  errors: Partial<Record<Field, string>>,
  order: readonly Field[],
): Field | null {
  for (const field of order) {
    if (errors[field] !== undefined) {
      return field;
    }
  }
  return null;
}
