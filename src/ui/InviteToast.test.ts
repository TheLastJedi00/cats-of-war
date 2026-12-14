import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RoomInvite } from "../social/FriendsService";
import { TOAST_MS, mountInviteToast } from "./InviteToast";

const inv = (from: string, createdAt = Date.now(), code = "KTZQ"): RoomInvite => ({ from, fromName: from, to: "me", roomId: `r-${code}`, code, createdAt });

function setup(path = "/menu") {
  let push: (list: RoomInvite[]) => void = () => {};
  let current = path;
  const target = new EventTarget();
  const service = {
    onInvites: (cb: (list: RoomInvite[]) => void) => {
      push = cb;
      return () => {};
    },
    dismissInvite: vi.fn().mockResolvedValue(undefined),
  };
  const onAccept = vi.fn();
  const play = vi.fn();
  const off = mountInviteToast({ service, onAccept, currentPath: () => current, routeTarget: target, play });
  return {
    push: (l: RoomInvite[]) => push(l),
    go: (p: string) => {
      current = p;
      target.dispatchEvent(new Event("hashchange"));
    },
    service,
    onAccept,
    play,
    off,
  };
}

const toast = () => document.querySelector<HTMLElement>(".invite-toast");
const btn = (text: string) => [...toast()!.querySelectorAll("button")].find((b) => b.textContent === text)!;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("InviteToast (spec 022)", () => {
  it("mostra o convite com Entrar e Recusar e toca o som", () => {
    const t = setup();
    t.push([inv("gato2")]);
    expect(toast()!.hidden).toBe(false);
    expect(toast()!.textContent).toContain("gato2 chamou você para a sala KTZQ");
    expect(t.play).toHaveBeenCalledWith("ui_invite");
  });

  it("Entrar chama o aceite; Recusar apaga o convite", () => {
    const t = setup();
    const i = inv("gato2");
    t.push([i]);
    btn("Entrar").click();
    expect(t.onAccept).toHaveBeenCalledWith(i);
    expect(toast()!.hidden).toBe(true);

    const j = inv("gato3");
    t.push([j]);
    btn("Recusar").click();
    expect(t.service.dismissInvite).toHaveBeenCalledWith(j);
    expect(toast()!.hidden).toBe(true);
  });

  it("some sozinho depois de 15 s", () => {
    const t = setup();
    t.push([inv("gato2")]);
    expect(TOAST_MS).toBe(15_000);
    vi.advanceTimersByTime(TOAST_MS);
    expect(toast()!.hidden).toBe(true);
  });

  it("não aparece na partida; aparece ao sair dela, se ainda valer", () => {
    const t = setup("/match");
    t.push([inv("gato2")]);
    expect(toast()?.hidden ?? true).toBe(true);
    expect(t.play).not.toHaveBeenCalled();
    t.go("/result");
    expect(toast()!.hidden).toBe(false);
  });

  it("convite que venceu durante a partida não aparece depois", () => {
    const t = setup("/match");
    t.push([inv("gato2")]);
    vi.advanceTimersByTime(121_000);
    t.go("/menu");
    expect(toast()?.hidden ?? true).toBe(true);
  });

  it("o mesmo convite não aparece duas vezes", () => {
    const t = setup();
    const i = inv("gato2");
    t.push([i]);
    vi.advanceTimersByTime(TOAST_MS);
    t.push([i]);
    expect(toast()!.hidden).toBe(true);
    expect(t.play).toHaveBeenCalledTimes(1);
  });

  it("apaga os convites vencidos que chegam", () => {
    const t = setup();
    const old = inv("gato2", Date.now() - 200_000);
    t.push([old]);
    expect(t.service.dismissInvite).toHaveBeenCalledWith(old);
  });
});
