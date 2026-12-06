import { afterEach, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
}));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/components/map", () => ({ Map: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

import { PublierDemande } from "../form";

const adresse = { id: "a", address: "Rue Serpenoise, Metz", lat: 49.11, lng: 6.17 };

describe("PublierDemande", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("publie la demande et confirme clairement", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    render(<PublierDemande adresse={adresse} culteId="c1" date="2026-12-13" sens="aller" />);

    fireEvent.click(screen.getByRole("button", { name: /Demande quand même/ }));

    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Ta demande est publiée/));
    expect(fetchMock).toHaveBeenCalledWith("/api/demandes", expect.objectContaining({ method: "POST" }));
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body).toMatchObject({ culte_id: "c1", date: "2026-12-13", sens: "aller", pickup_lat: 49.11 });
  });

  it("garde le bouton si l'envoi échoue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "x" }) }));
    render(<PublierDemande adresse={adresse} culteId="c1" date="2026-12-13" sens="retour" />);
    fireEvent.click(screen.getByRole("button", { name: /Demande quand même/ }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Demande quand même/ })).toBeEnabled());
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
