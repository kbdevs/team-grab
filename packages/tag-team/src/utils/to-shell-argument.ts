const PLAIN_ARGUMENT_PATTERN = /^[\w./@:-]+$/;

// Agents paste the commands they are shown into a shell, and a branch can be
// called $(anything).
export const toShellArgument = (value: string): string =>
  PLAIN_ARGUMENT_PATTERN.test(value) ? value : `'${value.replaceAll("'", `'\\''`)}'`;
