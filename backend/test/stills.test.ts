import assert from "node:assert/strict";
import { test } from "node:test";
import { assertPublicUrl, extractImages, fandomCandidates, imageInfo, isPrivateAddress, signImage, verifyImage } from "../src/stills.js";

test("material: bloquea direcciones internas", async () => {
  for (const ip of ["127.0.0.1", "10.2.3.4", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1"]) {
    assert.equal(isPrivateAddress(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "151.101.1.1", "2606:4700::1111"]) assert.equal(isPrivateAddress(ip), false, ip);
  await assert.rejects(assertPublicUrl("http://127.0.0.1/admin"));
  await assert.rejects(assertPublicUrl("https://[::1]/"));
  await assert.rejects(assertPublicUrl("file:///etc/passwd"));
  await assert.rejects(assertPublicUrl("https://example.com:8443/x"));
  await assert.rejects(assertPublicUrl("https://user:pass@example.com/x"));
});

test("material: las URLs de imagen solo se sirven firmadas", () => {
  const token = signImage("https://static.wikia.nocookie.net/a.png");
  assert.equal(verifyImage(token), "https://static.wikia.nocookie.net/a.png");
  const [encoded] = token.split(".");
  assert.equal(verifyImage(`${Buffer.from("http://127.0.0.1/").toString("base64url")}.${token.split(".")[1]}`), null);
  assert.equal(verifyImage(`${encoded}.firma-falsa`), null);
  assert.equal(verifyImage("sin-firma"), null);
});

test("material: lee el tamaño de JPEG, PNG y WebP", () => {
  const png = Buffer.alloc(24); png.writeUInt32BE(0x89504e47, 0); png.writeUInt32BE(1920, 16); png.writeUInt32BE(1080, 20);
  assert.deepEqual(imageInfo(png), { type: "image/png", width: 1920, height: 1080 });
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0xd0, 0x05, 0x00, 0x03, 0, 0, 0, 0]);
  assert.deepEqual(imageInfo(jpeg), { type: "image/jpeg", width: 1280, height: 720 });
  const webp = Buffer.alloc(30); webp.write("RIFF", 0); webp.write("WEBP", 8); webp.write("VP8X", 12); webp.writeUIntLE(1279, 24, 3); webp.writeUIntLE(719, 27, 3);
  assert.deepEqual(imageInfo(webp), { type: "image/webp", width: 1280, height: 720 });
  assert.equal(imageInfo(Buffer.from("<html>")), null);
});

test("material: extrae imágenes grandes y descarta logos", () => {
  const html = `<meta property="og:image" content="/cover.jpg"><img src="/logo.png"><img width="120" src="/thumb.jpg">
    <img data-src="https://cdn.test/a.jpg"><img srcset="https://cdn.test/b-640.jpg 640w, https://cdn.test/b-1920.jpg 1920w"><img src="data:image/png;base64,AA">`;
  assert.deepEqual(extractImages(html, "https://site.test/post/1"), ["https://site.test/cover.jpg", "https://cdn.test/a.jpg", "https://cdn.test/b-1920.jpg"]);
});

test("material: propone la wiki de Fandom a partir del título", () => {
  assert.deepEqual(fandomCandidates(["Attack on Titan Season 3 Part 2", "Shingeki no Kyojin Season 3 Part 2", "進撃の巨人"]).slice(0, 2), ["attackontitan", "attackontitanseason3part2"]);
  assert.ok(fandomCandidates(["Frieren: Beyond Journey’s End", "Sousou no Frieren"]).includes("frieren"));
});
