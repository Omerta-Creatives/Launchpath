import { describe, expect, it } from "vitest";
import { generateQrMatrix, generateQrSvgDataUri } from "./qr-svg";

describe("qr-svg", () => {
  it("generates a 21x21 Version 1 matrix for short strings with valid finder patterns", () => {
    const matrix = generateQrMatrix("LaunchPath");
    expect(matrix).toHaveLength(21);
    expect(matrix[0]).toHaveLength(21);

    // Top-left, top-right, and bottom-left 7x7 finder corners and centers must be dark
    expect(matrix[0][0]).toBe(true);
    expect(matrix[3][3]).toBe(true);
    expect(matrix[0][20]).toBe(true);
    expect(matrix[3][17]).toBe(true);
    expect(matrix[20][0]).toBe(true);
    expect(matrix[17][3]).toBe(true);
  });

  it("scales cleanly to higher QR versions for realistic Better Auth TOTP URIs", () => {
    const totpUri =
      "otpauth://totp/LaunchPath:demolablaze%40gmail.com?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=LaunchPath&digits=6&period=30";
    const uri = generateQrSvgDataUri(totpUri);
    expect(uri.startsWith("data:image/svg+xml;utf8,")).toBe(true);
    const decoded = decodeURIComponent(uri.replace("data:image/svg+xml;utf8,", ""));
    expect(decoded).toContain("<svg");
    expect(decoded).toContain("<path d=\"M");
  });
});
