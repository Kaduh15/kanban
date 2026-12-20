export type Theme = "light" | "dark";

export interface User {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly theme: Theme | null;
}

export interface ApiErrorPayload {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly field?: string;
  };
}
