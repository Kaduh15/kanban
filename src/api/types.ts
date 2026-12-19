export interface User {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly theme: "light" | "dark" | null;
}

export interface ApiErrorPayload {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly field?: string;
  };
}
