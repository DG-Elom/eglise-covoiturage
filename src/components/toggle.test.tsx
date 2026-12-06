import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Toggle } from "./toggle";

describe("Toggle", () => {
  it("est un interrupteur nommé qui reflète son état", () => {
    render(<Toggle checked={false} onChange={() => {}} aria-label="Sons de notification" />);
    const sw = screen.getByRole("switch", { name: "Sons de notification" });
    expect(sw).toHaveAttribute("aria-checked", "false");
  });

  it("appelle onChange au clic", () => {
    const onChange = vi.fn();
    render(<Toggle checked onChange={onChange} aria-label="SMS" />);
    fireEvent.click(screen.getByRole("switch", { name: "SMS" }));
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("garde une piste éteinte assez contrastée et une zone tactile étendue", () => {
    render(<Toggle checked={false} onChange={() => {}} aria-label="X" />);
    const cls = screen.getByRole("switch").className;
    expect(cls).toContain("bg-slate-500");
    expect(cls).toContain("before:-inset-y-2.5");
  });
});
