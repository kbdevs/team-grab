import { createInterface } from "node:readline/promises";

export const confirm = async (question: string): Promise<boolean> => {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await prompt.question(`${question} (Y/n) `);
    return !/^n/i.test(answer.trim());
  } finally {
    prompt.close();
  }
};
