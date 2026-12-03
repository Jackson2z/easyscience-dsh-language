import { TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
import { Context } from "@deepseek-ai/cordis";

//#region src/index.d.ts
/** Cordis plugin name used by loader diagnostics. */
declare const name = "esh-language";
/** How a Chinese prompt reaches the model. */
type LanguageMode = 'auto' | 'review';
/** Plugin row configuration. */
interface Config {
  /** Local ScienceCome language service; loopback only. */
  serviceUrl?: string;
  /** Initial mode for a Session with no explicit choice. */
  defaultMode?: LanguageMode;
  /** How long a held step waits for the Client before it is dropped. */
  reviewTimeoutMs?: number;
  /** Upper bound of one translated prompt. */
  maxTextBytes?: number;
  /** Upper bound of one translation service call. */
  translateTimeoutMs?: number;
  /** Run the catalog decision layer for every plain prompt. */
  decision?: boolean;
  /** Upper bound of one decision service call; failures are display-only. */
  decisionTimeoutMs?: number;
}
/** One text block of a model-facing message. */
interface ContentBlockLike {
  readonly type: string;
  readonly text?: string;
}
/** The user-role message fields the language boundary reads and rewrites. */
interface UserMessageLike {
  readonly role: string;
  readonly id: string;
  readonly source: {
    readonly kind: string;
  };
  readonly content: readonly ContentBlockLike[];
}
/** The entered-step decision the loop consumes. */
type PreStepDecisionLike = {
  readonly kind: 'reject';
} | {
  readonly kind: 'enter';
  readonly messages: readonly UserMessageLike[];
  readonly startsRequestSeries?: true;
};
/** Payload of the agent-scoped `agent/pre-step` waterfall. */
interface PreStepPayloadLike {
  readonly agent: {
    readonly session: {
      readonly id: string;
    };
  };
  readonly messages: readonly UserMessageLike[];
  readonly signal: AbortSignal;
}
declare module '@deepseek-ai/cordis' {
  interface Events {
    'agent/pre-step'(payload: PreStepPayloadLike, next: () => Promise<PreStepDecisionLike>): Promise<PreStepDecisionLike>;
  }
  interface Context {
    /** Boundary service, present once this plugin is mounted. */
    eshLanguage: EshLanguageService;
  }
}
/** One catalog decision as the Client reads it. */
interface DecisionWire {
  readonly answer: string;
  readonly p: number;
  readonly band: string;
  readonly mode: string;
  readonly probabilities: Readonly<Record<string, number>>;
}
/** Latest decision plus the Session and time that produced it. */
interface LatestDecisionWire extends DecisionWire {
  readonly sessionId: string;
  readonly at: number;
}
/** Review state as the Client reads it. */
interface PendingReviewWire {
  readonly requestId: string;
  readonly sessionId: string;
  readonly original: string;
  readonly english: string;
  readonly status: 'review' | 'error';
  readonly error?: string;
  readonly mode: LanguageMode;
  readonly decision?: DecisionWire;
}
/**
 * Host half of the language boundary.
 */
declare class EshLanguageService extends TypertRemoteService {
  private readonly serviceUrl;
  private readonly reviewTimeoutMs;
  private readonly maxTextBytes;
  private readonly translateTimeoutMs;
  private readonly decisionEnabled;
  private readonly decisionTimeoutMs;
  private mode;
  private latest;
  private readonly reviews;
  /**
   * @param ctx - host context.
   * @param config - the plugin row's configuration.
   */
  constructor(ctx: Context, config?: Config);
  /** Current mode of one Session. */
  private modeOf;
  /** Wire value of one held review. */
  private wire;
  /** Rewrite admitted user prompts; a cancelled review drops the whole step. */
  private enter;
  /**
   * Translate one prompt and run the catalog decision in parallel; in review
   * mode or after a translation failure, hold the step for the Client.
   * Returns the admitted text, or undefined when the user cancels.
   */
  private resolve;
  /** Publish one review and wait for its Client answer, cancellation, or timeout. */
  private hold;
  /** Call the local language service; never returns Chinese for a successful call. */
  private translate;
  /** Run the catalog decision layer; a failure is display-only. */
  private decide;
  /** Every review still waiting for its Client. */
  pending(): Promise<PendingReviewWire[]>;
  /** Latest catalog decision, for the Client's decision chip. */
  latestDecision(): Promise<LatestDecisionWire | null>;
  /** Translate one settled assistant answer for display; the Session log stays English. */
  translateDisplay(text: string): Promise<{
    text: string;
  }>;
  /** Answer one review with the English text that will actually be admitted. */
  answer(requestId: string, english: string): Promise<{
    ok: true;
  }>;
  /** Drop one held prompt instead of sending it. */
  cancel(requestId: string): Promise<{
    ok: true;
  }>;
  /** Retry the translation of a held error entry. */
  retry(requestId: string): Promise<PendingReviewWire>;
  /** Read the current mode. */
  currentMode(): Promise<{
    mode: LanguageMode;
  }>;
  /** Set the mode for later prompts. */
  setCurrentMode(mode: string): Promise<{
    mode: LanguageMode;
  }>;
  /** Set the Session's mode for later prompts (all Sessions share one mode). */
  setMode(sessionId: string, mode: string): Promise<{
    mode: LanguageMode;
  }>;
}
//#endregion
export { Config, DecisionWire, LanguageMode, LatestDecisionWire, PendingReviewWire, EshLanguageService as default, name };
//# sourceMappingURL=index.d.ts.map