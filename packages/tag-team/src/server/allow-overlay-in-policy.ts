interface PolicyResult {
  policy: string;
  nonce: string;
}

const NONCE_PATTERN = /'nonce-([^']+)'/;
const NONCE_OR_HASH_PATTERN = /^'(?:nonce|sha256|sha384|sha512)-/;

const parsePolicy = (policy: string): Map<string, string[]> => {
  const directives = new Map<string, string[]>();
  for (const directive of policy.split(";")) {
    const [name, ...sources] = directive.trim().split(/\s+/);
    // Browsers keep the first copy of a repeated directive.
    if (name && !directives.has(name.toLowerCase())) directives.set(name.toLowerCase(), sources);
  }
  return directives;
};

const formatPolicy = (directives: Map<string, string[]>): string =>
  [...directives].map(([name, sources]) => [name, ...sources].join(" ")).join("; ");

const isInlineRestricted = (sources: string[]): boolean =>
  sources.some((source) => NONCE_OR_HASH_PATTERN.test(source) || source === "'strict-dynamic'");

interface AllowSourceOptions {
  directives: Map<string, string[]>;
  // Most specific first; browsers fall back through this list, then default-src.
  directiveNames: string[];
  getAddedSource: (sources: string[]) => string;
}

const allowSource = ({ directives, directiveNames, getAddedSource }: AllowSourceOptions): void => {
  const directiveName =
    directiveNames.find((name) => directives.has(name)) ??
    directiveNames[directiveNames.length - 1];
  const sources = directives.get(directiveName) ?? directives.get("default-src");
  if (!sources) return;
  const addedSource = getAddedSource(sources);
  if (sources.includes(addedSource)) return;
  directives.set(directiveName, [...sources.filter((source) => source !== "'none'"), addedSource]);
};

// Widens a page's Content-Security-Policy just enough for the overlay's script,
// styles and comment requests, so everything else behaves as it will in
// production. Adding a nonce makes browsers ignore 'unsafe-inline', which would
// break the page's own inline code, so a nonce is only added where the policy
// already works that way.
export const allowOverlayInPolicy = (headerValue: string, fallbackNonce: string): PolicyResult => {
  const nonce = NONCE_PATTERN.exec(headerValue)?.[1] ?? fallbackNonce;
  const nonceSource = `'nonce-${nonce}'`;

  const policies = headerValue.split(",").map((policy) => {
    const directives = parsePolicy(policy);
    allowSource({
      directives,
      directiveNames: ["script-src-elem", "script-src"],
      getAddedSource: (sources) => (isInlineRestricted(sources) ? nonceSource : "'self'"),
    });
    allowSource({
      directives,
      directiveNames: ["style-src-elem", "style-src"],
      getAddedSource: (sources) => (isInlineRestricted(sources) ? nonceSource : "'unsafe-inline'"),
    });
    allowSource({
      directives,
      directiveNames: ["connect-src"],
      getAddedSource: () => "'self'",
    });
    return formatPolicy(directives);
  });

  return { nonce, policy: policies.join(", ") };
};
