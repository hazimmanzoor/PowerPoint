// Usual rates under Notification 9/2025-Central Tax (Rate), checked in December 2026 up to Notification 02/2026.
// A code can also cover goods at another rate: solar lamps, kerosene lanterns and chargers for electric vehicles are at 5%.
const electricalHsnRates: Record<string, { description: string; gstRate: number }> = {
  "8536": { description: "Switches, sockets, relays and electrical protection apparatus", gstRate: 18 },
  "8537": { description: "Electrical distribution boards and control panels", gstRate: 18 },
  "8539": { description: "Electric lamps and LED lighting", gstRate: 18 },
  "8544": { description: "Insulated electrical wire and cable", gstRate: 18 },
  "8545": { description: "Carbon electrodes and electrical carbon articles", gstRate: 18 },
  "8504": { description: "Transformers, stabilizers and static converters", gstRate: 18 },
  "8507": { description: "Electric accumulators and batteries", gstRate: 18 },
  "8414": { description: "Fans and ventilation equipment", gstRate: 18 },
  "8415": { description: "Air conditioning machines", gstRate: 18 },
  "9405": { description: "Light fittings and luminaires", gstRate: 18 },
  "3926": { description: "Plastic electrical accessories", gstRate: 18 },
  "7318": { description: "Screws, bolts, nuts and fasteners", gstRate: 18 },
};

export function isValidHsn(hsnCode: string): boolean {
  return /^\d{4,8}$/.test(hsnCode);
}

export function suggestHsnRate(hsnCode: string): {
  hsnCode: string;
  gstRate: number;
  description: string;
  source: "HSN_PREFIX" | "DEFAULT";
} {
  if (!isValidHsn(hsnCode)) {
    throw new Error("HSN code must contain 4 to 8 digits");
  }
  const match = electricalHsnRates[hsnCode.slice(0, 4)];
  return {
    hsnCode,
    gstRate: match?.gstRate ?? 18,
    description: match?.description ?? "General goods; confirm the applicable GST rate with your tax adviser",
    source: match ? "HSN_PREFIX" : "DEFAULT",
  };
}
