import assert from "node:assert/strict";
import { test } from "node:test";
import { crc32, createZip, fileSlug } from "../src/lib/zip.ts";

test("crc32 coincide con el valor de referencia", () => {
  assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
});

// Lector mínimo del directorio central: comprueba firmas, nombres, tamaños y CRC
function readZip(zip: Uint8Array) {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  assert.equal(view.getUint32(end, true), 0x06054b50);
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const files: Record<string, Uint8Array> = {};
  for (let i = 0; i < count; i++) {
    assert.equal(view.getUint32(at, true), 0x02014b50);
    const crc = view.getUint32(at + 16, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(zip.subarray(at + 46, at + 46 + nameLength));
    assert.equal(view.getUint32(local, true), 0x04034b50);
    const start = local + 30 + view.getUint16(local + 26, true);
    const data = zip.subarray(start, start + size);
    assert.equal(crc32(data), crc);
    files[name] = data;
    at += 46 + nameLength;
  }
  return files;
}

test("el ZIP conserva nombres, contenido y CRC", () => {
  const zip = createZip([
    { name: "01-eren-en-el-mar.jpg", data: new Uint8Array([1, 2, 3, 4]) },
    { name: "Fuentes.md", data: new TextEncoder().encode("# Créditos ñ") },
  ]);
  const files = readZip(zip);
  assert.deepEqual(Object.keys(files), ["01-eren-en-el-mar.jpg", "Fuentes.md"]);
  assert.deepEqual([...files["01-eren-en-el-mar.jpg"]], [1, 2, 3, 4]);
  assert.equal(new TextDecoder().decode(files["Fuentes.md"]), "# Créditos ñ");
});

test("fileSlug crea nombres de archivo seguros", () => {
  assert.equal(fileSlug("Eren besa la mano de Historia: ¡la ceremonia!"), "eren-besa-la-mano-de-historia-la-ceremon");
  assert.equal(fileSlug("¿?"), "escena");
});
