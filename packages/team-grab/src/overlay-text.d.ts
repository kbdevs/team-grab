// `team-grab deploy` puts the overlay next to the Worker under this name, and
// Wrangler hands .txt files to a Worker as text.
declare module "*/overlay.txt" {
  const overlaySource: string;
  export default overlaySource;
}
