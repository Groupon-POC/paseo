/** A signature shaped like Claude's: field 2 > field 1 > field 8 carries the block kind. */
export function signatureOfKind(kind: string): string {
  const kindBytes = [...Buffer.from(kind, "utf8")];
  const header = [0x08, 0x13, 0x18, 0x02, 0x38, 0x01, 0x42, kindBytes.length, ...kindBytes];
  const opaqueTail = Array.from({ length: 600 }, (_, index) => index % 251);
  const envelopeBody = [0x0a, header.length, ...header, 0x12, 0x0c, ...opaqueTail.slice(0, 12)];
  const envelopeLength = envelopeBody.length + opaqueTail.length;
  const lengthVarint = [(envelopeLength & 0x7f) | 0x80, envelopeLength >> 7];
  const bytes = [0x08, 0x04, 0x12, ...lengthVarint, ...envelopeBody, ...opaqueTail];
  return Buffer.from(bytes).toString("base64");
}
