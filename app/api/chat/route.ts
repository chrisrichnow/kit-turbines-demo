import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { systemPrompt } from "@/lib/config";

const client = new Anthropic();

// Content can be plain text OR an array of blocks (text, image, document).
type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } }
  | { type: "document"; source: { type: "base64"; media_type: string; data: string } };

type Message = {
  role: "user" | "assistant";
  content: string | ContentBlock[];
};

export async function POST(req: NextRequest) {
  try {
    const { messages }: { messages: Message[] } = await req.json();

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 });
    }

    // Initiate the stream — API errors (429, 503) throw here before any response is sent
    const stream = client.messages.stream({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      system: systemPrompt,
      messages: messages as Parameters<typeof client.messages.create>[0]["messages"],
    });

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            if (
              chunk.type === "content_block_delta" &&
              chunk.delta.type === "text_delta"
            ) {
              controller.enqueue(encoder.encode(chunk.delta.text));
            }
          }

          // Append truncation warning if Claude hit the token limit
          const finalMessage = await stream.finalMessage();
          if (finalMessage.stop_reason === "max_tokens") {
            controller.enqueue(
              encoder.encode(
                "\n\n---\n*Note: This response was cut short. If the quote is incomplete, try requesting fewer parts at once or ask me to continue.*"
              )
            );
          }

          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err: unknown) {
    console.error("Claude API error:", err);

    const status = (err as { status?: number })?.status;
    if (status === 429) {
      return NextResponse.json(
        { error: "rate_limit", message: "Too many requests — wait a moment and try again." },
        { status: 429 }
      );
    }
    if (status === 529 || status === 503) {
      return NextResponse.json(
        { error: "overloaded", message: "Claude is overloaded right now — try again in a few seconds." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: "api_failed", message: "Something went wrong on our end. Please try again." },
      { status: 500 }
    );
  }
}
