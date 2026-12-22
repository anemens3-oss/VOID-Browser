const crypto = require("node:crypto");

// CRX3 uses a small protobuf header. Only length-delimited fields are needed here.
function fields(buf) {
  let pos = 0;
  const result = new Map();
  function varint() {
    let value = 0, shift = 0;
    for (let n = 0; n < 5 && pos < buf.length; n++) {
      const b = buf[pos++]; value += (b & 127) * 2 ** shift;
      if (!(b & 128)) return value;
      shift += 7;
    }
    throw Error("Повреждён заголовок CRX");
  }
  while (pos < buf.length) {
    const tag = varint(), wire = tag & 7, id = Math.floor(tag / 8);
    if (!id) throw Error("Некорректное поле CRX");
    if (wire === 0) { varint(); continue; }
    if (wire !== 2) throw Error("Неизвестный формат заголовка CRX");
    const size = varint();
    if (size > buf.length - pos) throw Error("Обрезанный заголовок CRX");
    const list = result.get(id) || [];
    list.push(buf.subarray(pos, pos + size)); result.set(id, list); pos += size;
  }
  return result;
}
function idFromKey(key) {
  return [...crypto.createHash("sha256").update(key).digest().subarray(0, 16)]
    .map(b => String.fromCharCode(97 + (b >> 4), 97 + (b & 15))).join("");
}
function verifyCrx(buf, expectedId) {
  if (!Buffer.isBuffer(buf) || buf.length < 16 || buf.toString("ascii", 0, 4) !== "Cr24" || buf.readUInt32LE(4) !== 3)
    throw Error("Требуется подписанный пакет CRX3");
  const size = buf.readUInt32LE(8), end = 12 + size;
  if (size > 1024 * 1024 || end >= buf.length) throw Error("Некорректный заголовок CRX3");
  const header = fields(buf.subarray(12, end)), signed = header.get(10000)?.[0];
  if (!signed) throw Error("Отсутствуют подписанные данные CRX");
  const id = fields(signed).get(1)?.[0];
  if (!id || id.length !== 16) throw Error("Некорректный ID CRX");
  const encoded = [...id].map(b => String.fromCharCode(97+(b>>4),97+(b&15))).join("");
  if (encoded !== expectedId) throw Error("ID пакета не совпадает с запрошенным");
  const length = Buffer.alloc(4); length.writeUInt32LE(signed.length);
  const prefix = Buffer.concat([Buffer.from("CRX3 SignedData\0"), length, signed]);
  const zip = buf.subarray(end);
  for (const [field, type] of [[2, "rsa"], [3, "ec"]]) {
    for (const proof of header.get(field) || []) {
      try {
        const p = fields(proof), key = p.get(1)?.[0], sig = p.get(2)?.[0];
        if (!key || !sig || idFromKey(key) !== expectedId) continue;
        const pub = crypto.createPublicKey({key, format:"der", type:"spki"});
        if (pub.asymmetricKeyType !== type) continue;
        const verifier = crypto.createVerify("sha256");
        verifier.update(prefix); verifier.update(zip); verifier.end();
        if (verifier.verify(pub, sig)) return { zip, publicKey: key.toString("base64") };
      } catch {}
    }
  }
  throw Error("Подпись CRX не подтверждена");
}
module.exports = { verifyCrx, idFromKey };
