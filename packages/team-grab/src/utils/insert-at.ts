export const insertAt = (contents: Buffer, index: number, insertion: string): Buffer =>
  Buffer.concat([contents.subarray(0, index), Buffer.from(insertion), contents.subarray(index)]);
