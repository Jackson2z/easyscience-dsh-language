import { randomUUID } from "node:crypto";
import { Remote, TypertRemoteService } from "@deepseek-ai/dsh-typert-protocol";
//#region src/index.ts
/**
* EasyScience language boundary, host face.
*
* Every plain user prompt that contains natural Chinese is translated to
* English before the step is admitted, so the model-visible session history is
* English. The default review mode holds the step until the Client confirms or
* edits the translation; any translation failure is held as an error instead
* of releasing the Chinese original. Model calls stay behind the local
* ScienceCome language service, which owns the Magpie route and credentials.
*/
var __runInitializers = function(thisArg, initializers, value) {
	var useValue = arguments.length > 2;
	for (var i = 0; i < initializers.length; i++) value = useValue ? initializers[i].call(thisArg, value) : initializers[i].call(thisArg);
	return useValue ? value : void 0;
};
var __esDecorate = function(ctor, descriptorIn, decorators, contextIn, initializers, extraInitializers) {
	function accept(f) {
		if (f !== void 0 && typeof f !== "function") throw new TypeError("Function expected");
		return f;
	}
	var kind = contextIn.kind, key = kind === "getter" ? "get" : kind === "setter" ? "set" : "value";
	var target = !descriptorIn && ctor ? contextIn["static"] ? ctor : ctor.prototype : null;
	var descriptor = descriptorIn || (target ? Object.getOwnPropertyDescriptor(target, contextIn.name) : {});
	var _, done = false;
	for (var i = decorators.length - 1; i >= 0; i--) {
		var context = {};
		for (var p in contextIn) context[p] = p === "access" ? {} : contextIn[p];
		for (var p in contextIn.access) context.access[p] = contextIn.access[p];
		context.addInitializer = function(f) {
			if (done) throw new TypeError("Cannot add initializers after decoration has completed");
			extraInitializers.push(accept(f || null));
		};
		var result = (0, decorators[i])(kind === "accessor" ? {
			get: descriptor.get,
			set: descriptor.set
		} : descriptor[key], context);
		if (kind === "accessor") {
			if (result === void 0) continue;
			if (result === null || typeof result !== "object") throw new TypeError("Object expected");
			if (_ = accept(result.get)) descriptor.get = _;
			if (_ = accept(result.set)) descriptor.set = _;
			if (_ = accept(result.init)) initializers.unshift(_);
		} else if (_ = accept(result)) if (kind === "field") initializers.unshift(_);
		else descriptor[key] = _;
	}
	if (target) Object.defineProperty(target, contextIn.name, descriptor);
	done = true;
};
/** Cordis plugin name used by loader diagnostics. */
const name = "esh-language";
const HAN = /[㐀-鿿豈-﫿]|[\u{20000}-\u{2FA1F}]/u;
const FENCED = /```[\s\S]*?```|~~~[\s\S]*?~~~/gu;
const INLINE = /`[^`\n]*`/gu;
/** True only for Han outside fenced and inline code. */
function hasNaturalHan(text) {
	return HAN.test(text.replace(FENCED, "").replace(INLINE, ""));
}
/** Join every text block of one message in order. */
function joinedText(message) {
	const parts = message.content.filter((block) => block.type === "text" && typeof block.text === "string").map((block) => block.text);
	return parts.length === 0 ? void 0 : parts.join("\n\n");
}
/** Replace every text block with one English block at the first text position. */
function replacedContent(message, english) {
	const content = [];
	let inserted = false;
	for (const block of message.content) {
		if (block.type !== "text") {
			content.push(block);
			continue;
		}
		if (!inserted) {
			content.push({
				type: "text",
				text: english
			});
			inserted = true;
		}
	}
	return content;
}
/** A plain prompt the boundary owns: user role and the user's own source. */
function isPlainPrompt(message) {
	return message.role === "user" && message.source.kind === "user";
}
/** User-facing label for a stable service error code; never includes the text. */
function errorLabel(code) {
	switch (code) {
		case "translation_failed": return "翻译服务调用失败";
		case "chinese_residue_in_target": return "译文仍含中文，已拒绝";
		case "translation_empty":
		case "empty_translation": return "翻译服务返回空译文";
		case "text_too_large": return "原文超过可翻译长度";
		case "text_invalid_unicode": return "原文编码无效";
		case "unsupported_direction": return "翻译方向不受支持";
		default: return typeof code === "string" ? `翻译失败（${code}）` : "翻译失败";
	}
}
/** Error message without any prompt text. */
function safeMessage(error) {
	return error instanceof Error ? error.message : String(error);
}
let EshLanguageService = (() => {
	let _classSuper = TypertRemoteService;
	let _instanceExtraInitializers = [];
	let _pending_decorators;
	let _latestDecision_decorators;
	let _translateDisplay_decorators;
	let _answer_decorators;
	let _cancel_decorators;
	let _retry_decorators;
	let _currentMode_decorators;
	let _setCurrentMode_decorators;
	let _setMode_decorators;
	return class EshLanguageService extends _classSuper {
		static {
			const _metadata = typeof Symbol === "function" && Symbol.metadata ? Object.create(_classSuper[Symbol.metadata] ?? null) : void 0;
			_pending_decorators = [Remote];
			_latestDecision_decorators = [Remote];
			_translateDisplay_decorators = [Remote];
			_answer_decorators = [Remote];
			_cancel_decorators = [Remote];
			_retry_decorators = [Remote];
			_currentMode_decorators = [Remote];
			_setCurrentMode_decorators = [Remote];
			_setMode_decorators = [Remote];
			__esDecorate(this, null, _pending_decorators, {
				kind: "method",
				name: "pending",
				static: false,
				private: false,
				access: {
					has: (obj) => "pending" in obj,
					get: (obj) => obj.pending
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _latestDecision_decorators, {
				kind: "method",
				name: "latestDecision",
				static: false,
				private: false,
				access: {
					has: (obj) => "latestDecision" in obj,
					get: (obj) => obj.latestDecision
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _translateDisplay_decorators, {
				kind: "method",
				name: "translateDisplay",
				static: false,
				private: false,
				access: {
					has: (obj) => "translateDisplay" in obj,
					get: (obj) => obj.translateDisplay
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _answer_decorators, {
				kind: "method",
				name: "answer",
				static: false,
				private: false,
				access: {
					has: (obj) => "answer" in obj,
					get: (obj) => obj.answer
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _cancel_decorators, {
				kind: "method",
				name: "cancel",
				static: false,
				private: false,
				access: {
					has: (obj) => "cancel" in obj,
					get: (obj) => obj.cancel
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _retry_decorators, {
				kind: "method",
				name: "retry",
				static: false,
				private: false,
				access: {
					has: (obj) => "retry" in obj,
					get: (obj) => obj.retry
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _currentMode_decorators, {
				kind: "method",
				name: "currentMode",
				static: false,
				private: false,
				access: {
					has: (obj) => "currentMode" in obj,
					get: (obj) => obj.currentMode
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _setCurrentMode_decorators, {
				kind: "method",
				name: "setCurrentMode",
				static: false,
				private: false,
				access: {
					has: (obj) => "setCurrentMode" in obj,
					get: (obj) => obj.setCurrentMode
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			__esDecorate(this, null, _setMode_decorators, {
				kind: "method",
				name: "setMode",
				static: false,
				private: false,
				access: {
					has: (obj) => "setMode" in obj,
					get: (obj) => obj.setMode
				},
				metadata: _metadata
			}, null, _instanceExtraInitializers);
			if (_metadata) Object.defineProperty(this, Symbol.metadata, {
				enumerable: true,
				configurable: true,
				writable: true,
				value: _metadata
			});
		}
		serviceUrl = __runInitializers(this, _instanceExtraInitializers);
		reviewTimeoutMs;
		maxTextBytes;
		translateTimeoutMs;
		decisionEnabled;
		decisionTimeoutMs;
		mode;
		latest;
		reviews = /* @__PURE__ */ new Map();
		/**
		* @param ctx - host context.
		* @param config - the plugin row's configuration.
		*/
		constructor(ctx, config = {}) {
			super(ctx, "eshLanguage", { namespace: "eshLanguage" });
			this.serviceUrl = (config.serviceUrl ?? "http://127.0.0.1:18088").replace(/\/+$/, "");
			this.mode = config.defaultMode === "auto" ? "auto" : "review";
			this.reviewTimeoutMs = config.reviewTimeoutMs ?? 6e5;
			this.maxTextBytes = config.maxTextBytes ?? 12e3;
			this.translateTimeoutMs = config.translateTimeoutMs ?? 6e4;
			this.decisionEnabled = config.decision !== false;
			this.decisionTimeoutMs = config.decisionTimeoutMs ?? 8e3;
			ctx.effect(() => {
				const dispose = ctx.on("agent/pre-step", async (payload, next) => {
					const decision = await next();
					return await this.enter(payload, decision);
				});
				return () => {
					dispose();
					for (const entry of [...this.reviews.values()]) entry.settle({ kind: "cancel" });
					this.reviews.clear();
				};
			}, "esh-language: pre-step boundary");
		}
		/** Current mode of one Session. */
		modeOf() {
			return this.mode;
		}
		/** Wire value of one held review. */
		wire(entry) {
			return {
				requestId: entry.requestId,
				sessionId: entry.sessionId,
				original: entry.original,
				english: entry.english,
				status: entry.status,
				...entry.error === void 0 ? {} : { error: entry.error },
				mode: this.modeOf(),
				...entry.decision === void 0 ? {} : { decision: entry.decision }
			};
		}
		/** Rewrite admitted user prompts; a cancelled review drops the whole step. */
		async enter(payload, decision) {
			if (decision.kind !== "enter") return decision;
			const messages = [...decision.messages];
			let changed = false;
			for (let index = 0; index < messages.length; index += 1) {
				const message = messages[index];
				if (!isPlainPrompt(message)) continue;
				const original = joinedText(message);
				if (original === void 0 || original.trim() === "") continue;
				const needsTranslation = hasNaturalHan(original);
				const english = await this.resolve(payload.agent.session.id, original, needsTranslation, payload.signal);
				if (english === void 0) return { kind: "reject" };
				if (!needsTranslation) continue;
				messages[index] = {
					...message,
					content: replacedContent(message, english)
				};
				changed = true;
			}
			return changed ? {
				...decision,
				messages
			} : decision;
		}
		/**
		* Translate one prompt and run the catalog decision in parallel; in review
		* mode or after a translation failure, hold the step for the Client.
		* Returns the admitted text, or undefined when the user cancels.
		*/
		async resolve(sessionId, original, needsTranslation, signal) {
			const decisionPromise = this.decide(original);
			const record = (decision) => {
				if (decision === void 0) return;
				this.latest = {
					sessionId,
					at: Date.now(),
					...decision
				};
			};
			let english = original;
			let failure;
			if (needsTranslation) try {
				english = await this.translate(original);
			} catch (error) {
				failure = errorLabel(safeMessage(error));
			}
			const status = failure === void 0 ? "review" : "error";
			if (!needsTranslation) {
				decisionPromise.then(record);
				return original;
			}
			if (this.modeOf() === "auto" && status === "review") {
				decisionPromise.then(record);
				return english;
			}
			const decision = await decisionPromise;
			record(decision);
			const outcome = await this.hold(sessionId, original, english, status, failure, decision, signal);
			return outcome.kind === "send" ? outcome.english : void 0;
		}
		/** Publish one review and wait for its Client answer, cancellation, or timeout. */
		hold(sessionId, original, english, status, error, decision, signal) {
			const requestId = randomUUID();
			return new Promise((resolve) => {
				let settled = false;
				const settle = (outcome) => {
					if (settled) return;
					settled = true;
					clearTimeout(timer);
					signal.removeEventListener("abort", onAbort);
					this.reviews.delete(requestId);
					resolve(outcome);
				};
				const timer = setTimeout(() => {
					settle({ kind: "cancel" });
				}, this.reviewTimeoutMs);
				const onAbort = () => {
					settle({ kind: "cancel" });
				};
				if (signal.aborted) {
					settle({ kind: "cancel" });
					return;
				}
				signal.addEventListener("abort", onAbort, { once: true });
				this.reviews.set(requestId, {
					requestId,
					sessionId,
					original,
					english,
					status,
					error,
					decision,
					settle
				});
			});
		}
		/** Call the local language service; never returns Chinese for a successful call. */
		async translate(text, source = "zh", target = "en") {
			const controller = new AbortController();
			const timer = setTimeout(() => {
				controller.abort();
			}, this.translateTimeoutMs);
			try {
				const response = await fetch(`${this.serviceUrl}/text/translate`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						text,
						source,
						target
					}),
					signal: controller.signal
				});
				const body = await response.json().catch(() => void 0);
				if (!response.ok) throw new Error(String(body?.error?.code ?? `http_${response.status}`));
				if (typeof body?.text !== "string" || body.text.trim() === "") throw new Error("empty_translation");
				return body.text;
			} finally {
				clearTimeout(timer);
			}
		}
		/** Run the catalog decision layer; a failure is display-only. */
		async decide(text) {
			if (!this.decisionEnabled) return void 0;
			const controller = new AbortController();
			const timer = setTimeout(() => {
				controller.abort();
			}, this.decisionTimeoutMs);
			try {
				const response = await fetch(`${this.serviceUrl}/decision/catalog`, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ text }),
					signal: controller.signal
				});
				const body = await response.json().catch(() => void 0);
				if (!response.ok || body?.ok !== true) return void 0;
				if (typeof body.answer !== "string" || body.answer === "") return void 0;
				const probabilities = {};
				if (typeof body.probabilities === "object" && body.probabilities !== null) {
					for (const [key, value] of Object.entries(body.probabilities)) if (typeof value === "number" && Number.isFinite(value)) probabilities[key] = value;
				}
				return {
					answer: body.answer,
					p: typeof body.p === "number" && Number.isFinite(body.p) ? body.p : 0,
					band: typeof body.band === "string" ? body.band : "",
					mode: typeof body.mode === "string" ? body.mode : "",
					probabilities
				};
			} catch {
				return;
			} finally {
				clearTimeout(timer);
			}
		}
		/** Every review still waiting for its Client. */
		async pending() {
			return [...this.reviews.values()].map((entry) => this.wire(entry));
		}
		/** Latest catalog decision, for the Client's decision chip. */
		async latestDecision() {
			return this.latest ?? null;
		}
		/** Translate one settled assistant answer for display; the Session log stays English. */
		async translateDisplay(text) {
			if (text.trim() === "") return { text };
			if (Buffer.byteLength(text, "utf8") > this.maxTextBytes) throw new Error("text_too_large");
			return { text: await this.translate(text, "en", "zh") };
		}
		/** Answer one review with the English text that will actually be admitted. */
		async answer(requestId, english) {
			const entry = this.reviews.get(requestId);
			if (entry === void 0) throw new Error("review_not_found");
			if (entry.status !== "review") throw new Error("review_not_ready");
			const text = english.trim();
			if (text === "") throw new Error("english_empty");
			if (Buffer.byteLength(text, "utf8") > this.maxTextBytes) throw new Error("english_too_large");
			if (hasNaturalHan(text)) throw new Error("chinese_residue");
			entry.settle({
				kind: "send",
				english: text
			});
			return { ok: true };
		}
		/** Drop one held prompt instead of sending it. */
		async cancel(requestId) {
			this.reviews.get(requestId)?.settle({ kind: "cancel" });
			return { ok: true };
		}
		/** Retry the translation of a held error entry. */
		async retry(requestId) {
			const entry = this.reviews.get(requestId);
			if (entry === void 0) throw new Error("review_not_found");
			if (entry.status !== "error") throw new Error("review_not_error");
			try {
				entry.english = await this.translate(entry.original);
				entry.status = "review";
				entry.error = void 0;
			} catch (error) {
				entry.error = errorLabel(safeMessage(error));
			}
			return this.wire(entry);
		}
		/** Read the current mode. */
		async currentMode() {
			return { mode: this.modeOf() };
		}
		/** Set the mode for later prompts. */
		async setCurrentMode(mode) {
			if (mode !== "auto" && mode !== "review") throw new Error("invalid_mode");
			this.mode = mode;
			return { mode };
		}
		/** Set the Session's mode for later prompts (all Sessions share one mode). */
		async setMode(sessionId, mode) {
			if (mode !== "auto" && mode !== "review") throw new Error("invalid_mode");
			this.mode = mode;
			return { mode };
		}
	};
})();
//#endregion
export { EshLanguageService as default, name };

//# sourceMappingURL=index.js.map