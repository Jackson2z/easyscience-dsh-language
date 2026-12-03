import { Context } from "@deepseek-ai/cordis";

//#region src/client/index.d.ts
/** Cordis plugin name used by loader diagnostics. */
declare const name = "esh-language";
/** Client services this face uses. */
declare const inject: string[];
interface RpcResult {
  readonly ok: boolean;
  readonly value?: unknown;
  readonly error?: {
    readonly message?: string;
  } | undefined;
}
interface Rpc {
  call(channel: string, endpoint: string, payload: unknown): Promise<RpcResult>;
}
interface SlotsFace {
  inject(name: string, register: () => unknown): unknown;
  register(contribution: Record<string, unknown>, component: unknown): unknown;
}
interface SessionStatusLike {
  readonly running?: boolean;
}
interface UiSessionFace {
  registerPendingInteraction<T extends PendingInteractionLike>(precedence: (interaction: T) => number): (interaction: T, delegate: () => Promise<void>) => () => void;
  readonly sessionStatus: {
    getSnapshot(): ReadonlyMap<string, SessionStatusLike>;
    subscribe(listener: () => void): () => void;
  };
}
interface PendingInteractionLike {
  readonly key: string;
  readonly kind: string;
  readonly sessionId: string;
}
declare module '@deepseek-ai/cordis' {
  interface Context {
    connection: {
      rpc: Rpc;
    };
    slots: SlotsFace;
    uiSession: UiSessionFace;
  }
}
/**
 * Install the review poller and the composer seat.
 * @param ctx - Client root context.
 */
declare function apply(ctx: Context): void;
//#endregion
export { apply, inject, name };
//# sourceMappingURL=client.d.ts.map