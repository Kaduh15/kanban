import { describe, expect, it } from "vitest";
import { MESSAGES } from "./messages";
import { firstErrorField, validateLogin, validateRegister } from "./validation";

const validPassword = "uma senha bem longa";

describe("validação de autenticação", () => {
  it("exige e-mail e senha no login, sem validar formato quando vazio", () => {
    expect(validateLogin({ email: "", password: "" })).toEqual({
      email: MESSAGES.emailRequired,
      password: MESSAGES.passwordRequired,
    });
    expect(validateLogin({ email: "   ", password: "x" })).toEqual({
      email: MESSAGES.emailRequired,
    });
  });

  it("rejeita e-mail em formato inválido e aceita espaços nas pontas", () => {
    for (const email of ["ana", "ana@", "@exemplo.com", "ana@exemplo", "a b@exemplo.com"]) {
      expect(validateLogin({ email, password: "x" })).toEqual({ email: MESSAGES.emailInvalid });
    }
    expect(validateLogin({ email: " ana@exemplo.com ", password: "x" })).toEqual({});
  });

  it("não impõe tamanho mínimo à senha no login (conta existente decide no servidor)", () => {
    expect(validateLogin({ email: "ana@exemplo.com", password: "curta" })).toEqual({});
  });

  it("valida nome, e-mail e senha no cadastro", () => {
    expect(validateRegister({ name: " ", email: "ana@", password: "curta" })).toEqual({
      name: MESSAGES.nameRequired,
      email: MESSAGES.emailInvalid,
      password: MESSAGES.passwordLength,
    });
    expect(validateRegister({ name: "Ana", email: "", password: "" })).toEqual({
      email: MESSAGES.emailRequired,
      password: MESSAGES.passwordRequired,
    });
    expect(
      validateRegister({
        name: " Ana Souza ",
        email: " ana@exemplo.com ",
        password: validPassword,
      }),
    ).toEqual({});
  });

  it("conta pontos de código Unicode na senha, inclusive espaços", () => {
    const fifteenEmojis = "🚀".repeat(15);
    expect(
      validateRegister({ name: "Ana", email: "ana@exemplo.com", password: fifteenEmojis }),
    ).toEqual({});
    expect(
      validateRegister({ name: "Ana", email: "ana@exemplo.com", password: "🚀".repeat(14) }),
    ).toEqual({ password: MESSAGES.passwordLength });
    expect(
      validateRegister({
        name: "Ana",
        email: "ana@exemplo.com",
        password: "🚀".repeat(129),
      }),
    ).toEqual({ password: MESSAGES.passwordLength });
    expect(
      validateRegister({
        name: "Ana",
        email: "ana@exemplo.com",
        password: ` ${"a".repeat(13)} `,
      }),
    ).toEqual({});
    expect(
      validateRegister({ name: "Ana", email: "ana@exemplo.com", password: "\ud800".repeat(15) }),
    ).toEqual({ password: MESSAGES.passwordLength });
  });

  it("escolhe o primeiro campo pendente na ordem informada", () => {
    const errors = { email: MESSAGES.emailInvalid, password: MESSAGES.passwordRequired };
    expect(firstErrorField(errors, ["email", "password"])).toBe("email");
    expect(firstErrorField({ password: MESSAGES.passwordRequired }, ["email", "password"])).toBe(
      "password",
    );
    expect(firstErrorField({}, ["email", "password"])).toBeNull();
  });
});
