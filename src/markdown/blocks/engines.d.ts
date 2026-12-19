declare module "wavedrom" {
  const wavedrom: {
    renderAny(index: number, source: unknown, skin: unknown): unknown;
    onml: { stringify(tree: unknown): string };
  };
  export default wavedrom;
}
declare module "wavedrom/skins/*.js" {
  const skin: unknown;
  export default skin;
}
declare module "@plantuml/core" {}
