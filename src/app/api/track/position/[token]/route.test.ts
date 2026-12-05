// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockVerify = vi.fn();
vi.mock("@/lib/track-token", () => ({
  verifyTrackToken: (token: string) => mockVerify(token),
}));

type Row = Record<string, unknown> | null;
let reservationRow: Row = null;
let positionRow: Row = null;
const fromCalls: string[] = [];

const mockCreateServiceClient = vi.fn(() => ({
  from: (table: string) => {
    fromCalls.push(table);
    const row = table === "reservations" ? reservationRow : positionRow;
    const chain = {
      select: () => chain,
      eq: () => chain,
      maybeSingle: async () => ({ data: row, error: null }),
    };
    return chain;
  },
}));
vi.mock("@supabase/supabase-js", () => ({
  createClient: (...args: unknown[]) => mockCreateServiceClient(...(args as [])),
}));

const ctx = { params: Promise.resolve({ token: "tok" }) };

function acceptedReservation(overrides: Record<string, unknown> = {}) {
  return {
    trajet_instance_id: "inst-1",
    passager_id: "passager-1",
    statut: "accepted",
    trajets_instances: { trajets: { profiles: { prenom: "Jean" } } },
    ...overrides,
  };
}

describe("GET /api/track/position/[token]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fromCalls.length = 0;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
    mockVerify.mockResolvedValue({ reservationId: "res-1", passagerId: "passager-1" });
    reservationRow = acceptedReservation();
    positionRow = { lat: 49.1, lng: 6.2, updated_at: "2026-12-05T10:00:00Z" };
  });

  it("401 si le jeton est invalide ou expiré, sans lire la base", async () => {
    mockVerify.mockResolvedValue(null);
    const { GET } = await import("./route");
    const res = await GET(new Request("http://x/api/track/position/tok"), ctx);
    expect(res.status).toBe(401);
    expect(mockCreateServiceClient).not.toHaveBeenCalled();
  });

  it("503 si la clé service_role manque", async () => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const { GET } = await import("./route");
    const res = await GET(new Request("http://x/api/track/position/tok"), ctx);
    expect(res.status).toBe(503);
  });

  it("404 si la réservation n'existe pas", async () => {
    reservationRow = null;
    const { GET } = await import("./route");
    const res = await GET(new Request("http://x/api/track/position/tok"), ctx);
    expect(res.status).toBe(404);
  });

  it("403 si la réservation appartient à un autre passager que celui du jeton", async () => {
    reservationRow = acceptedReservation({ passager_id: "autre" });
    const { GET } = await import("./route");
    const res = await GET(new Request("http://x/api/track/position/tok"), ctx);
    expect(res.status).toBe(403);
    expect(fromCalls).not.toContain("track_positions");
  });

  it.each(["pending", "cancelled", "refused", "completed"])(
    "403 si la réservation est %s (lien coupé)",
    async (statut) => {
      reservationRow = acceptedReservation({ statut });
      const { GET } = await import("./route");
      const res = await GET(new Request("http://x/api/track/position/tok"), ctx);
      expect(res.status).toBe(403);
      expect(fromCalls).not.toContain("track_positions");
    },
  );

  it("404 si aucune position n'est disponible", async () => {
    positionRow = null;
    const { GET } = await import("./route");
    const res = await GET(new Request("http://x/api/track/position/tok"), ctx);
    expect(res.status).toBe(404);
  });

  it("200 avec la position et le prénom du conducteur, sans cache", async () => {
    const { GET } = await import("./route");
    const res = await GET(new Request("http://x/api/track/position/tok"), ctx);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toEqual({
      lat: 49.1,
      lng: 6.2,
      updatedAt: "2026-12-05T10:00:00Z",
      conducteurPrenom: "Jean",
      etaMinutes: null,
    });
  });
});
