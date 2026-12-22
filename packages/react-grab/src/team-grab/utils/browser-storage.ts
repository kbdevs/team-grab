// Storage throws in private windows and sandboxed frames. Commenting still
// works there; it just forgets the visitor's name between visits.
export const readStoredText = (storage: () => Storage, key: string): string => {
  try {
    return storage().getItem(key) ?? "";
  } catch {
    return "";
  }
};

export const writeStoredText = (storage: () => Storage, key: string, value: string): void => {
  try {
    if (value) storage().setItem(key, value);
    else storage().removeItem(key);
  } catch {}
};
