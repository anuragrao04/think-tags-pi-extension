import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";

const OPEN = "<think>";
const CLOSE = "</think>";

type TextPart = { type: "text"; text: string };
type ThinkingPart = { type: "thinking"; thinking: string };
type ContentPart = TextPart | ThinkingPart;

function splitThinkTags(text: string): ContentPart[] {
	const parts: ContentPart[] = [];
	let index = 0;
	let inThinking = false;
	let buffer = "";

	const flush = () => {
		if (!buffer) return;
		if (inThinking) parts.push({ type: "thinking", thinking: buffer });
		else parts.push({ type: "text", text: buffer });
		buffer = "";
	};

	while (index < text.length) {
		if (text.startsWith(OPEN, index)) {
			flush();
			inThinking = true;
			index += OPEN.length;
			continue;
		}
		if (text.startsWith(CLOSE, index)) {
			flush();
			inThinking = false;
			index += CLOSE.length;
			continue;
		}
		buffer += text[index];
		index++;
	}

	flush();
	return parts;
}

export default function (pi: ExtensionAPI) {
	pi.on("message_update", async (event) => {
		const message = event.message as any;
		if (!message || message.role !== "assistant" || !Array.isArray(message.content)) return;

		for (const part of message.content) {
			if (part?.type !== "text" || typeof part.text !== "string") continue;
			if (!part.text.includes(OPEN) && !part.text.includes(CLOSE)) continue;

			const parsed = splitThinkTags(part.text);
			if (parsed.length === 0) continue;

			message.content = [
				...message.content.filter((p: any) => p !== part),
				...parsed,
			];
			return;
		}
	});

	pi.on("message_end", async (event) => {
		const message = event.message as any;
		if (!message || message.role !== "assistant" || !Array.isArray(message.content)) return;

		const nextContent: ContentPart[] = [];
		let changed = false;

		for (const part of message.content) {
			if (part?.type === "text" && typeof part.text === "string" && (part.text.includes(OPEN) || part.text.includes(CLOSE))) {
				nextContent.push(...splitThinkTags(part.text));
				changed = true;
			} else {
				nextContent.push(part);
			}
		}

		if (changed) {
			message.content = nextContent;
		}
	});
}
