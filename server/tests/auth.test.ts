import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";

const verifyIdToken = vi.fn();

vi.mock("../src/firebase.js", () => ({
  getAdminAuth: () => ({ verifyIdToken }),
}));

import { requireAuth } from "../src/auth.js";

function makeRes() {
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
  };
  return res as unknown as Response & { statusCode: number; body: unknown };
}

describe("requireAuth", () => {
  beforeEach(() => {
    verifyIdToken.mockReset();
  });

  it("retorna 401 missing_token quando nao ha header Authorization", async () => {
    const req = { headers: {} } as Request;
    const res = makeRes();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: "missing_token" });
    expect(next).not.toHaveBeenCalled();
  });

  it("retorna 401 missing_token quando o Bearer esta vazio", async () => {
    const req = { headers: { authorization: "Bearer   " } } as Request;
    const res = makeRes();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: "missing_token" });
    expect(next).not.toHaveBeenCalled();
  });

  it("retorna 401 invalid_token quando verifyIdToken falha", async () => {
    verifyIdToken.mockRejectedValueOnce(new Error("bad token"));
    const req = { headers: { authorization: "Bearer tok-invalido" } } as Request;
    const res = makeRes();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(verifyIdToken).toHaveBeenCalledWith("tok-invalido");
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: "invalid_token" });
    expect(next).not.toHaveBeenCalled();
  });

  it("retorna 403 email_not_verified quando a conta nao confirmou o e-mail", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "u1",
      email: "gato1@cats.test",
      email_verified: false,
    });
    const req = { headers: { authorization: "Bearer tok-nao-verificado" } } as Request;
    const res = makeRes();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(res.statusCode).toBe(403);
    expect(res.body).toEqual({ error: "email_not_verified" });
    expect(next).not.toHaveBeenCalled();
  });

  it("anexa req.user e chama next quando o token e valido e verificado", async () => {
    verifyIdToken.mockResolvedValueOnce({
      uid: "u1",
      email: "gato1@cats.test",
      email_verified: true,
    });
    const req = { headers: { authorization: "Bearer tok-ok" } } as Request;
    const res = makeRes();
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, res, next);

    expect(req.user).toEqual({ uid: "u1", email: "gato1@cats.test" });
    expect(next).toHaveBeenCalledOnce();
  });
});
