export function decodePcm16Base64(base64: string): {
  left: Float32Array;
  right: Float32Array;
  rms: number;
} {
  const bin = atob(base64);
  const byteLen = bin.length;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer, 0, Math.floor(byteLen / 2));
  const frames = Math.floor(int16.length / 2);
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  let energy = 0;
  for (let i = 0; i < frames; i++) {
    const l = int16[i * 2] / 32768;
    const r = int16[i * 2 + 1] / 32768;
    left[i] = l;
    right[i] = r;
    energy += l * l + r * r;
  }
  const rms = frames > 0 ? Math.sqrt(energy / (frames * 2)) : 0;
  return {left, right, rms};
}
