import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchMaterialCatalog } from "./materialCatalog";

const mocks = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));

describe("complete material catalog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("loads all 1218 materials despite a smaller server page cap", async () => {
    const rows = Array.from({ length: 1218 }, (_, i) => ({ id: String(i) }));
    const query = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn(async (start: number) => ({ data: rows.slice(start, start + 200), error: null })),
    };
    mocks.from.mockReturnValue(query);
    expect(await fetchMaterialCatalog()).toEqual(rows);
    expect(query.range.mock.calls.map(([start]) => start)).toEqual([0, 200, 400, 600, 800, 1000, 1200, 1218]);
    expect(query.eq).not.toHaveBeenCalled();
    expect(query.order).toHaveBeenCalledWith("id");
  });

  it("only requests active materials for OT selection", async () => {
    const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range: vi.fn().mockResolvedValue({ data: [], error: null }) };
    mocks.from.mockReturnValue(query);
    expect(await fetchMaterialCatalog(true)).toEqual([]);
    expect(query.eq).toHaveBeenCalledWith("active", true);
  });

  it("rejects partial results when a later page fails", async () => {
    const error = new Error("read failed");
    const query = { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range: vi.fn().mockResolvedValueOnce({ data: [{ id: "1" }], error: null }).mockResolvedValueOnce({ data: null, error }) };
    mocks.from.mockReturnValue(query);
    await expect(fetchMaterialCatalog()).rejects.toBe(error);
  });
});