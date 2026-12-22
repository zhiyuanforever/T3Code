/** 类型化数组 <-> base64（浏览器与 Node 通用） */
function bytesToB64(bytes: Uint8Array): string {
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CH)));
  return btoa(s);
}
function b64ToBytes(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
export function f32ToB64(a: Float32Array): string { return bytesToB64(new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); }
export function b64ToF32(s: string): Float32Array { const b = b64ToBytes(s); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); }
export function u8ToB64(a: Uint8Array): string { return bytesToB64(a); }
export function b64ToU8(s: string): Uint8Array { return b64ToBytes(s); }
