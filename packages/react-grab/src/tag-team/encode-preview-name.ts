// encodeURIComponent leaves these alone, but a branch like feat(nav) would then
// break the shell commands that agents are given.
const SHELL_CHARACTER_PATTERN = /[!'()*]/g;

export const encodePreviewName = (name: string): string =>
  encodeURIComponent(name).replace(SHELL_CHARACTER_PATTERN, (character) => {
    const code = character.charCodeAt(0).toString(16).toUpperCase();
    return `%${code}`;
  });
