// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/repo/house-provider", () => ({ useHouseContext: () => ({ snapshot: null, now: new Date(), apply: vi.fn() }) }));

import { ConfessorPanel, type ChatApi } from "@/components/confessor/confessor-panel";

// jsdom has no layout: give the panel the two browser calls it makes on mount.
Element.prototype.scrollIntoView = vi.fn();
window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), onchange: null, dispatchEvent: vi.fn() })) as unknown as typeof window.matchMedia;

afterEach(cleanup);

const chatWith = (sendMessage: ChatApi["sendMessage"]): ChatApi => ({ messages: [], status: "ready", sendMessage, clear: vi.fn(), stop: vi.fn() });

describe("a question seeded from a button", () => {
  it("is sent once, even when React runs the effect twice (StrictMode)", () => {
    const send = vi.fn();
    const handled = vi.fn();
    render(
      <React.StrictMode>
        <ConfessorPanel chat={chatWith(send)} prompt="Explain the recall on my laptop" onPromptHandled={handled} onClose={vi.fn()} />
      </React.StrictMode>,
    );
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ text: "Explain the recall on my laptop" });
  });

  it("is sent once when the chat object changes before the prompt is cleared", () => {
    const send = vi.fn();
    const props = { onPromptHandled: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<ConfessorPanel chat={chatWith(send)} prompt="What is draining me?" {...props} />);
    rerender(<ConfessorPanel chat={chatWith(send)} prompt="What is draining me?" {...props} />);
    rerender(<ConfessorPanel chat={chatWith(send)} prompt="What is draining me?" {...props} />);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("the same question can be asked again once the first was cleared", () => {
    const send = vi.fn();
    const props = { onPromptHandled: vi.fn(), onClose: vi.fn() };
    const { rerender } = render(<ConfessorPanel chat={chatWith(send)} prompt="What is draining me?" {...props} />);
    rerender(<ConfessorPanel chat={chatWith(send)} prompt={null} {...props} />);
    rerender(<ConfessorPanel chat={chatWith(send)} prompt="What is draining me?" {...props} />);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("waits while an answer is being written, then sends once", () => {
    const send = vi.fn();
    const props = { onPromptHandled: vi.fn(), onClose: vi.fn() };
    const busy: ChatApi = { ...chatWith(send), status: "streaming" };
    const { rerender } = render(<ConfessorPanel chat={busy} prompt="Next question" {...props} />);
    expect(send).not.toHaveBeenCalled();
    rerender(<ConfessorPanel chat={chatWith(send)} prompt="Next question" {...props} />);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
