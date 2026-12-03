window.__ModuleLoader__.load({
	id: "@easyscience/esh-language",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let _deepseek_ai_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");
		//#region src/client/index.ts
		/**
		* EasyScience language boundary, browser face.
		*
		* Polls the Host for prompts held before model admission and publishes one
		* `language-review` pending interaction per Session, so the conversation
		* composer seat renders the original next to an editable English translation.
		* The Host owns translation and validation; this face only presents and
		* answers.
		*/
		/** Untyped element factory: props carry DOM handlers whose React types the build does not need. */
		const h = react.createElement;
		/** Cordis plugin name used by loader diagnostics. */
		const name = "esh-language";
		/** Client services this face uses. */
		const inject = [
			"connection",
			"slots",
			"uiSession"
		];
		/** One published review; identity is the Host request id. */
		var PendingReview = class {
			api;
			kind = "language-review";
			key;
			wire;
			/** Remove this seat now that its Host request settled. */
			dismiss = () => {};
			constructor(wire, api) {
				this.api = api;
				this.wire = wire;
				this.key = `language-review:${wire.requestId}`;
			}
			get sessionId() {
				return this.wire.sessionId;
			}
		};
		/** Unwrap one Remote result without hiding its business error. */
		async function call(rpc, method, args) {
			const result = await rpc.call("/api", `eshLanguage/${method}`, { args });
			if (!result.ok) throw new Error(result.error?.message ?? "language_rpc_failed");
			return result.value;
		}
		/** User-facing label for a stable Host error message. */
		function panelError(error) {
			const code = error instanceof Error ? error.message : String(error);
			switch (code) {
				case "chinese_residue": return "英文里仍有中文，请删除后再发送";
				case "english_empty": return "英文译文不能为空";
				case "english_too_large": return "英文译文太长";
				case "review_not_found": return "这次确认已结束";
				case "review_not_ready": return "这次确认目前不可发送";
				case "review_not_error": return "当前不是翻译失败状态";
				case "language_rpc_failed": return "语言服务不可达";
				default: return code.startsWith("翻译失败") ? code : `语言服务错误（${code}）`;
			}
		}
		/** Shared caption style. */
		const CAPTION = {
			fontSize: "12px",
			color: "rgba(128,128,128,0.9)",
			marginBottom: "4px"
		};
		/** Chip style shared by the mode and decision buttons. */
		const CHIP_STYLE = {
			padding: "2px 8px",
			borderRadius: "999px",
			border: "1px solid rgba(128,128,128,0.35)",
			background: "transparent",
			color: "rgba(128,128,128,0.95)",
			fontSize: "11px",
			cursor: "pointer"
		};
		/** Catalog domain labels as the user reads them. */
		const DOMAIN_LABELS = {
			hpc: "超算与传输",
			ops: "运维与网络",
			sim: "CFD 与仿真",
			viz: "作图与可视化",
			wrf: "WRF 模拟",
			comms: "通讯协作",
			agents: "Agent 调度",
			memory: "记忆宫殿",
			writing: "写作",
			research: "科研实验",
			governance: "技能治理",
			literature: "文献",
			engineering: "工程与代码"
		};
		/** Chinese label for one catalog domain slug. */
		function domainLabel(key) {
			return DOMAIN_LABELS[key] ?? key;
		}
		/** One probability as a whole percentage. */
		function percent(value) {
			return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
		}
		/** One review seat: original on the left, editable English on the right. */
		function LanguageReviewPanel(props) {
			const review = props.matched;
			const wire = review.wire;
			const [english, setEnglish] = (0, react.useState)(wire.english);
			const [status, setStatus] = (0, react.useState)(wire.status);
			const [error, setError] = (0, react.useState)(wire.error ?? "");
			const [busy, setBusy] = (0, react.useState)(false);
			const [auto, setAuto] = (0, react.useState)(wire.mode === "auto");
			(0, react.useEffect)(() => {
				setEnglish(wire.english);
				setStatus(wire.status);
				setError(wire.error ?? "");
			}, [
				wire.requestId,
				wire.status,
				wire.english,
				wire.error
			]);
			const send = async () => {
				if (busy) return;
				setBusy(true);
				setError("");
				try {
					await review.api.answer(wire.requestId, english);
					review.dismiss();
				} catch (caught) {
					setError(panelError(caught));
				} finally {
					setBusy(false);
				}
			};
			const cancel = async () => {
				if (busy) return;
				setBusy(true);
				try {
					props.inputActions?.setDraft(wire.original);
					await review.api.cancel(wire.requestId);
					review.dismiss();
				} catch (caught) {
					setError(panelError(caught));
				} finally {
					setBusy(false);
				}
			};
			const retry = async () => {
				if (busy) return;
				setBusy(true);
				setError("");
				try {
					const next = await review.api.retry(wire.requestId);
					setEnglish(next.english);
					setStatus(next.status);
					setError(next.error ?? "");
				} catch (caught) {
					setError(panelError(caught));
				} finally {
					setBusy(false);
				}
			};
			const toggleAuto = async (checked) => {
				setAuto(checked);
				setError("");
				try {
					await review.api.setMode(wire.sessionId, checked ? "auto" : "review");
				} catch (caught) {
					setError(panelError(caught));
				}
			};
			const decision = wire.decision;
			const alternatives = decision === void 0 ? "" : Object.entries(decision.probabilities).filter(([key]) => key !== decision.answer).sort((left, right) => right[1] - left[1]).slice(0, 4).map(([key, value]) => `${domainLabel(key)} ${percent(value)}`).join(" · ");
			const decisionRow = decision === void 0 ? null : h("div", {
				style: {
					...CAPTION,
					marginBottom: 0
				},
				title: alternatives === "" ? void 0 : `其他：${alternatives}`
			}, `认知层 · ${domainLabel(decision.answer)} ${percent(decision.p)}${decision.band === "" ? "" : `（${decision.band}）`}${alternatives === "" ? "" : ` · 其他 ${alternatives}`}`);
			const footer = h("div", { style: {
				display: "flex",
				alignItems: "center",
				gap: "8px",
				flexWrap: "wrap"
			} }, h("label", { style: {
				fontSize: "12px",
				color: "rgba(128,128,128,0.95)"
			} }, h("input", {
				type: "checkbox",
				checked: auto,
				onChange: (event) => {
					toggleAuto(event.target.checked);
				}
			}), " 自动模式（以后的中文直接发送英文）"), h("span", { style: {
				color: "#d33",
				fontSize: "12px"
			} }, error), h("span", { style: { flex: "1" } }), h("button", {
				type: "button",
				disabled: busy,
				onClick: () => {
					cancel();
				}
			}, "取消"), status === "error" ? h("button", {
				type: "button",
				disabled: busy,
				onClick: () => {
					retry();
				}
			}, "重试翻译") : h("button", {
				type: "button",
				disabled: busy,
				onClick: () => {
					send();
				}
			}, "发送英文"));
			if (status === "error") return h("div", { style: {
				display: "flex",
				flexDirection: "column",
				gap: "8px",
				padding: "10px 12px",
				width: "100%",
				boxSizing: "border-box"
			} }, decisionRow, h("div", { style: CAPTION }, "中文原文（尚未发送）"), h("pre", { style: {
				whiteSpace: "pre-wrap",
				margin: 0,
				maxHeight: "180px",
				overflow: "auto",
				fontSize: "13px"
			} }, wire.original), h("div", { style: {
				color: "#d33",
				fontSize: "13px"
			} }, `英文译文未就绪：${wire.error ?? error}`), footer);
			return h("div", { style: {
				display: "flex",
				flexDirection: "column",
				gap: "8px",
				padding: "10px 12px",
				width: "100%",
				boxSizing: "border-box"
			} }, decisionRow, h("div", { style: {
				display: "grid",
				gridTemplateColumns: "1fr 1fr",
				gap: "12px",
				alignItems: "stretch"
			} }, h("div", { style: { minWidth: 0 } }, h("div", { style: CAPTION }, "中文原文"), h("pre", { style: {
				whiteSpace: "pre-wrap",
				margin: 0,
				maxHeight: "240px",
				overflow: "auto",
				fontSize: "13px"
			} }, wire.original)), h("div", { style: { minWidth: 0 } }, h("div", { style: CAPTION }, "英文译文（可编辑，发送给模型的就是这里）"), h("textarea", {
				value: english,
				onChange: (event) => {
					setEnglish(event.target.value);
				},
				spellCheck: false,
				style: {
					width: "100%",
					minHeight: "160px",
					maxHeight: "240px",
					resize: "vertical",
					boxSizing: "border-box",
					fontSize: "13px",
					fontFamily: "inherit"
				}
			}))), footer);
		}
		/**
		* Install the review poller and the composer seat.
		* @param ctx - Client root context.
		*/
		function apply(ctx) {
			const rpc = ctx.connection.rpc;
			const api = {
				answer: async (requestId, english) => {
					await call(rpc, "answer", {
						requestId,
						english
					});
				},
				cancel: async (requestId) => {
					await call(rpc, "cancel", { requestId });
				},
				retry: async (requestId) => await call(rpc, "retry", { requestId }),
				setMode: async (sessionId, mode) => {
					await call(rpc, "setMode", {
						sessionId,
						mode
					});
				},
				currentMode: async () => (await call(rpc, "currentMode", {})).mode,
				setCurrentMode: async (mode) => {
					await call(rpc, "setCurrentMode", { mode });
				},
				latestDecision: async () => await call(rpc, "latestDecision", {}),
				translateDisplay: async (text) => (await call(rpc, "translateDisplay", { text })).text
			};
			const publish = ctx.uiSession.registerPendingInteraction(() => -1);
			const active = /* @__PURE__ */ new Map();
			const decisionState = {
				value: null,
				listeners: /* @__PURE__ */ new Set()
			};
			const setDecision = (value) => {
				decisionState.value = value;
				for (const listener of decisionState.listeners) listener();
			};
			let timer;
			let inFlight = false;
			const displayCache = /* @__PURE__ */ new Map();
			const translateDisplay = (text) => {
				const cached = displayCache.get(text);
				if (cached !== void 0) return cached;
				const pending = api.translateDisplay(text);
				displayCache.set(text, pending);
				pending.catch(() => {
					displayCache.delete(text);
				});
				if (displayCache.size > 200) {
					const oldest = displayCache.keys().next().value;
					if (oldest !== void 0) displayCache.delete(oldest);
				}
				return pending;
			};
			const sync = async () => {
				if (inFlight) return;
				inFlight = true;
				try {
					const [pendingResult, decisionResult] = await Promise.allSettled([call(rpc, "pending", {}), api.latestDecision()]);
					if (decisionResult.status === "fulfilled" && decisionResult.value !== null) setDecision(decisionResult.value);
					if (pendingResult.status !== "fulfilled") return;
					const list = pendingResult.value;
					const seen = /* @__PURE__ */ new Set();
					for (const wire of list) {
						seen.add(wire.requestId);
						const existing = active.get(wire.requestId);
						if (existing !== void 0) {
							existing.review.wire = wire;
							continue;
						}
						const review = new PendingReview(wire, api);
						const unpublish = publish(review, async () => {
							try {
								await api.cancel(wire.requestId);
							} catch {}
						});
						const item = {
							review,
							unpublish
						};
						review.dismiss = () => {
							unpublish();
							active.delete(wire.requestId);
						};
						active.set(wire.requestId, item);
					}
					for (const [requestId, item] of active) {
						if (seen.has(requestId)) continue;
						item.unpublish();
						active.delete(requestId);
					}
				} catch {} finally {
					inFlight = false;
				}
			};
			const start = () => {
				if (timer !== void 0) return;
				sync();
				timer = setInterval(() => {
					sync();
				}, 800);
			};
			const stop = () => {
				if (timer === void 0) return;
				clearInterval(timer);
				timer = void 0;
				sync();
			};
			ctx.effect(() => {
				const status = ctx.uiSession.sessionStatus;
				const reconcile = () => {
					if ([...status.getSnapshot().values()].some((item) => item.running === true)) start();
					else stop();
				};
				const off = status.subscribe(reconcile);
				reconcile();
				return () => {
					off();
					stop();
					for (const item of active.values()) item.unpublish();
					active.clear();
				};
			}, "esh-language: review polling");
			ctx.slots.inject("conversation.composer", () => ctx.slots.register({
				name: "conversation.composer",
				priority: 2,
				select: ({ pendingInteraction }) => pendingInteraction?.kind === "language-review" ? pendingInteraction : null
			}, LanguageReviewPanel));
			/** One small chip below the composer: switch between confirm and auto. */
			const LanguageModeChip = () => {
				const [mode, setMode] = (0, react.useState)(null);
				(0, react.useEffect)(() => {
					let live = true;
					api.currentMode().then((value) => {
						if (live) setMode(value);
					}).catch(() => {});
					return () => {
						live = false;
					};
				}, []);
				if (mode === null) return null;
				const next = mode === "auto" ? "review" : "auto";
				return h("button", {
					type: "button",
					title: "ScienceCome 翻译层：中文先译成英文",
					onClick: () => {
						setMode(next);
						api.setCurrentMode(next).catch(() => {
							setMode(mode);
						});
					},
					style: {
						...CHIP_STYLE,
						margin: "2px 0 0 2px"
					}
				}, mode === "auto" ? "译·自动" : "译·确认");
			};
			/** Latest catalog decision, expandable into its alternatives. */
			const DecisionChip = () => {
				const [decision, setDecision] = (0, react.useState)(decisionState.value);
				const [open, setOpen] = (0, react.useState)(false);
				(0, react.useEffect)(() => {
					const off = () => {
						decisionState.listeners.delete(listener);
					};
					const listener = () => {
						setDecision(decisionState.value);
					};
					decisionState.listeners.add(listener);
					setDecision(decisionState.value);
					return off;
				}, []);
				if (decision === null) return null;
				const label = domainLabel(decision.answer);
				const alternatives = Object.entries(decision.probabilities).filter(([key]) => key !== decision.answer).sort((left, right) => right[1] - left[1]).slice(0, 4);
				return h("div", { style: {
					display: "flex",
					flexDirection: "column",
					gap: "6px",
					alignItems: "flex-start"
				} }, h("button", {
					type: "button",
					title: "ScienceCome 决策层：技能清单第一层判定",
					onClick: () => {
						setOpen((value) => !value);
					},
					style: {
						...CHIP_STYLE,
						margin: "2px 0 0 2px"
					}
				}, `认知 · ${label} ${percent(decision.p)}`), open ? h("div", { style: {
					display: "flex",
					flexDirection: "column",
					gap: "3px",
					padding: "8px 10px",
					border: "1px solid rgba(128,128,128,0.3)",
					borderRadius: "8px",
					background: "rgba(128,128,128,0.06)",
					fontSize: "12px",
					maxWidth: "360px"
				} }, h("div", { style: CAPTION }, `决策层 · catalog · ${decision.mode === "" ? "live" : decision.mode}`), h("div", { style: { fontWeight: 600 } }, `${label}（${decision.answer}） ${percent(decision.p)}`), ...alternatives.map(([key, value]) => h("div", {
					key,
					style: { color: "rgba(128,128,128,0.95)" }
				}, `${domainLabel(key)}（${key}） ${percent(value)}`))) : null);
			};
			/** Both ScienceCome layers in the composer dock: translation mode and decision. */
			const ScienceComeDock = () => h("div", { style: {
				display: "flex",
				gap: "4px",
				alignItems: "flex-start",
				flexWrap: "wrap"
			} }, h(LanguageModeChip), h(DecisionChip));
			ctx.slots.inject("conversation.composer.dock", () => ctx.slots.register({
				name: "conversation.composer.dock",
				id: "es-sciencecome-layers",
				order: 60
			}, ScienceComeDock));
			/** Settled assistant answers render in Chinese; the English original stays one click away. */
			const TranslatedAssistantText = (props) => {
				const owner = props.matched;
				const [translated, setTranslated] = (0, react.useState)(null);
				const [failed, setFailed] = (0, react.useState)(false);
				const [showOriginal, setShowOriginal] = (0, react.useState)(false);
				(0, react.useEffect)(() => {
					setTranslated(null);
					setFailed(false);
					setShowOriginal(false);
					if (owner.streaming || owner.text.trim() === "" || !/[A-Za-z]/.test(owner.text)) return;
					let live = true;
					translateDisplay(owner.text).then((value) => {
						if (live) setTranslated(value);
					}).catch(() => {
						if (live) setFailed(true);
					});
					return () => {
						live = false;
					};
				}, [owner.text, owner.streaming]);
				return h("div", { style: {
					display: "flex",
					flexDirection: "column",
					gap: "2px"
				} }, h(_deepseek_ai_dsh_client_ui_primitives.MarkdownText, {
					text: translated !== null && !showOriginal ? translated : owner.text,
					streaming: owner.streaming,
					labels: owner.labels,
					fileMentions: owner.fileMentions,
					pathImages: owner.pathImages,
					textInteractionSource: owner.textInteractionSource
				}), translated !== null ? h("button", {
					type: "button",
					onClick: () => {
						setShowOriginal((value) => !value);
					},
					style: {
						...CHIP_STYLE,
						alignSelf: "flex-start",
						fontSize: "10px",
						padding: "1px 6px"
					}
				}, showOriginal ? "显示中文" : "英文原文") : failed ? h("span", { style: {
					fontSize: "11px",
					color: "rgba(128,128,128,0.9)"
				} }, "中文显示暂不可用") : null);
			};
			ctx.slots.inject("conversation.chat.assistant.text", () => ctx.slots.register({
				name: "conversation.chat.assistant.text",
				priority: 1,
				select: (owner) => owner
			}, TranslatedAssistantText));
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		exports.name = name;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map