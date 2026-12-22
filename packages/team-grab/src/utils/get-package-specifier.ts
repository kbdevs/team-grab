// Every release on GitHub carries the package, so it can be installed without
// being on npm.
export const getPackageSpecifier = (): string =>
  `https://github.com/kbdevs/team-grab/releases/download/v${process.env.VERSION}/team-grab.tgz`;
