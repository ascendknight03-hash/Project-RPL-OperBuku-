import { describe, expect, it } from "vitest";

// Test contoh untuk simulasi CI (Tugas P11).
// Hijau: biarkan angka 2. Merah (gagal sengaja): ubah menjadi 3, push, lalu lihat tab Actions di GitHub.
describe("CI demo", () => {
  it("penjumlahan dasar", () => {
    expect(1 + 1).toBe(2);
  });
});
